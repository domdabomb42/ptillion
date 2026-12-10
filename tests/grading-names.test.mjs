import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePersonName,
  splitPartners,
  nicknamesFor,
  isKnownGivenName,
  TITLES,
  SUFFIXES,
} from '../src/grading/names.mjs';

test('plain first and last names', () => {
  const name = parsePersonName('Sarah Bigler');
  assert.equal(name.given, 'sarah');
  assert.equal(name.surname, 'bigler');
  assert.deepEqual(name.middle, []);
  assert.equal(name.suffix, '');
  assert.ok(Object.isFrozen(name));
});

test('titles are stripped and recorded', () => {
  for (const title of ['Mr', 'Ms.', 'Mrs', 'Dr.', 'Coach', 'Prof.']) {
    const name = parsePersonName(`${title} Chris Front`);
    assert.equal(name.given, 'chris', title);
    assert.equal(name.surname, 'front', title);
    assert.equal(name.titles.length, 1, title);
  }
  assert.ok(TITLES.has('coach'));
});

test('suffixes are stripped with or without a comma', () => {
  assert.equal(parsePersonName('Thomas E. Black Jr.').suffix, 'jr');
  assert.equal(parsePersonName('Thomas E. Black Jr.').surname, 'black');
  assert.deepEqual(parsePersonName('Thomas E. Black Jr.').middle, ['e']);
  const esquire = parsePersonName('Camille T. Wiggins, Esq.');
  assert.equal(esquire.given, 'camille');
  assert.equal(esquire.surname, 'wiggins');
  assert.equal(esquire.suffix, 'esq');
  assert.equal(parsePersonName('John E. Burns III').surname, 'burns');
  assert.ok(SUFFIXES.has('sr'));
});

test('initials collapse to one given name', () => {
  for (const raw of ['T.J. Gee', 'TJ Gee', 'T J Gee', 'T. J. Gee']) {
    assert.equal(parsePersonName(raw).given, 'tj', raw);
    assert.equal(parsePersonName(raw).surname, 'gee', raw);
  }
  assert.equal(parsePersonName("M. O'Malley").given, 'm');
  assert.equal(parsePersonName("M. O'Malley").surname, 'omalley');
  const pete = parsePersonName('C. W. "Pete" Adams III');
  assert.equal(pete.given, 'cw');
  assert.deepEqual(pete.middle, ['pete']);
  assert.equal(pete.surname, 'adams');
});

test('hyphenated and multi-word surnames', () => {
  const hyphen = parsePersonName('Ariel Baker-Alfeld');
  assert.equal(hyphen.surname, 'bakeralfeld');
  assert.deepEqual(hyphen.surnameParts, ['baker', 'alfeld']);
  const multi = parsePersonName('Cassie Nelson Craig');
  assert.equal(multi.given, 'cassie');
  assert.deepEqual(multi.middle, ['nelson']);
  assert.equal(multi.surname, 'craig');
  const given = parsePersonName('Eva-Maria Lemon');
  assert.equal(given.given, 'evamaria');
  assert.deepEqual(given.givenParts, ['eva', 'maria']);
});

test('"Last, First" is reordered', () => {
  const name = parsePersonName('Wiggins, Camille');
  assert.equal(name.given, 'camille');
  assert.equal(name.surname, 'wiggins');
});

test('parentheticals and accents are ignored', () => {
  assert.equal(parsePersonName('Laura (Buonanno) Isaacson').surname, 'isaacson');
  assert.equal(parsePersonName('José Valencia').given, 'jose');
});

test('nickname table is symmetric and bounded', () => {
  assert.ok(nicknamesFor('bill').includes('william'));
  assert.ok(nicknamesFor('william').includes('bill'));
  assert.ok(nicknamesFor('liz').includes('elizabeth'));
  assert.ok(nicknamesFor('liz').includes('beth'));
  assert.ok(nicknamesFor('mike').includes('michael'));
  assert.ok(nicknamesFor('kate').includes('katie'));
  assert.ok(nicknamesFor('katie').includes('katherine'));
  assert.ok(!nicknamesFor('bill').includes('bill'));
  assert.deepEqual(nicknamesFor('zzyzx'), []);
  assert.equal(isKnownGivenName('katie'), true);
  assert.equal(isKnownGivenName('zzyzx'), false);
});

test('donor couples share a surname', () => {
  const couple = splitPartners('Aaron & Sunny Buchanan');
  assert.equal(couple.persons.length, 2);
  assert.deepEqual(couple.persons.map(p => p.given), ['aaron', 'sunny']);
  assert.deepEqual(couple.persons.map(p => p.surname), ['buchanan', 'buchanan']);
  assert.equal(couple.sharedSurname, true);
  const worded = splitPartners('Amy and Nick Lemen');
  assert.deepEqual(worded.persons.map(p => p.given), ['amy', 'nick']);
  const initials = splitPartners('T. J. & Megan Woodard');
  assert.deepEqual(initials.persons.map(p => p.given), ['tj', 'megan']);
  assert.deepEqual(initials.persons.map(p => p.surname), ['woodard', 'woodard']);
});

test('donor partners with different surnames stay separate', () => {
  const pair = splitPartners('David Noling & Victoria Bailey');
  assert.deepEqual(pair.persons.map(p => p.surname), ['noling', 'bailey']);
  assert.equal(pair.sharedSurname, false);
});

test('title-only partners and families collapse to one entry', () => {
  const titled = splitPartners('Dr. and Mrs. Chris Leagre');
  assert.equal(titled.persons.length, 1);
  assert.equal(titled.persons[0].given, 'chris');
  assert.equal(titled.persons[0].surname, 'leagre');
  const family = splitPartners('The Risinger Family');
  assert.equal(family.persons.length, 1);
  assert.equal(family.persons[0].surname, 'risinger');
  assert.equal(family.family, true);
  const single = splitPartners('Aaron Cohn');
  assert.equal(single.persons.length, 1);
  assert.equal(single.family, false);
});
