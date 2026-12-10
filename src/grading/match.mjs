// Exact-key and token matching. Produces, for each answer the input touches,
// the strongest way it touched it.

import { isDigitToken, digitSignature } from './normalize.mjs';
import { STRENGTH } from './strength.mjs';
import { coreTokens, isDistinctive, isInformative, isStopword } from './text.mjs';

const MIN_SUBSET_LENGTH = 3;
/** A two-letter input still counts when it is the whole first word of an answer ("DQ"). */
const MIN_LEADING_LENGTH = 2;
const NUMBER_SEPARATOR = ' ';
/** Generic words name an answer only when at least this many are typed together. */
const MIN_GENERIC_WORDS = 2;

function raise(hits, answerIndex, strength) {
  if ((hits.get(answerIndex) ?? 0) < strength) hits.set(answerIndex, strength);
}

/**
 * A key reached only by deleting a descriptor the answer does not contain
 * ("Clowes Hall" for Clowes Commons, "LeBron James Jr") is a guess, so it
 * needs confirmation.
 */
function cappedByDescriptors(strength, removed, profile) {
  if (!removed.length) return strength;
  const answerHasThem = profile !== null && removed.every(token => profile.tokens.has(token));
  return answerHasThem ? strength : Math.min(strength, STRENGTH.PARTIAL);
}

/**
 * A typed generation suffix must not contradict the answer's: "Eli Lilly Sr"
 * is not Eli Lilly Jr. Typed against a name with no suffix it is a guess.
 * Returns null when the answer is ruled out.
 */
export function cappedBySuffix(strength, suffix, answerSuffixes) {
  if (!suffix || !answerSuffixes || answerSuffixes.has(suffix)) return strength;
  return answerSuffixes.size ? null : Math.min(strength, STRENGTH.PARTIAL);
}

/** "6 5" is two numbers and never the key "65"; "algebra2" typed as one word is fine. */
function numbersMerged(typedDigits, keyDigits) {
  if (typedDigits === keyDigits) return false;
  return typedDigits.includes(NUMBER_SEPARATOR) || keyDigits.includes(NUMBER_SEPARATOR);
}

function addKeyHits(hits, prepared, compiled) {
  for (const { key, digits, removed, suffix, verbatim } of prepared.variants) {
    for (const entry of compiled.keyIndex.get(key) ?? []) {
      if (numbersMerged(digits, entry.digits)) continue;
      const { answerIndex } = entry;
      const described = cappedByDescriptors(entry.strength, removed, compiled.profiles[answerIndex]);
      // An alias typed exactly as the bank wrote it comes before any suffix
      // reasoning: the suffix is part of what was written down.
      const strength = verbatim && entry.written
        ? described
        : cappedBySuffix(described, suffix, compiled.suffixes[answerIndex]);
      if (strength !== null) raise(hits, answerIndex, strength);
    }
  }
}

/** Indexes of answers whose token set contains every given token. */
function answersContaining(tokens, tokenIndex) {
  const lists = tokens.map(token => tokenIndex.get(token) ?? []);
  const [smallest, ...others] = [...lists].sort((a, b) => a.length - b.length);
  const otherSets = others.map(list => new Set(list));
  return smallest.filter(answerIndex => otherSets.every(set => set.has(answerIndex)));
}

function subsetStrength(inputSet, inputDigits, profile, policy) {
  const digitsDiffer = inputDigits !== profile.digits;
  if (digitsDiffer && policy.levelStrict) return STRENGTH.HINT;
  // "Hall" or "Pizza" alone names a kind of thing, not one answer.
  if ([...inputSet].every(token => policy.descriptors.has(token))) return STRENGTH.HINT;
  const missing = profile.core.filter(token => !inputSet.has(token));
  if (!missing.length && !digitsDiffer) return STRENGTH.SHORT;
  // "Central" or "Fish" alone fits too many things to single out the one answer
  // here; "Fine Arts" together says enough.
  const typed = [...inputSet];
  const namesIt = typed.some(token => isDistinctive(token, policy))
    || typed.filter(token => isInformative(token, policy)).length >= MIN_GENERIC_WORDS;
  return namesIt ? STRENGTH.PARTIAL : STRENGTH.GENERIC;
}

/** A very short input only counts as the distinctive first word of an answer ("DQ"). */
function tooShortFor(letters, profile, policy) {
  if (letters.length >= MIN_SUBSET_LENGTH) return false;
  return profile.core[0] !== letters || !isDistinctive(letters, policy);
}

/** Strength with which each answer containing all of `tokens` is matched. */
function subsetHits(tokens, inputDigits, compiled) {
  const letters = tokens.filter(token => !isDigitToken(token)).join('');
  if (letters.length < MIN_LEADING_LENGTH) return [];
  const inputSet = new Set(tokens);
  return answersContaining(tokens, compiled.tokenIndex)
    .filter(answerIndex => !tooShortFor(letters, compiled.profiles[answerIndex], compiled.policy))
    .map(answerIndex => [answerIndex, subsetStrength(inputSet, inputDigits, compiled.profiles[answerIndex], compiled.policy)]);
}

/** "Christian" fits every "... Christian" school; "Algebra" fits Algebra I and II. */
function addTokenHits(hits, prepared, compiled) {
  const tokens = [...new Set(prepared.tokens.filter(token => !isStopword(token, compiled.policy)))];
  if (!tokens.length) return;
  const inputDigits = digitSignature(prepared.tokens);
  for (const [answerIndex, strength] of subsetHits(tokens, inputDigits, compiled)) raise(hits, answerIndex, strength);
  // "Hilbert Hall" for Hilbert Early Education Center: right name, wrong
  // descriptor. A last resort, and only ever a guess worth confirming.
  const core = coreTokens(tokens, compiled.policy);
  const alreadyNamed = [...hits.values()].some(strength => strength > STRENGTH.HINT);
  if (alreadyNamed || core.length === tokens.length) return;
  for (const [answerIndex, strength] of subsetHits(core, inputDigits, compiled)) {
    if (strength > STRENGTH.HINT) raise(hits, answerIndex, STRENGTH.PARTIAL);
  }
}

/** Map of answerIndex -> strongest STRENGTH with which the input matched it. */
export function collectHits(prepared, compiled) {
  const hits = new Map();
  addKeyHits(hits, prepared, compiled);
  if (compiled.tokenIndex.size) addTokenHits(hits, prepared, compiled);
  return hits;
}
