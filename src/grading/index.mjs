// Public entry points of the grading engine. Server-only: nothing under
// public/ may import this directory.

import { squash } from './normalize.mjs';
import { compileQuestion } from './compile.mjs';
import { prepareInput } from './input.mjs';
import { collectHits } from './match.mjs';
import { decide } from './decide.mjs';
import { fuzzyMatch } from './fuzzy.mjs';
import { tokenFuzzyMatch } from './token-fuzzy.mjs';

const MAX_INPUT_LENGTH = 256;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/gu;
/** At least this share of the typed letters must survive folding to plain a-z and 0-9. */
const MIN_READABLE_SHARE = 0.5;

/** False for text that is mostly symbols or another script, which folds to noise. */
function isReadable(text, key) {
  const typed = text.match(LETTER_OR_DIGIT)?.length ?? 0;
  return key.length >= typed * MIN_READABLE_SHARE;
}
const reject = reason => ({ outcome: 'reject', reason });

/** Internal verdict: answers are referred to by index into question.answers. */
function resolve(input, compiled) {
  const text = String(input ?? '');
  const key = squash(text);
  if (!key) return reject('empty');
  if (key.length > MAX_INPUT_LENGTH) return reject('too-long');
  if (!isReadable(text, key)) return reject('unreadable');

  const prepared = prepareInput(text, compiled.policy);
  const hits = collectHits(prepared, compiled);
  if (hits.size) return decide(hits, compiled);
  return fuzzyMatch(prepared, compiled) ?? tokenFuzzyMatch(prepared, compiled) ?? reject('no-match');
}

function publish(verdict, answers) {
  if (verdict.index !== undefined) {
    const { answer, tier, quip } = answers[verdict.index];
    const scored = { outcome: verdict.outcome, reason: verdict.reason, answer, tier };
    return Object.freeze(quip === undefined ? scored : { ...scored, quip });
  }
  if (verdict.indexes) {
    const candidates = Object.freeze(verdict.indexes.map(index => answers[index].answer));
    return Object.freeze({ outcome: verdict.outcome, reason: verdict.reason, candidates });
  }
  return Object.freeze({ outcome: verdict.outcome, reason: verdict.reason });
}

/**
 * grade(input, question) -> frozen
 * { outcome: 'accept' | 'correct' | 'more' | 'reject', reason, answer?, tier?, quip?, candidates? }
 *
 * accept   score it
 * correct  ask "did you mean <answer>?" before scoring
 * more     the input fits several answers; candidates is for the server only
 *          and must never be shown to the player
 * reject   nothing plausible
 */
export function grade(input, question) {
  const compiled = compileQuestion(question);
  return publish(resolve(input, compiled), compiled.answers);
}

const compatQuestions = new WeakMap();

/** One stable question object per (answers array, category), so compilation is reused. */
function compatQuestion(answers, category) {
  if (!compatQuestions.has(answers)) compatQuestions.set(answers, new Map());
  const byCategory = compatQuestions.get(answers);
  if (!byCategory.has(category)) byCategory.set(category, Object.freeze({ category, text: '', answers }));
  return byCategory.get(category);
}

/**
 * Drop-in replacement for the legacy matchAnswer(input, answers, category).
 * Returns null unless the input scores, otherwise the answer object plus
 * correction: true when the player should confirm the match first.
 */
export function matchAnswer(input, answers, category = '') {
  if (!Array.isArray(answers)) return null;
  const compiled = compileQuestion(compatQuestion(answers, String(category ?? '')));
  const verdict = resolve(input, compiled);
  if (verdict.index === undefined) return null;
  return { ...answers[verdict.index], correction: verdict.outcome === 'correct' };
}
