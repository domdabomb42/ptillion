// String helpers shared by the builder and the checker.

const COMBINING_MARKS = /[̀-ͯ]/g;
const NOT_ALPHANUMERIC = /[^a-z0-9]+/g;
const HTML_PATTERN = /[<>]|&(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);/i;

const fold = value => String(value ?? '').normalize('NFKD').replace(COMBINING_MARKS, '').toLowerCase();

/** "St. Mary's & Co" -> "stmarysandco". Two strings with one key are the same answer. */
export const normalizeKey = value => fold(value).replace(/&/g, ' and ').replace(NOT_ALPHANUMERIC, '');

/** "Élan Vital!" -> "elan-vital". */
export const slug = value => fold(value).replace(NOT_ALPHANUMERIC, '-').replace(/^-+|-+$/g, '');

/** Letters only, folded: used by the starts-with and ends-with rules. */
export const lettersOf = value => fold(value).replace(/[^a-z]+/g, '');

/** Locale-independent ordering, so output never depends on the machine. */
export const compareText = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

export const hasHtml = value => HTML_PATTERN.test(String(value ?? ''));

export const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export const cleanString = value => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
