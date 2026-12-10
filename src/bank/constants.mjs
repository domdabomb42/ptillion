// Shared vocabulary of the bank tooling. Kept free of imports so the builder
// and the checker never depend on the live bank or on the grading engine.

export const CATEGORIES = Object.freeze([
  'Faculty & Staff', 'Athletics', 'Academics', 'Campus & Student Life',
  'History & Legacy', 'First Names', 'Last Names',
]);

/** Most common first. The index doubles as the rank used when two tiers merge. */
export const TIERS = Object.freeze(['plankton', 'schooler', 'rare', 'deepcut', 'krillion']);
export const COMMON_TIERS = Object.freeze(['plankton', 'schooler']);
export const TOP_TIER = 'krillion';

export const TYPES = Object.freeze([
  'person', 'firstName', 'school', 'course', 'club', 'sport', 'place',
  'business', 'street', 'city', 'event', 'donor', 'generic',
]);
export const FALLBACK_TYPE = 'generic';

export const MIN_QUESTIONS_PER_CATEGORY = 5;
export const MIN_ANSWERS = 6;
export const MAX_TOP_TIER_ANSWERS = 1;
export const MIN_ALIAS_LENGTH = 2;
export const MAX_ALIAS_LENGTH = 80;

export const BASE_ORIGIN = 'base';
export const packOrigin = name => `pack:${name}`;
export const overlayOrigin = name => `overlay:${name}`;
export const isPackOrigin = origin => String(origin ?? '').startsWith('pack:');
