// Typo tolerance inside a short form: "Brebuef" for Brebeuf Jesuit, "Ayers"
// for the Ayres auditorium. Each misspelled word is corrected against the
// distinctive words of the answers, then the corrected text is matched again.

import { damerauLevenshtein, allowanceFor } from './distance.mjs';
import { isDigitToken } from './normalize.mjs';
import { letterMask } from './compile.mjs';
import { isDistinctive } from './text.mjs';
import { inputFromTokens } from './input.mjs';
import { collectHits } from './match.mjs';
import { decide } from './decide.mjs';
import { bitCount } from './fuzzy.mjs';
import { answersBeginning, changesFront, extendsWholeWord, leadingWordVerdict } from './fragments.mjs';

const MASK_BITS_PER_EDIT = 2;
const TOKEN_MARGIN = 1;
const NO_CORRECTION = Object.freeze({ token: null, blocked: false });

/**
 * The one vocabulary word a misspelled token clearly means, as
 * { token, blocked }. token is null when there is none; blocked is true when
 * a word was within reach only by changing a front that `oneWord` input is
 * not free to change. A word that names a thing on its own is never
 * a longer word cut short.
 */
function correctedToken(token, compiled, oneWord) {
  const { vocabulary, policy } = compiled;
  const allowance = allowanceFor(token.length);
  if (!allowance) return NO_CORRECTION;
  const mask = letterMask(token);
  const near = [];
  let locked = null;
  let blocked = false;
  for (const word of vocabulary) {
    if (Math.abs(word.token.length - token.length) > allowance) continue;
    if (bitCount(word.mask ^ mask) > allowance * MASK_BITS_PER_EDIT) continue;
    const distance = damerauLevenshtein(token, word.token, allowance);
    if (distance > allowance || extendsWholeWord(token, word.token, policy)) continue;
    if (oneWord && changesFront(token, word.token)) {
      // A word may belong to several answers, so any answer the text begins locks it.
      locked ??= answersBeginning(token, compiled).size > 0;
      if (locked) {
        blocked = true;
        continue;
      }
    }
    near.push({ token: word.token, distance });
  }
  near.sort((a, b) => a.distance - b.distance);
  const [best, runnerUp] = near;
  const unclear = !best || (runnerUp && runnerUp.distance - best.distance < TOKEN_MARGIN);
  return { token: unclear ? null : best.token, blocked };
}

/**
 * Where short words are designators, a lone leading letter that begins the
 * one descriptor used in this question is that descriptor cut short: "A
 * Biology" is an attempt at AP Biology. Null when there is no such reading.
 */
function leadingDescriptor(tokens, { policy, tokenIndex, profiles }) {
  const [first] = tokens;
  if (!policy.shortExact || tokens.length < 2 || first.length !== 1 || isDigitToken(first)) return null;
  // Only an answer that begins with the letter makes it a word of its own in
  // front; a section letter at the end ("... Science A") says nothing here.
  if (profiles.some(profile => profile?.leading === first)) return null;
  const completions = [...policy.descriptors].filter(word => word.startsWith(first) && tokenIndex.has(word));
  return completions.length === 1 ? completions[0] : null;
}

/** Hits on the answers that really carry the completed descriptor. */
function hitsWith(descriptor, hits, profiles) {
  if (descriptor === null) return hits;
  return new Map([...hits].filter(([answerIndex]) => profiles[answerIndex]?.tokens.has(descriptor)));
}

/**
 * Returns null when no word could be corrected or the corrected text still
 * matches nothing; otherwise a verdict that never accepts outright. A one-word
 * input that only another first letter would match is offered the one answer
 * it begins, if there is one.
 */
export function tokenFuzzyMatch(prepared, compiled) {
  const { policy, tokenIndex, vocabulary } = compiled;
  if (!vocabulary.length || !prepared.tokens.length) return null;
  const descriptor = leadingDescriptor(prepared.tokens, compiled);
  const oneWord = prepared.tokens.length === 1;
  let corrections = descriptor === null ? 0 : 1;
  let blocked = false;
  const tokens = prepared.tokens.map((token, position) => {
    if (position === 0 && descriptor !== null) return descriptor;
    if (tokenIndex.has(token) || !isDistinctive(token, policy)) return token;
    const corrected = correctedToken(token, compiled, oneWord);
    blocked = blocked || corrected.blocked;
    if (corrected.token === null) return token;
    corrections++;
    return corrected.token;
  });
  if (!corrections) return blocked ? leadingWordVerdict(prepared.tokens[0], compiled) : null;
  const hits = hitsWith(descriptor, collectHits(inputFromTokens(tokens, policy), compiled), compiled.profiles);
  if (!hits.size) return null;
  const verdict = decide(hits, compiled);
  if (verdict.outcome === 'more') return { ...verdict, reason: 'fuzzy-tie' };
  return { ...verdict, outcome: 'correct', reason: 'fuzzy' };
}
