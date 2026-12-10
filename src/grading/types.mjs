// Answer types, the matching policy for each, and type inference.

import { singularize } from './normalize.mjs';
import {
  STREET_SUFFIXES, DIRECTIONS, STREET_SYNONYMS, SUBJECT_SYNONYMS, COURSE_SYNONYMS, SCHOOL_SYNONYMS,
  SPORT_SYNONYMS, COUNTRY_PHRASES, CLUB_PHRASES, SPORT_PHRASES, COMMON_WORDS,
  SCHOOL_GENERIC_WORDS, SCHOOL_LOCALITY_WORDS, COURSE_GENERIC_WORDS, BUSINESS_KIND_WORDS,
  BUSINESS_GENERIC_WORDS, CLUB_GENERIC_WORDS, CLUB_SUBJECT_WORDS, PLACE_GENERIC_WORDS, EVENT_GENERIC_WORDS,
} from './vocabulary.mjs';

export const ANSWER_TYPES = Object.freeze([
  'person', 'firstName', 'school', 'course', 'club', 'sport', 'place',
  'business', 'street', 'city', 'event', 'donor', 'generic',
]);

/** Words that never decide a match on their own. */
export const STOPWORDS = new Set([
  'the', 'and', 'of', 'at', 'on', 'for', 'in', 'a', 'an', 'by', 'with', 'to',
]);

/**
 * Generation suffixes. Optional when the answer has one ("Martin Luther King
 * Day"), but adding one the answer lacks names somebody else, so that match
 * is only ever offered for confirmation.
 */
export const GENERATION_WORDS = new Set(['jr', 'sr', 'junior', 'senior']);

const ZIP_CODE = /^\d{5}$/;
/** A word set that matches the word as listed and in the singular. */
const words = list => new Set(list.flatMap(word => [word, singularize(word)]));

/**
 * family       which matcher handles the type: person, donor, firstName or text
 * numbers      rewrite ordinals and number words as digits
 * roman        also rewrite Roman numerals I..X as digits
 * levelStrict  a digit token may never be dropped or added (course levels)
 * shortExact   one- and two-letter words are designators ("BC") and are never fuzzed
 * singular     fold plurals into singulars on both sides ("Short Stories")
 * dropWords    removed before comparing, on both sides ("High School")
 * dropPattern  tokens matching it are removed on both sides (ZIP codes)
 * descriptors  optional words: dropping them still identifies the answer
 * locality     generic words that say where, not what; optional when typed
 * bareGenericRejects  a generic word that fits just one answer is rejected
 *              instead of asking for more
 * generic      words that fit many answers: alone they only ever ask for more
 * wholeWords   words that name a thing of this type on their own, so they are
 *              never read as a longer word cut short ("Latin" is not "Latino")
 * promptWords  words of the question itself, filled in per question
 * synonyms     token rewrites applied on both sides
 * phrases      multi-word rewrites applied on both sides, before synonyms
 */
const TEXT_POLICY = Object.freeze({
  family: 'text',
  numbers: true,
  roman: false,
  levelStrict: false,
  shortExact: false,
  singular: false,
  dropWords: new Set(),
  dropPattern: null,
  descriptors: new Set(),
  locality: new Set(),
  bareGenericRejects: false,
  generic: words(COMMON_WORDS),
  wholeWords: new Set(),
  promptWords: new Set(),
  synonyms: Object.freeze({}),
  phrases: Object.freeze([]),
});
const NAME_POLICY = Object.freeze({ ...TEXT_POLICY, numbers: false, generic: new Set() });
const textPolicy = ({ descriptors = [], generic = [], ...overrides }) => Object.freeze({
  ...TEXT_POLICY,
  ...overrides,
  // Descriptors are compared with answer tokens, so they take the form tokens take.
  descriptors: new Set(overrides.singular ? descriptors.map(singularize) : descriptors),
  generic: words([...COMMON_WORDS, ...generic]),
});

const POLICIES = Object.freeze({
  person: Object.freeze({ ...NAME_POLICY, family: 'person' }),
  firstName: Object.freeze({ ...NAME_POLICY, family: 'firstName' }),
  donor: Object.freeze({ ...NAME_POLICY, family: 'donor', descriptors: new Set(['llc', 'inc']) }),
  school: textPolicy({
    dropWords: new Set(['high', 'school', 'hs']),
    descriptors: ['academy', 'preparatory'],
    locality: new Set(SCHOOL_LOCALITY_WORDS),
    generic: [...SCHOOL_GENERIC_WORDS, ...SCHOOL_LOCALITY_WORDS],
    synonyms: SCHOOL_SYNONYMS,
  }),
  course: textPolicy({
    roman: true,
    levelStrict: true,
    shortExact: true,
    singular: true,
    // A department name ("Math") is not an attempt at a class name.
    bareGenericRejects: true,
    descriptors: ['ap'],
    generic: COURSE_GENERIC_WORDS,
    synonyms: COURSE_SYNONYMS,
    phrases: COUNTRY_PHRASES,
  }),
  club: textPolicy({
    descriptors: ['club', 'team', 'teams', 'society', 'pt'],
    generic: CLUB_GENERIC_WORDS,
    wholeWords: new Set(CLUB_SUBJECT_WORDS),
    synonyms: SUBJECT_SYNONYMS,
    phrases: CLUB_PHRASES,
  }),
  sport: textPolicy({
    descriptors: ['boys', 'girls', 'team', 'varsity', 'jv'],
    synonyms: SPORT_SYNONYMS,
    phrases: SPORT_PHRASES,
  }),
  place: textPolicy({
    descriptors: ['commons', 'hall', 'center', 'centre', 'building', 'auditorium', 'school'],
    generic: PLACE_GENERIC_WORDS,
  }),
  business: textPolicy({
    descriptors: [
      'restaurant', 'bar', 'grill', 'cafe', 'pub', 'tavern', 'eatery', 'kitchen', 'co', 'company', 'shop', 'shoppe',
      'pizza', 'pizzeria', 'coffee', 'brewery', 'steakhouse', 'subs', 'bread', ...BUSINESS_KIND_WORDS,
    ],
    generic: BUSINESS_GENERIC_WORDS,
  }),
  street: textPolicy({
    descriptors: [...STREET_SUFFIXES, ...DIRECTIONS],
    synonyms: STREET_SYNONYMS,
  }),
  city: textPolicy({
    descriptors: ['indiana', 'city', 'town', 'downtown'],
    dropPattern: ZIP_CODE,
  }),
  event: textPolicy({ descriptors: ['break', 'day', 'weekend', 'holiday'], generic: EVENT_GENERIC_WORDS }),
  generic: TEXT_POLICY,
});

export function policyFor(type) {
  return Object.hasOwn(POLICIES, type) ? POLICIES[type] : POLICIES.generic;
}

// First matching rule wins, so the specific phrasings sit above the broad ones.
const TEXT_RULES = Object.freeze([
  [/first name shared/i, 'firstName'],
  [/whose (?:first|last) name/i, 'person'],
  [/\b(?:teacher|coach|employee|faculty|staff member|head of school)\b/i, 'person'],
  [/\bdonor\b/i, 'donor'],
  [/break or long weekend/i, 'event'],
  [/plays in|conference/i, 'school'],
  [/\bclass\b/i, 'course'],
  [/club or organization/i, 'club'],
  [/\bsport\b/i, 'sport'],
  [/\bbuilding\b/i, 'place'],
  [/\brestaurant\b/i, 'business'],
  [/\bstreet\b/i, 'street'],
  [/town or city/i, 'city'],
]);

const CATEGORY_TYPES = Object.freeze({
  'Faculty & Staff': 'person',
  'First Names': 'person',
  'Last Names': 'person',
  Academics: 'course',
});

/** question.type when valid, otherwise derived from the text, then the category. */
export function inferType(question) {
  if (ANSWER_TYPES.includes(question?.type)) return question.type;
  const text = String(question?.text ?? '');
  const rule = TEXT_RULES.find(([pattern]) => pattern.test(text));
  if (rule) return rule[1];
  const category = String(question?.category ?? '');
  return Object.hasOwn(CATEGORY_TYPES, category) ? CATEGORY_TYPES[category] : 'generic';
}
