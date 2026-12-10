// Launch-review findings: nearest-sibling name typos, single-letter course
// prefixes, locality prefixes in front of a generic school word, and a
// worst-case Unicode timing bound.

import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { grade } from '../src/grading/index.mjs';
import { compileQuestion } from '../src/grading/compile.mjs';
import { prepareInput } from '../src/grading/input.mjs';
import { expandAnswer } from '../src/grading/aliases.mjs';
import { cappedBySuffix } from '../src/grading/match.mjs';
import { damerauLevenshtein, allowanceFor } from '../src/grading/distance.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';

const QUESTIONS = new Map(PARK_TUDOR_QUESTIONS.map(question => [question.id, question]));
const question = (text, ...names) => ({ text, answers: names.map(answer => ({ answer, tier: 'rare' })) });
const verdict = (input, q) => {
  const result = grade(input, q);
  return [result.outcome, result.answer];
};
const outcome = (input, q) => grade(input, q).outcome;

// ---------------------------------------------------------------- name typos

test('people: a first-letter typo resolves to the nearest sibling, not a farther one', () => {
  const donors = QUESTIONS.get('pt-26');
  // The bank lists her twice ("Elizabeth Miller", "Elizabeth & Jay Miller"),
  // exactly as "elizabeth millr" already ties; neither may lose to Muller.
  const tied = grade('lizabeth Miller', donors);
  assert.equal(tied.outcome, 'more');
  assert.deepEqual([...tied.candidates].sort(), ['Elizabeth & Jay Miller', 'Elizabeth Miller']);
  assert.deepEqual(verdict('manda Kleiman', donors), ['correct', 'Amanda Kleiman']);

  const staff = question('Name a teacher.', 'Elizabeth Miller', 'Elizabeth Muller', 'Nate Miller', 'Sarah Bigler');
  assert.deepEqual(verdict('lizabeth miller', staff), ['correct', 'Elizabeth Miller']);
  assert.deepEqual(verdict('elizabeth muller', staff), ['accept', 'Elizabeth Muller']);
  assert.deepEqual(verdict('elizabeth mullr', staff), ['correct', 'Elizabeth Muller']);
});

test('people: two nearer siblings at the same distance ask for more', () => {
  const staff = question('Name a teacher.', 'Sara Miller', 'Tara Miller', 'Xara Mullar', 'Nate Miller');
  const result = grade('xara miller', staff);
  assert.equal(result.outcome, 'more');
  assert.deepEqual([...result.candidates].sort(), ['Sara Miller', 'Tara Miller']);
});

test('people: a first-name slip with no rival answer is still not forgiven', () => {
  const staff = question('Name a teacher.', 'Sandi Johnson', 'Megan Johnson', 'Abby Stewart', 'Charlie Stewart');
  assert.equal(outcome('mandi johnson', staff), 'reject');
  assert.equal(outcome('amy stewart', staff), 'reject');
});

test('first-name questions: a nearer different name blocks the farther spelling variant', () => {
  const names = { type: 'firstName', text: 'Name a first name shared by teachers.', answers: [{ answer: 'Ryan', tier: 'rare' }, { answer: 'Abby', tier: 'rare' }] };
  assert.equal(outcome('bryan', names), 'reject');
  assert.deepEqual(verdict('abbey', names), ['correct', 'Abby']);
});

/** One-slip misspellings of a name: first letter dropped or replaced, a swap, a surname slip. */
function typosOf(answer) {
  const plain = answer.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (plain.length < 6) return [];
  const words = plain.split(' ');
  const last = words.at(-1);
  const replaced = `${plain[0] === 'x' ? 'q' : 'x'}${plain.slice(1)}`;
  const swapped = `${plain[0]}${plain[2]}${plain[1]}${plain.slice(3)}`;
  const lastShort = [...words.slice(0, -1), last.slice(1)].join(' ');
  return [...new Set([plain.slice(1), replaced, swapped, lastShort])].filter(typo => typo !== plain);
}

const UNREACHABLE = Infinity;

/**
 * Edit distance from the typed text to the nearest spelling of one answer
 * that a typo could reach: within the length-based allowance, same level and
 * designator tokens, generation suffix not contradicted. Vetoes on which
 * first-name typos are forgiven are deliberately NOT applied here.
 */
function reach(prepared, entries, answerSuffixes) {
  let nearest = UNREACHABLE;
  for (const variant of prepared.variants) {
    for (const entry of entries) {
      if (!entry.fuzzy || entry.exact !== variant.exact) continue;
      if (cappedBySuffix(entry.strength, variant.suffix, answerSuffixes) === null) continue;
      const allowance = allowanceFor(Math.min(variant.key.length, entry.key.length));
      if (!allowance || Math.abs(variant.key.length - entry.key.length) > allowance) continue;
      const distance = damerauLevenshtein(variant.key, entry.key, allowance);
      if (distance <= allowance && distance < nearest) nearest = distance;
    }
  }
  return nearest;
}

test('a typo never resolves to an answer farther away than another answer in the question', () => {
  const failures = [];
  let checked = 0;
  for (const q of PARK_TUDOR_QUESTIONS) {
    const compiled = compileQuestion(q);
    const expansions = q.answers.map(answer => expandAnswer(answer, compiled.type));
    for (const { answer } of q.answers) {
      for (const typo of typosOf(answer)) {
        const result = grade(typo, q);
        if (result.outcome !== 'correct' || result.reason !== 'fuzzy') continue;
        checked++;
        const prepared = prepareInput(typo, compiled.policy);
        const distances = expansions.map((entries, index) => reach(prepared, entries, compiled.suffixes[index]));
        const winner = distances[q.answers.findIndex(candidate => candidate.answer === result.answer)];
        const nearer = distances.findIndex(distance => distance < winner);
        if (nearer !== -1) {
          failures.push(`${q.id} ${JSON.stringify(typo)} -> ${result.answer} (${winner}) but ${q.answers[nearer].answer} is ${distances[nearer]} away`);
        }
      }
    }
  }
  assert.deepEqual(failures, []);
  const MIN_CHECKED = 2000;
  assert.ok(checked >= MIN_CHECKED, `only ${checked} typo corrections were checked`);
});

// ------------------------------------------------------------------- courses

test('courses: a leading single letter is never discarded', () => {
  const science = question('Name a science class.', 'Biology', 'AP Biology', 'Chemistry', 'Physics', 'AP Environmental Science');
  assert.deepEqual(verdict('A Biology', science), ['correct', 'AP Biology']);
  assert.deepEqual(verdict('a biology', science), ['correct', 'AP Biology']);
  // No AP Chemistry here, and "A Chemistry" is not the plain course either.
  assert.equal(outcome('A Chemistry', science), 'reject');
  assert.equal(outcome('A Physics', science), 'reject');
  assert.equal(outcome('B Biology', science), 'reject');
  assert.equal(outcome('P Biology', science), 'reject');
  assert.deepEqual(verdict('Biology', science), ['accept', 'Biology']);
  assert.deepEqual(verdict('AP Biology', science), ['accept', 'AP Biology']);
  assert.deepEqual(verdict('The Biology', science), ['accept', 'Biology']);

  const plain = question('Name a science class.', 'Biology', 'Chemistry');
  assert.equal(outcome('A Biology', plain), 'reject');
});

test('courses: "A <course>" in the bank offers the AP course and never scores the plain one', () => {
  const rows = [
    ['pt-17', 'A Music Theory', 'AP Music Theory'],
  ];
  for (const [id, input, expected] of rows) {
    assert.deepEqual(verdict(input, QUESTIONS.get(id)), ['correct', expected], `${id} ${input}`);
    assert.deepEqual(verdict(input.toLowerCase(), QUESTIONS.get(id)), ['correct', expected], `${id} ${input}`);
  }
  // AP Computer Science A puts the word "A" in pt-19; a leading "A" is still "AP" cut short.
  for (const [input, expected] of [['A Biology', 'AP Biology'], ['A Chemistry', 'AP Chemistry']]) {
    assert.deepEqual(verdict(input, QUESTIONS.get('pt-19')), ['correct', expected], `pt-19 ${input}`);
    assert.deepEqual(verdict(input.toLowerCase(), QUESTIONS.get('pt-19')), ['correct', expected], `pt-19 ${input}`);
  }
});

test('other types still treat a leading article as optional', () => {
  const books = question('Name a novel.', 'A Tale of Two Cities', 'Emma');
  assert.deepEqual(verdict('tale of two cities', books), ['accept', 'A Tale of Two Cities']);
  assert.deepEqual(verdict('a tale of two cities', books), ['accept', 'A Tale of Two Cities']);
});

// ------------------------------------------------------------------- schools

test('schools: a place name is only optional in front of a real name', () => {
  const schools = question('Name a school in the conference.', 'University', 'Shortridge', 'Indianapolis Lutheran', 'Covenant Christian');
  for (const input of ['University of Indianapolis', 'Indiana University', 'Indianapolis University', 'University of Indiana']) {
    assert.equal(outcome(input, schools), 'reject', input);
  }
  assert.deepEqual(verdict('University', schools), ['accept', 'University']);
  assert.deepEqual(verdict('University High School', schools), ['accept', 'University']);
  assert.deepEqual(verdict('Univeristy', schools), ['correct', 'University']);
  assert.deepEqual(verdict('Indianapolis Shortridge', schools), ['correct', 'Shortridge']);
  assert.deepEqual(verdict('Shortridge Indianapolis', schools), ['correct', 'Shortridge']);
  assert.deepEqual(verdict('Indy Lutheran', schools), ['accept', 'Indianapolis Lutheran']);
  assert.equal(outcome('Indianapolis Christian', schools), 'reject');
});

test('schools: other universities are not offered as University in the bank', () => {
  for (const id of ['pt-6', 'pt-7']) {
    for (const input of ['University of Indianapolis', 'Indiana University', 'university of indianapolis', 'indiana university']) {
      assert.equal(outcome(input, QUESTIONS.get(id)), 'reject', `${id} ${input}`);
    }
  }
  assert.deepEqual(verdict('University', QUESTIONS.get('pt-7')), ['accept', 'University']);
  assert.deepEqual(verdict('University', QUESTIONS.get('pt-6')), ['accept', 'University']);
  // Indianapolis Shortridge is now a bank alias of Shortridge in pt-7 (it was only offered for confirmation).
  assert.deepEqual(verdict('Indianapolis Shortridge', QUESTIONS.get('pt-7')), ['accept', 'Shortridge']);
});

// -------------------------------------------------------------------- timing

const COMBINING_BLOCK_START = 0x300;
const COMBINING_BLOCK_SIZE = 112;
const INPUT_LENGTH = 256;
const mark = seed => String.fromCharCode(COMBINING_BLOCK_START + (seed % COMBINING_BLOCK_SIZE));

/** 256-character inputs built from combining marks, alone and stacked on letters and spaces. */
const COMBINING_INPUTS = Object.freeze([
  Array.from({ length: INPUT_LENGTH }, (_, index) => mark(index * 7)).join(''),
  Array.from({ length: INPUT_LENGTH }, (_, index) => (index % 2 ? mark(index * 7) : 'aeioubcdnm'[(index / 2) % 10 | 0])).join(''),
  Array.from({ length: INPUT_LENGTH }, (_, index) => [' ', 'eliy'[(index >> 2) % 4], mark(index * 5), mark(index * 3)][index % 4]).join(''),
  Array.from({ length: INPUT_LENGTH }, (_, index) => ['é', 'ñ', mark(index), 'ü', ' ', 'ǆ', mark(index * 11), 'ﬃ'][index % 8]).join(''),
]);

test('256 characters of mixed combining marks grade in under 20 ms after warm-up', () => {
  const LIMIT_MS = 20;
  const REPEATS = 3;
  for (const q of PARK_TUDOR_QUESTIONS) grade('warm up', q);
  for (const input of COMBINING_INPUTS) {
    assert.equal(input.length, INPUT_LENGTH);
    for (const q of PARK_TUDOR_QUESTIONS) {
      const fastest = Math.min(...Array.from({ length: REPEATS }, () => {
        const started = performance.now();
        const result = grade(input, q);
        const elapsed = performance.now() - started;
        assert.notEqual(result.outcome, 'accept', `${q.id} accepted combining-mark noise`);
        return elapsed;
      }));
      assert.ok(fastest < LIMIT_MS, `${q.id} took ${fastest.toFixed(2)} ms`);
    }
  }
});
