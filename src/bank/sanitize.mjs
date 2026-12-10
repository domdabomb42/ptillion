// Mechanical clean-up applied to every question after overlays: duplicate
// answers are merged and unusable aliases removed. Pure; each step returns
// the new question and the list of things it dropped.

import { TIERS, MIN_ALIAS_LENGTH, MAX_ALIAS_LENGTH, BASE_ORIGIN, isPackOrigin } from './constants.mjs';
import { normalizeKey, cleanString, compareText } from './text.mjs';
import { answerIssues } from './validate.mjs';

const aliasesOf = answer => (Array.isArray(answer.aliases) ? answer.aliases : []);
const formerNames = answer => (Array.isArray(answer.was) ? answer.was : []);
const tierRank = tier => (TIERS.includes(tier) ? TIERS.indexOf(tier) : TIERS.length);
const moreCommonTier = (left, right) => (tierRank(right) < tierRank(left) ? right : left);

/** Answers with one normalized key become one answer: first spelling, more common tier, all aliases. */
export function mergeDuplicates(question) {
  const byKey = new Map();
  const dropped = [];
  for (const answer of question.answers) {
    const key = normalizeKey(answer.answer);
    const kept = byKey.get(key);
    if (!key || !kept) {
      byKey.set(key || Symbol('empty'), answer);
      continue;
    }
    const spelling = answer.answer === kept.answer ? [] : [answer.answer];
    const tier = moreCommonTier(kept.tier, answer.tier);
    const was = [...formerNames(kept), ...formerNames(answer)];
    byKey.set(key, { ...kept, tier, aliases: [...aliasesOf(kept), ...spelling, ...aliasesOf(answer)], ...(was.length ? { was } : {}) });
    const renamed = formerNames(answer).length ? ` (renamed from "${formerNames(answer)[0]}")` : '';
    dropped.push({ kind: 'answer', answer: answer.answer, reason: `"${answer.answer}"${renamed}, tier ${answer.tier}, is the same answer as "${kept.answer}", tier ${kept.tier}; merged into one answer with tier ${tier}` });
  }
  return { question: { ...question, answers: [...byKey.values()] }, dropped };
}

/** Pack answers with a defect of their own are dropped one by one; curated base answers are left for the checker. */
export function dropBadPackAnswers(question) {
  if (!isPackOrigin(question.origin)) return { question, dropped: [] };
  const verdicts = question.answers.map(answer => ({ answer, issues: answerIssues(question, answer) }));
  return {
    question: { ...question, answers: verdicts.filter(verdict => !verdict.issues.length).map(verdict => verdict.answer) },
    dropped: verdicts
      .filter(verdict => verdict.issues.length)
      .map(verdict => ({ kind: 'answer', answer: verdict.answer.answer, reason: verdict.issues.map(found => found.message).join('; ') })),
  };
}

function ownAliasProblem(alias, key, canonicalKey, seen) {
  if (alias.length < MIN_ALIAS_LENGTH || alias.length > MAX_ALIAS_LENGTH) return `length ${alias.length} is outside ${MIN_ALIAS_LENGTH} to ${MAX_ALIAS_LENGTH}`;
  if (!key) return 'no letters or digits';
  if (key === canonicalKey) return 'same as the answer itself';
  if (seen.has(key)) return 'repeats another alias of the same answer';
  return null;
}

/** Removes aliases that are unusable without looking at the other answers. The first spelling of a repeat wins. */
function cleanOwnAliases(answer) {
  const canonicalKey = normalizeKey(answer.answer);
  const seen = new Set();
  const kept = [];
  const dropped = [];
  for (const alias of aliasesOf(answer).map(cleanString)) {
    const key = normalizeKey(alias);
    const reason = ownAliasProblem(alias, key, canonicalKey, seen);
    if (reason) dropped.push({ kind: 'alias', answer: answer.answer, alias: alias.slice(0, MAX_ALIAS_LENGTH), reason });
    else {
      seen.add(key);
      kept.push(alias);
    }
  }
  return { answer: { ...answer, aliases: [...kept].sort(compareText) }, dropped };
}

/** Removes aliases that could mean two answers of the same question. */
function dropCollidingAliases(answers) {
  const canonicalOwner = new Map(answers.map(answer => [normalizeKey(answer.answer), answer.answer]));
  const claims = new Map();
  for (const answer of answers) {
    for (const alias of answer.aliases) claims.set(normalizeKey(alias), (claims.get(normalizeKey(alias)) ?? 0) + 1);
  }
  const dropped = [];
  const cleaned = answers.map(answer => {
    const kept = answer.aliases.filter(alias => {
      const key = normalizeKey(alias);
      const other = canonicalOwner.get(key);
      const reason = other !== undefined && other !== answer.answer
        ? `equals the answer "${other}"`
        : claims.get(key) > 1 ? 'claimed by more than one answer, so it identifies none' : null;
      if (reason) dropped.push({ kind: 'alias', answer: answer.answer, alias, reason });
      return !reason;
    });
    return { ...answer, aliases: kept };
  });
  return { answers: cleaned, dropped };
}

export function cleanAliases(question) {
  const own = question.answers.map(cleanOwnAliases);
  const { answers, dropped } = dropCollidingAliases(own.map(result => result.answer));
  return { question: { ...question, answers }, dropped: [...own.flatMap(result => result.dropped), ...dropped] };
}

/** sanitizeQuestion(question) -> { question, dropped }, dropped entries tagged with the question. */
export function sanitizeQuestion(question) {
  const steps = [dropBadPackAnswers, mergeDuplicates, cleanAliases];
  const result = steps.reduce((state, step) => {
    const next = step(state.question);
    return { question: next.question, dropped: [...state.dropped, ...next.dropped] };
  }, { question, dropped: [] });
  const source = String(question.origin ?? BASE_ORIGIN).replace(/^pack:/, '');
  return { question: result.question, dropped: result.dropped.map(entry => ({ source, questionId: question.id, ...entry })) };
}
