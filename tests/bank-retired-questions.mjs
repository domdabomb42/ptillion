// Not a test file. The questions a recorded decision took out of the served bank
// (src/bank/data/disabled-questions.json: not Park Tudor specific, or Lower and Middle School
// people only), built exactly as the bank build would serve them. They stay in their packs and
// can be served again, so the grading tests that were written against them keep running:
// a test that names one of these questions by id, or scans every question, reads LIVE_AND_RETIRED.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { readInputs, REPO_ROOT } from '../src/bank/io.mjs';
import { buildBank } from '../src/bank/merge.mjs';

const DECISIONS = fileURLToPath(new URL('../src/bank/data/disabled-questions.json', import.meta.url));
const retiredIds = new Set(JSON.parse(readFileSync(DECISIONS, 'utf8')).questions.map(entry => entry.id));
const built = buildBank({ ...readInputs(REPO_ROOT), excludedQuestions: [] }).questions;

export const RETIRED_QUESTIONS = Object.freeze(built.filter(question => retiredIds.has(question.id)));
// In the order of the bank build, so a scan meets the questions in the order it always did.
const position = new Map(built.map((question, index) => [question.id, index]));
export const LIVE_AND_RETIRED = Object.freeze([...PARK_TUDOR_QUESTIONS, ...RETIRED_QUESTIONS].sort((a, b) => position.get(a.id) - position.get(b.id)));
