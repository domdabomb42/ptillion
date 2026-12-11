// Unit tests for the hardening rules, on small hand-made questions so they
// do not depend on the contents of the real bank.

import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { grade } from '../src/grading/index.mjs';
import { singularize } from '../src/grading/normalize.mjs';
import { normalizeTokens, exactSignature } from '../src/grading/text.mjs';
import { policyFor } from '../src/grading/types.mjs';
import { expandAnswer } from '../src/grading/aliases.mjs';
import { firstNameTypoAllowed } from '../src/grading/name-fuzzy.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';

const question = (text, ...names) => ({ text, answers: names.map(answer => ({ answer, tier: 'rare' })) });
const outcome = (input, q) => grade(input, q).outcome;
const answer = (input, q) => grade(input, q).answer;

test('singularize folds plurals and leaves non-plurals alone', () => {
  assert.deepEqual(['stories', 'potatoes', 'teams', 'boxes'].map(singularize), ['story', 'potato', 'team', 'box']);
  assert.deepEqual(['business', 'calculus', 'analysis', 'us', 'gas'].map(singularize), ['business', 'calculus', 'analysis', 'us', 'gas']);
});

test('course tokens: initialisms merge, phrases and abbreviations expand', () => {
  const course = policyFor('course');
  assert.deepEqual(normalizeTokens('AP U.S. History', course), ['ap', 'us', 'history']);
  assert.deepEqual(normalizeTokens('United States History', course), ['us', 'history']);
  assert.deepEqual(normalizeTokens('Intro to Biochem', course), ['introduction', 'to', 'biochemistry']);
  assert.deepEqual(normalizeTokens('English 1+', course), ['english', '1', 'plus']);
  assert.equal(exactSignature(normalizeTokens('AP Calculus BC', course), course), 'bc');
  assert.equal(exactSignature(normalizeTokens('Algebra II', course), course), '2');
});

test('people: a typo in the first name is not forgiven when it could be someone else', () => {
  const staff = question('Name a teacher.', 'Abby Stewart', 'Charlie Stewart', 'Amy Schmidt', 'Jamie Salatich', 'Ariana Wiggins', 'Sam Wiggins', 'Sarah Bigler');
  assert.equal(outcome('amy stewart', staff), 'reject');
  assert.equal(outcome('abby schmidt', staff), 'reject');
  assert.equal(outcome('amy salatich', staff), 'reject');
  assert.equal(answer('sarha bigler', staff), 'Sarah Bigler');
  assert.equal(outcome('sarha bigler', staff), 'correct');
  assert.equal(answer('arianna wiggins', staff), 'Ariana Wiggins');
  assert.equal(answer('abby stewrat', staff), 'Abby Stewart');
  assert.equal(outcome('stewart', staff), 'more');
});

test('people: initials, hyphenated first names and generation suffixes', () => {
  const donors = { type: 'donor', text: 'Name a donor.', answers: [
    { answer: 'Thomas E. Black Jr.', tier: 'rare' }, { answer: 'John Burns', tier: 'rare' },
    { answer: 'John E. Burns III', tier: 'rare' }, { answer: 'Jeff-Amy Risinger', tier: 'rare' },
    { answer: 'CARMEN/Clinton Sharp', tier: 'rare' }, { answer: 'C. Perry Griffith', tier: 'rare' },
    { answer: 'William Griffiths', tier: 'rare' },
  ] };
  assert.equal(answer('t.e. black', donors), 'Thomas E. Black Jr.');
  assert.equal(answer('te black', donors), 'Thomas E. Black Jr.');
  assert.equal(outcome('thomas black sr', donors), 'reject');
  assert.equal(answer('thomas black jr', donors), 'Thomas E. Black Jr.');
  assert.equal(answer('john burns iii', donors), 'John E. Burns III');
  assert.equal(answer('john burns', donors), 'John Burns');
  assert.equal(answer('amy risinger', donors), 'Jeff-Amy Risinger');
  assert.equal(answer('jeff and amy risinger', donors), 'Jeff-Amy Risinger');
  assert.equal(answer('clinton sharp', donors), 'CARMEN/Clinton Sharp');
  assert.deepEqual([outcome('griffiths', donors), answer('griffiths', donors)], ['accept', 'William Griffiths']);
  assert.equal(answer('the griffiths', donors), 'William Griffiths');
});

test('household plural keys report SHORT and are flagged for the index', () => {
  const plural = expandAnswer('Aaron & Sunny Buchanan', 'donor').find(entry => entry.key === 'buchanans');
  assert.equal(plural.household, true);
  assert.equal(plural.fuzzy, false);
});

test('first-name questions: spelling variants yes, different names no', () => {
  assert.equal(firstNameTypoAllowed('abbey', 'abby', 1), true);
  assert.equal(firstNameTypoAllowed('sara', 'sarah', 1), true);
  assert.equal(firstNameTypoAllowed('micheal', 'michael', 1), true);
  assert.equal(firstNameTypoAllowed('bryan', 'ryan', 1), false);
  assert.equal(firstNameTypoAllowed('lora', 'lori', 1), false);
  assert.equal(firstNameTypoAllowed('hether', 'heather', 1), true);
  const names = { type: 'firstName', text: 'Name a first name shared by teachers.', answers: [{ answer: 'Ryan', tier: 'rare' }, { answer: 'Abby', tier: 'rare' }] };
  assert.equal(outcome('bryan', names), 'reject');
  assert.equal(outcome('gabby', names), 'reject');
  assert.deepEqual([outcome('abbey', names), answer('abbey', names)], ['correct', 'Abby']);
});

test('courses: designators and levels are never fuzzed, AP siblings do not tie', () => {
  const math = question('Name a math class.', 'AP Calculus BC', 'AP Calculus I', 'Algebra I', 'Algebra II', 'Mathematics Seminar');
  assert.equal(outcome('AP Calculus AB', math), 'reject');
  assert.equal(outcome('Calc AB', math), 'reject');
  assert.equal(answer('ap calc bc', math), 'AP Calculus BC');
  assert.equal(answer('Alg 2', math), 'Algebra II');
  assert.equal(outcome('Alg', math), 'more');
  assert.equal(answer('Math Seminar', math), 'Mathematics Seminar');
  assert.equal(outcome('Math', math), 'reject');
  const science = question('Name a science class.', 'Chemistry', 'AP Chemistry', 'Advanced Interdisciplinary Studies I', 'Advanced Interdisciplinary Studies II', 'Environmental Science');
  assert.deepEqual([outcome('chemisty', science), answer('chemisty', science)], ['correct', 'Chemistry']);
  assert.deepEqual([outcome('ap chemisty', science), answer('ap chemisty', science)], ['correct', 'AP Chemistry']);
  assert.equal(answer('AIS 2', science), 'Advanced Interdisciplinary Studies II');
  assert.equal(outcome('AIS', science), 'more');
  assert.equal(outcome('Science', science), 'reject');
  const english = question('Name an English class.', 'English I', 'English I Plus');
  assert.equal(answer('English 1+', english), 'English I Plus');
  assert.equal(answer('English 1', english), 'English I');
});

test('schools: generic words ask for more, short names and typos still resolve', () => {
  const schools = question('Name a school in the conference.', 'North Central', 'Bishop Chatard', 'Shortridge', 'Brebeuf Jesuit', 'Mt. Vernon', 'International School of Indiana', 'Anderson Preparatory Academy');
  for (const word of ['Central', 'North', 'Bishop', 'Indiana']) assert.equal(outcome(word, schools), 'more', word);
  assert.equal(grade('Central', schools).answer, undefined);
  assert.equal(outcome('North Central', schools), 'accept');
  assert.deepEqual([outcome('Chatard', schools), answer('Chatard', schools)], ['correct', 'Bishop Chatard']);
  assert.deepEqual([outcome('Chatterd', schools), answer('Chatterd', schools)], ['correct', 'Bishop Chatard']);
  assert.deepEqual([outcome('Indianapolis Shortridge', schools), answer('Indianapolis Shortridge', schools)], ['correct', 'Shortridge']);
  assert.equal(answer('Brebeuf Jesuit Prep', schools), 'Brebeuf Jesuit');
  assert.equal(answer('Mount Vernon', schools), 'Mt. Vernon');
  assert.equal(answer('ISI', schools), 'International School of Indiana');
  assert.equal(answer('Anderson Prep', schools), 'Anderson Preparatory Academy');
});

test('numbers typed separately never merge into one number', () => {
  const streets = question('Name a street near campus.', '62nd Street', '65th Street', 'Haver Way');
  for (const input of ['6 2', '6th and 2nd', 'sixth and second', '6th street 5th street']) assert.equal(outcome(input, streets), 'reject', input);
  assert.equal(answer('sixty second', streets), '62nd Street');
  assert.equal(answer('62', streets), '62nd Street');
  assert.equal(outcome('way', streets), 'more');
  const clubs = question('Name a club or organization.', 'Studio 72');
  assert.equal(outcome('studio 7 2', clubs), 'reject');
  assert.equal(outcome('studio72', clubs), 'accept');
});

test('text types: prompt words are generic, wrong descriptors and added suffixes are confirmed', () => {
  const potatoes = question('Name a way to prepare potatoes', 'Baked potato', 'Gnocchi');
  assert.equal(outcome('potato', potatoes), 'more');
  assert.equal(outcome('baked potato', potatoes), 'accept');
  const places = question('Name a building on campus.', 'Hilbert Early Education Center', 'Clowes Commons', 'Ruth Lilly Science Center');
  assert.deepEqual([outcome('hilbert hall', places), answer('hilbert hall', places)], ['correct', 'Hilbert Early Education Center']);
  assert.equal(outcome('education', places), 'more');
  assert.equal(answer('early education center', places), 'Hilbert Early Education Center');
  assert.deepEqual([outcome('ruth lily', places), answer('ruth lily', places)], ['correct', 'Ruth Lilly Science Center']);
  const players = question('Name an MVP.', 'LeBron James');
  assert.equal(outcome('lebron james', players), 'accept');
  assert.equal(outcome('lebron james jr', players), 'correct');
  const sports = question('Name a sport.', 'Boys Volleyball', 'Girls Volleyball', 'Swimming & Diving', 'Football');
  assert.deepEqual([outcome('girls voleyball', sports), answer('girls voleyball', sports)], ['correct', 'Girls Volleyball']);
  assert.equal(outcome('voleyball', sports), 'more');
  assert.equal(answer('swim team', sports), 'Swimming & Diving');
  assert.equal(answer('varsity football', sports), 'Football');
});

test('text that folds to noise is rejected', () => {
  const donors = { type: 'donor', text: 'Name a donor.', answers: [{ answer: 'Nancy Dunn', tier: 'rare' }] };
  assert.equal(grade('Ω中ж жñ øüñ🍕中ñ😀øß', donors).reason, 'unreadable');
  assert.equal(outcome('Nancy Dünn', donors), 'accept');
});

test('grading the largest question stays well under 5 ms once compiled', () => {
  const largest = [...PARK_TUDOR_QUESTIONS].sort((a, b) => b.answers.length - a.answers.length)[0];
  const LIMIT_MS = 5;
  const REPEATS = 5;
  grade('warm up', largest);
  for (const input of ['jon smith', 'eli lily', 'the buchanans', 'zzzzzzzzzzzz', 'john burns iii', 'x'.repeat(200)]) {
    const fastest = Math.min(...Array.from({ length: REPEATS }, () => {
      const started = performance.now();
      grade(input, largest);
      return performance.now() - started;
    }));
    assert.ok(fastest < LIMIT_MS, `${input.slice(0, 20)} took ${fastest.toFixed(2)} ms`);
  }
});

test('a lone letter left after stop words names nothing: "U of A" is not "The U"', () => {
  const colleges = {
    text: 'Name a college a Park Tudor graduate attends.',
    type: 'school',
    answers: [
      { answer: 'University of Miami', tier: 'rare', aliases: ['U', 'The U'] },
      { answer: 'University of Arizona', tier: 'rare' },
      { answer: 'Indiana University', tier: 'rare' },
    ],
  };
  assert.notEqual(answer('U of A', colleges), 'University of Miami');
  assert.notEqual(answer('u of a', colleges), 'University of Miami');
  assert.equal(answer('The U', colleges), 'University of Miami');
  assert.equal(answer('U', colleges), 'University of Miami');
  assert.equal(answer('University of Arizona', colleges), 'University of Arizona');
});
