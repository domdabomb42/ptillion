// Text folding and number handling shared by every grading module.
// Everything here is pure: same input, same output, inputs never modified.

const COMBINING_MARKS = /[̀-ͯ]/g;
const APOSTROPHES = /['‘’ʼ`]/g;
const NON_ALPHANUMERIC = /[^a-z0-9]+/g;
const DIGITS_ONLY = /^\d+$/;
const DIGIT_ORDINAL = /^(\d+)(?:st|nd|rd|th)$/;
const PLUS_SIGN = /\+/g;
const MIN_PLURAL_LENGTH = 4;
const PLURAL_RULES = Object.freeze([
  [/ies$/, 'y'],
  [/oes$/, 'o'],
  [/(s|x|z|ch|sh)es$/, '$1'],
  [/([^su])s$/, '$1'],
]);

const ROMAN_NUMERALS = Object.freeze(['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x']);

const UNIT_WORDS = Object.freeze({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
});
const UNIT_ORDINALS = Object.freeze({
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
  tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15,
  sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19,
});
const TENS_WORDS = Object.freeze({
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
});
const TENS_ORDINALS = Object.freeze({
  twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, sixtieth: 60, seventieth: 70,
  eightieth: 80, ninetieth: 90,
});
const LARGEST_SINGLE_DIGIT = 9;

const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : null);

/** Lower-case, accent-free text with single spaces and no punctuation. */
export function fold(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(PLUS_SIGN, ' plus ')
    .replace(APOSTROPHES, '')
    .replace(NON_ALPHANUMERIC, ' ')
    .trim();
}

/**
 * Folded text with the spaces removed. Equal to the legacy normalize(),
 * except that "+" is kept as the word "plus" ("English 1+").
 */
export function squash(value) {
  return fold(value).replace(/ /g, '');
}

export function tokenize(value) {
  const folded = fold(value);
  return folded ? folded.split(' ') : [];
}

/**
 * 'stories' -> 'story', 'teams' -> 'team'. Applied to both the answer and the
 * input, so it only ever merges a plural with its singular. Words ending in
 * "ss", "us" or "is" ("business", "calculus") are left alone.
 */
export function singularize(token) {
  if (token.length < MIN_PLURAL_LENGTH || /(?:is|ss)$/.test(token)) return token;
  const rule = PLURAL_RULES.find(([pattern]) => pattern.test(token));
  return rule ? token.replace(rule[0], rule[1]) : token;
}

/** 'ii' -> 2. Only I through X are recognised; anything else is null. */
export function romanToNumber(token) {
  const index = ROMAN_NUMERALS.indexOf(String(token).toLowerCase());
  return index === -1 ? null : index + 1;
}

/** 2 -> 'ii'. Null outside 1..10. */
export function numberToRoman(number) {
  return ROMAN_NUMERALS[number - 1] ?? null;
}

export function isDigitToken(token) {
  return DIGITS_ONLY.test(token);
}

/** The digit tokens of a token list, in order, as one comparable string. */
export function digitSignature(tokens) {
  return tokens.filter(isDigitToken).join(' ');
}

function smallUnit(token) {
  const value = own(UNIT_WORDS, token) ?? own(UNIT_ORDINALS, token);
  return value !== null && value >= 1 && value <= LARGEST_SINGLE_DIGIT ? value : null;
}

function singleTokenNumber(token, roman) {
  const ordinal = DIGIT_ORDINAL.exec(token);
  if (ordinal) return Number(ordinal[1]);
  const worded = own(UNIT_WORDS, token) ?? own(UNIT_ORDINALS, token) ?? own(TENS_ORDINALS, token);
  if (worded !== null) return worded;
  return roman ? romanToNumber(token) : null;
}

/**
 * Rewrites ordinals ('62nd', 'sixty second') and number words ('two') as digit
 * tokens. Roman numerals I..X are converted only when options.roman is true.
 */
export function canonicalizeNumbers(tokens, { roman = false } = {}) {
  const output = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const tens = own(TENS_WORDS, token);
    if (tens !== null) {
      const unit = index + 1 < tokens.length ? smallUnit(tokens[index + 1]) : null;
      output.push(String(tens + (unit ?? 0)));
      if (unit !== null) index++;
      continue;
    }
    const number = singleTokenNumber(token, roman);
    output.push(number === null ? token : String(number));
  }
  return output;
}
