#!/usr/bin/env node
// Sweeps the generated bank for things the validator does not treat as
// errors but a player would trip over. Read-only. Exits 1 when it finds any.
//
//   node src/bank/tools/sanity-sweep.mjs [--json] [--strict] [--root <dir>]
//
// Student names come from research/rosters.json or, when that is not there,
// from the roster pack. Both are kept out of git, so on a fresh clone neither
// exists: the sweep then says so on stderr, because "0 findings" would only
// mean that nothing was looked for. With --strict that case exits 2.

import { readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { REPO_ROOT, bankPaths, parseBankSource } from '../io.mjs';
import { parseArgs } from '../cli.mjs';
import { normalizeKey } from '../text.mjs';

const MIN_ANSWER_LENGTH = 2;
const MAX_ANSWERS = 400;
const UNLIMITED_TYPES = ['donor'];
const ROSTER_PACK_ID = /^pt-pt-rosters-/;
const ROSTER_PACK_FILE = 'pt-rosters.json';
const EXIT_FINDINGS = 1;
const EXIT_NAMES_UNCHECKED = 2;
const PARENTHESES = /[()[\]]/;
const TRAILING_PUNCTUATION = /[.,;:!?\-–—'"]$/;
// "Jr.", "Inc.", "St." and initials such as "D.C." end in a period people do write.
const ABBREVIATION_END = /(?:\b(?:Jr|Sr|Inc|Co|Corp|Ltd|St|Ave|Blvd|Rd|Dr|Bros|Mt|No|vs|etc)\.|\b[A-Z]\.|!)$/;

const WRAPPING_QUOTE = /^["'\u2018\u201c].*["'\u2019\u201d]$/;

// Findings that were looked at and are right as they are: "<check>|<question id>|<answer>".
const ACCEPTED = new Map([
  ['answer-trailing-punctuation|pt-74|Dunkin\'', 'the brand writes its name with the apostrophe; the engine accepts "dunkin"'],
  ['answer-trailing-punctuation|pt-pt2-alumni-alumni-books|What\'s for Lunch, Charley?', 'the question mark is part of the book title; the engine accepts the title without it'],
  ['answer-trailing-punctuation|pt-pt2-alumni-midwxst-releases|Better Luck Next Time.', 'the period is part of the album title; the engine accepts the title without it'],
  ['answer-too-short|pt-pt3-student-life-fast-facts-numbers|9', 'the prompt asks for a number and 9 (the 9:1 ratio) is one of them'],
  ['roster-name-outside-roster-pack|pt-pt3-history-young-alumni-and-phoenix-features|Nolan Smith', 'an alum on the school\'s Notable Alumni page who shares a name with a student on a 2025-26 roster'],
]);

const options = parseArgs(process.argv.slice(2), { flags: ['json', 'strict'], values: ['root'] });
const root = options.root ?? REPO_ROOT;
const paths = bankPaths(root);

// Where the student names can be read from, first one that exists wins.
const ROSTER_SOURCES = [
  { file: join(root, 'research', 'rosters.json'), names: data => data.teams.flatMap(team => team.names) },
  { file: join(paths.packs, ROSTER_PACK_FILE), names: data => data.questions.flatMap(question => question.answers.map(entry => entry.answer)) },
];

/** -> { names: Set of normalized names, source: path relative to the root } or, when no source exists, { names: empty, source: null }. */
function readRosterNames() {
  const found = ROSTER_SOURCES.find(source => existsSync(source.file));
  if (!found) return { names: new Set(), source: null };
  const names = found.names(JSON.parse(readFileSync(found.file, 'utf8'))).map(normalizeKey).filter(Boolean);
  if (!names.length) throw new Error(`${found.file} holds no names; the student-name check cannot run`);
  return { names: new Set(names), source: relative(root, found.file) };
}

const questions = parseBankSource(readFileSync(paths.bankOut, 'utf8'));
const roster = readRosterNames();
const rosterNames = roster.names;

const findings = [];
const accepted = [];
const report = (check, question, detail) => {
  const reason = ACCEPTED.get(`${check}|${question.id}|${detail}`);
  if (reason) accepted.push({ check, questionId: question.id, detail, reason });
  else findings.push({ check, questionId: question.id, detail });
};

for (const question of questions) {
  if (!String(question.text).trim().endsWith('.')) report('text-no-period', question, question.text);
  if (question.answers.length > MAX_ANSWERS && !UNLIMITED_TYPES.includes(question.type)) report('too-many-answers', question, `${question.answers.length} answers`);
  for (const { answer, aliases = [] } of question.answers) {
    if (answer.trim().length < MIN_ANSWER_LENGTH) report('answer-too-short', question, answer);
    if (PARENTHESES.test(answer)) report('answer-parentheses', question, answer);
    if (WRAPPING_QUOTE.test(answer)) report('answer-wrapped-in-quotes', question, answer);
    if (TRAILING_PUNCTUATION.test(answer) && !ABBREVIATION_END.test(answer)) report('answer-trailing-punctuation', question, answer);
    for (const alias of aliases) if (normalizeKey(alias) === normalizeKey(answer)) report('alias-equals-answer', question, `${answer}: ${alias}`);
    if (!ROSTER_PACK_ID.test(question.id) && rosterNames.has(normalizeKey(answer))) report('roster-name-outside-roster-pack', question, answer);
    if (!ROSTER_PACK_ID.test(question.id)) for (const alias of aliases) if (rosterNames.has(normalizeKey(alias))) report('roster-name-outside-roster-pack', question, `${answer}: alias ${alias}`);
  }
}

const namesChecked = roster.source !== null;
if (options.json) console.log(JSON.stringify({ findings, accepted, rosterNames: { checked: namesChecked, source: roster.source, count: rosterNames.size } }, null, 2));
else {
  for (const found of findings) console.log(`[${found.check}] ${found.questionId}: ${found.detail}`);
  for (const found of accepted) console.log(`[accepted ${found.check}] ${found.questionId}: ${found.detail} (${found.reason})`);
  const names = namesChecked ? `${rosterNames.size} roster names checked (from ${roster.source})` : 'student names NOT checked';
  console.log(`${findings.length} findings in ${questions.length} questions; ${names}`);
}
if (!namesChecked) {
  console.error('WARNING: student names were NOT checked. Neither roster source exists:');
  for (const source of ROSTER_SOURCES) console.error(`  ${relative(root, source.file)}`);
  console.error('Both are kept out of git. Restore one of them and run the sweep again before a promote; the count above does not cover student names.');
}
if (findings.length) process.exitCode = EXIT_FINDINGS;
else if (!namesChecked && options.strict) process.exitCode = EXIT_NAMES_UNCHECKED;
