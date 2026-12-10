// Applies one overlay file to a list of questions. Pure: returns new
// questions plus a log of what was dropped, what failed and what looked odd.
//
// Overlay shape: { "<question id>": { type?, text?, category?, rename?, remove?, add?, aliases?, removeAliases?, tiers? } }
// Top-level keys starting with "_" are comments.

import { CATEGORIES, TIERS, TYPES, overlayOrigin } from './constants.mjs';
import { normalizeKey, cleanString, isPlainObject } from './text.mjs';

const PATCH_KEYS = ['type', 'text', 'category', 'rename', 'remove', 'add', 'aliases', 'removeAliases', 'tiers'];
const isComment = key => key.startsWith('_');

const aliasesOf = answer => (Array.isArray(answer.aliases) ? answer.aliases : []);
const formerNames = answer => (Array.isArray(answer.was) ? answer.was : []);

/**
 * Finds an answer by its name as written, then by normalized name, then by a
 * name it had before an earlier overlay renamed it. Overlay authors work from
 * the base bank and the packs, so the old name has to keep working.
 */
function findIndex(answers, name) {
  const exact = answers.findIndex(answer => answer.answer === name);
  if (exact >= 0) return exact;
  const key = normalizeKey(name);
  if (!key) return -1;
  const current = answers.findIndex(answer => normalizeKey(answer.answer) === key);
  return current >= 0 ? current : answers.findIndex(answer => formerNames(answer).some(former => normalizeKey(former) === key));
}
const replaceAt = (answers, index, next) => answers.map((answer, position) => (position === index ? next : answer));

/** Adds aliases an answer does not already carry, compared by normalized key. */
function withAliases(answer, extra) {
  const known = new Set(aliasesOf(answer).map(normalizeKey));
  const fresh = [];
  for (const alias of extra.map(cleanString)) {
    const key = normalizeKey(alias);
    if (!alias || known.has(key)) continue;
    known.add(key);
    fresh.push(alias);
  }
  return fresh.length ? { ...answer, aliases: [...aliasesOf(answer), ...fresh] } : answer;
}

// Each step takes the working state { question, log } and returns the next one.
// log entries: { level: 'problem' | 'warning' | 'dropped', ... }.

const problem = (state, message) => ({ ...state, log: [...state.log, { level: 'problem', message }] });
const warning = (state, message) => ({ ...state, log: [...state.log, { level: 'warning', message }] });
const withAnswers = (state, answers) => ({ ...state, question: { ...state.question, answers } });

function setField(state, field, value, allowed) {
  if (value === undefined) return state;
  const text = cleanString(value);
  if (!text || (allowed && !allowed.includes(text))) return problem(state, `${field} ${JSON.stringify(value)} is not valid`);
  return { ...state, question: { ...state.question, [field]: text } };
}

function renameOne(state, from, spec) {
  const to = cleanString(isPlainObject(spec) ? spec.to : spec);
  const keepAlias = !(isPlainObject(spec) && spec.alias === false);
  if (!to) return problem(state, `rename of "${from}" has no target name`);
  const { answers } = state.question;
  const index = findIndex(answers, from);
  if (index < 0) {
    // Already applied (for example after a promote): the target is there, the source is gone.
    return findIndex(answers, to) >= 0 ? state : problem(state, `rename: no answer "${from}"`);
  }
  const renamed = { ...answers[index], answer: to, was: [...formerNames(answers[index]), answers[index].answer] };
  const next = keepAlias && normalizeKey(from) !== normalizeKey(to) ? withAliases(renamed, [from]) : renamed;
  return withAnswers(state, replaceAt(answers, index, next));
}

function removeOne(state, name, file) {
  const { answers } = state.question;
  const index = findIndex(answers, name);
  if (index < 0) return warning(state, `remove: no answer "${name}" (already removed?)`);
  const entry = { level: 'dropped', kind: 'answer', answer: answers[index].answer, reason: `removed by overlay ${file}` };
  return { ...withAnswers(state, answers.filter((_, position) => position !== index)), log: [...state.log, entry] };
}

function addOne(state, entry, file) {
  const name = cleanString(entry?.answer);
  if (!name) return problem(state, 'add: an entry has no answer text');
  const extra = Array.isArray(entry.aliases) ? entry.aliases : [];
  const { answers } = state.question;
  const index = findIndex(answers, name);
  if (index >= 0) return withAnswers(state, replaceAt(answers, index, withAliases(answers[index], extra)));
  if (!TIERS.includes(entry.tier)) return problem(state, `add: "${name}" has tier ${JSON.stringify(entry.tier)}`);
  const created = withAliases({ answer: name, tier: entry.tier }, extra);
  return withAnswers(state, [...answers, { ...created, origin: overlayOrigin(file) }]);
}

function aliasOne(state, name, extra) {
  const { answers } = state.question;
  const index = findIndex(answers, name);
  if (index < 0) return problem(state, `aliases: no answer "${name}"`);
  if (!Array.isArray(extra)) return problem(state, `aliases: "${name}" needs a list`);
  return withAnswers(state, replaceAt(answers, index, withAliases(answers[index], extra)));
}

function tierOne(state, name, tier) {
  const { answers } = state.question;
  const index = findIndex(answers, name);
  if (index < 0) return problem(state, `tiers: no answer "${name}"`);
  if (!TIERS.includes(tier)) return problem(state, `tiers: "${name}" cannot be ${JSON.stringify(tier)}`);
  // A rename onto an existing answer leaves two answers with one name until the build merges them,
  // and the merge keeps the more common tier. The tier set here has to reach both, or the copy
  // that was not patched would win the merge with a tier no overlay asked for.
  const key = normalizeKey(answers[index].answer);
  return withAnswers(state, answers.map(answer => (normalizeKey(answer.answer) === key ? { ...answer, tier } : answer)));
}

function unaliasOne(state, name, unwanted, file) {
  const { answers } = state.question;
  const index = findIndex(answers, name);
  if (index < 0) return problem(state, `removeAliases: no answer "${name}"`);
  if (!Array.isArray(unwanted)) return problem(state, `removeAliases: "${name}" needs a list`);
  const keys = new Set(unwanted.map(normalizeKey));
  const [kept, removed] = [false, true].map(gone => aliasesOf(answers[index]).filter(alias => keys.has(normalizeKey(alias)) === gone));
  const entries = removed.map(alias => ({ level: 'dropped', kind: 'alias', answer: answers[index].answer, alias, reason: `removed by overlay ${file}` }));
  return { ...withAnswers(state, replaceAt(answers, index, { ...answers[index], aliases: kept })), log: [...state.log, ...entries] };
}

const entriesOf = value => (isPlainObject(value) ? Object.entries(value) : []);
const listOf = value => (Array.isArray(value) ? value : []);

/** Fixed order inside one patch: fields, rename, remove, add, aliases, removeAliases, tiers. */
function applyPatch(question, patch, file) {
  let state = { question, log: [] };
  for (const key of Object.keys(patch).filter(key => !PATCH_KEYS.includes(key) && !isComment(key))) {
    state = problem(state, `unknown patch key "${key}"`);
  }
  state = setField(state, 'type', patch.type, TYPES);
  state = setField(state, 'text', patch.text);
  state = setField(state, 'category', patch.category, CATEGORIES);
  state = entriesOf(patch.rename).reduce((next, [from, spec]) => renameOne(next, from, spec), state);
  state = listOf(patch.remove).reduce((next, name) => removeOne(next, name, file), state);
  state = listOf(patch.add).reduce((next, entry) => addOne(next, entry, file), state);
  state = entriesOf(patch.aliases).reduce((next, [name, extra]) => aliasOne(next, name, extra), state);
  state = entriesOf(patch.removeAliases).reduce((next, [name, unwanted]) => unaliasOne(next, name, unwanted, file), state);
  state = entriesOf(patch.tiers).reduce((next, [name, tier]) => tierOne(next, name, tier), state);
  return state;
}

const tagged = (entries, level, file, questionId) => entries
  .filter(entry => entry.level === level)
  .map(({ level: _level, ...entry }) => ({ ...entry, source: file, questionId }));

/**
 * applyOverlay(questions, overlay, fileName) -> { questions, dropped, problems, warnings }.
 * problems make the build fail; warnings and dropped entries only reach the report.
 */
export function applyOverlay(questions, overlay, file) {
  if (!isPlainObject(overlay)) {
    return { questions, dropped: [], warnings: [], problems: [{ source: file, questionId: null, message: 'overlay is not a JSON object' }] };
  }
  const ids = new Set(questions.map(question => question.id));
  const patches = Object.entries(overlay).filter(([id]) => !isComment(id));
  const unknown = patches
    .filter(([id, patch]) => !ids.has(id) || !isPlainObject(patch))
    .map(([id]) => ({ source: file, questionId: id, message: ids.has(id) ? `patch for ${id} is not an object` : `no question with id ${id}` }));
  const results = new Map(patches
    .filter(([id, patch]) => ids.has(id) && isPlainObject(patch))
    .map(([id, patch]) => [id, applyPatch(questions.find(question => question.id === id), patch, file)]));

  const logs = [...results].flatMap(([id, state]) => state.log.map(entry => ({ id, entry })));
  const collect = level => logs.flatMap(({ id, entry }) => tagged([entry], level, file, id));
  return {
    questions: questions.map(question => (results.has(question.id) ? results.get(question.id).question : question)),
    dropped: collect('dropped'),
    warnings: collect('warning'),
    problems: [...unknown, ...collect('problem')],
  };
}
