// Rules for when a typo in a person's name may still be matched.

import { damerauLevenshtein, allowanceFor, MIN_FUZZY_LENGTH } from './distance.mjs';
import { isKnownGivenName, nicknamesFor } from './names.mjs';

/** How far the split between first name and surname may drift in the typed key. */
const SPLIT_DRIFT = 2;
/** First names this long are rarely one edit away from a different name. */
const LONG_GIVEN_NAME = 6;
/** Edits forgiven in a first name when another answer has the same surname. */
const SHARED_SURNAME_EDITS = 1;
const REPEATED_LETTER = /(.)\1+/g;
const Y_SOUND_ENDING = /(?:ey|ie|ee|i)$/;
const SILENT_FINAL_H = /([aeiou])h$/;

const distanceWithin = (typed, target, limit) => damerauLevenshtein(typed, target, limit) <= limit;

/**
 * True when the typed key splits into a first name and a rest that are each
 * close enough. First names shorter than the fuzzy minimum must match exactly.
 */
function partsAreClose(typed, given, rest, { givenEdits, sameInitial }) {
  if (sameInitial && typed[0] !== given[0]) return false;
  const middle = typed.length - rest.length;
  for (let drift = -SPLIT_DRIFT; drift <= SPLIT_DRIFT; drift++) {
    const split = middle + drift;
    if (split < MIN_FUZZY_LENGTH || split >= typed.length) continue;
    const restAllowance = allowanceFor(Math.min(typed.length - split, rest.length));
    if (distanceWithin(typed.slice(0, split), given, givenEdits) && distanceWithin(typed.slice(split), rest, restAllowance)) return true;
  }
  return false;
}

/**
 * May `typed` be corrected to this name key? The first name is what tells two
 * people with one surname apart, so a typo there is held to a stricter rule:
 * never in a first name under four letters ("Amy" is not "Jamie"), and when
 * the surname is shared only a single slip that keeps the initial
 * ("Arianna" for Ariana, never "Mandi" for Sandi).
 */
export function nameTypoAllowed(typed, entry, compiled) {
  const { given, surname, key } = entry;
  if (!given) return true;
  if (typed.startsWith(given)) return true;
  if (given.length < MIN_FUZZY_LENGTH) return false;
  const sharers = new Set((compiled.keyIndex.get(surname) ?? []).map(hit => hit.answerIndex));
  const rule = sharers.size > 1
    ? { givenEdits: SHARED_SURNAME_EDITS, sameInitial: true }
    : { givenEdits: allowanceFor(typed.length), sameInitial: false };
  return partsAreClose(typed, given, key.slice(given.length), rule);
}

/** Spelling-insensitive shape of a first name: "Abbey", "Abbi" and "Abby" share one. */
function nameShape(name) {
  return name.replace(REPEATED_LETTER, '$1').replace(Y_SOUND_ENDING, 'y').replace(SILENT_FINAL_H, '$1');
}

const sortedLetters = word => [...word].sort().join('');

/**
 * On a first-name question a typo must not turn one name into another
 * ("Bryan" is not "Ryan"). Allowed: the same name spelled differently, two
 * letters swapped, or one slip in a long name that is not itself a known name.
 */
export function firstNameTypoAllowed(typed, target, distance) {
  if (nameShape(typed) === nameShape(target)) return true;
  if (distance !== 1) return false;
  if (typed.length === target.length && sortedLetters(typed) === sortedLetters(target)) return true;
  if (Math.min(typed.length, target.length) < LONG_GIVEN_NAME) return false;
  return !isKnownGivenName(typed) || nicknamesFor(target).includes(typed);
}
