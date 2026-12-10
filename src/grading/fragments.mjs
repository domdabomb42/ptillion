// An input that is a word, or a piece of a name, in its own right is not some
// other word misspelled.

import { MIN_FUZZY_LENGTH } from './distance.mjs';
import { STRENGTH } from './strength.mjs';
import { isStopword } from './text.mjs';

/**
 * True when turning `typed` into `target` alters the front of the word:
 * another first letter, or letters put before it ("ball" -> "Vball").
 */
export function changesFront(typed, target) {
  return target[0] !== typed[0] || (target.length > typed.length && target.endsWith(typed));
}

/**
 * The answers that begin with the typed text and go on: "Brown" begins
 * Brownsburg. A key begins with its first word (see aliases.mjs), a person's
 * with the name run together. With `scoring`, only keys that can score count.
 */
export function answersBeginning(typed, { keyIndex }, { scoring = false } = {}) {
  const answers = new Set();
  for (const entries of keyIndex.values()) {
    for (const { leading, strength, answerIndex } of entries) {
      const begins = leading.length > typed.length && leading.startsWith(typed);
      if (begins && (!scoring || strength > STRENGTH.HINT)) answers.add(answerIndex);
    }
  }
  return answers;
}

/**
 * May a one-word input not be corrected to this answer at its front (see
 * changesFront)? True when the text as typed begins some other answer:
 * "Brown" is the start of Brownsburg, so it is not Crown Point misspelled.
 * `beginning` is answersBeginning(typed).
 */
export function frontIsLocked(beginning, answerIndex) {
  return beginning.size > 1 || (beginning.size === 1 && !beginning.has(answerIndex));
}

/**
 * True when `typed` names a thing of this type on its own and `target` only
 * adds an ending to it: "Latin" is a subject, not "Latino" cut short.
 */
export function extendsWholeWord(typed, target, policy) {
  return policy.wholeWords.has(typed) && target.length > typed.length && target.startsWith(typed);
}

/** A typed ending this much shorter than the word it ends is a piece of it, not a slip. */
const FRAGMENT_MARGIN = 2;

/** True when `typed` is the written name with one whole word left out. Stop words never count. */
function dropsWrittenWord(typed, words, policy) {
  if (!words || words.length < 2) return false;
  return words.some((word, index) => !isStopword(word, policy)
    && words.filter((_, other) => other !== index).join('') === typed);
}

/** True when `typed` is how a longer word of some other answer ends. */
function endsWordElsewhere(typed, tokenIndex, answerIndex) {
  for (const [word, answerIndexes] of tokenIndex) {
    const isPiece = word.length >= typed.length + FRAGMENT_MARGIN && word.endsWith(typed);
    if (isPiece && answerIndexes.some(other => other !== answerIndex)) return true;
  }
  return false;
}

/**
 * True for a one-word input that is a shared piece of several names and not
 * one of them misspelled: it is this key with a whole written word left out
 * ("ville" for the alias "Z-ville") and also the ending of another answer's
 * word (Noblesville). `entry` is the fuzzy key it is one edit from.
 */
export function isSharedFragment(typed, entry, { tokenIndex, policy }) {
  return dropsWrittenWord(typed, entry.words, policy) && endsWordElsewhere(typed, tokenIndex, entry.answerIndex);
}

/**
 * The verdict for a one-word input whose only correction would change its
 * front and was refused: when the word begins exactly one answer, that answer
 * is offered for confirmation ("Brown" for Brownsburg). Null otherwise, and
 * always for a person: the start of a name is a first name at best, and a
 * first name alone never scores.
 */
export function leadingWordVerdict(typed, compiled) {
  if (typed.length < MIN_FUZZY_LENGTH) return null;
  const owners = [...answersBeginning(typed, compiled, { scoring: true })];
  const isNamed = owners.length === 1 && compiled.profiles[owners[0]] !== null;
  return isNamed ? { outcome: 'correct', reason: 'prefix', index: owners[0] } : null;
}
