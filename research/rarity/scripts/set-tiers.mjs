#!/usr/bin/env node
// Sets every tier in the staged bank from the three raters' scores and the owner's workbook.
// One method, one pass. The rules are in method.mjs; what they mean is in research/rarity/report.md.
// Writes
//   src/bank/overlays/95-rarity.json   the only source of tiers
//   src/bank/exclude.json              the "questions" list (disabled questions); "packs" is kept as it is
//   research/rarity/report.json        every score behind every tier
//   research/rarity/report.md          the same for a reader, with the hand corrections of 97-hand-tiers.json listed
// The same inputs always give the same bytes.
//
// Usage: node research/rarity/scripts/set-tiers.mjs [--dry-run]
// Then:  npm run bank:build && node research/rarity/scripts/self-check.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import * as method from './method.mjs';
import {
  OVERLAY_FILE, EXCLUDE_FILE, REPORT_JSON, REPORT_MD,
  stagedBankWithoutRarity, readBatches, readRatings, coupleDuplicates, displayRenames, handCorrections,
} from './inputs.mjs';
import { renderMarkdown } from './report-md.mjs';

const { RATERS, KRILLION, TIER_ORDER } = method;
const WORKBOOK_GAP_STEPS = 2;
const compareText = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
const round = value => Math.round(value * 100) / 100;
const countTiers = rows => Object.fromEntries(TIER_ORDER.map(tier => [tier, rows.filter(row => row.tier === tier).length]));
const sameNames = (left, right) => left.length === right.length && [...left].sort().join('\u0000') === [...right].sort().join('\u0000');

/** One row per answer of the staged bank, with its scores, workbook tier and gem nominations. */
function loadRows(staged, batches, ratings, renames) {
  return staged.flatMap(question => {
    const batch = batches.questions.get(question.id);
    const rated = ratings.byQuestion.get(question.id);
    if (!batch || !sameNames(question.answers.map(answer => answer.answer), batch.answers.map(answer => answer.answer))) {
      throw new Error(`${question.id}: the staged answers are not the ones the raters scored; make new batches and ratings before tiering`);
    }
    const missing = RATERS.filter(rater => !rated?.[rater]);
    if (missing.length) throw new Error(`${question.id}: no ratings from ${missing.join(', ')}`);
    const workbook = new Map(batch.answers.map(answer => [answer.answer, answer.workbookTier ?? null]));
    const shared = coupleDuplicates(question);
    return question.answers.map((answer, position) => {
      const display = renames.get(question.id)?.get(answer.answer) ?? answer.answer;
      return {
        questionId: question.id,
        type: question.type,
        position,
        answer: answer.answer,
        display,
        aliases: [...(answer.aliases ?? []), ...(display === answer.answer ? [] : [answer.answer])],
        scores: Object.fromEntries(RATERS.map(rater => [rater, rated[rater].scores[answer.answer] ?? null])),
        workbookTier: workbook.get(answer.answer),
        nominations: RATERS.reduce((count, rater) => count + (rated[rater].gems.includes(answer.answer) ? 1 : 0), 0),
        shared: shared.has(answer.answer),
      };
    });
  });
}

function distribution(questions) {
  const categories = [...new Set(questions.map(question => question.category))].sort(compareText);
  const of = list => ({ questions: list.length, answers: list.reduce((sum, question) => sum + question.rows.length, 0), ...countTiers(list.flatMap(question => question.rows)) });
  return { overall: of(questions), perCategory: Object.fromEntries(categories.map(category => [category, of(questions.filter(question => question.category === category))])) };
}

const scoreFields = row => ({
  scores: row.scores,
  workbookTier: row.workbookTier,
  q: round(row.q),
  g: round(row.g),
  appearances: row.appearances,
  final: round(row.final),
  nominations: row.nominations,
});

function buildReport(results, staged) {
  const served = results.filter(question => !question.disabled);
  const step = tier => TIER_ORDER.indexOf(tier);
  const head = question => ({ questionId: question.id, category: question.category, question: question.text });
  const groups = new Map();
  for (const row of results.flatMap(question => question.rows)) groups.set(row.entity, [...(groups.get(row.entity) ?? []), row]);
  const multiName = [...groups].map(([entity, rows]) => ({ entity, names: [...new Set(rows.map(row => row.display))].sort(compareText), questions: new Set(rows.map(row => row.questionId)).size }))
    .filter(group => group.names.length > 1).sort((a, b) => compareText(a.entity, b.entity));
  return {
    method: {
      scale: '1 (almost nobody would type it for this prompt) to 5 (what most students would type), one score per rater per answer',
      raters: RATERS,
      workbookScore: method.WORKBOOK_SCORE,
      q: 'mean of the three raters\' scores and, when the answer has a workbook tier, that tier\'s score as a fourth rater',
      g: 'mean of q over every question the same entity appears in (same answer type; same name, or the name of one is an alias of the other)',
      final: `${method.OWN_WEIGHT} * q + ${method.ENTITY_WEIGHT} * g when the entity appears in ${method.SMOOTHING_MIN_QUESTIONS} or more questions, else q`,
      cutOffs: [...method.CUT_OFFS.map(([floor, tier]) => ({ finalAtLeast: floor, tier })), { finalAtLeast: null, tier: 'deepcut' }],
      shape: `at least ${method.MIN_PLANKTON} plankton and ${method.MIN_COMMON} plankton-or-schooler per question; at most ${method.PLANKTON_FLOOR} plankton or ${method.PLANKTON_SHARE * 100}% of the answers (rounded down), whichever is larger`,
      krillion: `candidates: lowest ${method.CANDIDATE_SHARE * 100}% of the question by final (rounded up, at least ${method.MIN_CANDIDATES}, ties with the last one included), q <= ${method.KRILLION_MAX_Q}, g <= ${method.KRILLION_MAX_G}, ${method.KRILLION_MIN_LENGTH}+ characters, not a donor named twice, entity not already the krillion of ${method.KRILLION_MAX_PER_ENTITY} questions; pick: most gem nominations, then lowest final, then not a krillion elsewhere, then alphabetical; questions in id order`,
      disabled: `best final below ${method.SERVABLE_BEST_FINAL}, or ${method.CLOSED_SET_SIZE} or fewer answers that all have q >= ${method.CLOSED_SET_MIN_Q}`,
    },
    totals: {
      stagedQuestions: staged.length,
      questionsServed: served.length,
      questionsDisabled: results.length - served.length,
      answersServed: served.reduce((sum, question) => sum + question.rows.length, 0),
      answersWithWorkbookTier: results.flatMap(question => question.rows).filter(row => row.workbookTier).length,
      entities: groups.size,
      entitiesSmoothed: [...groups.values()].filter(rows => rows[0].appearances >= method.SMOOTHING_MIN_QUESTIONS).length,
      servedQuestionsWithKrillion: served.filter(question => question.krillion).length,
      servedQuestionsWithoutKrillion: served.filter(question => !question.krillion).length,
      shapeRepairs: served.reduce((sum, question) => sum + question.repairs.length, 0),
    },
    distribution: distribution(served),
    disabled: results.filter(question => question.disabled).map(question => ({ ...head(question), answers: question.rows.length, rule: question.disabled.rule, reason: question.disabled.reason, best: question.rows.slice(0, 3).map(row => ({ answer: row.display, ...scoreFields(row) })) })),
    servedWithoutKrillion: served.filter(question => !question.krillion).map(question => ({ ...head(question), answers: question.rows.length, lowest: question.rows.slice(-3).reverse().map(row => ({ answer: row.display, ...scoreFields(row) })) })),
    krillions: served.filter(question => question.krillion).map(question => {
      const row = question.rows.find(entry => entry.tier === KRILLION);
      return { ...head(question), answer: row.display, how: question.krillion.how, candidates: question.krillion.candidates, entity: row.entity, ...scoreFields(row) };
    }),
    workbookDifferences: served.flatMap(question => question.rows
      .filter(row => row.workbookTier && Math.abs(step(row.tier) - step(row.workbookTier)) >= WORKBOOK_GAP_STEPS)
      .map(row => ({ ...head(question), answer: row.display, tier: row.tier, steps: step(row.tier) - step(row.workbookTier), ...scoreFields(row) }))),
    shapeRepairs: served.flatMap(question => question.repairs.map(repair => ({ ...head(question), ...repair, final: round(repair.final) }))),
    entitiesWithSeveralNames: multiName,
    questions: results.map(question => ({
      id: question.id,
      category: question.category,
      text: question.text,
      type: question.type,
      served: !question.disabled,
      disabledReason: question.disabled?.reason ?? null,
      answers: question.rows.map(row => ({ answer: row.display, ...(row.display === row.answer ? {} : { ratedAs: row.answer }), tier: row.tier, cutOffTier: row.cutOffTier, entity: row.entity, ...scoreFields(row) })),
    })),
  };
}

function buildOverlay(results) {
  const tiers = question => Object.fromEntries([...question.rows].sort((a, b) => a.position - b.position).map(row => [row.answer, row.tier]));
  return {
    _note: 'Written by research/rarity/scripts/set-tiers.mjs from the three raters\' scores and the owner\'s workbook tiers. Do not edit by hand: change the ratings or the rules in method.mjs and run the script again. This is the only overlay that sets tiers. Every answer of every question is listed, keyed by the name it has before 96-renames.json. Method and results: research/rarity/report.md.',
    ...Object.fromEntries(results.map(question => [question.id, { tiers: tiers(question) }])),
  };
}

function buildExclude(results) {
  const current = JSON.parse(readFileSync(EXCLUDE_FILE, 'utf8'));
  return {
    _comment: 'Left out of the build. "packs": pack files that are not read at all; pt-rosters.json holds current students\' names and stays out until the owner decides to serve the roster questions. "questions": single questions that stay in their files but are not served, each with the reason; this list is written by research/rarity/scripts/set-tiers.mjs. See README.md.',
    packs: Array.isArray(current) ? current : current.packs ?? [],
    questions: results.filter(question => question.disabled).map(question => ({ id: question.id, reason: question.disabled.reason })).sort((a, b) => compareText(a.id, b.id)),
  };
}

function main() {
  const staged = stagedBankWithoutRarity();
  const batches = readBatches();
  const ratings = readRatings(batches);
  if (ratings.gaps.length) throw new Error(`the ratings have ${ratings.gaps.length} gap(s); first: ${JSON.stringify(ratings.gaps[0])}`);

  const scored = method.scoreRows(loadRows(staged, batches, ratings, displayRenames()));
  const rowsOf = new Map();
  for (const row of scored) rowsOf.set(row.questionId, [...(rowsOf.get(row.questionId) ?? []), row]);
  const results = method.tierQuestions(staged.map(question => ({ id: question.id, category: question.category, text: question.text, type: question.type, rows: rowsOf.get(question.id) })));

  const report = buildReport(results, staged);
  console.log(JSON.stringify({ totals: report.totals, distribution: report.distribution.overall, disabled: report.disabled.map(entry => entry.questionId), workbookDifferences: report.workbookDifferences.length }, null, 1));
  if (process.argv.includes('--dry-run')) return;
  writeFileSync(OVERLAY_FILE, `${JSON.stringify(buildOverlay(results), null, 1)}\n`);
  writeFileSync(EXCLUDE_FILE, `${JSON.stringify(buildExclude(results), null, 1)}\n`);
  writeFileSync(REPORT_JSON, `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(REPORT_MD, renderMarkdown(report, handCorrections()));
}

main();
