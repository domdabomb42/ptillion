// Turns a question into lookup tables once, then reuses them for every grade.

import { digitSignature, isDigitToken, singularize } from './normalize.mjs';
import { isOrganizationName, parsePersonName, splitPartners, canonicalSuffix } from './names.mjs';
import { inferType, policyFor } from './types.mjs';
import { expandAnswer } from './aliases.mjs';
import { stripParentheticals, normalizeTokens, coreTokens, isDistinctive, leadingAcronyms } from './text.mjs';
import { nameProfile } from './initials.mjs';
import { MIN_FUZZY_LENGTH } from './distance.mjs';
import { STRENGTH } from './strength.mjs';

const compiledQuestions = new WeakMap();
const LETTER_A = 97;
const LETTER_Z = 122;
const DIGIT_BIT = 26;
/** Words of the prompt shorter than this ("a", "the", "PT") say nothing about the answers. */
const MIN_PROMPT_WORD_LENGTH = 4;

/** One bit per letter present, plus one bit for "has a digit". */
export function letterMask(key) {
  let mask = 0;
  for (let index = 0; index < key.length; index++) {
    const code = key.charCodeAt(index);
    mask |= 1 << (code >= LETTER_A && code <= LETTER_Z ? code - LETTER_A : DIGIT_BIT);
  }
  return mask;
}

const usesTokens = (policy, text) => policy.family === 'text'
  || (policy.family === 'donor' && isOrganizationName(text));

/**
 * A word of the prompt restates the question ("potato" in "a way to cook a
 * potato"), so typed alone it is generic for this question.
 */
function questionPolicy(basePolicy, question) {
  if (basePolicy.family !== 'text') return basePolicy;
  const promptWords = normalizeTokens(question?.text ?? '', basePolicy)
    .filter(word => word.length >= MIN_PROMPT_WORD_LENGTH)
    .flatMap(word => [word, singularize(word)]);
  if (!promptWords.length) return basePolicy;
  return Object.freeze({
    ...basePolicy,
    generic: new Set([...basePolicy.generic, ...promptWords]),
    promptWords: new Set(promptWords),
  });
}

/** Token view of an answer for "is the input a part of this answer" checks. */
function tokenProfile(text, policy) {
  if (!usesTokens(policy, text)) return null;
  const tokens = normalizeTokens(stripParentheticals(text), policy);
  const core = coreTokens(tokens, policy).filter(token => !isDigitToken(token));
  const distinctive = core.filter(token => isDistinctive(token, policy));
  const digits = digitSignature(tokens);
  return Object.freeze({
    tokens: new Set(tokens),
    leading: tokens[0] ?? '',
    core: Object.freeze(core),
    distinctive: Object.freeze(distinctive),
    digits,
    digitCount: tokens.filter(isDigitToken).length,
  });
}

/** Generation suffixes of the people in a name answer ("jr", "iii"). */
function suffixesOf(text, policy) {
  if (policy.family === 'text' || policy.family === 'firstName') return null;
  const persons = policy.family === 'donor' ? splitPartners(text).persons : [parsePersonName(text)];
  return new Set(persons.map(person => canonicalSuffix(person.suffix)).filter(Boolean));
}

/** First initials and surnames of a name answer, for a typed "T Schmidt". Null for other answers. */
function nameProfileOf(answer, text, policy) {
  if (policy.family === 'text' || policy.family === 'firstName' || usesTokens(policy, text)) return null;
  return nameProfile(text, (answer?.aliases ?? []).map(String), policy.family);
}

function groupInto(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/**
 * Initials the engine derived lose to the same letters written out as a word
 * of another answer: "NBA" belongs to "NBA All-Star" before it stands for
 * National Book Award. Such a key never scores; it only asks for more. An
 * alias written in the bank is not derived and keeps its strength.
 */
function keyStrength(entry, answerIndex, tokenIndex, sharedInitials) {
  if (entry.household) return STRENGTH.HOUSEHOLD;
  const elsewhere = index => (index.get(entry.key) ?? []).some(otherIndex => otherIndex !== answerIndex);
  const claimedElsewhere = entry.derived && (elsewhere(tokenIndex) || elsewhere(sharedInitials));
  return claimedElsewhere ? Math.min(entry.strength, STRENGTH.HINT) : entry.strength;
}

/**
 * Derived initials that another answer begins with: "USC" worked out from
 * University of South Carolina is also how University of South Carolina
 * Beaufort starts. Map of key -> indexes of the answers that begin with it.
 */
function sharedLeadingInitials(expansions, leading) {
  const derivedOwners = new Map();
  expansions.forEach((entries, answerIndex) => {
    entries.filter(entry => entry.derived).forEach(entry => groupInto(derivedOwners, entry.key, answerIndex));
  });
  const shared = new Map();
  leading.forEach((acronyms, answerIndex) => {
    for (const acronym of acronyms) {
      const derivedElsewhere = (derivedOwners.get(acronym) ?? []).some(owner => owner !== answerIndex);
      if (derivedElsewhere) groupInto(shared, acronym, answerIndex);
    }
  });
  return shared;
}

function buildIndexes(expansions, profiles, leading, policy) {
  const keyIndex = new Map();
  const fuzzyBuckets = new Map();
  const tokenIndex = new Map();
  profiles.forEach((profile, answerIndex) => {
    if (profile) profile.tokens.forEach(token => groupInto(tokenIndex, token, answerIndex));
  });
  const sharedInitials = sharedLeadingInitials(expansions, leading);
  expansions.forEach((entries, answerIndex) => {
    for (const entry of entries) {
      const { key, digits } = entry;
      const strength = keyStrength(entry, answerIndex, tokenIndex, sharedInitials);
      const leading = entry.leading ?? key;
      groupInto(keyIndex, key, Object.freeze({ answerIndex, strength, digits, written: entry.written === true, leading }));
      if (entry.fuzzy) groupInto(fuzzyBuckets, key.length, Object.freeze({ ...entry, answerIndex, mask: letterMask(key) }));
    }
  });
  // The answer that merely begins with the shared initials is a candidate too.
  for (const [key, answerIndexes] of sharedInitials) {
    const keyed = new Set((keyIndex.get(key) ?? []).map(entry => entry.answerIndex));
    answerIndexes.filter(answerIndex => !keyed.has(answerIndex)).forEach(answerIndex => {
      groupInto(keyIndex, key, Object.freeze({ answerIndex, strength: STRENGTH.HINT, digits: '', written: false, leading: key }));
    });
  }
  const vocabulary = [...tokenIndex.keys()]
    .filter(token => token.length >= MIN_FUZZY_LENGTH && isDistinctive(token, policy))
    .map(token => Object.freeze({ token, mask: letterMask(token) }));
  return { keyIndex, fuzzyBuckets, tokenIndex, vocabulary: Object.freeze(vocabulary) };
}

function compile(question) {
  const type = inferType(question);
  const policy = questionPolicy(policyFor(type), question);
  const answers = Array.isArray(question?.answers) ? question.answers : [];
  const texts = answers.map(answer => String(answer?.answer ?? ''));
  const profiles = texts.map(text => tokenProfile(text, policy));
  const suffixes = texts.map(text => suffixesOf(text, policy));
  const names = answers.map((answer, index) => nameProfileOf(answer, texts[index], policy));
  const leading = texts.map(text => (usesTokens(policy, text) ? leadingAcronyms(stripParentheticals(text), policy) : []));
  const indexes = buildIndexes(answers.map(answer => expandAnswer(answer, type)), profiles, leading, policy);
  return Object.freeze({
    type,
    policy,
    answers,
    profiles: Object.freeze(profiles),
    suffixes: Object.freeze(suffixes),
    names: Object.freeze(names),
    ...indexes,
  });
}

/**
 * compileQuestion(question) -> { type, policy, answers, keyIndex, fuzzyBuckets,
 * tokenIndex, vocabulary, profiles, suffixes, names }. Memoized on the question
 * object, which is never modified.
 */
export function compileQuestion(question) {
  if (question === null || typeof question !== 'object') return compile({});
  const cached = compiledQuestions.get(question);
  if (cached) return cached;
  const compiled = compile(question);
  compiledQuestions.set(question, compiled);
  return compiled;
}
