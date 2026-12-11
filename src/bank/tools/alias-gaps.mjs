#!/usr/bin/env node
// Lists ways of typing an answer that the grading engine does not accept
// although a player would expect them to work. Read-only; exits 1 on a finding.
//
//   node src/bank/tools/alias-gaps.mjs [--json] [--root <dir>]
//
// Three classes are checked against the generated bank:
//   renamed   an overlay renamed an answer and its old name no longer scores
//   symbol    an answer written with "&" or "/" whose plain typed form does not score
//   school    a school answer followed by Academy, High School or School, when
//             the bank or research/school-aliases.json knows the school under
//             that longer name and the longer name does not score
// For renamed and symbol a gap is a form the engine rejects or cannot place
// (reject or more); a form it offers back as "did you mean" is counted under
// "confirm" and left alone. A school's longer name is a gap unless it is
// accepted outright, because it is the name the school itself uses.
// A form that another answer of the same question owns is counted as blocked.
// Symbol forms are only built for phrases: "T&F" does not become "TF".

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, bankPaths, parseBankSource, loadGrader } from '../io.mjs';
import { parseArgs } from '../cli.mjs';
import { normalizeKey, cleanString, isPlainObject, compareText } from '../text.mjs';

const SCHOOL_SUFFIXES = ['Academy', 'High School', 'School'];
const SCHOOL_TYPE = 'school';
const EXIT_FINDINGS = 1;
/** A form needs this many words of this length, so an initialism such as "A&P" is never flattened into "AP". */
const PHRASE_WORDS = 2;
const PHRASE_WORD_LENGTH = 3;
/** Classes where "did you mean <answer>?" is good enough. */
const CONFIRM_IS_ENOUGH = ['renamed', 'symbol'];

// Forms that were looked at and should stay unaccepted: "<class>|<question id>|<form>".
const IGNORED = new Map([
  ['symbol|pt-pt2-arts-publications-arts-events-2022-2026|78 Instrumental Concert', 'nobody writes 7/8 as 78; "7 8 instrumental concert" already scores'],
  ['symbol|pt-pt2-arts-publications-arts-events-2022-2026|78 Choir Concert', 'nobody writes 7/8 as 78; "7 8 choir concert" already scores'],
  ['symbol|pt-19|AP Physics C Mechanics and E M', 'nobody splits E&M into "E M"; "AP Physics C Mechanics", "AP Physics C EM" and "Physics C" already score'],
  ['symbol|pt-pt-academics-ap-classes|AP Physics C Mechanics and E M', 'nobody splits E&M into "E M"; "AP Physics C Mechanics", "AP Physics C EM" and "Physics C" already score'],
]);

// Real gaps that an alias cannot close. The engine files one digit grouping per key, so next to the alias
// "9/11 memorial" it reads "911 memorial" as two numbers run together and rejects it; the fix is in
// src/grading/aliases.mjs, where a key should keep an entry for each grouping that was written down.
// Listed and counted on every run, but they do not fail the sweep.
const ENGINE_OPEN = new Map([
  ['symbol|pt-indiana-history-people-war-memorial-plaza-landmarks|911 memorial', 'needs the engine to accept "911" where "9/11" is written'],
  ['symbol|pt-indy-places-indianapolis-monuments-memorials|911 Memorial', 'needs the engine to accept "911" where "9/11" is written'],
]);

const options = parseArgs(process.argv.slice(2), { flags: ['json'], values: ['root'] });
const root = options.root ?? REPO_ROOT;
const paths = bankPaths(root);

const questions = parseBankSource(readFileSync(paths.bankOut, 'utf8'));
const byId = new Map(questions.map(question => [question.id, question]));
const grader = await loadGrader(root);
if (grader.status !== 'ok') throw new Error(`the grading engine is not usable: ${grader.detail}`);

const namesOf = answer => [answer.answer, ...(answer.aliases ?? [])];
const scores = (form, question, answer) => {
  const verdict = grader.grade(form, question);
  return verdict.outcome === 'accept' && verdict.answer === answer.answer;
};
/** Another answer of the question is written exactly this way, so the form cannot be given away. */
const ownedByAnother = (form, question, answer) => question.answers.some(other => other !== answer && namesOf(other).some(name => normalizeKey(name) === normalizeKey(form)));

const findings = [];
const blocked = [];
const confirmed = [];
const ignored = [];
const open = [];
function check(kind, question, answer, form) {
  if (!cleanString(form) || normalizeKey(form) === normalizeKey(answer.answer) || scores(form, question, answer)) return;
  const verdict = grader.grade(form, question);
  const entry = { class: kind, questionId: question.id, answer: answer.answer, form: cleanString(form), outcome: verdict.outcome, gradedAs: verdict.answer ?? verdict.candidates ?? null };
  const reason = IGNORED.get(`${kind}|${question.id}|${entry.form}`);
  const openReason = ENGINE_OPEN.get(`${kind}|${question.id}|${entry.form}`);
  if (reason) ignored.push({ ...entry, reason });
  else if (openReason) open.push({ ...entry, reason: openReason });
  else if (ownedByAnother(form, question, answer)) blocked.push(entry);
  else if (CONFIRM_IS_ENOUGH.includes(kind) && verdict.outcome === 'correct' && verdict.answer === answer.answer) confirmed.push(entry);
  else findings.push(entry);
}

// ---------------------------------------------------------------- renamed

/** Every rename in the overlays: [{ questionId, from, to, keptAlias }]. */
function overlayRenames() {
  return readdirSync(paths.overlays).filter(name => name.endsWith('.json')).sort(compareText).flatMap(name => {
    const data = JSON.parse(readFileSync(join(paths.overlays, name), 'utf8'));
    return Object.entries(data).filter(([id, patch]) => !id.startsWith('_') && isPlainObject(patch?.rename)).flatMap(([questionId, patch]) =>
      Object.entries(patch.rename).filter(([from]) => !from.startsWith('_')).map(([from, spec]) => ({
        overlay: name, questionId, from, to: cleanString(isPlainObject(spec) ? spec.to : spec), keptAlias: !(isPlainObject(spec) && spec.alias === false),
      })));
  });
}

const droppedOnPurpose = [];
for (const rename of overlayRenames()) {
  const question = byId.get(rename.questionId);
  if (!question) continue;
  // Follow a chain of renames to the name the answer is served under.
  const answer = question.answers.find(candidate => namesOf(candidate).some(name => normalizeKey(name) === normalizeKey(rename.to)))
    ?? question.answers.find(candidate => normalizeKey(candidate.answer) === normalizeKey(rename.to));
  if (!answer) continue;
  if (!rename.keptAlias) {
    if (!scores(rename.from, question, answer)) droppedOnPurpose.push({ questionId: question.id, answer: answer.answer, form: rename.from, overlay: rename.overlay });
    continue;
  }
  check('renamed', question, answer, rename.from);
}

// ----------------------------------------------------------------- symbol

const isPhrase = form => form.split(/\s+/).filter(word => word.replace(/[^\p{L}\p{N}]/gu, '').length >= PHRASE_WORD_LENGTH).length >= PHRASE_WORDS;

/** "A & B" -> "A B", "A and B"; "A/B" -> "A B"; digits around a slash are also joined: "9/11 X" -> "911 X". */
function plainForms(name) {
  const forms = new Set();
  if (name.includes('&')) {
    forms.add(name.replace(/\s*&\s*/g, ' '));
    forms.add(name.replace(/\s*&\s*/g, ' and '));
  }
  if (name.includes('/')) {
    forms.add(name.replace(/\s*\/\s*/g, ' '));
    if (/\d\/\d/.test(name)) forms.add(name.replace(/(\d)\/(\d)/g, '$1$2'));
  }
  return [...forms].flatMap(form => (form.includes('&') || form.includes('/') ? plainForms(form) : [form])).filter(isPhrase);
}

for (const question of questions) for (const answer of question.answers) {
  for (const form of new Set(namesOf(answer).flatMap(plainForms))) check('symbol', question, answer, form);
}

// ----------------------------------------------------------------- school

/**
 * Names a school is known under, keyed by its normalized canonical name: every
 * name and alias the bank gives it in any question, the names the frozen base
 * used, and the aliases research/school-aliases.json lists for it.
 */
function attestedNames() {
  const attested = new Map();
  const note = (canonical, names) => {
    const key = normalizeKey(canonical);
    if (key) attested.set(key, new Set([...(attested.get(key) ?? []), ...names.filter(name => typeof name === 'string').map(normalizeKey)]));
  };
  for (const question of questions) if (question.type === SCHOOL_TYPE) for (const answer of question.answers) note(answer.answer, namesOf(answer));
  const research = join(root, 'research', 'school-aliases.json');
  const hasResearch = existsSync(research);
  if (hasResearch) for (const entity of JSON.parse(readFileSync(research, 'utf8')).entities ?? []) {
    const names = [entity.canonical, entity.attributes?.officialName, ...(entity.aliases ?? []), ...(entity.attributes?.bankStrings ?? [])];
    for (const canonical of [entity.canonical, ...(entity.attributes?.bankStrings ?? [])]) note(canonical, names);
  }
  return { attested, hasResearch };
}

const { attested, hasResearch } = attestedNames();
for (const question of questions) if (question.type === SCHOOL_TYPE) for (const answer of question.answers) {
  const known = attested.get(normalizeKey(answer.answer)) ?? new Set();
  for (const suffix of SCHOOL_SUFFIXES) {
    const form = `${answer.answer} ${suffix}`;
    if (known.has(normalizeKey(form))) check('school', question, answer, form);
  }
}

// ----------------------------------------------------------------- output

const count = (list, kind) => list.filter(entry => entry.class === kind).length;
const counts = Object.fromEntries(['renamed', 'symbol', 'school'].map(kind => [kind, { gaps: count(findings, kind), confirm: count(confirmed, kind), blocked: count(blocked, kind), ignored: count(ignored, kind), open: count(open, kind) }]));
if (options.json) console.log(JSON.stringify({ counts, findings, open, confirmed, blocked, ignored, droppedOnPurpose }, null, 2));
else {
  for (const found of findings) console.log(`[${found.class}] ${found.questionId}: "${found.form}" does not score as ${found.answer} (${found.outcome})`);
  for (const found of ignored) console.log(`[ignored ${found.class}] ${found.questionId}: "${found.form}" (${found.reason})`);
  for (const found of open) console.log(`[open ${found.class}] ${found.questionId}: "${found.form}" does not score as ${found.answer} (${found.reason})`);
  for (const [kind, total] of Object.entries(counts)) console.log(`${kind}: ${total.gaps} gaps, ${total.open} open in the engine, ${total.confirm} offered as "did you mean", ${total.blocked} owned by another answer, ${total.ignored} ignored`);
  console.log(`${droppedOnPurpose.length} old names dropped on purpose by a rename with "alias": false (not counted)`);
  if (!hasResearch) console.log('research/school-aliases.json is not here, so the school class only used names found in the bank');
}
if (findings.length) process.exitCode = EXIT_FINDINGS;
