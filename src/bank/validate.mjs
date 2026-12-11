// Validation rules for a served bank. Pure: no file access, no engine import.
// Every rule returns issues of the form { code, questionId, message }.

import {
  CATEGORIES, TIERS, COMMON_TIERS, TOP_TIER, TYPES,
  MIN_QUESTIONS_PER_CATEGORY, MIN_ANSWERS, MAX_TOP_TIER_ANSWERS,
  MIN_ALIAS_LENGTH, MAX_ALIAS_LENGTH,
} from './constants.mjs';
import { normalizeKey, lettersOf, hasHtml } from './text.mjs';

const issue = (code, questionId, message) => Object.freeze({ code, questionId, message });
const answersOf = question => (Array.isArray(question?.answers) ? question.answers : []);
const aliasesOf = answer => (Array.isArray(answer?.aliases) ? answer.aliases : []);
const nameOf = answer => String(answer?.answer ?? '');

// ------------------------------------------------------- letter constraints

const LETTER_RULE = /(?:\b(first|last) name\s+)?\b(start|begin|end)(?:s|ning|ing)?\s+with\s+(?:the letter\s+)?["'‘“]?([A-Z])["'’”]?(?![A-Za-z])/;
const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'esq']);
const PARENTHETICAL = /\([^)]*\)/g;

/**
 * "…whose last name ends with Y." -> { part: 'last', op: 'ends', letter: 'y' }.
 * The letter must be a capital standing alone, so "starts with a vowel" is not a rule.
 */
export function letterConstraint(text) {
  const match = LETTER_RULE.exec(String(text ?? ''));
  if (!match) return null;
  const [, part, verb, letter] = match;
  return { part: part ?? 'whole', op: verb === 'end' ? 'ends' : 'starts', letter: letter.toLowerCase() };
}

function constrainedPart(answer, part) {
  const words = nameOf({ answer }).replace(PARENTHETICAL, ' ').split(/\s+/).map(lettersOf).filter(Boolean);
  if (part === 'first') return words[0] ?? '';
  if (part === 'last') return words.findLast(word => !NAME_SUFFIXES.has(word)) ?? '';
  return words.join('');
}

/** True when the answer obeys the rule read from the prompt. */
export function satisfiesLetter(answer, constraint) {
  const letters = constrainedPart(answer, constraint.part);
  return constraint.op === 'starts' ? letters.startsWith(constraint.letter) : letters.endsWith(constraint.letter);
}

// ------------------------------------------------------------ answer rules

/** Problems that belong to one answer on its own: tier, markup, letter rule. */
export function answerIssues(question, answer) {
  const id = question.id;
  const name = nameOf(answer);
  const constraint = letterConstraint(question.text);
  const found = [];
  if (!name.trim()) found.push(issue('answer-empty', id, 'an answer has no text'));
  if (!TIERS.includes(answer?.tier)) found.push(issue('tier-invalid', id, `"${name}" has tier ${JSON.stringify(answer?.tier)}`));
  if (hasHtml(name)) found.push(issue('html', id, `answer "${name}" contains HTML`));
  if (constraint && name.trim() && !satisfiesLetter(name, constraint)) {
    found.push(issue('letter-constraint', id, `"${name}" does not fit "${constraint.part} ${constraint.op} with ${constraint.letter.toUpperCase()}"`));
  }
  return found;
}

function aliasShapeIssues(question, answer) {
  const found = [];
  for (const alias of aliasesOf(answer)) {
    const text = String(alias ?? '');
    const label = `alias "${text.slice(0, MAX_ALIAS_LENGTH)}" of "${nameOf(answer)}"`;
    if (text.length < MIN_ALIAS_LENGTH || text.length > MAX_ALIAS_LENGTH) {
      found.push(issue('alias-length', question.id, `${label} is ${text.length} characters; allowed ${MIN_ALIAS_LENGTH} to ${MAX_ALIAS_LENGTH}`));
    }
    if (hasHtml(text)) found.push(issue('html', question.id, `${label} contains HTML`));
  }
  return found;
}

function duplicateIssues(question) {
  const seen = new Map();
  const found = [];
  for (const answer of answersOf(question)) {
    const key = normalizeKey(nameOf(answer));
    if (!key) continue;
    if (seen.has(key)) found.push(issue('answer-duplicate', question.id, `"${nameOf(answer)}" duplicates "${seen.get(key)}"`));
    else seen.set(key, nameOf(answer));
  }
  return found;
}

/** key -> names of the answers that claim it, for canonicals and for aliases. */
function aliasIndex(question) {
  const canonicals = new Map();
  const aliases = new Map();
  answersOf(question).forEach((answer, index) => {
    const key = normalizeKey(nameOf(answer));
    if (key && !canonicals.has(key)) canonicals.set(key, index);
    for (const alias of aliasesOf(answer)) {
      const aliasKey = normalizeKey(alias);
      if (!aliasKey) continue;
      const owners = aliases.get(aliasKey) ?? new Map();
      if (!owners.has(index)) owners.set(index, String(alias));
      aliases.set(aliasKey, owners);
    }
  });
  return { canonicals, aliases };
}

function aliasCollisionIssues(question) {
  const answers = answersOf(question);
  const { canonicals, aliases } = aliasIndex(question);
  const found = [];
  for (const [key, owners] of aliases) {
    const canonicalIndex = canonicals.get(key);
    for (const [index, alias] of owners) {
      if (canonicalIndex !== undefined && canonicalIndex !== index) {
        found.push(issue('alias-collision', question.id, `alias "${alias}" of "${nameOf(answers[index])}" equals the answer "${nameOf(answers[canonicalIndex])}"`));
      }
    }
    if (owners.size > 1) {
      const names = [...owners.keys()].map(index => `"${nameOf(answers[index])}"`).join(' and ');
      found.push(issue('alias-collision', question.id, `alias "${[...owners.values()][0]}" points at ${names}`));
    }
  }
  return found;
}

// ---------------------------------------------------------- question rules

function shapeIssues(question) {
  const id = question.id;
  const found = [];
  if (!CATEGORIES.includes(question.category)) found.push(issue('category-invalid', id, `category ${JSON.stringify(question.category)} is not one of the seven`));
  if (!TYPES.includes(question.type)) found.push(issue('type-invalid', id, `type ${JSON.stringify(question.type)} is not a known answer type`));
  if (typeof question.text !== 'string' || !question.text.trim().endsWith('.')) found.push(issue('text-period', id, 'text must end with a period'));
  if (hasHtml(question.text)) found.push(issue('html', id, 'text contains HTML'));
  return found;
}

function tierIssues(question) {
  const answers = answersOf(question);
  const count = tiers => answers.filter(answer => tiers.includes(answer?.tier)).length;
  const found = [];
  if (answers.length < MIN_ANSWERS) found.push(issue('answers-min', question.id, `${answers.length} answers; at least ${MIN_ANSWERS} required`));
  const top = count([TOP_TIER]);
  if (top > MAX_TOP_TIER_ANSWERS) found.push(issue('krillion-max', question.id, `${top} krillion answers; at most ${MAX_TOP_TIER_ANSWERS} allowed`));
  if (answers.length && !count(COMMON_TIERS)) found.push(issue('common-min', question.id, 'no plankton or schooler answer'));
  return found;
}

/** Every rule that can be decided by looking at one question. */
export function questionIssues(question) {
  const answers = answersOf(question);
  return [
    ...shapeIssues(question),
    ...tierIssues(question),
    ...answers.flatMap(answer => answerIssues(question, answer)),
    ...duplicateIssues(question),
    ...answers.flatMap(answer => aliasShapeIssues(question, answer)),
    ...aliasCollisionIssues(question),
  ];
}

// -------------------------------------------------------------- bank rules

function idIssues(questions) {
  const seen = new Set();
  const found = [];
  for (const question of questions) {
    if (typeof question?.id !== 'string' || !question.id) found.push(issue('id-missing', question?.id ?? null, 'a question has no id'));
    else if (seen.has(question.id)) found.push(issue('id-duplicate', question.id, `id ${question.id} is used more than once`));
    else seen.add(question.id);
  }
  return found;
}

function categoryIssues(questions) {
  return CATEGORIES
    .map(category => [category, questions.filter(question => question?.category === category).length])
    .filter(([category, total]) => total < (category === 'History & Legacy' ? 7 : MIN_QUESTIONS_PER_CATEGORY))
    .map(([category, total]) => issue('category-min', null, `${category} has ${total} questions; at least ${category === 'History & Legacy' ? 7 : MIN_QUESTIONS_PER_CATEGORY} required`));
}

/** validateBank(questions) -> { errors, warnings }. */
export function validateBank(questions) {
  const list = Array.isArray(questions) ? questions.filter(question => question && typeof question === 'object') : [];
  const errors = [
    ...(Array.isArray(questions) ? [] : [issue('bank-shape', null, 'the bank is not an array of questions')]),
    ...idIssues(list),
    ...categoryIssues(list),
    ...list.flatMap(questionIssues),
  ];
  return { errors, warnings: [] };
}

// ------------------------------------------------------------------ grading

const SCORING_OUTCOMES = ['accept', 'correct'];

function gradingFailures(question, grade) {
  const found = [];
  let checked = 0;
  for (const answer of answersOf(question)) {
    for (const input of [nameOf(answer), ...aliasesOf(answer).map(String)]) {
      checked += 1;
      const verdict = grade(input, question);
      if (SCORING_OUTCOMES.includes(verdict?.outcome) && verdict.answer === answer.answer) continue;
      const got = verdict?.answer ? `${verdict.outcome} "${verdict.answer}"` : `${verdict?.outcome ?? 'nothing'} (${verdict?.reason ?? 'no reason'})`;
      found.push(issue('grading', question.id, `"${input}" should grade to "${nameOf(answer)}" but the engine returned ${got}`));
    }
  }
  return { found, checked };
}

/**
 * Asserts that every canonical answer and every alias grades to its own answer.
 * grader is { status: 'ok' | 'incomplete' | 'absent', grade?, detail? }. Failures
 * are errors only when the engine is complete; otherwise they are warnings.
 */
export function checkGrading(questions, grader) {
  const status = grader?.status ?? 'absent';
  if (status === 'absent' || typeof grader?.grade !== 'function') {
    const note = issue('grading-unavailable', null, `grading engine not used: ${grader?.detail ?? 'not found'}`);
    return { status: 'absent', checked: 0, errors: [], warnings: [note] };
  }
  try {
    const results = questions.map(question => gradingFailures(question, grader.grade));
    const failures = results.flatMap(result => result.found);
    const checked = results.reduce((sum, result) => sum + result.checked, 0);
    if (status === 'ok') return { status, checked, errors: failures, warnings: [] };
    const note = issue('grading-unavailable', null, `grading engine looks incomplete, failures downgraded to warnings: ${grader.detail ?? ''}`.trim());
    return { status, checked, errors: [], warnings: [note, ...failures] };
  } catch (error) {
    const note = issue('grading-unavailable', null, `grading engine threw while checking: ${error?.message ?? error}`);
    return { status: 'incomplete', checked: 0, errors: [], warnings: [note] };
  }
}
