#!/usr/bin/env node
// Checks the built bank against research/rarity/report.json, recomputing every score from the raw
// rater scores and workbook tiers in the report instead of trusting the stored q, g and final.
// Answers listed in src/bank/overlays/97-hand-tiers.json must carry the hand tier instead of the
// report's; they are left out of the inversion count and still have to pass every shape and krillion check.
// Prints the numbers as JSON and exits 1 when a check that must hold does not.
//
// Usage: npm run bank:build && node research/rarity/scripts/self-check.mjs

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseBankSource } from '../../../src/bank/io.mjs';
import { normalizeKey } from '../../../src/bank/text.mjs';
import { GENERATED_BANK, REPORT_JSON, EXCLUDE_FILE, ROOT, HAND_OVERLAY_NAME, handCorrections } from './inputs.mjs';

const TIERS = ['plankton', 'schooler', 'rare', 'deepcut', 'krillion'];
const WORKBOOK = { plankton: 5, schooler: 4, rare: 2.5, deepcut: 1.5, krillion: 1 };
const MIN_PER_CATEGORY = 12;
const EPSILON = 1e-9;
const ladder = tier => Math.min(TIERS.indexOf(tier), TIERS.indexOf('deepcut')); // the krillion counts as a deepcut
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

const bank = parseBankSource(readFileSync(GENERATED_BANK, 'utf8'));
const report = readJson(REPORT_JSON);
const excluded = readJson(EXCLUDE_FILE);
const failures = [];
const fail = message => failures.push(message);

// Recompute q, g and final for every rated answer, disabled questions included.
const rows = report.questions.flatMap(question => question.answers.map(answer => ({
  ...answer,
  questionId: question.id,
  served: question.served,
  q: mean([...Object.values(answer.scores), ...(answer.workbookTier ? [WORKBOOK[answer.workbookTier]] : [])]),
})));
const byEntity = new Map();
for (const row of rows) byEntity.set(row.entity, [...(byEntity.get(row.entity) ?? []), row]);
for (const group of byEntity.values()) {
  const g = mean(group.map(row => row.q));
  const appearances = new Set(group.map(row => row.questionId)).size;
  for (const row of group) Object.assign(row, { g, appearances, final: appearances >= 3 ? 0.75 * row.q + 0.25 * g : row.q });
}
const rowOf = new Map(rows.map(row => [`${row.questionId}\u0000${row.answer}`, row]));

// The bank carries exactly the report's served questions and tiers.
const servedIds = report.questions.filter(question => question.served).map(question => question.id);
const disabledIds = report.questions.filter(question => !question.served).map(question => question.id);
if (JSON.stringify(bank.map(question => question.id).sort()) !== JSON.stringify([...servedIds].sort())) fail('the bank does not hold exactly the served questions of the report');
if (JSON.stringify(excluded.questions.map(entry => entry.id).sort()) !== JSON.stringify([...disabledIds].sort())) fail('exclude.json does not list exactly the disabled questions of the report');
if (!excluded.packs.includes('pt-rosters.json')) fail('pt-rosters.json is no longer excluded');

// Hand corrections: each must name an answer of a served question and a tier that differs from the report's.
const hand = handCorrections();
const handTier = new Map(hand.map(entry => [`${entry.questionId}\u0000${entry.answer}`, entry.tier]));
if (handTier.size !== hand.length) fail(`${HAND_OVERLAY_NAME} lists an answer twice`);
for (const entry of hand) {
  const row = rowOf.get(`${entry.questionId}\u0000${entry.answer}`);
  if (!row) fail(`${HAND_OVERLAY_NAME}: ${entry.questionId} has no answer "${entry.answer}" in the report`);
  else if (row.tier === entry.tier) fail(`${HAND_OVERLAY_NAME}: ${entry.questionId} "${entry.answer}" is already ${entry.tier} in the report`);
  if (!TIERS.includes(entry.tier)) fail(`${HAND_OVERLAY_NAME}: ${entry.questionId} "${entry.answer}" has the tier ${JSON.stringify(entry.tier)}`);
  if (!entry.reason) fail(`${HAND_OVERLAY_NAME}: ${entry.questionId} "${entry.answer}" has no reason`);
}

const questions = bank.map(question => ({
  ...question,
  rows: question.answers.map(answer => {
    const key = `${question.id}\u0000${answer.answer}`;
    const row = rowOf.get(key);
    const expected = handTier.get(key) ?? row?.tier;
    if (!row) fail(`${question.id}: "${answer.answer}" is not in the report`);
    else if (expected !== answer.tier) fail(`${question.id}: "${answer.answer}" is ${answer.tier} in the bank and ${expected} in ${handTier.has(key) ? HAND_OVERLAY_NAME : 'the report'}`);
    return { ...row, tier: answer.tier, name: answer.answer, hand: handTier.has(key) };
  }).filter(row => row.entity),
}));

let inversions = 0;
let handInversions = 0; // pairs that are out of order because one of the two was set by hand
let krillionNotLowest = 0;
const shape = [];
for (const question of questions) {
  for (const low of question.rows) for (const high of question.rows) {
    if (!(low.final < high.final - EPSILON && ladder(low.tier) < ladder(high.tier))) continue;
    if (low.hand || high.hand) handInversions++;
    else inversions++;
  }
  const count = tier => question.rows.filter(row => row.tier === tier).length;
  const cap = Math.max(8, Math.floor(question.rows.length * 0.15));
  if (count('plankton') < 1) shape.push(`${question.id}: no plankton`);
  if (count('plankton') + count('schooler') < 2) shape.push(`${question.id}: fewer than two common answers`);
  if (count('plankton') > cap) shape.push(`${question.id}: ${count('plankton')} plankton, cap ${cap}`);
  if (count('krillion') > 1) shape.push(`${question.id}: ${count('krillion')} krillions`);
  const krillion = question.rows.find(row => row.tier === 'krillion');
  if (krillion && question.rows.some(row => row.final < krillion.final - EPSILON)) krillionNotLowest++;
  if (krillion) {
    const ascending = question.rows.map(row => row.final).sort((a, b) => a - b);
    const limit = ascending[Math.min(ascending.length, Math.max(3, Math.ceil(ascending.length / 4))) - 1];
    if (krillion.final > limit + EPSILON) shape.push(`${question.id}: krillion "${krillion.name}" is outside the lowest quarter`);
    if (krillion.name.length < 4) shape.push(`${question.id}: krillion "${krillion.name}" is shorter than 4 characters`);
  }
}
const krillions = questions.flatMap(question => question.rows.filter(row => row.tier === 'krillion'));
const krillionsAboveTwo = krillions.filter(row => row.q > 2.0 + EPSILON);
const krillionsKnownElsewhere = krillions.filter(row => row.g > 2.5 + EPSILON);
const krillionEntities = new Map();
for (const row of krillions) krillionEntities.set(row.entity, [...(krillionEntities.get(row.entity) ?? []), row.questionId]);
const overTwo = [...krillionEntities].filter(([, ids]) => ids.length > 2);

// Entities in three or more served questions whose tiers run from plankton to deepcut or krillion.
const servedByEntity = new Map();
for (const row of questions.flatMap(question => question.rows)) servedByEntity.set(row.entity, [...(servedByEntity.get(row.entity) ?? []), row]);
const wide = [...servedByEntity].filter(([, group]) => new Set(group.map(row => row.questionId)).size >= 3
  && group.some(row => row.tier === 'plankton') && group.some(row => ladder(row.tier) === ladder('deepcut')))
  .map(([entity, group]) => {
    const ordered = [...group].sort((a, b) => b.q - a.q);
    const show = row => `${row.tier} in ${row.questionId} (raters ${Object.values(row.scores).join(',')}${row.workbookTier ? `, workbook ${row.workbookTier}` : ''}; own ${row.q.toFixed(2)}, final ${row.final.toFixed(2)})`;
    return { entity, name: ordered[0].name, questions: group.length, spread: ordered[0].q - ordered.at(-1).q, mostCommon: show(ordered[0]), rarest: show(ordered.at(-1)) };
  }).sort((a, b) => b.spread - a.spread || (a.entity < b.entity ? -1 : 1));

const rosterFile = join(ROOT, 'research/rosters.json');
const roster = existsSync(rosterFile) ? new Set(readJson(rosterFile).teams.flatMap(team => team.names).map(normalizeKey)) : new Set();
const perCategory = {};
for (const question of questions) perCategory[question.category] = (perCategory[question.category] ?? 0) + 1;
const distribution = Object.fromEntries(TIERS.map(tier => [tier, questions.flatMap(question => question.rows).filter(row => row.tier === tier).length]));
const thin = Object.entries(perCategory).filter(([, count]) => count < MIN_PER_CATEGORY);

if (inversions) fail(`${inversions} inversions`);
if (krillionsAboveTwo.length) fail(`${krillionsAboveTwo.length} krillions with an own score above 2.0`);
if (krillionsKnownElsewhere.length) fail(`${krillionsKnownElsewhere.length} krillions with an overall average above 2.5`);
if (overTwo.length) fail(`${overTwo.length} entities are the krillion of more than two questions`);
if (thin.length) fail(`categories below ${MIN_PER_CATEGORY} questions: ${JSON.stringify(thin)}`);
shape.forEach(fail);

console.log(JSON.stringify({
  inversions,
  handCorrections: hand.length,
  questionsWithHandCorrections: new Set(hand.map(entry => entry.questionId)).size,
  inversionsThatInvolveAHandCorrection: handInversions,
  krillionsWithOwnScoreAbove2: krillionsAboveTwo.length,
  krillionsWithOverallAverageAbove2_5: krillionsKnownElsewhere.length,
  entitiesKrillionInMoreThanTwoQuestions: overTwo.length,
  entitiesKrillionInTwoQuestions: [...krillionEntities].filter(([, ids]) => ids.length === 2).length,
  questionsWhereTheKrillionIsNotTheLowestFinal: krillionNotLowest,
  rosterNamesThatAreKrillions: krillions.filter(row => roster.has(normalizeKey(row.name))).length,
  wideSpanEntities: wide.length,
  tenWidest: wide.slice(0, 10).map(entry => ({ ...entry, spread: Math.round(entry.spread * 100) / 100 })),
  questionsServedPerCategory: perCategory,
  questionsServed: questions.length,
  questionsDisabled: disabledIds,
  questionsWithoutKrillion: questions.filter(question => !question.rows.some(row => row.tier === 'krillion')).map(question => question.id),
  answers: questions.reduce((sum, question) => sum + question.rows.length, 0),
  distribution,
  failures,
}, null, 1));
if (failures.length) process.exitCode = 1;
