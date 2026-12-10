// A derived initialism never outranks the same letters written as a real word
// of another answer, and a dotted abbreviation reads the same as an undotted one.

import test from 'node:test';
import assert from 'node:assert/strict';
import { grade } from '../src/grading/index.mjs';
import { expandAnswer, STRENGTH } from '../src/grading/aliases.mjs';
import { normalizeTokens } from '../src/grading/text.mjs';
import { policyFor } from '../src/grading/types.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';

const question = (type, answers) => Object.freeze({
  id: 'test', type, text: '', answers: answers.map(answer => (typeof answer === 'string' ? { answer, tier: 'plankton' } : answer)),
});

const HONORS = question('generic', [
  { answer: 'NBA All-Star', tier: 'plankton', aliases: ['All-Star', 'NBA All Star selection'] },
  'NBA Defensive Player of the Year',
  'NBA All-Rookie Team',
  'NBA All-Defensive Team',
  'National Book Award',
  'Grammy Award',
]);

test('a derived acronym that is a leading word of other answers asks for more', () => {
  const result = grade('nba', HONORS);
  assert.equal(result.outcome, 'more');
  assert.ok(result.candidates.includes('NBA All-Star'));
  assert.ok(result.candidates.includes('NBA All-Defensive Team'));
  assert.equal(grade('NBA', HONORS).outcome, 'more');
  assert.equal(grade('n.b.a.', HONORS).outcome, 'more');
});

test('the colliding answers still score when typed in full', () => {
  assert.deepEqual(
    [grade('National Book Award', HONORS).outcome, grade('National Book Award', HONORS).answer],
    ['accept', 'National Book Award'],
  );
  assert.equal(grade('nba all star', HONORS).answer, 'NBA All-Star');
  assert.equal(grade('nba all-defensive team', HONORS).answer, 'NBA All-Defensive Team');
});

test('a derived acronym with no sibling word behind it still scores', () => {
  const alone = question('generic', ['National Book Award', 'Grammy Award', 'Caldecott Medal']);
  const result = grade('nba', alone);
  assert.deepEqual([result.outcome, result.answer], ['accept', 'National Book Award']);
  const clubs = question('club', ['Black Student Union', 'Model United Nations', 'Student Council']);
  assert.deepEqual([grade('bsu', clubs).outcome, grade('bsu', clubs).answer], ['accept', 'Black Student Union']);
});

test('the collision is a word anywhere in the sibling, not only its first word', () => {
  const awards = question('generic', ['Most Valuable Player', 'All-Star Game MVP', 'Finals MVP trophy']);
  const result = grade('mvp', awards);
  assert.equal(result.outcome, 'more');
  assert.ok(result.candidates.includes('All-Star Game MVP'));
});

test('an explicit bank alias still beats a sibling word', () => {
  const aliased = question('generic', [
    'NBA All-Star',
    'NBA All-Rookie Team',
    { answer: 'National Book Award', tier: 'deepcut', aliases: ['NBA'] },
  ]);
  const result = grade('nba', aliased);
  assert.deepEqual([result.outcome, result.reason, result.answer], ['accept', 'alias', 'National Book Award']);
  const bracketed = question('club', ['GSA Leadership Board', 'Genders & Sexualities Alliance (GSA)']);
  assert.deepEqual(
    [grade('gsa', bracketed).outcome, grade('gsa', bracketed).answer],
    ['accept', 'Genders & Sexualities Alliance (GSA)'],
  );
});

test('a sibling that is the typed word outright wins over the derived acronym', () => {
  const leagues = question('generic', ['National Book Award', 'NBA', 'NBA All-Star']);
  const result = grade('nba', leagues);
  assert.deepEqual([result.outcome, result.answer], ['accept', 'NBA']);
});

test('school acronyms built from the full name obey the same rule', () => {
  const schools = question('school', ['International School of Indiana', 'ISI Montessori Northside', 'Brebeuf Jesuit']);
  assert.equal(grade('isi', schools).outcome, 'more');
  // A sibling whose whole name is the typed word is the better reading.
  const named = question('school', ['International School of Indiana', 'ISI Academy', 'Brebeuf Jesuit']);
  assert.notEqual(grade('isi', named).answer, 'International School of Indiana');
  const unshared = question('school', ['International School of Indiana', 'Brebeuf Jesuit']);
  assert.equal(grade('isi', unshared).answer, 'International School of Indiana');
});

test('derived acronym keys are marked, explicit ones are not', () => {
  const derived = expandAnswer('National Book Award', 'generic').find(entry => entry.key === 'nba');
  assert.equal(derived.strength, STRENGTH.SHORT);
  assert.equal(derived.derived, true);
  const explicit = expandAnswer({ answer: 'National Book Award', aliases: ['NBA'] }, 'generic').find(entry => entry.key === 'nba');
  assert.equal(explicit.strength, STRENGTH.ALIAS);
  assert.notEqual(explicit.derived, true);
});

test('a dotted abbreviation is one word, whatever single letter stands next to it', () => {
  const course = policyFor('course');
  assert.deepEqual(normalizeTokens('A U.S. History', course), normalizeTokens('A US History', course));
  assert.deepEqual(normalizeTokens('U.S. History', course), ['us', 'history']);
  assert.deepEqual(normalizeTokens('U.S History', course), ['us', 'history']);
  assert.deepEqual(normalizeTokens('A.P. U.S. History', course), ['ap', 'us', 'history']);
  // Spaced initials and a possessive keep reading as one run, as before.
  assert.deepEqual(normalizeTokens('U S History', course), ['us', 'history']);
  assert.deepEqual(normalizeTokens('U. S. History', course), ['us', 'history']);
  assert.deepEqual(normalizeTokens("B.J.'s Brewhouse", policyFor('business')), ['bjs', 'brewhouse']);
});

test('pt-20: a dotted and an undotted near miss grade alike', () => {
  const socialStudies = PARK_TUDOR_QUESTIONS.find(entry => entry.id === 'pt-20');
  const undotted = grade('A US History', socialStudies);
  assert.deepEqual([undotted.outcome, undotted.answer], ['correct', 'AP U.S. History']);
  for (const typed of ['A U.S. History', 'a u.s. history', 'A U.S History', 'A U.S. Hist']) {
    const plain = grade(typed.replaceAll('.', ''), socialStudies);
    const dotted = grade(typed, socialStudies);
    assert.deepEqual([dotted.outcome, dotted.answer], [plain.outcome, plain.answer], typed);
  }
  const dotted = grade('A U.S. History', socialStudies);
  assert.deepEqual([dotted.outcome, dotted.answer], ['correct', 'AP U.S. History']);
  assert.deepEqual(
    [grade('U.S. History', socialStudies).outcome, grade('U.S. History', socialStudies).answer],
    ['accept', 'U.S. History'],
  );
  assert.equal(grade('A.P. U.S. History', socialStudies).answer, 'AP U.S. History');
});
