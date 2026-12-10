// Typo tolerance. A fuzzy match is only ever a suggestion to confirm.

import { damerauLevenshtein, allowanceFor } from './distance.mjs';
import { isKnownGivenName } from './names.mjs';
import { letterMask } from './compile.mjs';
import { STRENGTH } from './strength.mjs';
import { cappedBySuffix } from './match.mjs';
import { nameTypoAllowed, firstNameTypoAllowed } from './name-fuzzy.mjs';
import { initialVerdict, INITIAL } from './initials.mjs';
import {
  answersBeginning, frontIsLocked, changesFront, extendsWholeWord, isSharedFragment, leadingWordVerdict,
} from './fragments.mjs';

/** The winner must be at least this many edits closer than the runner-up. */
const FUZZY_MARGIN = 1;
/** One edit changes at most two bits of a letter mask. */
const MASK_BITS_PER_EDIT = 2;
const MAX_ALLOWANCE = allowanceFor(Number.MAX_SAFE_INTEGER);

export function bitCount(value) {
  let bits = value;
  let count = 0;
  while (bits) {
    bits &= bits - 1;
    count++;
  }
  return count;
}

/**
 * A typed first name must never be nudged into somebody else's name or
 * surname ("Katie" -> "Kate", "James" -> "Jamess").
 */
function isBareGivenName(prepared, policy) {
  if (policy.family === 'text' || policy.family === 'firstName' || prepared.wordCount !== 1) return false;
  return prepared.variants.some(({ key }) => isKnownGivenName(key));
}

/**
 * ALLOWED    the typo may be corrected to this answer
 * VETOED     close, but the slip is one the type does not forgive on its own
 *            (a changed first name); it still outranks any farther answer
 * RULED_OUT  the input contradicts the answer (another generation suffix)
 * WRONG_INITIAL  the surname, with an initial that is not the answer's first
 *            name; never offered, and nothing farther away is offered instead
 */
const TYPO = Object.freeze({ ALLOWED: 'allowed', VETOED: 'vetoed', RULED_OUT: 'ruled-out', WRONG_INITIAL: 'wrong-initial' });

/** Type-specific verdict on one candidate correction. */
function typoVerdict(variant, entry, distance, compiled, initial) {
  const { family } = compiled.policy;
  if (cappedBySuffix(entry.strength, variant.suffix, compiled.suffixes[entry.answerIndex]) === null) return TYPO.RULED_OUT;
  if (initialVerdict(initial, compiled.names[entry.answerIndex]) === INITIAL.WRONG) return TYPO.WRONG_INITIAL;
  if (family === 'text') return TYPO.ALLOWED;
  const allowed = family === 'firstName'
    ? firstNameTypoAllowed(variant.key, entry.key, distance)
    : nameTypoAllowed(variant.key, entry, compiled);
  return allowed ? TYPO.ALLOWED : TYPO.VETOED;
}

/**
 * How indirect a match is: 0 when the text as typed is close to the answer as
 * written, +1 when descriptor words were dropped from the input, +1 when the
 * key is a reduced form of the answer. "Chemisty" is Chemistry, not AP Chemistry.
 */
const indirection = (variant, entry) => (variant.removed.length ? 1 : 0) + (entry.strength < STRENGTH.ALIAS ? 1 : 0);

const isCloser = (candidate, known) => !known
  || candidate.distance < known.distance
  || (candidate.distance === known.distance && candidate.indirection < known.indirection);

const OTHER = Object.freeze({ WHOLE_WORD: 'whole-word', FRAGMENT: 'fragment', FRONT: 'front' });

/**
 * For a one-word input, why this entry is another word and not the typed one
 * misspelled: WHOLE_WORD, FRAGMENT, FRONT (its front would change and may
 * not), or null. `beginning` gives, lazily, the answers the typed text begins.
 */
function anotherWord(key, entry, beginning, compiled) {
  if (extendsWholeWord(key, entry.key, compiled.policy)) return OTHER.WHOLE_WORD;
  if (isSharedFragment(key, entry, compiled)) return OTHER.FRAGMENT;
  return changesFront(key, entry.key) && frontIsLocked(beginning(), entry.answerIndex) ? OTHER.FRONT : null;
}

/** A function that computes `compute()` once, on first use. */
function lazily(compute) {
  let value;
  return () => {
    if (value === undefined) value = compute();
    return value;
  };
}

/**
 * The closest spelling of every answer within reach, as two maps of
 * answerIndex -> { distance, indirection, named }: corrections that are allowed, and
 * vetoed ones that are closer than anything allowed for the same answer.
 * `blocked` is the typed key of a one-word input that was within reach of an
 * answer only by changing a front that is not free to change, or null.
 * `wrongInitial` is the closest spelling that was refused for its initial.
 */
function closestMatches(prepared, compiled) {
  const allowed = new Map();
  const vetoed = new Map();
  const oneWord = prepared.wordCount === 1;
  let blocked = null;
  let wrongInitial = null;
  for (const variant of prepared.variants) {
    const { key } = variant;
    const mask = letterMask(key);
    const beginning = lazily(() => answersBeginning(key, compiled));
    for (let length = key.length - MAX_ALLOWANCE; length <= key.length + MAX_ALLOWANCE; length++) {
      const allowance = allowanceFor(Math.min(key.length, length));
      if (!allowance || Math.abs(length - key.length) > allowance) continue;
      for (const entry of compiled.fuzzyBuckets.get(length) ?? []) {
        if (entry.exact !== variant.exact) continue;
        if (bitCount(entry.mask ^ mask) > allowance * MASK_BITS_PER_EDIT) continue;
        const distance = damerauLevenshtein(key, entry.key, allowance);
        if (distance > allowance) continue;
        const named = initialVerdict(prepared.initial, compiled.names[entry.answerIndex]) === INITIAL.RIGHT;
        const candidate = { distance, indirection: indirection(variant, entry), named };
        if (!isCloser(candidate, allowed.get(entry.answerIndex))) continue;
        const verdict = typoVerdict(variant, entry, distance, compiled, prepared.initial);
        if (verdict === TYPO.WRONG_INITIAL && isCloser(candidate, wrongInitial)) wrongInitial = candidate;
        if (verdict === TYPO.VETOED && isCloser(candidate, vetoed.get(entry.answerIndex))) vetoed.set(entry.answerIndex, candidate);
        if (verdict !== TYPO.ALLOWED) continue;
        const other = oneWord ? anotherWord(key, entry, beginning, compiled) : null;
        if (other === OTHER.FRONT) blocked ??= key;
        if (other === null) allowed.set(entry.answerIndex, candidate);
      }
    }
  }
  return { allowed, vetoed, blocked, wrongInitial };
}

const byCloseness = (a, b) => a[1].distance - b[1].distance || a[1].indirection - b[1].indirection || a[0] - b[0];

const sameRank = (a, b) => a.distance === b.distance && a.indirection === b.indirection;

/**
 * A typo must never resolve to an answer that is farther away than another
 * answer: "lizabeth Miller" is not Elizabeth Muller while Elizabeth Miller is
 * one edit away. `nearer` holds the vetoed answers that are closer than the
 * allowed winner, closest first. The one nearest answer is offered instead;
 * several ask for more. On a first-name question the nearer answer is a
 * different name, so it is never offered: the two are too close to call.
 */
function nearerVerdict(nearer, winnerIndex, policy) {
  const [[, closest]] = nearer;
  const nearest = nearer.filter(([, other]) => sameRank(other, closest)).map(([answerIndex]) => answerIndex);
  if (policy.family === 'firstName') {
    const indexes = [...new Set([...nearest, winnerIndex])].sort((a, b) => a - b);
    return { outcome: 'more', reason: 'fuzzy-tie', indexes };
  }
  return nearest.length === 1
    ? { outcome: 'correct', reason: 'fuzzy', index: nearest[0] }
    : { outcome: 'more', reason: 'fuzzy-tie', indexes: nearest };
}

/**
 * Returns null when nothing is close enough, { outcome: 'correct', index }
 * for a clear winner, or { outcome: 'more', indexes } when the closest
 * answers are too close to call. A one-word input that only another first
 * letter would match is offered the one answer it begins, if there is one.
 */
export function fuzzyMatch(prepared, compiled) {
  if (isBareGivenName(prepared, compiled.policy)) return null;
  const { allowed, vetoed, blocked, wrongInitial } = closestMatches(prepared, compiled);
  const ranked = [...allowed].sort(byCloseness);
  if (!ranked.length) return blocked === null ? null : leadingWordVerdict(blocked, compiled);
  const [[index, best], runnerUp] = ranked;
  // "Harris H" is Harris with the wrong initial before it is Parrish misspelled;
  // "H Harrison" is still William Henry Harrison beside Benjamin.
  if (wrongInitial && !best.named && !isCloser(best, wrongInitial)) return null;
  const nearer = [...vetoed].filter(([, candidate]) => isCloser(candidate, best)).sort(byCloseness);
  if (nearer.length) return nearerVerdict(nearer, index, compiled.policy);
  const clearWinner = !runnerUp
    || runnerUp[1].distance - best.distance >= FUZZY_MARGIN
    || runnerUp[1].indirection > best.indirection;
  if (clearWinner) return { outcome: 'correct', reason: 'fuzzy', index };
  const tied = ranked
    .filter(([, other]) => other.distance - best.distance < FUZZY_MARGIN && other.indirection === best.indirection)
    .map(([answerIndex]) => answerIndex);
  return { outcome: 'more', reason: 'fuzzy-tie', indexes: tied };
}
