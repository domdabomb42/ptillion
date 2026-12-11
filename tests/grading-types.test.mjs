import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER_TYPES, inferType, policyFor } from '../src/grading/types.mjs';
// Every scan below covers the served questions and the ones that are built but no longer served
// (tests/bank-retired-questions.mjs), the same 320 questions these lists were written against.
import { LIVE_AND_RETIRED as PARK_TUDOR_QUESTIONS } from './bank-retired-questions.mjs';

const byId = id => PARK_TUDOR_QUESTIONS.find(q => q.id === id);

test('the contract lists thirteen answer types', () => {
  assert.deepEqual([...ANSWER_TYPES].sort(), [
    'business', 'city', 'club', 'course', 'donor', 'event', 'firstName',
    'generic', 'person', 'place', 'school', 'sport', 'street',
  ]);
});

test('an explicit valid type wins and an invalid one is ignored', () => {
  assert.equal(inferType({ type: 'street', category: 'Academics', text: 'Name a class' }), 'street');
  assert.equal(inferType({ type: 'bogus', category: 'Academics', text: 'Name a Park Tudor math class.' }), 'course');
});

test('type is inferred from the question text', () => {
  const cases = [
    ['Name a Park Tudor faculty member whose first name starts with A.', 'person'],
    ['Name a Park Tudor faculty member whose last name ends with T.', 'person'],
    ['Name a first name shared by at least two Park Tudor faculty members.', 'firstName'],
    ['Name a school Park Tudor plays in boys basketball.', 'school'],
    ['Name a school in the PAAC Conference.', 'school'],
    ['Name a Park Tudor math class.', 'course'],
    ['Name a Park Tudor club or organization.', 'club'],
    ['Name a Park Tudor sport.', 'sport'],
    ['Name a Park Tudor building.', 'place'],
    ['Name a restaurant within 5 miles of Park Tudor.', 'business'],
    ['Name a street within 3 miles of Park Tudor.', 'street'],
    ['Name a town or city within 30 minutes of Park Tudor.', 'city'],
    ['Name a Park Tudor donor.', 'donor'],
    ['Name a Park Tudor school break or long weekend.', 'event'],
    ['Name a Park Tudor math teacher.', 'person'],
    ['Name a current Park Tudor coach.', 'person'],
    ['Name a Park Tudor Head of School.', 'person'],
    ['Name a Park Tudor employee who attended Park Tudor.', 'person'],
    ['Name a way to prepare potatoes', 'generic'],
  ];
  for (const [text, type] of cases) assert.equal(inferType({ text }), type, text);
});

test('category is the fallback when the text says nothing', () => {
  assert.equal(inferType({ category: 'Faculty & Staff' }), 'person');
  assert.equal(inferType({ category: 'First Names', text: '' }), 'person');
  assert.equal(inferType({ category: 'Last Names' }), 'person');
  assert.equal(inferType({ category: 'Academics' }), 'course');
  assert.equal(inferType({ category: '' }), 'generic');
  assert.equal(inferType({}), 'generic');
});

const ORIGINAL_ID = /^pt-\d+$/;

test('every bank question infers the type it declares, and only a declared generic is generic', () => {
  for (const question of PARK_TUDOR_QUESTIONS) {
    assert.ok([...ANSWER_TYPES].includes(question.type), question.id);
    assert.equal(inferType(question), question.type, question.id);
    // The 79 original questions are never generic; 48 pack questions declare it (award categories, years).
    if (ORIGINAL_ID.test(question.id)) assert.notEqual(inferType(question), 'generic', question.id);
  }
  assert.equal(PARK_TUDOR_QUESTIONS.filter(question => inferType(question) === 'generic').length, 48);
  assert.equal(inferType(byId('pt-66')), 'firstName');
  assert.equal(inferType(byId('pt-67')), 'school');
  assert.equal(inferType(byId('pt-23')), 'sport');
  assert.equal(inferType(byId('pt-27')), 'event');
  assert.equal(inferType(byId('pt-65')), 'person');
});

test('policies are frozen and describe each type', () => {
  for (const type of ANSWER_TYPES) {
    const policy = policyFor(type);
    assert.ok(Object.isFrozen(policy), type);
    assert.ok(['person', 'donor', 'firstName', 'text'].includes(policy.family), type);
  }
  assert.equal(policyFor('course').roman, true);
  assert.equal(policyFor('course').levelStrict, true);
  assert.equal(policyFor('street').roman, false);
  assert.equal(policyFor('person').family, 'person');
  assert.equal(policyFor('nonsense').family, 'text');
});
