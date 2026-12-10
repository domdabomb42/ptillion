// Writes rating batches for the staged bank: research/rarity/batches/batch-NN.json.
// Each batch is [{ id, category, text, answers: [{ answer, workbookTier }] }].
// workbookTier is the live bank's tier when the answer was already in the live
// bank under the same question id (also through overlay renames), else null.
// Staged tiers of new answers are left out on purpose so raters are not anchored.
//
// Usage: node research/rarity/scripts/make-batches.mjs

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normalizeKey } from '../../../src/bank/text.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE_BANK = join(ROOT, 'src/ParkTudorQuestions.mjs');
const STAGED_BANK = join(ROOT, 'src/bank/generated/ParkTudorQuestions.next.mjs');
const OVERLAY_DIR = join(ROOT, 'src/bank/overlays');
const OUT_DIR = join(ROOT, 'research/rarity/batches');
const SUMMARY_FILE = join(ROOT, 'research/rarity/batches-summary.json');

const BATCH_TARGET = 250; // answers per ordinary batch
const BATCH_SLACK = 40; // a batch may run this far past the target before it is closed
const DONOR_ID = 'pt-26';
const DONOR_TARGET = 350; // answers per donor batch
const ROSTER_PREFIX = 'pt-pt-rosters';
const TIER_ORDER = ['plankton', 'schooler', 'rare', 'deepcut', 'krillion']; // most common first

const loadBank = async file => (await import(pathToFileURL(file).href)).PARK_TUDOR_QUESTIONS;

/** Rename pairs per question id, as normalized [from, to] keys, from every overlay. */
async function loadRenames() {
  const files = (await readdir(OVERLAY_DIR)).filter(name => name.endsWith('.json')).sort();
  const pairs = new Map();
  for (const file of files) {
    const overlay = JSON.parse(await readFile(join(OVERLAY_DIR, file), 'utf8'));
    for (const [id, patch] of Object.entries(overlay)) {
      if (id.startsWith('_') || !patch || typeof patch.rename !== 'object' || patch.rename === null) continue;
      for (const [from, spec] of Object.entries(patch.rename)) {
        const to = typeof spec === 'string' ? spec : spec?.to;
        if (typeof to !== 'string') throw new Error(`${file} ${id}: rename of "${from}" has no target`);
        pairs.set(id, [...(pairs.get(id) ?? []), [normalizeKey(from), normalizeKey(to)]]);
      }
    }
  }
  return pairs;
}

/** Groups names linked by renames (in either direction, across overlays) for one question. */
function renameGroups(pairs) {
  const parent = new Map();
  const find = key => {
    if (!parent.has(key)) parent.set(key, key);
    const up = parent.get(key);
    if (up === key) return key;
    const top = find(up);
    parent.set(key, top);
    return top;
  };
  for (const [from, to] of pairs) parent.set(find(from), find(to));
  return find;
}

const mostCommon = tiers => [...tiers].sort((a, b) => TIER_ORDER.indexOf(a) - TIER_ORDER.indexOf(b))[0];

/** Returns answer -> workbook tier lookup for one question, plus the merges it had to settle. */
function workbookLookup(baseQuestion, pairs) {
  if (!baseQuestion) return { tierOf: () => null, viaRename: () => false };
  const find = renameGroups(pairs);
  const direct = new Map();
  const byGroup = new Map();
  for (const { answer, tier } of baseQuestion.answers) {
    const key = normalizeKey(answer);
    direct.set(key, tier);
    const group = find(key);
    byGroup.set(group, [...(byGroup.get(group) ?? []), tier]);
  }
  const viaRename = answer => !direct.has(normalizeKey(answer)) && byGroup.has(find(normalizeKey(answer)));
  const tierOf = answer => {
    const key = normalizeKey(answer);
    if (direct.has(key)) return direct.get(key);
    const tiers = byGroup.get(find(key));
    // Two workbook answers merged into one: the builder keeps the more common tier, so do the same.
    return tiers ? mostCommon(tiers) : null;
  };
  return { tierOf, viaRename };
}

function toRatingQuestion(question, lookup, counts) {
  const answers = question.answers.map(({ answer }) => {
    const workbookTier = lookup.tierOf(answer);
    if (workbookTier === null) counts.fresh += 1;
    else counts.workbook += 1;
    if (lookup.viaRename(answer)) counts.viaRename += 1;
    return { answer, workbookTier };
  });
  return { id: question.id, category: question.category, text: question.text, answers };
}

/** Greedy packing in bank order; a question is never split. */
function packBatches(questions) {
  const batches = [];
  let current = [];
  let size = 0;
  for (const question of questions) {
    const count = question.answers.length;
    if (size > 0 && size + count > BATCH_TARGET + BATCH_SLACK) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(question);
    size += count;
    if (size >= BATCH_TARGET) {
      batches.push(current);
      current = [];
      size = 0;
    }
  }
  return size > 0 ? [...batches, current] : batches;
}

/** The donor question alone, cut into even parts of about DONOR_TARGET answers. */
function splitDonor(question) {
  if (!question) return [];
  const parts = Math.max(1, Math.round(question.answers.length / DONOR_TARGET));
  const per = Math.ceil(question.answers.length / parts);
  return Array.from({ length: parts }, (_, part) => [{ ...question, answers: question.answers.slice(part * per, (part + 1) * per) }]);
}

const answerCount = batch => batch.reduce((sum, question) => sum + question.answers.length, 0);

async function main() {
  const [base, staged, renames] = [await loadBank(BASE_BANK), await loadBank(STAGED_BANK), await loadRenames()];
  const baseById = new Map(base.map(question => [question.id, question]));
  const counts = { workbook: 0, fresh: 0, viaRename: 0 };

  const skipped = staged.filter(question => question.id.startsWith(ROSTER_PREFIX));
  const rated = staged
    .filter(question => !question.id.startsWith(ROSTER_PREFIX))
    .map(question => toRatingQuestion(question, workbookLookup(baseById.get(question.id), renames.get(question.id) ?? []), counts));

  const ordinary = packBatches(rated.filter(question => question.id !== DONOR_ID));
  const donor = splitDonor(rated.find(question => question.id === DONOR_ID));
  const batches = [...ordinary, ...donor];

  await mkdir(OUT_DIR, { recursive: true });
  for (const stale of (await readdir(OUT_DIR)).filter(name => /^batch-\d+\.json$/.test(name))) await rm(join(OUT_DIR, stale));

  const width = Math.max(2, String(batches.length).length);
  const files = [];
  for (const [index, batch] of batches.entries()) {
    const name = `batch-${String(index + 1).padStart(width, '0')}.json`;
    await writeFile(join(OUT_DIR, name), `${JSON.stringify(batch, null, 1)}\n`);
    files.push({ file: name, questions: batch.length, answers: answerCount(batch), donor: batch[0].id === DONOR_ID && batch.length === 1 });
  }

  const summary = {
    batchCount: batches.length,
    questions: rated.length,
    answers: counts.workbook + counts.fresh,
    workbookAnswers: counts.workbook,
    workbookAnswersMatchedThroughRename: counts.viaRename,
    newAnswers: counts.fresh,
    donorBatches: donor.length,
    skippedRosterQuestions: skipped.length,
    stagedQuestions: staged.length,
    files,
  };
  await writeFile(SUMMARY_FILE, `${JSON.stringify(summary, null, 1)}\n`);
  console.log(JSON.stringify(summary, null, 1));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
