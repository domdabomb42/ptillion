// Keys for people and donor households: every way a name may be typed.

import { splitPartners, nicknamesFor } from './names.mjs';
import { STRENGTH } from './strength.mjs';

const PLURAL_ES_ENDING = /(?:s|x|z|ch|sh)$/;
const NOT_FUZZY = Object.freeze({ fuzzy: false });
const HOUSEHOLD_PLURAL = Object.freeze({ fuzzy: false, household: true });
const MIN_INITIALS = 2;
const COUPLE = 2;

/** "Thomas E. Black" -> "te", "Ying-Sin Chen" -> "ys". Null with fewer than two initials. */
function initialsOf(person) {
  const words = [...(person.givenParts.length ? person.givenParts : [person.given]), ...person.middle];
  const letters = words.filter(Boolean).map(word => word[0]);
  return letters.length >= MIN_INITIALS ? letters.join('') : null;
}

/** Full-name spellings. `given` tells the fuzzy matcher where the first name ends. */
function addFullNameKeys(add, person) {
  const { given, middle, surname, suffix } = person;
  const parts = { given, surname };
  const full = [given, ...middle, surname].join('');
  if (full !== surname) {
    add(full, STRENGTH.ALIAS, parts);
    add(full + suffix, STRENGTH.ALIAS, parts);
  }
  if (!given) return;
  add(given + surname, STRENGTH.ALIAS, parts);
  add(given + surname + suffix, STRENGTH.ALIAS, parts);
}

function addMiddleNameKeys(add, { middle, surname }) {
  middle.forEach((word, index) => {
    if (word.length === 1) return;
    add(middle.slice(index).join('') + surname, STRENGTH.SHORT);
    add(word, STRENGTH.HINT, NOT_FUZZY);
  });
}

function addSurnamePartKeys(add, { given, surnameParts }) {
  if (surnameParts.length < 2) return;
  for (const part of surnameParts) {
    add(part, STRENGTH.PARTIAL, NOT_FUZZY);
    add(given + part, STRENGTH.PARTIAL, NOT_FUZZY);
  }
}

/** "Eva-Maria Lemon": either half with the surname, or both joined by "and". */
function addGivenPartKeys(add, { givenParts, surname }) {
  if (givenParts.length < 2) return;
  for (const part of givenParts) {
    add(part, STRENGTH.HINT, NOT_FUZZY);
    if (part.length > 1) add(part + surname, STRENGTH.SHORT, NOT_FUZZY);
  }
  add(`${givenParts.join('and')}${surname}`, STRENGTH.ALIAS, NOT_FUZZY);
}

function addInitialKeys(add, person) {
  const { given, surname } = person;
  if (given.length > 1) add(given[0] + surname, STRENGTH.SHORT, NOT_FUZZY);
  const initials = initialsOf(person);
  if (initials) add(initials + surname, STRENGTH.SHORT, NOT_FUZZY);
}

function addNicknameKeys(add, { given, surname }) {
  for (const nickname of nicknamesFor(given)) {
    add(nickname + surname, STRENGTH.ALIAS, { given: nickname, surname });
    add(nickname, STRENGTH.HINT, NOT_FUZZY);
  }
}

export function addPersonKeys(add, person) {
  addFullNameKeys(add, person);
  add(person.surname, STRENGTH.SHORT);
  addMiddleNameKeys(add, person);
  addSurnamePartKeys(add, person);
  if (!person.given) return;
  add(person.given, STRENGTH.HINT, NOT_FUZZY);
  addGivenPartKeys(add, person);
  addInitialKeys(add, person);
  addNicknameKeys(add, person);
}

/**
 * "the Buchanans", "Buchanan family": the household. The plural is marked so
 * that the index can rank it just below a real surname: "Griffiths" is
 * William Griffiths and not the household of C. Perry Griffith.
 */
function addHouseholdKeys(add, surname) {
  add(`${surname}s`, STRENGTH.SHORT, HOUSEHOLD_PLURAL);
  if (PLURAL_ES_ENDING.test(surname)) add(`${surname}es`, STRENGTH.SHORT, HOUSEHOLD_PLURAL);
  add(`${surname}family`, STRENGTH.SHORT, NOT_FUZZY);
}

const givenNames = person => [person.given, ...person.middle].join('');

/** Both partners in either order, with or without "and" between them. */
function addCoupleKeys(add, [first, second], sharedSurname) {
  const lead = person => (sharedSurname ? givenNames(person) : givenNames(person) + person.surname);
  const orders = [[lead(first), givenNames(second) + second.surname], [lead(second), givenNames(first) + first.surname]];
  for (const [left, right] of orders) {
    add(left + right, STRENGTH.ALIAS);
    add(`${left}and${right}`, STRENGTH.ALIAS);
  }
}

export function addDonorKeys(add, text) {
  const { persons, sharedSurname, family } = splitPartners(text);
  persons.forEach(person => addPersonKeys(add, person));
  new Set(persons.map(person => person.surname)).forEach(surname => addHouseholdKeys(add, surname));
  // "The Markov Family" typed without "the" is still that exact entry.
  if (family) persons.forEach(person => add(`${person.surname}family`, STRENGTH.ALIAS, NOT_FUZZY));
  if (persons.length === COUPLE) addCoupleKeys(add, persons, sharedSurname);
}
