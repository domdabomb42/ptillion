// Turns what the player typed into the keys and tokens the matcher looks up.

import { squash, tokenize, digitSignature } from './normalize.mjs';
import { TITLES, SUFFIXES, canonicalSuffix } from './names.mjs';
import { stripParentheticals, normalizeTokens, coreTokens, descriptorTokens, exactSignature, isDistinctive } from './text.mjs';

const NO_TOKENS = Object.freeze([]);
const FIRST_AND_LAST = 2;

/**
 * One key to look up. digits and exact are the tokens that may not be fuzzed
 * or merged, removed lists descriptor words dropped to build the key, and
 * suffix is a typed generation suffix ("jr", "iii"). verbatim marks a name key
 * that is the whole text as typed, with nothing taken off.
 */
const variant = (key, details = {}) => Object.freeze({
  key, digits: '', exact: '', removed: NO_TOKENS, suffix: '', verbatim: false, ...details,
});

function uniqueVariants(variants) {
  const seen = new Set();
  return Object.freeze(variants.filter(({ key }) => {
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }));
}

/**
 * The lookup keys for a list of comparable tokens. `spelling` is the squashed
 * text as typed, when there is one.
 */
export function inputFromTokens(tokens, policy, spelling = '') {
  const signature = { digits: digitSignature(tokens), exact: exactSignature(tokens, policy) };
  const core = coreTokens(tokens, policy);
  const removed = core.length < tokens.length ? descriptorTokens(tokens, policy) : NO_TOKENS;
  // "Indianapolis Shortridge" for Shortridge: the place is optional when typed,
  // but only in front of a name. "Indiana University" is another school, not
  // the one listed as "University".
  const unplaced = core.filter(token => !policy.locality.has(token));
  const named = unplaced.some(token => isDistinctive(token, policy));
  const placed = named ? core.filter(token => policy.locality.has(token)) : NO_TOKENS;
  return {
    variants: uniqueVariants([
      variant(spelling, signature),
      variant(tokens.join(''), signature),
      variant(core.join(''), { ...signature, removed }),
      variant(placed.length ? unplaced.join('') : '', { ...signature, removed: [...removed, ...placed] }),
    ]),
    tokens: Object.freeze([...tokens]),
    wordCount: tokens.length,
  };
}

const textInput = (text, policy) => inputFromTokens(normalizeTokens(text, policy), policy, squash(text));

/** "Bigler, Sarah" -> "Sarah Bigler". "Bigler Sarah" is handled by the swapped variant. */
function reorderLastFirst(text) {
  const segments = text.split(',').map(segment => segment.trim()).filter(Boolean);
  const LAST_FIRST = 2;
  if (segments.length !== LAST_FIRST) return null;
  if (tokenize(segments[1]).every(token => SUFFIXES.has(token))) return null;
  return `${segments[1]} ${segments[0]}`;
}

/** Drops titles, a leading "the"/"and", a trailing "family" and name suffixes. */
function nameWords(text) {
  const words = tokenize(stripParentheticals(text));
  const untitled = words.filter(word => !TITLES.has(word));
  let start = 0;
  let end = untitled.length;
  while (end - start > 1 && (untitled[start] === 'the' || untitled[start] === 'and')) start++;
  while (end - start > 1 && (untitled[end - 1] === 'family' || SUFFIXES.has(untitled[end - 1]))) end--;
  const cleaned = untitled.slice(start, end);
  return cleaned.length ? cleaned : words;
}

/** The generation suffix the player typed after a name, "" when there is none. */
function typedSuffix(text) {
  const words = tokenize(stripParentheticals(text));
  const last = words.at(-1);
  return words.length > 1 && SUFFIXES.has(last) ? canonicalSuffix(last) : '';
}

const SINGLE_LETTER = /^[a-z]$/;

/**
 * A first initial typed in place of a first name, with the rest of the name
 * joined: "T. Schmidt", "Schmidt, T" and "Schmidt T" all give
 * { letter: 't', rest: 'schmidt' }. Null when no word order starts with one.
 */
function typedInitial(wordLists) {
  const words = wordLists.find(list => list.length > 1 && SINGLE_LETTER.test(list[0]));
  return words ? Object.freeze({ letter: words[0], rest: words.slice(1).join('') }) : null;
}

function nameInput(text, policy) {
  const reordered = reorderLastFirst(text);
  const spellings = reordered ? [text, reordered] : [text];
  const cleaned = spellings.map(nameWords);
  const swapped = cleaned[0].length === FIRST_AND_LAST ? [[cleaned[0][1], cleaned[0][0]]] : [];
  const tokens = normalizeTokens(text, policy);
  const details = { digits: digitSignature(tokens), exact: exactSignature(tokens, policy), suffix: typedSuffix(text) };
  return {
    variants: uniqueVariants([
      ...spellings.map(spelling => variant(squash(spelling), { ...details, verbatim: true })),
      ...[...cleaned, ...swapped].map(words => variant(words.join(''), details)),
    ]),
    tokens: Object.freeze(tokens),
    wordCount: cleaned[0].length,
    initial: typedInitial([...cleaned, ...swapped]),
  };
}

/**
 * prepareInput(text, policy) -> { variants, tokens, wordCount, initial? }.
 * variants: keys to look up, each with the digit tokens it carries and any
 * descriptor words that were removed to build it. initial: for names, a first
 * initial typed in place of a first name.
 */
export function prepareInput(text, policy) {
  if (policy.family === 'firstName') {
    return { variants: uniqueVariants([variant(squash(text))]), tokens: NO_TOKENS, wordCount: 1 };
  }
  return policy.family === 'text' ? textInput(text, policy) : nameInput(text, policy);
}
