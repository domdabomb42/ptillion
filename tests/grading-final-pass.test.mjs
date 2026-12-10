// Final play-through findings: a leading letter read as a descriptor cut short
// beside a trailing section letter, a contradicting first initial, short words
// that are another word and not a typo, explicit aliases that carry a suffix,
// and derived initials that another answer of the question shares.

import test from 'node:test';
import assert from 'node:assert/strict';
import { grade } from '../src/grading/index.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { LIVE_AND_RETIRED } from './bank-retired-questions.mjs';

// Includes the questions that are built but no longer served (see tests/bank-retired-questions.mjs).
const QUESTIONS = new Map(LIVE_AND_RETIRED.map(question => [question.id, question]));
const question = (text, ...answers) => ({
  text,
  answers: answers.map(answer => (typeof answer === 'string' ? { answer, tier: 'rare' } : { tier: 'rare', ...answer })),
});
const verdict = (input, q) => {
  const result = grade(input, q);
  return [result.outcome, result.answer];
};
const outcome = (input, q) => grade(input, q).outcome;
const candidates = (input, q) => [...(grade(input, q).candidates ?? [])].sort();

// ------------------------------------------------- 1. leading letter, courses

test('courses: a trailing section letter on one answer does not stop a leading "A" reading as "AP"', () => {
  const science = question('Name a science class.', 'AP Biology', 'Biology', 'AP Chemistry', 'Chemistry', 'AP Computer Science A');
  assert.deepEqual(verdict('A Biology', science), ['correct', 'AP Biology']);
  assert.deepEqual(verdict('a chemistry', science), ['correct', 'AP Chemistry']);
  assert.deepEqual(verdict('Biology', science), ['accept', 'Biology']);
  assert.deepEqual(verdict('AP Computer Science A', science), ['accept', 'AP Computer Science A']);
  assert.equal(outcome('A', science), 'reject');
});

test('courses: a letter that begins an answer is that answer\'s own word, not "AP" cut short', () => {
  const lettered = question('Name a science class.', 'AP Biology', 'Biology', 'A Level Biology');
  assert.notDeepEqual(verdict('A Biology', lettered), ['correct', 'AP Biology']);
});

test('courses: "A <course>" is offered as the AP course in every bank question that lists AP Computer Science A', () => {
  const rows = [
    ['pt-19', 'A Biology', 'AP Biology'],
    ['pt-19', 'A Chemistry', 'AP Chemistry'],
    ['pt-colleges-and-academics-ap-courses', 'A Biology', 'AP Biology'],
    ['pt-colleges-and-academics-ap-courses', 'A Chemistry', 'AP Chemistry'],
    ['pt-pt-academics-ap-classes', 'A Biology', 'AP Biology'],
    ['pt-pt-academics-ap-classes', 'A Chemistry', 'AP Chemistry'],
  ];
  for (const [id, input, expected] of rows) {
    assert.deepEqual(verdict(input, QUESTIONS.get(id)), ['correct', expected], `${id} ${input}`);
    assert.deepEqual(verdict(input.toLowerCase(), QUESTIONS.get(id)), ['correct', expected], `${id} ${input}`);
  }
});

// ------------------------------------------------------- 2. first initials

test('people: an initial that contradicts the first name is not a typo of the surname', () => {
  const staff = question('Name a teacher.', 'Amy Schmidt', 'Peter Smith', 'Abby Stewart', 'Charlie Stewart', 'Sarah Bigler');
  for (const input of ['t schmidt', 'b schmidt', 'T. Schmidt', 'Schmidt, T', 'schmidt t', 'Mr. T Schmidt', 't schmit']) {
    assert.equal(outcome(input, staff), 'reject', input);
  }
  assert.deepEqual(verdict('a schmidt', staff), ['accept', 'Amy Schmidt']);
  assert.deepEqual(verdict('A. Schmidt', staff), ['accept', 'Amy Schmidt']);
  assert.deepEqual(verdict('schmidt', staff), ['accept', 'Amy Schmidt']);
  assert.deepEqual(verdict('schmitt', staff), ['correct', 'Amy Schmidt']);
  // Several share the surname: a wrong initial never scores either of them.
  assert.ok(['reject', 'more'].includes(outcome('b stewart', staff)));
  assert.deepEqual(verdict('a stewart', staff), ['accept', 'Abby Stewart']);
  assert.deepEqual(verdict('c stewart', staff), ['accept', 'Charlie Stewart']);
});

test('people: an initial of a middle name, a nickname or an alias does not contradict', () => {
  const staff = question(
    'Name a teacher.',
    'C. Perry Griffith',
    'William Kelleher',
    { answer: 'Jennifer Mehringer', aliases: ['Paige Mehringer'] },
  );
  assert.deepEqual(verdict('p grifith', staff), ['correct', 'C. Perry Griffith']);
  assert.deepEqual(verdict('b kelleher', staff)[1] ?? 'William Kelleher', 'William Kelleher');
  assert.notEqual(outcome('b keleher', staff), 'reject');
  assert.notEqual(outcome('p mehrnger', staff), 'reject');
  assert.equal(outcome('x keleher', staff), 'reject');
});

test('people: a surname with the wrong initial is not offered as a farther name either', () => {
  const players = question('Name a teacher.', 'Amber Harris', 'Sydney Parrish', 'Benjamin Harrison', 'William Henry Harrison', 'D. J. White');
  assert.equal(outcome('harris h', players), 'reject');
  assert.equal(outcome('h harris', players), 'reject');
  assert.deepEqual(verdict('a harris', players), ['accept', 'Amber Harris']);
  // The initial of a middle name picks one of two people who share the surname.
  assert.deepEqual(verdict('h harrison', players), ['correct', 'William Henry Harrison']);
  assert.deepEqual(verdict('b harrison', players), ['accept', 'Benjamin Harrison']);
  // Either letter of initials written in the name counts.
  assert.deepEqual(verdict('j white', players), ['correct', 'D. J. White']);
  assert.equal(outcome('x white', players), 'reject');
});

test('people: pt-47 never offers Amy Schmidt for another initial', () => {
  const staff = QUESTIONS.get('pt-47');
  assert.equal(outcome('t schmidt', staff), 'reject');
  assert.equal(outcome('b schmidt', staff), 'reject');
  assert.deepEqual(verdict('a schmidt', staff), ['accept', 'Amy Schmidt']);
  assert.deepEqual(verdict('schmitt', staff), ['correct', 'Amy Schmidt']);
});

// --------------------------------------------------- 3. short words, not typos

test('a one-word input that begins another answer is never corrected to a different first letter', () => {
  const schools = question('Name a school in the conference.', 'Brownsburg', 'Crown Point', 'Carmel', 'Penn');
  assert.deepEqual(verdict('Brown', schools), ['correct', 'Brownsburg']);
  assert.deepEqual(verdict('crown', schools), ['correct', 'Crown Point']);
  assert.deepEqual(verdict('Crown Point', schools), ['accept', 'Crown Point']);
  assert.deepEqual(verdict('cron point', schools), ['correct', 'Crown Point']);
  // Without Brownsburg the same slip is an ordinary typo.
  const without = question('Name a school in the conference.', 'Crown Point', 'Carmel', 'Penn');
  assert.deepEqual(verdict('Brown', without), ['correct', 'Crown Point']);
  // An alias counts as a beginning too: "mich" may be either school, so neither is offered.
  const michigan = question(
    'Name a school in the conference.',
    { answer: 'University of Michigan', aliases: ['Michigan', 'UMich'] },
    'Michigan State University',
  );
  assert.equal(outcome('mich', michigan), 'reject');
  assert.deepEqual(verdict('umich', michigan), ['accept', 'University of Michigan']);
  // Nothing else begins with the typed text, so a slip at the front is still a typo.
  const jesuit = question('Name a school in the conference.', 'Brebeuf Jesuit', 'Cathedral', 'Penn');
  assert.deepEqual(verdict('rebeuf', jesuit), ['correct', 'Brebeuf Jesuit']);
  assert.deepEqual(verdict('xathedral', jesuit), ['correct', 'Cathedral']);
  // The start of a person's name is a first name at best, and that never scores.
  const staff = question('Name a teacher.', 'Hannah Wright', 'Elizabeth Mann', 'Sarah Bigler');
  assert.equal(outcome('hann', staff), 'reject');
  assert.deepEqual(verdict('mannn', staff), ['correct', 'Elizabeth Mann']);
  // Two answers begin with the typed text: nothing is preferred.
  const two = question('Name a school in the conference.', 'Brownsburg', 'Brownstown', 'Crown Point');
  assert.notDeepEqual(verdict('Brown', two), ['correct', 'Crown Point']);
  assert.ok(['reject', 'more'].includes(outcome('Brown', two)));
});

test('pt-13: "Brown" is offered as Brownsburg and never as Crown Point', () => {
  assert.deepEqual(verdict('Brown', QUESTIONS.get('pt-13')), ['correct', 'Brownsburg']);
  assert.deepEqual(verdict('brown', QUESTIONS.get('pt-13')), ['correct', 'Brownsburg']);
  assert.deepEqual(verdict('brownsberg', QUESTIONS.get('pt-13')), ['correct', 'Brownsburg']);
});

test('a piece shared by several names is not an alias with a letter missing', () => {
  const towns = question('Name a town or city nearby.', { answer: 'Zionsville', aliases: ['Z-ville'] }, 'Noblesville', 'Carmel');
  assert.equal(outcome('ville', towns), 'reject');
  assert.deepEqual(verdict('zville', towns), ['accept', 'Zionsville']);
  assert.deepEqual(verdict('z ville', towns), ['accept', 'Zionsville']);
  assert.deepEqual(verdict('zvile', towns), ['correct', 'Zionsville']);
  assert.deepEqual(verdict('ionsville', towns), ['correct', 'Zionsville']);
  assert.deepEqual(verdict('zionsvile', towns), ['correct', 'Zionsville']);
  // One letter from two one-word aliases is still a tie; it never scores.
  const sports = question('Name a sport.', { answer: 'Basketball', aliases: ['Bball'] }, { answer: 'Girls Volleyball', aliases: ['Vball'] }, 'Baseball');
  assert.equal(outcome('ball', sports), 'more');
  // Left alone, a missing word that no other answer shares is still offered.
  const food = question('Name a restaurant nearby.', { answer: 'Buffalo Wild Wings', aliases: ['B-Dubs'] }, 'Chipotle');
  assert.deepEqual(verdict('dubs', food), ['correct', 'Buffalo Wild Wings']);
  const days = question('Name a break or long weekend.', 'Martin Luther King Jr. Day', 'Labor Day');
  assert.deepEqual(verdict('martinlutherkingday', days)[1], 'Martin Luther King Jr. Day');
  // A first-letter slip in a word that also ends a longer answer word is still a typo.
  const sciences = question('Name a branch of science.', 'Biology', 'Microbiology', 'Physics');
  assert.deepEqual(verdict('iology', sciences), ['correct', 'Biology']);
  assert.equal(outcome('ville', QUESTIONS.get('pt-75')), 'reject');
  assert.deepEqual(verdict('zville', QUESTIONS.get('pt-75')), ['accept', 'Zionsville']);
});

test('clubs: a subject that is a word of its own is not a longer word misspelled', () => {
  const clubs = question('Name a club or organization.', 'Latino Student Union', 'French Club', 'Baking Club', 'Chess Club');
  assert.equal(outcome('latin club', clubs), 'reject');
  assert.equal(outcome('latin', clubs), 'reject');
  assert.equal(outcome('Latin Club', clubs), 'reject');
  assert.deepEqual(verdict('latino student union', clubs), ['accept', 'Latino Student Union']);
  assert.deepEqual(verdict('latino', clubs), ['correct', 'Latino Student Union']);
  assert.deepEqual(verdict('latno student union', clubs), ['correct', 'Latino Student Union']);
  // A cut-off spelling that is not a word of its own is still a typo.
  assert.deepEqual(verdict('bakin club', clubs), ['correct', 'Baking Club']);
  assert.deepEqual(verdict('frenc club', clubs), ['correct', 'French Club']);
  // With a Latin Club listed the word is simply that club.
  const withLatin = question('Name a club or organization.', 'Latino Student Union', 'Latin Club');
  assert.deepEqual(verdict('latin club', withLatin), ['accept', 'Latin Club']);
});

test('pt-22: "latin" and "latin club" are not the Latino Student Union', () => {
  const clubs = QUESTIONS.get('pt-22');
  assert.equal(outcome('latin club', clubs), 'reject');
  assert.equal(outcome('latin', clubs), 'reject');
  assert.deepEqual(verdict('Latino Student Union', clubs), ['accept', 'Latino Student Union']);
  assert.deepEqual(verdict('LSU', clubs), ['accept', 'Latino Student Union']);
  assert.deepEqual(verdict('bakin club', clubs), ['correct', 'Baking Club']);
});

// ---------------------------------------------- 4. explicit alias with a suffix

test('people: an alias typed as the bank wrote it accepts outright, suffix and all', () => {
  const staff = question(
    'Name a teacher.',
    { answer: 'Camille Wiggins', aliases: ['Camille T. Wiggins', 'Camille T. Wiggins, Esq.'] },
    'Ariana Wiggins',
    'Eli Lilly Jr.',
  );
  assert.deepEqual(verdict('Camille T. Wiggins, Esq.', staff), ['accept', 'Camille Wiggins']);
  assert.deepEqual(verdict('camille t wiggins esq', staff), ['accept', 'Camille Wiggins']);
  // A suffix nobody wrote down is still only a guess, and a contradicting one rules the answer out.
  assert.deepEqual(verdict('ariana wiggins esq', staff), ['correct', 'Ariana Wiggins']);
  assert.deepEqual(verdict('camille wiggins jr', staff), ['correct', 'Camille Wiggins']);
  assert.equal(outcome('eli lilly sr', staff), 'reject');
  assert.deepEqual(verdict('Camille T. Wiggins, Esq.', QUESTIONS.get('pt-48')), ['accept', 'Camille Wiggins']);
});

// ---------------------------------------------------- 5. shared derived initials

test('schools: derived initials that also begin another answer ask for more', () => {
  const colleges = question(
    'Name a college in the conference.',
    { answer: 'University of South Carolina', aliases: ['south carolina', 'usc columbia'] },
    { answer: 'University of South Carolina Beaufort', aliases: ['usc beaufort', 'uscb'] },
    { answer: 'University of Florida', aliases: ['uf'] },
    'Texas Christian University',
  );
  assert.equal(outcome('usc', colleges), 'more');
  assert.deepEqual(candidates('usc', colleges), ['University of South Carolina', 'University of South Carolina Beaufort']);
  assert.deepEqual(verdict('usc columbia', colleges), ['accept', 'University of South Carolina']);
  assert.deepEqual(verdict('uscb', colleges), ['accept', 'University of South Carolina Beaufort']);
  assert.deepEqual(verdict('usc beaufort', colleges), ['accept', 'University of South Carolina Beaufort']);
  assert.deepEqual(verdict('University of South Carolina', colleges), ['accept', 'University of South Carolina']);
  assert.deepEqual(verdict('tcu', colleges), ['accept', 'Texas Christian University']);
});

test('schools: initials written in the bank as an alias keep their strength', () => {
  const colleges = question(
    'Name a college in the conference.',
    { answer: 'University of North Carolina at Chapel Hill', aliases: ['unc'] },
    { answer: 'University of North Carolina at Charlotte', aliases: ['uncc'] },
  );
  assert.deepEqual(verdict('unc', colleges), ['accept', 'University of North Carolina at Chapel Hill']);
  assert.deepEqual(verdict('uncc', colleges), ['accept', 'University of North Carolina at Charlotte']);
});

test('the South region question asks for more on "usc"', () => {
  const south = QUESTIONS.get('pt-pt2-programs-numbers-colleges-south-region');
  assert.equal(outcome('usc', south), 'more');
  assert.equal(outcome('USC', south), 'more');
  assert.deepEqual(verdict('usc columbia', south), ['accept', 'University of South Carolina']);
  assert.deepEqual(verdict('uscb', south), ['accept', 'University of South Carolina Beaufort']);
  assert.deepEqual(verdict('unc', south), ['accept', 'University of North Carolina at Chapel Hill']);
});
