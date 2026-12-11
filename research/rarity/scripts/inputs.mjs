// File access for the rarity pass: the staged bank as it is without the
// rarity overlay, the rating batches, the three raters' files, the display-name
// renames and the donor answers that name one person twice.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readInputs } from '../../../src/bank/io.mjs';
import { buildBank } from '../../../src/bank/merge.mjs';
import { normalizeKey } from '../../../src/bank/text.mjs';
import { RATERS } from './method.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const RARITY_DIR = join(ROOT, 'research/rarity');
export const OVERLAY_NAME = '95-rarity.json';
export const OVERLAY_FILE = join(ROOT, 'src/bank/overlays', OVERLAY_NAME);
// Display-name corrections, applied after the rarity overlay. Read here so both spellings count as one entity.
export const RENAMES_OVERLAY_NAME = '96-renames.json';
export const RENAMES_OVERLAY_FILE = join(ROOT, 'src/bank/overlays', RENAMES_OVERLAY_NAME);
// Hand corrections to single tiers, applied last. Tiers only; read here for the report and the self-check.
export const HAND_OVERLAY_NAME = '97-hand-tiers.json';
export const HAND_OVERLAY_FILE = join(ROOT, 'src/bank/overlays', HAND_OVERLAY_NAME);
export const EXCLUDE_FILE = join(ROOT, 'src/bank/exclude.json');
// Every person of the faculty directory with division and rarity group; written by src/bank/tools/faculty-roles.mjs.
export const ROLES_FILE = join(ROOT, 'src/bank/data/faculty-roles.json');
// Questions taken out by a recorded decision (not Park Tudor specific, Lower or Middle School only);
// written by research/pt-specific/decide.mjs. The tier script copies them into exclude.json.
export const EDITORIAL_FILE = join(ROOT, 'src/bank/data/disabled-questions.json');
// Questions retired by the final review; kept by hand, so a run of decide.mjs does not undo them.
export const REVIEW_RETIRED_FILE = join(ROOT, 'src/bank/data/review-retired.json');
export const GENERATED_BANK = join(ROOT, 'src/bank/generated/ParkTudorQuestions.next.mjs');
export const REPORT_JSON = join(RARITY_DIR, 'report.json');
export const REPORT_MD = join(RARITY_DIR, 'report.md');
const BATCH_NAME = /^batch-\d+\.json$/;

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

/**
 * The bank every other overlay and pack produces, before the rarity overlay and the renames that
 * follow it. Questions disabled in exclude.json are included: disabling is a result of this pass.
 */
export function stagedBankWithoutRarity() {
  const inputs = readInputs(ROOT);
  const derived = [OVERLAY_NAME, RENAMES_OVERLAY_NAME, HAND_OVERLAY_NAME];
  const built = buildBank({ ...inputs, overlays: inputs.overlays.filter(overlay => !derived.includes(overlay.name)), excludedQuestions: [] });
  return built.questions;
}

/** Map(normalized name -> role row) for the people of the faculty directory. A missing file means nobody is matched. */
export function facultyRoles() {
  if (!existsSync(ROLES_FILE)) return new Map();
  return new Map(readJson(ROLES_FILE).roles.map(role => [normalizeKey(role.name), role]));
}

/**
 * Map(questionId -> { rule, reason }) for the questions disabled by a recorded decision: the
 * judges' decisions in disabled-questions.json, then the final review's in review-retired.json.
 */
export function editorialDisabled() {
  const entries = [EDITORIAL_FILE, REVIEW_RETIRED_FILE].filter(existsSync).flatMap(file => readJson(file).questions.map(entry => {
    if (!entry.id || !entry.rule || !entry.reason) throw new Error(`${file}: every entry needs id, rule and reason (${JSON.stringify(entry).slice(0, 80)})`);
    return [entry.id, { rule: entry.rule, reason: entry.reason }];
  }));
  const ids = entries.map(([id]) => id);
  const twice = ids.find((id, index) => ids.indexOf(id) !== index);
  if (twice) throw new Error(`${twice} is retired twice, in disabled-questions.json and review-retired.json`);
  return new Map(entries);
}

/** Map(questionId -> Map(staged name -> display name)) from the renames overlay. */
export function displayRenames() {
  if (!existsSync(RENAMES_OVERLAY_FILE)) return new Map();
  const target = value => (typeof value === 'string' ? value : value?.to);
  return new Map(Object.entries(readJson(RENAMES_OVERLAY_FILE))
    .filter(([key, patch]) => !key.startsWith('_') && patch.rename)
    .map(([id, patch]) => [id, new Map(Object.entries(patch.rename).map(([from, to]) => [from, target(to)]))]));
}

/**
 * The hand corrections in file order: [{ questionId, answer, tier, reason }]. A patch may only
 * hold "tiers" and comment keys, so this overlay can never change anything but a tier.
 */
export function handCorrections() {
  if (!existsSync(HAND_OVERLAY_FILE)) return [];
  return Object.entries(readJson(HAND_OVERLAY_FILE))
    .filter(([key]) => !key.startsWith('_'))
    .flatMap(([questionId, patch]) => {
      const other = Object.keys(patch).filter(key => key !== 'tiers' && !key.startsWith('_'));
      if (other.length) throw new Error(`${HAND_OVERLAY_NAME}: ${questionId} sets ${other.join(', ')}; this overlay may only set tiers`);
      return Object.entries(patch.tiers ?? {}).map(([answer, tier]) => ({ questionId, answer, tier, reason: patch._reasons?.[answer] ?? '' }));
    });
}

/** -> { questions: Map(id -> { id, category, text, answers, files }), files: [name] } */
export function readBatches() {
  const files = readdirSync(join(RARITY_DIR, 'batches')).filter(name => BATCH_NAME.test(name)).sort();
  const questions = new Map();
  for (const file of files) {
    for (const question of readJson(join(RARITY_DIR, 'batches', file))) {
      const known = questions.get(question.id);
      questions.set(question.id, known
        ? { ...known, answers: [...known.answers, ...question.answers], files: [...known.files, file] }
        : { ...question, files: [file] });
    }
  }
  return { questions, files };
}

/**
 * Reads every rater's file for every batch.
 * -> { byQuestion: Map(id -> { rater: { scores, gems } }), gaps: [{ rater, file, problem }] }
 * A question split over two batches (the donor list) gets its scores merged and one gem per part.
 */
export function readRatings(batches) {
  const byQuestion = new Map();
  const gaps = [];
  const validScore = score => Number.isInteger(score) && score >= 1 && score <= 5;
  for (const rater of RATERS) {
    for (const file of batches.files) {
      const path = join(RARITY_DIR, 'ratings', rater, file);
      let data;
      try {
        data = existsSync(path) ? readJson(path) : null;
      } catch (error) {
        gaps.push({ rater, file, problem: `not valid JSON: ${error.message}` });
        continue;
      }
      if (data === null) {
        gaps.push({ rater, file, problem: 'file missing' });
        continue;
      }
      const expected = [...batches.questions.values()].filter(question => question.files.includes(file));
      for (const question of expected) {
        const entry = data[question.id];
        if (!entry || typeof entry.scores !== 'object' || entry.scores === null) {
          gaps.push({ rater, file, questionId: question.id, problem: 'question not rated' });
          continue;
        }
        const names = new Set(question.answers.map(answer => answer.answer));
        const scores = Object.fromEntries(Object.entries(entry.scores).filter(([name, score]) => names.has(name) && validScore(score)));
        const gem = typeof entry.gem === 'string' && names.has(entry.gem) ? entry.gem : null;
        if (entry.gem && !gem) gaps.push({ rater, file, questionId: question.id, problem: `gem "${entry.gem}" is not an answer of this question` });
        const slot = byQuestion.get(question.id) ?? {};
        const before = slot[rater] ?? { scores: {}, gems: [] };
        byQuestion.set(question.id, { ...slot, [rater]: { scores: { ...before.scores, ...scores }, gems: gem ? [...before.gems, gem] : before.gems } });
      }
    }
  }
  for (const [id, question] of batches.questions) {
    for (const rater of RATERS) {
      const scores = byQuestion.get(id)?.[rater]?.scores;
      if (!scores) continue;
      const missing = question.answers.filter(answer => !(answer.answer in scores)).map(answer => answer.answer);
      if (missing.length) gaps.push({ rater, questionId: id, problem: `${missing.length} answer(s) without a usable score`, answers: missing });
    }
  }
  return { byQuestion, gaps };
}

const COUPLE = /\s+(?:&|and)\s+/i;
/** "Abby & Zach Ford" -> ["abbyford", "zachford"]; a single name -> one key. */
function memberKeys(answer) {
  const parts = answer.split(COUPLE);
  if (parts.length !== 2) return [normalizeKey(answer)];
  const [left, right] = parts.map(part => part.trim());
  const surname = right.split(/\s+/).slice(-1)[0];
  const first = /\s/.test(left) ? left : `${left} ${surname}`;
  return [normalizeKey(first), normalizeKey(right)];
}

/**
 * Donor lists name some people twice, alone and as half of a couple (or in two couples).
 * Every answer that shares a person with another answer is returned, so neither can be the krillion.
 */
export function coupleDuplicates(question) {
  if (question.type !== 'donor') return new Set();
  const owners = new Map();
  for (const { answer } of question.answers) for (const key of memberKeys(answer)) owners.set(key, [...(owners.get(key) ?? []), answer]);
  return new Set([...owners.values()].filter(list => new Set(list).size > 1).flat());
}

export { normalizeKey };
