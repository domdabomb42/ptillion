// What a typed first initial may stand for in a name answer.

import { parsePersonName, splitPartners, nicknamesFor } from './names.mjs';
import { tokenize } from './normalize.mjs';
import { damerauLevenshtein, allowanceFor } from './distance.mjs';

const personsOf = (text, family) => (family === 'donor' ? splitPartners(text).persons : [parsePersonName(text)]);

/** A first name this short may be initials run together ("TJ"), so each letter counts. */
const INITIALS_LENGTH = 2;

/** Every name a person goes by: first name and its parts, middle names, nicknames. */
function givenNamesOf(person) {
  if (!person.given) return [];
  const runTogether = person.given.length === INITIALS_LENGTH ? [...person.given] : [];
  return [person.given, ...person.givenParts, ...person.middle, ...nicknamesFor(person.given), ...runTogether];
}

/** Letters written as initials in the name itself: "D. J. White" -> ['d', 'j']. */
const writtenInitials = name => tokenize(name).filter(word => word.length === 1);

/**
 * nameProfile('Amy Schmidt', [], 'person') -> { initials: Set {'a'}, surnames: ['schmidt'] }.
 * The answer and its aliases all count, so an initial of an alias never
 * contradicts. initials is empty for an entry with no first name.
 */
export function nameProfile(text, aliases, family) {
  const persons = [text, ...aliases].flatMap(name => personsOf(name, family));
  const hasGivenName = persons.some(person => person.given);
  const initials = new Set([
    ...persons.flatMap(givenNamesOf).filter(Boolean).map(name => name[0]),
    ...(hasGivenName ? [text, ...aliases].flatMap(writtenInitials) : []),
  ]);
  const surnames = new Set(persons.flatMap(person => [person.surname, ...person.surnameParts]).filter(Boolean));
  return Object.freeze({ initials, surnames: Object.freeze([...surnames]) });
}

function isNear(typed, target) {
  const allowance = allowanceFor(Math.min(typed.length, target.length));
  return damerauLevenshtein(typed, target, allowance) <= allowance;
}

export const INITIAL = Object.freeze({ RIGHT: 'right', WRONG: 'wrong', NONE: 'none' });

/**
 * How a typed initial and surname sit with one name answer.
 * RIGHT  the surname, with an initial of one of the answer's first names
 * WRONG  the surname, with an initial of none of them: "T Schmidt" is not
 *        Amy Schmidt
 * NONE   nothing to judge: no initial was typed, the answer has no first
 *        name, or the rest is not its surname, so the letter may simply be
 *        part of the name ("D Angello" for D'Angelo)
 */
export function initialVerdict(initial, profile) {
  if (!initial || !profile || !profile.initials.size) return INITIAL.NONE;
  if (!profile.surnames.some(surname => isNear(initial.rest, surname))) return INITIAL.NONE;
  return profile.initials.has(initial.letter) ? INITIAL.RIGHT : INITIAL.WRONG;
}
