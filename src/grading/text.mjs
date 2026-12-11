// Token-level normalisation for every non-name answer type.

import { tokenize, squash, canonicalizeNumbers, isDigitToken, singularize } from './normalize.mjs';
import { STOPWORDS, GENERATION_WORDS } from './types.mjs';

const PARENTHETICAL = /\([^)]*\)/g;
const PARENTHETICAL_ACRONYM = /\(([A-Z]{2,6})\)/g;
const MIN_ACRONYM_WORDS = 3;
const AP_PREFIX = 'ap';
const MIN_AP_ACRONYM_WORDS = 2;

/** "English (Grade 11)" -> "English". Notes in brackets never matter for matching. */
export function stripParentheticals(text) {
  return String(text).replace(PARENTHETICAL, ' ').replace(/\s+/g, ' ').trim();
}

/** "Genders & Sexualities Alliance (GSA)" -> ['gsa']. */
export function parentheticalAcronyms(text) {
  return [...String(text).matchAll(PARENTHETICAL_ACRONYM)].map(match => match[1].toLowerCase());
}

/** "New Edition/Applied Music" -> both halves. Empty when there is no slash. */
export function slashAlternatives(text) {
  const parts = String(text).split('/').map(part => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [];
}

function matchesAt(tokens, index, phrase) {
  return phrase.every((word, offset) => tokens[index + offset] === word);
}

/** Rewrites every occurrence of a phrase: "united states" -> "us". */
function applyPhrases(tokens, phrases) {
  if (!phrases.length) return tokens;
  const output = [];
  for (let index = 0; index < tokens.length; index++) {
    const rule = phrases.find(([phrase]) => matchesAt(tokens, index, phrase));
    if (!rule) {
      output.push(tokens[index]);
      continue;
    }
    output.push(...rule[1]);
    index += rule[0].length - 1;
  }
  return output;
}

/**
 * Letters joined by full stops: "U.S.", "A.P", "u.s.a.". Not followed by an
 * apostrophe, so the possessive "B.J.'s" stays one run of letters.
 */
const DOTTED_INITIALS = /(?<![\p{L}\p{N}.'\u2018\u2019])\p{L}(?:\.\p{L})+\.?(?![\p{L}\p{N}.'\u2018\u2019])/gu;

/**
 * Tokens of the text as written, each with whether it is closed to merging. A
 * dotted abbreviation is one closed word, so the "A" before "U.S." stays apart.
 */
function writtenTokens(text) {
  const source = String(text ?? '');
  const open = part => tokenize(part).map(token => ({ token, closed: false }));
  const output = [];
  let position = 0;
  for (const match of source.matchAll(DOTTED_INITIALS)) {
    const token = squash(match[0]);
    output.push(...open(source.slice(position, match.index)));
    if (token) output.push({ token, closed: true });
    position = match.index + match[0].length;
  }
  return [...output, ...open(source.slice(position))];
}

/** "U S History" -> "US History": a run of single letters is one initialism. */
function mergeInitials(written) {
  const output = [];
  let run = '';
  for (const { token, closed } of written) {
    if (!closed && token.length === 1 && !isDigitToken(token)) {
      run += token;
      continue;
    }
    if (run) output.push(run);
    run = '';
    output.push(token);
  }
  return run ? [...output, run] : output;
}

/**
 * Comparable tokens for one piece of text under a type policy: phrases and
 * synonyms applied, numbers as digits, plurals folded, drop-words and a
 * leading "the" removed.
 */
export function normalizeTokens(text, policy) {
  const phrased = applyPhrases(mergeInitials(writtenTokens(text)), policy.phrases);
  const numbered = policy.numbers ? canonicalizeNumbers(phrased, { roman: policy.roman }) : phrased;
  const renamed = numbered
    .map(token => (Object.hasOwn(policy.synonyms, token) ? policy.synonyms[token] : token))
    .map(token => (policy.singular ? singularize(token) : token));
  const kept = renamed.filter(token => !policy.dropWords.has(token) && !policy.dropPattern?.test(token));
  const withoutArticle = kept.length > 1 && kept[0] === 'the' ? kept.slice(1) : kept;
  return withoutArticle.length ? withoutArticle : renamed;
}

/**
 * True for a word that never decides a match. Where one- and two-letter words
 * are designators a lone letter is one too: "A Biology" is not "Biology".
 */
export function isStopword(token, policy) {
  return STOPWORDS.has(token) && !(policy.shortExact && token.length === 1);
}

const isDescriptor = (token, policy) => policy.descriptors.has(token) || GENERATION_WORDS.has(token);
const isOptional = (token, policy) => isStopword(token, policy) || isDescriptor(token, policy);

/**
 * Tokens that identify the answer: no stop words, no optional descriptors. A lone
 * letter left over names nothing ("U of A" is not "the U"), so then every word stays.
 */
export function coreTokens(tokens, policy) {
  const core = tokens.filter(token => !isOptional(token, policy));
  if (!core.length) return [...tokens];
  return core.length === 1 && core[0].length === 1 && tokens.length > 1 ? [...tokens] : core;
}

/** Descriptor words present in a token list ("hall" in "Clowes Hall"). */
export function descriptorTokens(tokens, policy) {
  return tokens.filter(token => isDescriptor(token, policy));
}

/** True for a word that says something about the answer: not a stop word, a number or the prompt. */
export function isInformative(token, policy) {
  return !isStopword(token, policy) && !isDigitToken(token) && !policy.promptWords.has(token);
}

/** True for a word that could only belong to a few answers: not generic, optional or a number. */
export function isDistinctive(token, policy) {
  return !isOptional(token, policy) && !policy.generic.has(token) && !isDigitToken(token);
}

const SHORT_WORD_LENGTH = 2;

/**
 * The tokens that must match exactly and may never be fuzzed, as one
 * comparable string: digits always ("62" is not "6 2"), plus one- and
 * two-letter designators where the policy says so ("BC" is not "AB").
 */
export function exactSignature(tokens, policy) {
  const isExact = token => isDigitToken(token)
    || (policy.shortExact && token.length <= SHORT_WORD_LENGTH && !isOptional(token, policy));
  return tokens.filter(isExact).join(' ');
}

/**
 * Initials of the given words, or null when there are too few to abbreviate.
 * A designator such as "US" is already an abbreviation and is kept whole.
 */
function initialsOf(words, minimum, policy) {
  if (words.length < minimum) return null;
  const isDesignator = word => policy.shortExact && word.length <= SHORT_WORD_LENGTH;
  return words.map(word => (isDesignator(word) ? word : word[0])).join('');
}

/** The words an acronym is built from, how few may be abbreviated, and what goes in front. */
function acronymParts(tokens, policy) {
  const words = coreTokens(tokens, policy).filter(token => !isDigitToken(token));
  const isAp = tokens[0] === AP_PREFIX && policy.descriptors.has(AP_PREFIX);
  return isAp
    ? { words, minimum: MIN_AP_ACRONYM_WORDS, prefix: AP_PREFIX }
    : { words, minimum: MIN_ACRONYM_WORDS, prefix: '' };
}

/** Words of the name as written, drop-words included, that an acronym is built from. */
function fullNameWords(text, policy) {
  const undropped = normalizeTokens(text, { ...policy, dropWords: new Set() });
  return undropped.filter(token => !STOPWORDS.has(token) && !isDigitToken(token));
}

/**
 * Initials of the identifying words: "Black Student Union" -> "bsu",
 * "AP U.S. History" -> "apush". Null when the name is too short to abbreviate.
 */
export function acronymOf(tokens, policy) {
  const { words, minimum, prefix } = acronymParts(tokens, policy);
  const initials = initialsOf(words, minimum, policy);
  return initials === null ? null : prefix + initials;
}

/**
 * Initials of the name as written, drop-words included: "International School
 * of Indiana" -> "isi" even though "School" is otherwise ignored for schools.
 */
export function fullNameAcronym(text, policy) {
  return initialsOf(fullNameWords(text, policy), MIN_ACRONYM_WORDS, policy);
}

/**
 * Initials of every leading run of words that is long enough to abbreviate
 * and stops short of the whole name: "University of South Carolina Beaufort"
 * -> ["usc"]. Somebody who types those letters may mean this answer too.
 */
export function leadingAcronyms(text, policy) {
  const parts = [acronymParts(normalizeTokens(text, policy), policy)];
  if (policy.dropWords.size) parts.push({ words: fullNameWords(text, policy), minimum: MIN_ACRONYM_WORDS, prefix: '' });
  const acronyms = new Set();
  for (const { words, minimum, prefix } of parts) {
    for (let length = minimum; length < words.length; length++) {
      acronyms.add(prefix + initialsOf(words.slice(0, length), minimum, policy));
    }
  }
  return [...acronyms];
}
