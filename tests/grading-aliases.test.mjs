import test from 'node:test';
import assert from 'node:assert/strict';
import { expandAnswer, STRENGTH } from '../src/grading/aliases.mjs';

const strengthOf = (keys, key) => keys.find(entry => entry.key === key)?.strength ?? null;

test('strengths are ordered from hint to exact', () => {
  assert.ok(STRENGTH.EXACT > STRENGTH.ALIAS);
  assert.ok(STRENGTH.ALIAS > STRENGTH.SHORT);
  assert.ok(STRENGTH.SHORT > STRENGTH.PARTIAL);
  assert.ok(STRENGTH.PARTIAL > STRENGTH.HINT);
});

test('person: full name, surname, nickname and first-name hint', () => {
  const keys = expandAnswer('William Griffiths', 'person');
  assert.equal(strengthOf(keys, 'williamgriffiths'), STRENGTH.EXACT);
  assert.equal(strengthOf(keys, 'billgriffiths'), STRENGTH.ALIAS);
  assert.equal(strengthOf(keys, 'griffiths'), STRENGTH.SHORT);
  assert.equal(strengthOf(keys, 'william'), STRENGTH.HINT);
  assert.equal(strengthOf(keys, 'bill'), STRENGTH.HINT);
  assert.equal(keys.find(entry => entry.key === 'william').fuzzy, false);
  assert.equal(keys.find(entry => entry.key === 'griffiths').fuzzy, true);
});

test('person: middle initials, suffixes and hyphenated surnames', () => {
  const esquire = expandAnswer('Camille T. Wiggins, Esq.', 'person');
  assert.equal(strengthOf(esquire, 'camilletwigginsesq'), STRENGTH.EXACT);
  assert.equal(strengthOf(esquire, 'camilletwiggins'), STRENGTH.ALIAS);
  assert.equal(strengthOf(esquire, 'camillewiggins'), STRENGTH.ALIAS);
  const hyphen = expandAnswer('Ariel Baker-Alfeld', 'person');
  assert.equal(strengthOf(hyphen, 'bakeralfeld'), STRENGTH.SHORT);
  assert.equal(strengthOf(hyphen, 'baker'), STRENGTH.PARTIAL);
  assert.equal(strengthOf(hyphen, 'alfeld'), STRENGTH.PARTIAL);
});

test('firstName: only the name itself and listed aliases', () => {
  const keys = expandAnswer({ answer: 'Kate', aliases: ['Katie'] }, 'firstName');
  assert.deepEqual(keys.map(entry => entry.key).sort(), ['kate', 'katie']);
  assert.deepEqual(expandAnswer('William', 'firstName').map(entry => entry.key), ['william']);
});

test('course: Roman numerals, AP prefix and acronyms', () => {
  const algebra = expandAnswer('Algebra II', 'course');
  assert.equal(strengthOf(algebra, 'algebraii'), STRENGTH.EXACT);
  assert.equal(strengthOf(algebra, 'algebra2'), STRENGTH.ALIAS);
  assert.equal(algebra.find(entry => entry.key === 'algebra2').digits, '2');
  const history = expandAnswer('AP U.S. History', 'course');
  assert.equal(strengthOf(history, 'apush'), STRENGTH.SHORT);
  assert.equal(strengthOf(history, 'ushistory'), STRENGTH.SHORT);
  const lang = expandAnswer('AP English Language and Composition (Grade 11)', 'course');
  assert.equal(strengthOf(lang, 'apenglishlanguageandcomposition'), STRENGTH.ALIAS);
});

test('street: suffix and direction are optional, ordinals become digits', () => {
  const numbered = expandAnswer('62nd Street', 'street');
  assert.equal(strengthOf(numbered, '62ndstreet'), STRENGTH.EXACT);
  assert.equal(strengthOf(numbered, '62street'), STRENGTH.ALIAS);
  assert.equal(strengthOf(numbered, '62'), STRENGTH.SHORT);
  const named = expandAnswer('N Meridian St', 'street');
  assert.equal(strengthOf(named, 'northmeridianstreet'), STRENGTH.ALIAS);
  assert.equal(strengthOf(named, 'meridian'), STRENGTH.SHORT);
});

test('donor: either partner, both orders and the family name', () => {
  const keys = expandAnswer('Aaron & Sunny Buchanan', 'donor');
  assert.equal(strengthOf(keys, 'aaronandsunnybuchanan'), STRENGTH.EXACT);
  assert.equal(strengthOf(keys, 'aaronsunnybuchanan'), STRENGTH.EXACT);
  for (const key of ['aaronbuchanan', 'sunnybuchanan', 'sunnyandaaronbuchanan', 'sunnyaaronbuchanan']) {
    assert.equal(strengthOf(keys, key), STRENGTH.ALIAS, key);
  }
  for (const key of ['buchanan', 'buchanans', 'buchananfamily']) {
    assert.equal(strengthOf(keys, key), STRENGTH.SHORT, key);
  }
  assert.equal(strengthOf(keys, 'aaron'), STRENGTH.HINT);
});

test('text types: explicit aliases, possessives, descriptors, parentheticals', () => {
  const mashed = expandAnswer({ answer: 'Mashed potatoes', aliases: ['mashed', 'mash'] }, 'generic');
  assert.equal(strengthOf(mashed, 'mashed'), STRENGTH.ALIAS);
  assert.equal(strengthOf(expandAnswer("McDonald's", 'business'), 'mcdonalds'), STRENGTH.EXACT);
  assert.equal(strengthOf(expandAnswer('Clowes Commons', 'place'), 'clowes'), STRENGTH.SHORT);
  assert.equal(strengthOf(expandAnswer('The Cheesecake Factory', 'business'), 'cheesecakefactory'), STRENGTH.ALIAS);
  const gsa = expandAnswer('Genders & Sexualities Alliance (GSA)', 'club');
  assert.equal(strengthOf(gsa, 'gsa'), STRENGTH.ALIAS);
  assert.equal(strengthOf(gsa, 'gendersandsexualitiesalliance'), STRENGTH.ALIAS);
  assert.equal(strengthOf(expandAnswer('University High School', 'school'), 'university'), STRENGTH.ALIAS);
});

test('keys are unique, frozen and the answer object is untouched', () => {
  const answer = Object.freeze({ answer: 'Sarah Bigler', tier: 'rare', aliases: Object.freeze(['S. Bigler']) });
  const keys = expandAnswer(answer, 'person');
  assert.equal(new Set(keys.map(entry => entry.key)).size, keys.length);
  assert.ok(Object.isFrozen(keys));
  assert.ok(keys.every(entry => Object.isFrozen(entry)));
});
