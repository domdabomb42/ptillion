import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, matchAnswer } from '../src/grading/index.mjs';
import { compileQuestion } from '../src/grading/compile.mjs';
import { DEMO } from '../src/demo.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';

const deepFreeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};
const answers = (...names) => names.map((answer, index) => ({ answer, tier: index ? 'rare' : 'plankton' }));
const faculty = deepFreeze({
  id: 'faculty',
  category: 'Faculty & Staff',
  text: 'Name a Park Tudor teacher.',
  answers: [
    { answer: 'Sarah Bigler', tier: 'plankton', quip: 'Science wing regular.' },
    { answer: 'Sarah Freehauf', tier: 'rare' },
    { answer: 'Sara Rogers', tier: 'rare' },
    { answer: 'Toby Rogers', tier: 'deepcut' },
    { answer: 'Bill Langley-Bostick', tier: 'krillion' },
  ],
});
const classes = deepFreeze({
  id: 'classes',
  category: 'Academics',
  text: 'Name a Park Tudor math class.',
  answers: answers('Algebra I', 'Algebra II', 'Geometry', 'AP Calculus BC'),
});

test('results are frozen and carry outcome, reason, answer, tier and quip', () => {
  const result = grade('Sarah Bigler', faculty);
  assert.ok(Object.isFrozen(result));
  assert.equal(result.outcome, 'accept');
  assert.equal(result.reason, 'exact');
  assert.equal(result.answer, 'Sarah Bigler');
  assert.equal(result.tier, 'plankton');
  assert.equal(result.quip, 'Science wing regular.');
  assert.equal('quip' in grade('Sarah Freehauf', faculty), false);
});

test('person policy: surname, first name, title, nickname, fuzzy', () => {
  assert.equal(grade('Bigler', faculty).outcome, 'accept');
  assert.equal(grade('Bigler', faculty).reason, 'short');
  assert.equal(grade('Mrs. Bigler', faculty).answer, 'Sarah Bigler');
  assert.equal(grade('Sarah', faculty).outcome, 'more');
  assert.equal(grade('Sarah', faculty).reason, 'first-name-only');
  assert.equal(grade('Toby', faculty).outcome, 'more');
  assert.equal(grade('Rogers', faculty).outcome, 'more');
  assert.equal(grade('Rogers', faculty).reason, 'ambiguous');
  assert.equal(grade('William Langley-Bostick', faculty).outcome, 'accept');
  assert.equal(grade('Bostick', faculty).outcome, 'correct');
  assert.equal(grade('Sarah Biglr', faculty).outcome, 'correct');
  assert.equal(grade('Sarah Biglr', faculty).reason, 'fuzzy');
  assert.equal(grade('Freehuaf', faculty).answer, 'Sarah Freehauf');
  assert.equal(grade('Rogrs', faculty).outcome, 'more');
  assert.equal(grade('Sarrah', faculty).outcome, 'reject');
  assert.equal(grade('Nobody Here', faculty).outcome, 'reject');
});

test('more lists candidates and never names a winner', () => {
  const result = grade('Rogers', faculty);
  assert.deepEqual([...result.candidates].sort(), ['Sara Rogers', 'Toby Rogers']);
  assert.equal(result.answer, undefined);
  assert.equal(result.tier, undefined);
  assert.ok(Object.isFrozen(result.candidates));
});

test('course policy: level numbers are never fuzzed, dropped or added', () => {
  assert.equal(grade('Algebra 2', classes).answer, 'Algebra II');
  assert.equal(grade('Algebra 2', classes).outcome, 'accept');
  assert.equal(grade('algebra ii', classes).outcome, 'accept');
  assert.equal(grade('Algebra', classes).outcome, 'more');
  assert.equal(grade('Algebra', classes).reason, 'level-missing');
  assert.equal(grade('Algebr II', classes).outcome, 'correct');
  assert.equal(grade('Algebr II', classes).answer, 'Algebra II');
  assert.equal(grade('Algebr I', classes).answer, 'Algebra I');
  assert.equal(grade('Algebra III', classes).outcome, 'reject');
  assert.equal(grade('Geometry 2', classes).outcome, 'reject');
  assert.equal(grade('Calculus BC', classes).outcome, 'accept');
  assert.equal(grade('Geometri', classes).outcome, 'correct');
});

test('fuzzy rules: short inputs never fuzz and ties ask for more', () => {
  const animals = { text: 'Name an animal', answers: answers('Lion', 'Bear', 'Ibex', 'Cat', 'Seal', 'Teal') };
  assert.equal(grade('Cot', animals).outcome, 'reject');
  assert.equal(grade('Catt', animals).outcome, 'reject');
  assert.equal(grade('Lian', animals).outcome, 'correct');
  assert.equal(grade('Zeal', animals).outcome, 'more');
  assert.equal(grade('Zeal', animals).reason, 'fuzzy-tie');
  assert.equal(grade('Lion', animals).outcome, 'accept');
});

test('fuzzy rules: digits must match exactly in every type', () => {
  const streets = { text: 'Name a street near school.', answers: answers('62nd Street', '82nd Street', 'Meridian Street') };
  assert.equal(grade('62nd', streets).answer, '62nd Street');
  assert.equal(grade('82', streets).answer, '82nd Street');
  assert.equal(grade('72nd Street', streets).outcome, 'reject');
  assert.equal(grade('62nd Stret', streets).answer, '62nd Street');
  assert.equal(grade('62nd Stret', streets).outcome, 'correct');
  assert.equal(grade('Meridan', streets).outcome, 'correct');
  const clubs = { text: 'Name a club or organization.', answers: answers('Studio 72', 'Chess Club') };
  assert.equal(grade('Studio 73', clubs).outcome, 'reject');
  assert.equal(grade('Studo 72', clubs).outcome, 'correct');
});

test('explicit aliases accept without confirmation', () => {
  const question = { text: 'Name a town or city.', answers: [{ answer: 'Indianapolis', tier: 'plankton', aliases: ['Indy', 'Naptown'] }] };
  assert.equal(grade('indy', question).outcome, 'accept');
  assert.equal(grade('indy', question).reason, 'alias');
  assert.equal(grade('Naptown', question).answer, 'Indianapolis');
});

test('question.type overrides inference', () => {
  const question = { type: 'firstName', category: 'Faculty & Staff', text: 'Name a teacher.', answers: answers('Kate', 'William') };
  assert.equal(grade('Kate', question).outcome, 'accept');
  assert.equal(grade('Katie', question).outcome, 'reject');
  assert.equal(grade('Bill', question).outcome, 'reject');
  assert.equal(grade('Wiliam', question).outcome, 'correct');
});

test('unusable input is rejected with a reason', () => {
  assert.equal(grade('', faculty).reason, 'empty');
  assert.equal(grade('   ', faculty).outcome, 'reject');
  assert.equal(grade('?!', faculty).reason, 'empty');
  assert.equal(grade(null, faculty).outcome, 'reject');
  assert.equal(grade(undefined, faculty).outcome, 'reject');
  assert.equal(grade('a'.repeat(300), faculty).reason, 'too-long');
  assert.equal(grade(12345, faculty).outcome, 'reject');
  assert.equal(grade('Sarah Bigler', { answers: [] }).outcome, 'reject');
});

test('compileQuestion is memoized per question object and leaves it untouched', () => {
  assert.equal(compileQuestion(faculty), compileQuestion(faculty));
  assert.notEqual(compileQuestion(faculty), compileQuestion({ ...faculty }));
  assert.equal(compileQuestion(faculty).type, 'person');
  assert.equal(compileQuestion(classes).type, 'course');
});

test('compat wrapper keeps the legacy matchAnswer contract', () => {
  assert.equal(matchAnswer('mashed', DEMO.prompts[0].answers).answer, 'Mashed potatoes');
  assert.equal(matchAnswer('Yttrum', DEMO.prompts[3].answers).correction, true);
  assert.equal(matchAnswer('Yttrum', DEMO.prompts[3].answers).tier, 'krillion');
  assert.equal(matchAnswer('xyz', DEMO.prompts[3].answers), null);
  assert.equal(matchAnswer('zzzzzzzzzz', DEMO.prompts[0].answers), null);
  assert.equal(matchAnswer('Sarah', faculty.answers, 'Faculty & Staff'), null);
  assert.equal(matchAnswer('Bigler', faculty.answers, 'Faculty & Staff').answer, 'Sarah Bigler');
  assert.equal(matchAnswer('Bigler', faculty.answers, 'Faculty & Staff').correction, false);
  assert.equal(matchAnswer('Algebra', classes.answers, 'Academics'), null);
  assert.equal(matchAnswer('Algebr II', classes.answers, 'Academics').correction, true);
  assert.deepEqual(matchAnswer('Hydrogen', DEMO.prompts[3].answers), { ...DEMO.prompts[3].answers[0], correction: false });
});

test('every DEMO answer and alias still resolves to its own answer', () => {
  for (const prompt of DEMO.prompts) {
    for (const answer of prompt.answers) {
      for (const word of [answer.answer, ...answer.aliases]) {
        assert.equal(matchAnswer(word, prompt.answers)?.answer, answer.answer, `${prompt.id}: ${word}`);
      }
    }
  }
});

const DONOR_BUDGET_MS = 5;
const DONOR_PROBES = ['Aaron & Sunny Buchanan', 'Buchanan', 'Sunny Buchanon', 'Zzyzx Qwerty', 'Aaron', 'the Risingers', 'Elizabth Lechleiter'];

test('micro-benchmark: grading the donor question stays well under 5 ms once compiled', () => {
  const donors = PARK_TUDOR_QUESTIONS.find(q => q.id === 'pt-26');
  assert.equal(donors.answers.length, 689);
  grade('warm up', donors);
  const rounds = 40;
  const started = performance.now();
  for (let round = 0; round < rounds; round++) {
    for (const probe of DONOR_PROBES) grade(probe, donors);
  }
  const perCall = (performance.now() - started) / (rounds * DONOR_PROBES.length);
  assert.ok(perCall < DONOR_BUDGET_MS, `average ${perCall.toFixed(3)} ms per grade()`);
  const worst = Math.max(...DONOR_PROBES.map(probe => {
    const t = performance.now();
    grade(probe, donors);
    return performance.now() - t;
  }));
  assert.ok(worst < DONOR_BUDGET_MS, `slowest probe ${worst.toFixed(3)} ms`);
});
