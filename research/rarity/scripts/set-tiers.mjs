#!/usr/bin/env node
// Sets every tier in the staged bank from the three raters' scores, the owner's workbook and the
// division each faculty-directory person works in (src/bank/data/faculty-roles.json).
// One method, one pass. The rules are in method.mjs; what they mean is in research/rarity/report.md.
// Writes
//   src/bank/overlays/95-rarity.json   the only source of tiers
//   src/bank/exclude.json              the "questions" list: the questions the scores disable plus the
//                                      recorded decisions of src/bank/data/disabled-questions.json and
//                                      src/bank/data/review-retired.json; "packs" is kept as it is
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
  facultyRoles, editorialDisabled, normalizeKey,
} from './inputs.mjs';
import { renderMarkdown } from './report-md.mjs';

const { RATERS, KRILLION, TIER_ORDER } = method;
const WORKBOOK_GAP_STEPS = 2;
const compareText = (left, right) => (left < right ? -1 : left > right ? 1 : 0);
const round = value => Math.round(value * 100) / 100;
const countTiers = rows => Object.fromEntries(TIER_ORDER.map(tier => [tier, rows.filter(row => row.tier === tier).length]));
const PERSON_TYPE = 'person'; // the donor list is left alone: its 689 names are families, and a shared name there is not the employee
const TOP_MOVERS = 40;

/** The directory person an answer names: the display name, the rated name or an alias must be the full directory name. */
function directoryPerson(roles, names) {
  for (const name of names) {
    const role = roles.get(normalizeKey(name));
    if (role) return role;
  }
  return null;
}

/**
 * One row per answer of the staged bank, with its scores, workbook tier, gem nominations and,
 * for a person of the faculty directory, the division group. Every staged answer must have been
 * rated; a rated answer that an overlay has since removed is simply not there any more.
 */
function loadRows(staged, batches, ratings, renames, roles) {
  return staged.flatMap(question => {
    const batch = batches.questions.get(question.id);
    const rated = ratings.byQuestion.get(question.id);
    const ratedNames = new Set(batch?.answers.map(answer => answer.answer));
    const unrated = question.answers.filter(answer => !ratedNames.has(answer.answer)).map(answer => answer.answer);
    if (!batch || unrated.length) {
      throw new Error(`${question.id}: ${batch ? `the raters never scored ${JSON.stringify(unrated)}` : 'the question was never rated'}; make new batches and ratings before tiering`);
    }
    const exempt = method.exemptGroups(question.text);
    const missing = RATERS.filter(rater => !rated?.[rater]);
    if (missing.length) throw new Error(`${question.id}: no ratings from ${missing.join(', ')}`);
    const workbook = new Map(batch.answers.map(answer => [answer.answer, answer.workbookTier ?? null]));
    const shared = coupleDuplicates(question);
    return question.answers.map((answer, position) => {
      const display = renames.get(question.id)?.get(answer.answer) ?? answer.answer;
      const role = question.type === PERSON_TYPE ? directoryPerson(roles, [display, answer.answer, ...(answer.aliases ?? [])]) : null;
      return {
        questionId: question.id,
        category: question.category,
        type: question.type,
        position,
        answer: answer.answer,
        display,
        aliases: [...(answer.aliases ?? []), ...(display === answer.answer ? [] : [answer.answer])],
        scores: Object.fromEntries(RATERS.map(rater => [rater, rated[rater].scores[answer.answer] ?? null])),
        workbookTier: workbook.get(answer.answer),
        nominations: RATERS.reduce((count, rater) => count + (rated[rater].gems.includes(answer.answer) ? 1 : 0), 0),
        shared: shared.has(answer.answer),
        person: role?.name ?? null,
        division: role?.division ?? null,
        divisionGroup: role?.rarityGroup ?? null,
        divisionExempt: Boolean(role) && exempt.includes(role.rarityGroup),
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
  ...(row.divisionGroup ? { person: row.person, divisionGroup: row.divisionGroup, divisionExempt: row.divisionExempt, raw: round(row.raw), adjustment: row.adjustment } : {}),
  q: round(row.q),
  g: round(row.g),
  appearances: row.appearances,
  final: round(row.final),
  nominations: row.nominations,
});

/**
 * What step 2 changed: the same method run with and without it, compared on the questions the
 * full method serves. -> { perGroup: { group: { people, answers, before, after } }, movers: [...] }
 */
function divisionEffect(results, baseline, roles) {
  const before = new Map(baseline.flatMap(question => question.rows.map(row => [`${question.id}\u0000${row.answer}`, row.tier])));
  const rows = results.filter(question => !question.disabled).flatMap(question => question.rows)
    .filter(row => row.divisionGroup)
    .map(row => ({ ...row, tierBefore: before.get(`${row.questionId}\u0000${row.answer}`) }));
  const tally = (list, key) => Object.fromEntries(TIER_ORDER.map(tier => [tier, list.filter(row => row[key] === tier).length]));
  const groups = [...Object.keys(method.DIVISION_ADJUSTMENT)];
  const perGroup = Object.fromEntries(groups.map(group => {
    const list = rows.filter(row => row.divisionGroup === group);
    return [group, { adjustment: method.DIVISION_ADJUSTMENT[group], people: new Set(list.map(row => row.person)).size, answers: list.length, before: tally(list, 'tierBefore'), after: tally(list, 'tier') }];
  }));
  const step = tier => TIER_ORDER.indexOf(tier);
  const byPerson = new Map();
  for (const row of rows) byPerson.set(row.person, [...(byPerson.get(row.person) ?? []), row]);
  const movers = [...byPerson].map(([person, list]) => {
    const steps = list.map(row => step(row.tier) - step(row.tierBefore));
    const role = roles.get(normalizeKey(person));
    return {
      person,
      title: role.title,
      divisionGroup: role.rarityGroup,
      adjustment: method.DIVISION_ADJUSTMENT[role.rarityGroup],
      questions: list.length,
      moreCommon: steps.filter(value => value < 0).length,
      rarer: steps.filter(value => value > 0).length,
      netSteps: steps.reduce((sum, value) => sum + value, 0),
      totalSteps: steps.reduce((sum, value) => sum + Math.abs(value), 0),
      before: tally(list, 'tierBefore'),
      after: tally(list, 'tier'),
    };
  }).sort((a, b) => b.totalSteps - a.totalSteps || b.questions - a.questions || compareText(a.person, b.person)).slice(0, TOP_MOVERS);
  return { peopleMatched: byPerson.size, answersMatched: rows.length, answersWhoseTierChanged: rows.filter(row => row.tier !== row.tierBefore).length, perGroup, movers };
}

function buildReport(results, staged, baseline, roles) {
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
      raw: 'mean of the three raters\' scores and, when the answer has a workbook tier, that tier\'s score as a fourth rater',
      divisionAdjustment: method.DIVISION_ADJUSTMENT,
      q: `raw plus the division adjustment of the person's group in src/bank/data/faculty-roles.json (answers of type person only; 0 in a question whose prompt is about that person's own division), kept between ${method.SCORE_FLOOR} and ${method.SCORE_CEILING}`,
      g: 'mean of q over every question the same entity appears in (same answer type; same name, or the name of one is an alias of the other; a generic answer only by the same name in the same category, a school through an alias only within one category)',
      final: `${method.OWN_WEIGHT} * q + ${method.ENTITY_WEIGHT} * g when the entity appears in ${method.SMOOTHING_MIN_QUESTIONS} or more questions, else q`,
      cutOffs: [...method.CUT_OFFS.map(([floor, tier]) => ({ finalAtLeast: floor, tier })), { finalAtLeast: null, tier: 'deepcut' }],
      shape: `at least ${method.MIN_PLANKTON} plankton and ${method.MIN_COMMON} plankton-or-schooler per question, the second only when its final is ${method.PROMOTE_MIN_FINAL} or more; at most ${method.PLANKTON_FLOOR} plankton or ${method.PLANKTON_SHARE * 100}% of the answers (rounded down), whichever is larger`,
      krillion: `candidates: lowest ${method.CANDIDATE_SHARE * 100}% of the question by final (rounded up, at least ${method.MIN_CANDIDATES}, ties with the last one included), q <= ${method.KRILLION_MAX_Q}, g <= ${method.KRILLION_MAX_G}, ${method.KRILLION_MIN_LENGTH}+ characters, not a donor named twice, entity not already the krillion of ${method.KRILLION_MAX_PER_ENTITY} questions; pick: most gem nominations, then lowest final, then not a krillion elsewhere, then alphabetical; Upper School leadership and coaches only when nobody outside the Upper School groups qualifies, an Upper School teacher only when no other candidate qualifies and then the lowest final; questions in id order`,
      disabled: `a decision recorded in src/bank/data/disabled-questions.json, or best final below ${method.SERVABLE_BEST_FINAL}, or ${method.CLOSED_SET_SIZE} or fewer answers that all have q >= ${method.CLOSED_SET_MIN_Q}`,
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
    divisionEffect: divisionEffect(results, baseline, roles),
    disabled: results.filter(question => question.disabled).map(question => ({ ...head(question), answers: question.rows.length, rule: question.disabled.rule, reason: question.disabled.reason, best: question.rows.slice(0, 3).map(row => ({ answer: row.display, ...scoreFields(row) })) })),
    servedWithoutKrillion: served.filter(question => !question.krillion).map(question => ({ ...head(question), answers: question.rows.length, lowest: question.rows.slice(-3).reverse().map(row => ({ answer: row.display, ...scoreFields(row) })) })),
    krillions: served.filter(question => question.krillion).map(question => {
      const row = question.rows.find(entry => entry.tier === KRILLION);
      return { ...head(question), answer: row.display, how: question.krillion.how, candidates: question.krillion.candidates, passedOver: question.krillion.passedOver, entity: row.entity, ...scoreFields(row) };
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
    _note: 'Written by research/rarity/scripts/set-tiers.mjs from the three raters\' scores, the owner\'s workbook tiers and the divisions in src/bank/data/faculty-roles.json. Do not edit by hand: change the ratings or the rules in method.mjs and run the script again. This is the only overlay that sets tiers. Every answer of every question is listed, keyed by the name it has before 96-renames.json. Method and results: research/rarity/report.md.',
    ...Object.fromEntries(results.map(question => [question.id, { tiers: tiers(question) }])),
  };
}

function buildExclude(results) {
  const current = JSON.parse(readFileSync(EXCLUDE_FILE, 'utf8'));
  return {
    _comment: 'Left out of the build. "packs": pack files that are not read at all; pt-rosters.json holds current students\' names and stays out until the owner decides to serve the roster questions. "questions": single questions that stay in their files but are not served, each with the reason; this list is written by research/rarity/scripts/set-tiers.mjs from the scores and from the recorded decisions in src/bank/data/disabled-questions.json and src/bank/data/review-retired.json, so add a decision there and not here. See README.md.',
    packs: Array.isArray(current) ? current : current.packs ?? [],
    questions: results.filter(question => question.disabled).map(question => ({ id: question.id, reason: question.disabled.reason })).sort((a, b) => compareText(a.id, b.id)),
  };
}

function main() {
  const staged = stagedBankWithoutRarity();
  const batches = readBatches();
  const ratings = readRatings(batches);
  if (ratings.gaps.length) throw new Error(`the ratings have ${ratings.gaps.length} gap(s); first: ${JSON.stringify(ratings.gaps[0])}`);

  const roles = facultyRoles();
  const editorial = editorialDisabled();
  const unknown = [...editorial.keys()].filter(id => !staged.some(question => question.id === id));
  if (unknown.length) throw new Error(`src/bank/data/disabled-questions.json or review-retired.json names ${unknown.length} question(s) the staged bank does not have; first: ${unknown[0]}`);
  const loaded = loadRows(staged, batches, ratings, displayRenames(), roles);
  const run = division => {
    const rowsOf = new Map();
    for (const row of method.scoreRows(loaded, { division })) rowsOf.set(row.questionId, [...(rowsOf.get(row.questionId) ?? []), row]);
    return method.tierQuestions(staged.map(question => ({ id: question.id, category: question.category, text: question.text, type: question.type, rows: rowsOf.get(question.id), editorial: editorial.get(question.id) ?? null })), { division });
  };
  const results = run(true);
  const baseline = run(false); // the same method without step 2, only to report what the step changed

  const report = buildReport(results, staged, baseline, roles);
  const byRule = {};
  for (const entry of report.disabled) byRule[entry.rule] = (byRule[entry.rule] ?? 0) + 1;
  console.log(JSON.stringify({ totals: report.totals, distribution: report.distribution.overall, disabledByRule: byRule, disabledByScore: report.disabled.filter(entry => !editorial.has(entry.questionId)).map(entry => entry.questionId), workbookDifferences: report.workbookDifferences.length, divisionStep: { peopleMatched: report.divisionEffect.peopleMatched, answersMatched: report.divisionEffect.answersMatched, answersWhoseTierChanged: report.divisionEffect.answersWhoseTierChanged } }, null, 1));
  if (process.argv.includes('--dry-run')) return;
  writeFileSync(OVERLAY_FILE, `${JSON.stringify(buildOverlay(results), null, 1)}\n`);
  writeFileSync(EXCLUDE_FILE, `${JSON.stringify(buildExclude(results), null, 1)}\n`);
  writeFileSync(REPORT_JSON, `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(REPORT_MD, renderMarkdown(report, handCorrections()));
}

main();
