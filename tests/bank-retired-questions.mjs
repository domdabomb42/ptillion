// Not a test file. The questions a recorded decision took out of the served bank
// (src/bank/data/disabled-questions.json: not Park Tudor specific, or Lower and Middle School
// people only) or the final review (src/bank/data/review-retired.json), built exactly as the bank build would serve them. They stay in their packs and
// can be served again, so the grading tests that were written against them keep running:
// a test that names one of these questions by id, or scans every question, reads LIVE_AND_RETIRED.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { readInputs, REPO_ROOT } from '../src/bank/io.mjs';
import { buildBank } from '../src/bank/merge.mjs';

const DECISIONS = fileURLToPath(new URL('../src/bank/data/disabled-questions.json', import.meta.url));
// The questions the final review retired, kept by hand next to the judges' decisions.
const REVIEW = fileURLToPath(new URL('../src/bank/data/review-retired.json', import.meta.url));
const idsIn = file => JSON.parse(readFileSync(file, 'utf8')).questions.map(entry => entry.id);
export const DECISION_IDS = Object.freeze(idsIn(DECISIONS));
export const REVIEW_RETIRED_IDS = Object.freeze(idsIn(REVIEW));
const retiredIds = new Set([...DECISION_IDS, ...REVIEW_RETIRED_IDS]);
const built = buildBank({ ...readInputs(REPO_ROOT), excludedQuestions: [] }).questions;

export const RETIRED_QUESTIONS = Object.freeze(built.filter(question => retiredIds.has(question.id)));
// In the order of the bank build, so a scan meets the questions in the order it always did.
const position = new Map(built.map((question, index) => [question.id, index]));
export const LIVE_AND_RETIRED = Object.freeze([...PARK_TUDOR_QUESTIONS, ...RETIRED_QUESTIONS].sort((a, b) => position.get(a.id) - position.get(b.id)));
