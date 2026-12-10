// Turns one pack file into bank questions. Pure. Anything that cannot be used
// is returned in `dropped` with the reason, never silently skipped.

import { TYPES, FALLBACK_TYPE, packOrigin } from './constants.mjs';
import { slug, cleanString, isPlainObject, compareText } from './text.mjs';

const JSON_SUFFIX = /\.json$/i;

/** Ids of the sources an answer may cite: they need an id and a url. */
function sourceIds(pack) {
  const sources = Array.isArray(pack.sources) ? pack.sources : [];
  return new Set(sources
    .filter(source => isPlainObject(source) && cleanString(source.id) && cleanString(source.url))
    .map(source => source.id));
}

function intakeAnswer(raw, known) {
  const name = cleanString(isPlainObject(raw) ? raw.answer : '');
  if (!name) return { reason: 'answer has no text' };
  const cited = Array.isArray(raw.sourceIds) ? raw.sourceIds.filter(id => known.has(id)) : [];
  if (!cited.length) return { name, reason: 'no sourceId that resolves to a source listed in the pack' };
  const aliases = Array.isArray(raw.aliases) ? raw.aliases.filter(alias => typeof alias === 'string') : [];
  return { answer: { answer: name, tier: raw.tier, aliases } };
}

function intakeQuestion(raw, context) {
  const { packKey, file, known } = context;
  const key = slug(isPlainObject(raw) ? raw.key : '');
  if (!key) return { dropped: [{ kind: 'question', source: file, questionId: null, reason: 'question has no usable key' }], warnings: [] };
  const id = `pt-${packKey}-${key}`;
  if (!Array.isArray(raw.answers)) return { dropped: [{ kind: 'question', source: file, questionId: id, reason: 'answers is not a list' }], warnings: [] };

  const results = raw.answers.map(answer => intakeAnswer(answer, known));
  const origin = packOrigin(file);
  const typed = TYPES.includes(raw.type);
  const question = {
    id,
    category: cleanString(raw.category),
    text: cleanString(raw.text),
    type: typed ? raw.type : FALLBACK_TYPE,
    answers: results.filter(result => result.answer).map(result => ({ ...result.answer, origin })),
    origin,
  };
  return {
    question,
    dropped: results
      .filter(result => !result.answer)
      .map(result => ({ kind: 'answer', source: file, questionId: id, answer: result.name ?? null, reason: result.reason })),
    warnings: typed ? [] : [{ source: file, questionId: id, message: `type ${JSON.stringify(raw.type)} is not known; served as "${FALLBACK_TYPE}"` }],
  };
}

/**
 * packQuestions({ name, data } | { name, error }) -> { questions, dropped, warnings }.
 * Questions come back sorted by id, each tagged with origin "pack:<file>".
 */
export function packQuestions({ name, data, error }) {
  const skip = reason => ({ questions: [], warnings: [], dropped: [{ kind: 'pack', source: name, reason }] });
  if (error) return skip(`unreadable JSON: ${error}`);
  if (!isPlainObject(data) || !Array.isArray(data.questions)) return skip('pack has no questions list');
  const packKey = slug(data.pack) || slug(name.replace(JSON_SUFFIX, ''));
  if (!packKey) return skip('pack has no usable key');

  const context = { packKey, file: name, known: sourceIds(data) };
  const results = data.questions.map(raw => intakeQuestion(raw, context));
  const seen = new Set();
  const questions = [];
  const repeats = [];
  for (const { question } of results) {
    if (!question) continue;
    if (seen.has(question.id)) repeats.push({ kind: 'question', source: name, questionId: question.id, reason: 'key is used twice in this pack' });
    else questions.push(question);
    seen.add(question.id);
  }
  return {
    questions: [...questions].sort((left, right) => compareText(left.id, right.id)),
    dropped: [...results.flatMap(result => result.dropped), ...repeats],
    warnings: results.flatMap(result => result.warnings),
  };
}
