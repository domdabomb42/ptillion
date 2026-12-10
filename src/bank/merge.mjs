// The bank build as a pure function: base bank + packs + overlays in,
// served questions and a report out. No file access here; see io.mjs.

import { CATEGORIES, TYPES, BASE_ORIGIN, isPackOrigin } from './constants.mjs';
import { normalizeKey, compareText, cleanString } from './text.mjs';
import { applyOverlay } from './overlay.mjs';
import { packQuestions } from './packs.mjs';
import { sanitizeQuestion } from './sanitize.mjs';
import { questionIssues } from './validate.mjs';

export { applyOverlay } from './overlay.mjs';

const byName = (left, right) => compareText(left.name, right.name);
const aliasCount = answers => answers.reduce((sum, answer) => sum + (Array.isArray(answer.aliases) ? answer.aliases.length : 0), 0);

/** A question of the frozen base bank, tagged so later steps know it is curated content. */
function fromBase(question) {
  const answers = (Array.isArray(question.answers) ? question.answers : []).map(answer => ({
    answer: cleanString(answer.answer),
    tier: answer.tier,
    aliases: Array.isArray(answer.aliases) ? answer.aliases : [],
    origin: BASE_ORIGIN,
  }));
  const type = TYPES.includes(question.type) ? { type: question.type } : {};
  return { id: question.id, category: question.category, text: question.text, ...type, answers, origin: BASE_ORIGIN };
}

/** The shape that is served: no origins, no sources, aliases only when there are some. */
function toServed({ id, category, text, type, answers }) {
  return {
    id,
    category,
    text,
    type,
    answers: answers.map(({ answer, tier, aliases }) => (aliases?.length ? { answer, tier, aliases: [...aliases] } : { answer, tier })),
  };
}

/** Pack questions sorted by id; a pack question whose id the bank already has replaces that copy in place. */
function combine(baseQuestions, packResults) {
  const incoming = new Map();
  const dropped = [];
  for (const question of packResults.flatMap(result => result.questions).sort((left, right) => compareText(left.id, right.id))) {
    if (incoming.has(question.id)) dropped.push({ kind: 'question', source: question.origin.replace(/^pack:/, ''), questionId: question.id, reason: 'another pack already produced this id' });
    else incoming.set(question.id, question);
  }
  const baseIds = new Set(baseQuestions.map(question => question.id));
  const replaced = baseQuestions.map(question => incoming.get(question.id) ?? question);
  const appended = [...incoming.values()].filter(question => !baseIds.has(question.id));
  return { questions: [...replaced, ...appended], dropped };
}

function applyOverlays(questions, overlays) {
  return overlays.reduce((state, overlay) => {
    if (overlay.error) {
      const failed = { source: overlay.name, questionId: null, message: `unreadable JSON: ${overlay.error}` };
      return { ...state, problems: [...state.problems, failed] };
    }
    const result = applyOverlay(state.questions, overlay.data, overlay.name);
    return {
      questions: result.questions,
      dropped: [...state.dropped, ...result.dropped],
      problems: [...state.problems, ...result.problems],
      warnings: [...state.warnings, ...result.warnings],
    };
  }, { questions, dropped: [], problems: [], warnings: [] });
}

/** Pack questions that still break a rule, or repeat an earlier prompt, are left out of the bank. */
function quarantine(questions) {
  const prompts = new Map();
  const kept = [];
  const dropped = [];
  for (const question of questions) {
    const promptKey = normalizeKey(question.text);
    const reasons = isPackOrigin(question.origin)
      ? [
        ...(prompts.has(promptKey) ? [`same prompt as ${prompts.get(promptKey)}`] : []),
        ...questionIssues(question).map(found => `${found.code}: ${found.message}`),
      ]
      : [];
    if (reasons.length) {
      dropped.push({ kind: 'question', source: question.origin.replace(/^pack:/, ''), questionId: question.id, reason: reasons.join('; ') });
      continue;
    }
    if (!prompts.has(promptKey)) prompts.set(promptKey, question.id);
    kept.push(question);
  }
  return { questions: kept, dropped };
}

/**
 * Takes the questions listed under "questions" in exclude.json out of the bank.
 * It runs after the overlays, so an overlay may still patch a disabled question,
 * and before the duplicate-prompt screen, so a disabled question never shadows a served one.
 * An id that matches no question is a build problem: it is probably a typo.
 */
function disable(questions, excludedQuestions) {
  const reasons = new Map(excludedQuestions.map(entry => [entry.id, entry.reason]));
  const present = new Set(questions.map(question => question.id));
  return {
    questions: questions.filter(question => !reasons.has(question.id)),
    disabled: questions.filter(question => reasons.has(question.id)).map(question => ({
      id: question.id, category: question.category, text: question.text, answers: question.answers.length, reason: reasons.get(question.id),
    })),
    problems: excludedQuestions.filter(entry => !present.has(entry.id))
      .map(entry => ({ source: 'exclude.json', questionId: entry.id, message: 'listed under "questions" in src/bank/exclude.json but no such question exists' })),
  };
}

function tally(questions, keyOf, keys) {
  const counts = new Map(keys.map(key => [key, { questions: 0, answers: 0 }]));
  for (const question of questions) {
    const current = counts.get(keyOf(question)) ?? { questions: 0, answers: 0 };
    counts.set(keyOf(question), { questions: current.questions + 1, answers: current.answers + question.answers.length });
  }
  return Object.fromEntries([...counts].filter(([, count]) => count.questions > 0 || keys === CATEGORIES));
}

function packSummaries(packs, packResults, finalIds) {
  return packs.map((pack, index) => {
    const ids = packResults[index].questions.map(question => question.id);
    return { file: pack.name, questionsRead: ids.length, questionsServed: ids.filter(id => finalIds.has(id)).length };
  });
}

function buildReport({ base, baseQuestions, final, overlays, packs, excludedPacks, disabledQuestions, packResults, dropped, problems, warnings }) {
  const baseIds = new Set(baseQuestions.map(question => question.id));
  const addedQuestions = final.filter(question => !baseIds.has(question.id));
  const keptQuestions = final.filter(question => baseIds.has(question.id));
  const overlayAnswers = keptQuestions.flatMap(question => question.answers).filter(answer => answer.origin !== BASE_ORIGIN).length;
  const answers = final.flatMap(question => question.answers);
  const baseAnswers = base.flatMap(question => (Array.isArray(question.answers) ? question.answers : []));
  const types = [...new Set(final.map(question => String(question.type)))].sort(compareText);
  return {
    totals: { questions: final.length, answers: answers.length, aliases: aliasCount(answers) },
    base: { questions: base.length, answers: baseAnswers.length, aliases: aliasCount(baseAnswers) },
    added: {
      questions: addedQuestions.length,
      answers: addedQuestions.reduce((sum, question) => sum + question.answers.length, 0) + overlayAnswers,
      aliases: Math.max(0, aliasCount(answers) - aliasCount(baseAnswers)),
      questionIds: addedQuestions.map(question => question.id),
    },
    perCategory: tally(final, question => question.category, CATEGORIES),
    perType: tally(final, question => String(question.type), types),
    inputs: {
      overlays: overlays.map(overlay => overlay.name),
      packs: packSummaries(packs, packResults, new Set(final.map(question => question.id))),
      excludedPacks,
      excludedQuestions: disabledQuestions.map(question => question.id),
    },
    disabledQuestions,
    dropped,
    problems,
    warnings,
  };
}

/**
 * buildBank({ base, overlays, packs, excludedPacks, excludedQuestions }) -> { questions, report }.
 *   base           questions of the frozen base bank (src/bank/base)
 *   overlays       [{ name, data } | { name, error }], applied in name order
 *   packs          [{ name, data } | { name, error }]
 *   excludedPacks  pack file names from exclude.json; left out even if passed in `packs`
 *   excludedQuestions  [{ id, reason }] from exclude.json; built, patched, then left out and reported
 * The result depends only on the content of the inputs, never on their order.
 */
export function buildBank({ base, overlays = [], packs = [], excludedPacks = [], excludedQuestions = [] }) {
  const excluded = [...new Set(excludedPacks)].sort(compareText);
  const sortedOverlays = [...overlays].sort(byName);
  const sortedPacks = packs.filter(pack => !excluded.includes(pack.name)).sort(byName);
  const baseQuestions = base.map(fromBase);
  const packResults = sortedPacks.map(packQuestions);

  const combined = combine(baseQuestions, packResults);
  const patched = applyOverlays(combined.questions, sortedOverlays);
  const enabled = disable(patched.questions, [...excludedQuestions].sort((left, right) => compareText(left.id, right.id)));
  const sanitized = enabled.questions.map(sanitizeQuestion);
  const screened = quarantine(sanitized.map(result => result.question));

  const report = buildReport({
    base,
    baseQuestions,
    final: screened.questions,
    overlays: sortedOverlays,
    packs: sortedPacks,
    excludedPacks: excluded,
    disabledQuestions: enabled.disabled,
    packResults,
    dropped: [
      ...excluded.map(name => ({ kind: 'pack', source: name, reason: 'listed in src/bank/exclude.json' })),
      ...packResults.flatMap(result => result.dropped),
      ...combined.dropped,
      ...patched.dropped,
      ...enabled.disabled.map(question => ({ kind: 'question', source: 'exclude.json', questionId: question.id, reason: `disabled in src/bank/exclude.json: ${question.reason}` })),
      ...sanitized.flatMap(result => result.dropped),
      ...screened.dropped,
    ],
    problems: [...patched.problems, ...enabled.problems],
    warnings: [...packResults.flatMap(result => result.warnings), ...patched.warnings],
  });
  return { questions: screened.questions.map(toServed), report };
}
