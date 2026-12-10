// Word lists the type policies are built from. A "generic" word is one that
// describes many things: typed alone it never identifies an answer, so the
// engine asks for more instead of naming the one answer that contains it.

export const STREET_SUFFIXES = Object.freeze([
  'street', 'avenue', 'road', 'boulevard', 'drive', 'pike', 'parkway', 'lane', 'court',
  'way', 'crossing', 'circle', 'place', 'trail', 'terrace',
]);
export const DIRECTIONS = Object.freeze(['north', 'south', 'east', 'west']);

export const STREET_SYNONYMS = Object.freeze({
  st: 'street', str: 'street', ave: 'avenue', av: 'avenue', rd: 'road', blvd: 'boulevard',
  dr: 'drive', pkwy: 'parkway', ln: 'lane', ct: 'court', xing: 'crossing', cir: 'circle',
  pl: 'place', trl: 'trail', ter: 'terrace',
  n: 'north', s: 'south', e: 'east', w: 'west',
});

/** Subject abbreviations students type, shared by classes and clubs. */
export const SUBJECT_SYNONYMS = Object.freeze({
  calc: 'calculus', precalc: 'precalculus', stats: 'statistics', stat: 'statistics',
  trig: 'trigonometry', chem: 'chemistry', bio: 'biology', biochem: 'biochemistry',
  microbio: 'microbiology', psych: 'psychology', econ: 'economics', alg: 'algebra',
  geo: 'geometry', math: 'mathematics', sci: 'science',
  enviro: 'environmental', gov: 'government', govt: 'government', lit: 'literature',
  lang: 'language', comp: 'composition', photo: 'photography', theater: 'theatre',
  tech: 'technical', adv: 'advanced', intro: 'introduction',
});

export const COURSE_SYNONYMS = Object.freeze({
  ...SUBJECT_SYNONYMS,
  macro: 'macroeconomics', micro: 'microeconomics', civ: 'civilizations', civs: 'civilizations',
});

export const SCHOOL_SYNONYMS = Object.freeze({
  saint: 'st', mount: 'mt', prep: 'preparatory', indy: 'indianapolis', tech: 'technical',
  poly: 'polytechnic', academies: 'academy',
});

export const SPORT_SYNONYMS = Object.freeze({
  swim: 'swimming', dive: 'diving', cheer: 'cheerleading', lax: 'lacrosse', golfing: 'golf',
  mens: 'boys', men: 'boys', womens: 'girls', women: 'girls',
});

/** Multi-word rewrites, applied before single-word synonyms. */
export const COUNTRY_PHRASES = Object.freeze([[['united', 'states'], ['us']]]);
export const CLUB_PHRASES = Object.freeze([[['united', 'nations'], ['un']]]);
export const SPORT_PHRASES = Object.freeze([[['xc'], ['cross', 'country']]]);

/** Everyday words that appear inside many names of any kind. */
export const COMMON_WORDS = Object.freeze([
  ...DIRECTIONS,
  'red', 'blue', 'green', 'black', 'white',
  'winter', 'spring', 'summer', 'fall', 'autumn',
  'new', 'old', 'big', 'little', 'great', 'half',
  'family', 'house', 'home', 'city', 'town', 'king', 'queen', 'key', 'fire', 'moon', 'owl',
  'sports', 'health', 'public', 'social', 'american', 'america',
  'student', 'students', 'parent', 'teacher', 'school', 'college',
  'food', 'street', 'change', 'mind', 'day', 'lake', 'lakes',
]);

export const SCHOOL_GENERIC_WORDS = Object.freeze([
  // Kinds of institution ("school" and "college" are common words already).
  'university', 'institute', 'seminary',
  'central', 'christian', 'catholic', 'bishop', 'cardinal',
  'technical', 'polytechnic', 'st', 'mt', 'fort', 'tri', 'lawrence', 'hamilton',
]);

/**
 * Where a school is. Never a name on its own, and optional when typed in
 * front of a name that is listed without it ("Indianapolis Shortridge").
 */
export const SCHOOL_LOCALITY_WORDS = Object.freeze(['indianapolis', 'indiana']);

export const COURSE_GENERIC_WORDS = Object.freeze([
  'science', 'history', 'mathematics', 'english', 'art', 'music', 'us', 'world', 'studies',
]);

/** Cuisines and menu words: what a restaurant serves, not what it is called. */
export const BUSINESS_KIND_WORDS = Object.freeze([
  'mexican', 'chinese', 'indian', 'italian', 'brazilian', 'thai', 'japanese',
  'donut', 'donuts', 'diner', 'cantina',
]);

export const BUSINESS_GENERIC_WORDS = Object.freeze([
  'india', 'italy', 'fish', 'chicken', 'gyro', 'taco', 'tacos', 'burger', 'burgers', 'wings',
  'bbq', 'tea', 'pie', 'cake', 'salad', 'sushi', 'steak', 'hops', 'factory', 'harvest', 'review',
  'monon', 'keystone', 'broad', 'ripple',
]);

export const CLUB_GENERIC_WORDS = Object.freeze([
  'football', 'flag', 'alliance', 'competition', 'politics', 'legal', 'research', 'council',
  'post', 'peer', 'computer', 'occupations', 'enthusiasts', 'business', 'women', 'international',
]);

/**
 * Subjects and languages that name a club on their own. A "Latin club" is a
 * club for Latin, so the word is never a longer word ("Latino") cut short.
 */
export const CLUB_SUBJECT_WORDS = Object.freeze([
  'latin', 'greek', 'german', 'french', 'spanish', 'italian', 'chinese', 'japanese', 'korean',
  'russian', 'arabic', 'hindi', 'hebrew',
  'art', 'music', 'drama', 'film', 'dance', 'chess', 'book', 'math', 'science', 'history',
  'robot', 'model', 'human', 'econ', 'medic',
]);

export const PLACE_GENERIC_WORDS = Object.freeze([
  'fine', 'arts', 'science', 'education', 'early', 'wellness', 'upper', 'lower', 'middle',
]);

export const EVENT_GENERIC_WORDS = Object.freeze(['conference', 'martin', 'luther']);
