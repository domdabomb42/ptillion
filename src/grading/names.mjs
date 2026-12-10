// Person-name parsing: titles, suffixes, initials, hyphenated and multi-word
// surnames, "Last, First" order, couples that share a surname, nicknames.

import { squash, tokenize } from './normalize.mjs';
import { NICKNAME_GROUPS } from './nicknames.mjs';

export const TITLES = new Set([
  'mr', 'mrs', 'ms', 'miss', 'mx', 'mister', 'dr', 'drs', 'doctor', 'coach', 'prof', 'professor',
]);
export const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'esq', 'junior', 'senior']);

const SUFFIX_SPELLINGS = Object.freeze({ junior: 'jr', senior: 'sr' });

/** 'junior' -> 'jr'. Other suffixes are returned unchanged. */
export function canonicalSuffix(suffix) {
  return Object.hasOwn(SUFFIX_SPELLINGS, suffix) ? SUFFIX_SPELLINGS[suffix] : suffix;
}

const PARENTHETICAL = /\([^)]*\)/g;
const QUOTE_MARKS = /["“”]/g;
const PARTNER_SEPARATOR = /\s+(?:&|and)\s+|\s*\/\s*/i;
const FAMILY_WORD = /\bfamily\b/i;
const TRAILING_AND_FAMILY = /\s+(?:&|and)\s+family\s*$/i;
const LEADING_THE = /^\s*the\s+/i;

const NICKNAMES = new Map();
for (const group of NICKNAME_GROUPS) {
  for (const name of group) {
    const others = NICKNAMES.get(name) ?? new Set();
    group.filter(other => other !== name).forEach(other => others.add(other));
    NICKNAMES.set(name, others);
  }
}

/** Other given names that count as the same person's first name. */
export function nicknamesFor(given) {
  return [...(NICKNAMES.get(squash(given)) ?? [])];
}

export function isKnownGivenName(name) {
  return NICKNAMES.has(squash(name));
}

const ORGANIZATION_WORD = /\b(?:foundation|llc|inc|rewards|club|properties|fund|trust|company|community|association|school)\b/i;

/** True for donor entries that are organisations, not people. */
export function isOrganizationName(text) {
  return ORGANIZATION_WORD.test(String(text ?? ''));
}

const isInitial = word => word.folded.length === 1;

function toWords(text) {
  return text
    .split(/\s+/)
    .map(raw => ({ raw, folded: squash(raw), parts: tokenize(raw) }))
    .filter(word => word.folded);
}

/** Splits trailing ", Esq." style suffixes off and reorders "Last, First". */
function resolveCommas(text) {
  const segments = text.split(',').map(segment => segment.trim()).filter(Boolean);
  if (segments.length < 2) return { text: segments[0] ?? '', suffix: '' };
  const tail = segments.at(-1);
  const tailIsSuffix = tokenize(tail).every(token => SUFFIXES.has(token));
  if (tailIsSuffix) {
    const rest = resolveCommas(segments.slice(0, -1).join(', '));
    return { text: rest.text, suffix: rest.suffix || squash(tail) };
  }
  const [last, ...firsts] = segments;
  return { text: `${firsts.join(' ')} ${last}`, suffix: '' };
}

function takeLeadingTitles(words) {
  let count = 0;
  while (count < words.length - 1 && TITLES.has(words[count].folded)) count++;
  return { titles: words.slice(0, count).map(word => word.folded), rest: words.slice(count) };
}

function takeTrailingSuffix(words) {
  let end = words.length;
  while (end > 1 && SUFFIXES.has(words[end - 1].folded)) end--;
  return { suffix: words.slice(end).map(word => word.folded).join(''), rest: words.slice(0, end) };
}

/** "T. J. Gee" -> one given word "tj". Always leaves a surname word behind. */
function mergeLeadingInitials(words) {
  let count = 0;
  while (count < words.length - 1 && isInitial(words[count])) count++;
  if (count < 2) return words;
  const merged = words.slice(0, count);
  const given = {
    raw: merged.map(word => word.raw).join(''),
    folded: merged.map(word => word.folded).join(''),
    parts: [merged.map(word => word.folded).join('')],
  };
  return [given, ...words.slice(count)];
}

const EMPTY_NAME = Object.freeze({
  titles: Object.freeze([]),
  given: '',
  givenParts: Object.freeze([]),
  middle: Object.freeze([]),
  surname: '',
  surnameParts: Object.freeze([]),
  surnameRaw: '',
  suffix: '',
});

/**
 * Parses one person's name. All returned strings are folded (lower-case,
 * accent-free, no punctuation); hyphenated words are joined and also listed
 * in their parts.
 */
export function parsePersonName(raw) {
  const cleaned = String(raw ?? '').replace(PARENTHETICAL, ' ').replace(QUOTE_MARKS, ' ');
  const commas = resolveCommas(cleaned);
  const titled = takeLeadingTitles(toWords(commas.text));
  const suffixed = takeTrailingSuffix(titled.rest);
  const words = mergeLeadingInitials(suffixed.rest);
  if (!words.length) return EMPTY_NAME;

  const surnameWord = words.at(-1);
  const givenWord = words.length > 1 ? words[0] : null;
  return Object.freeze({
    titles: Object.freeze(titled.titles),
    given: givenWord?.folded ?? '',
    givenParts: Object.freeze(givenWord?.parts ?? []),
    middle: Object.freeze(words.slice(1, -1).map(word => word.folded)),
    surname: surnameWord.folded,
    surnameParts: Object.freeze(surnameWord.parts),
    surnameRaw: surnameWord.raw,
    suffix: commas.suffix || suffixed.suffix,
  });
}

/** True when a partner segment holds given names only ("Aaron", "T. J."). */
function isGivenOnly(words) {
  if (words.length === 1) return true;
  if (words.every(isInitial)) return true;
  const INITIAL_PLUS_NAME = 2;
  return words.length === INITIAL_PLUS_NAME && isInitial(words[0]);
}

function parseCouple(left, right) {
  const startsWithTitle = segment => TITLES.has(toWords(segment)[0]?.folded);
  const leftWords = toWords(left).filter(word => !TITLES.has(word.folded));
  const rightName = parsePersonName(right);
  if (!leftWords.length) return { persons: [rightName], sharedSurname: false };
  const bothTitled = startsWithTitle(left) && startsWithTitle(right);
  if (bothTitled || !isGivenOnly(leftWords)) {
    return { persons: [parsePersonName(left), rightName], sharedSurname: false };
  }
  const leftName = parsePersonName(`${leftWords.map(word => word.raw).join(' ')} ${rightName.surnameRaw}`);
  return { persons: [leftName, rightName], sharedSurname: true };
}

/**
 * Splits a donor-style entry into its people. "Aaron & Sunny Buchanan" gives
 * two people sharing a surname; "The Risinger Family" gives one surname-only
 * entry with family: true.
 */
export function splitPartners(raw) {
  const text = String(raw ?? '').replace(PARENTHETICAL, ' ');
  const family = FAMILY_WORD.test(text);
  const cleaned = family
    ? text.replace(TRAILING_AND_FAMILY, ' ').replace(FAMILY_WORD, ' ').replace(LEADING_THE, '')
    : text;
  const segments = cleaned.split(PARTNER_SEPARATOR).map(segment => segment.trim()).filter(Boolean);

  const COUPLE = 2;
  const parsed = segments.length === COUPLE
    ? parseCouple(segments[0], segments[1])
    : { persons: segments.map(parsePersonName), sharedSurname: false };
  return Object.freeze({
    persons: Object.freeze(parsed.persons.filter(person => person.surname)),
    sharedSurname: parsed.sharedSurname,
    family,
  });
}
