// Mechanical alias generation: every key a typed answer may equal, with a
// strength that says how much the engine trusts the match.

import { squash, tokenize, digitSignature, isDigitToken } from './normalize.mjs';
import { parsePersonName, splitPartners, isOrganizationName } from './names.mjs';
import { policyFor } from './types.mjs';
import { STRENGTH } from './strength.mjs';
import { addPersonKeys, addDonorKeys } from './person-keys.mjs';
import {
  stripParentheticals,
  parentheticalAcronyms,
  slashAlternatives,
  normalizeTokens,
  coreTokens,
  acronymOf,
  fullNameAcronym,
  exactSignature,
} from './text.mjs';

export { STRENGTH };

const NOT_FUZZY = Object.freeze({ fuzzy: false });

/** Collects keys, keeping the strongest entry for each. Local state only. */
function createCollector() {
  const entries = new Map();
  const add = (key, strength, { fuzzy = true, ...details } = {}) => {
    if (!key) return;
    const existing = entries.get(key);
    if (existing && existing.strength >= strength) return;
    entries.set(key, Object.freeze({ key, strength, fuzzy, digits: '', exact: '', ...details }));
  };
  return { add, list: () => Object.freeze([...entries.values()]) };
}

/**
 * Marks a name key that is an alias exactly as the bank wrote it. Typed that
 * way it is the answer, whatever suffix it carries ("..., Esq.").
 */
const WRITTEN = Object.freeze({ written: true });

/** Marks a key the engine worked out from initials; nobody wrote it down. */
const DERIVED = Object.freeze({ fuzzy: false, derived: true });

/**
 * Initials, with the level kept: "AIS 1" names one course, "AIS" alone does not.
 * These keys are derived, so compile.mjs demotes one that another answer of
 * the question spells out as a word ("NBA" in "NBA All-Star").
 */
function addAcronymKeys(add, base, policy) {
  const tokens = normalizeTokens(base, policy);
  const acronym = acronymOf(tokens, policy);
  const levels = tokens.filter(isDigitToken);
  if (acronym && policy.levelStrict && levels.length) {
    add(acronym, STRENGTH.HINT, DERIVED);
    add(acronym + levels.join(''), STRENGTH.SHORT, { ...DERIVED, digits: digitSignature(tokens) });
  } else {
    add(acronym, STRENGTH.SHORT, DERIVED);
  }
  if (policy.dropWords.size) add(fullNameAcronym(base, policy), STRENGTH.SHORT, DERIVED);
}

function addTextKeys(add, text, aliases, policy) {
  // words: the name as written, word by word, so that a missing word is not read as a typo.
  // leading: the word the key begins with.
  const signed = tokens => ({
    digits: digitSignature(tokens), exact: exactSignature(tokens, policy), words: Object.freeze([...tokens]), leading: tokens[0],
  });
  add(squash(text), STRENGTH.EXACT, signed(normalizeTokens(text, policy)));

  const base = stripParentheticals(text);
  for (const variant of [text, base, ...slashAlternatives(base)]) {
    const tokens = normalizeTokens(variant, policy);
    const core = coreTokens(tokens, policy);
    add(tokens.join(''), STRENGTH.ALIAS, signed(tokens));
    add(core.join(''), STRENGTH.SHORT, { ...signed(tokens), leading: core[0] });
  }
  for (const alias of aliases) {
    const tokens = normalizeTokens(alias, policy);
    add(squash(alias), STRENGTH.ALIAS, signed(tokens));
    add(tokens.join(''), STRENGTH.ALIAS, signed(tokens));
  }
  for (const acronym of parentheticalAcronyms(text)) add(acronym, STRENGTH.ALIAS, NOT_FUZZY);
  addAcronymKeys(add, base, policy);
}

/** "Aaron & Sunny Buchanan" typed as "aaron sunny buchanan": same words, same order. */
const withoutConjunction = text => tokenize(text).filter(token => token !== 'and').join('');

/** Where the first name ends in the canonical key, when it is one person's plain name. */
function canonicalNameParts(canonical, text, policy) {
  const persons = policy.family === 'donor' ? splitPartners(text).persons : [parsePersonName(text)];
  const [person] = persons;
  const isPlainName = persons.length === 1 && person.given && canonical.startsWith(person.given);
  return isPlainName ? { given: person.given, surname: person.surname } : {};
}

/**
 * expandAnswer('Sarah Bigler', 'person') -> frozen list of
 * { key, strength, fuzzy, digits, exact }. Text keys also carry words, the
 * name as written, and leading, their first word; name keys carry given and
 * surname, so the fuzzy matcher knows where the first name ends; a key built
 * from initials carries derived: true. `answer` may
 * be a string or an answer object with optional aliases. Keys are squashed
 * (see normalize.squash).
 */
export function expandAnswer(answer, type) {
  const text = String(typeof answer === 'string' ? answer : answer?.answer ?? '');
  const aliases = (typeof answer === 'string' ? [] : answer?.aliases ?? []).map(String);
  const policy = policyFor(type);
  const { add, list } = createCollector();

  const isOrganization = policy.family === 'donor' && isOrganizationName(text);
  if (policy.family === 'text' || isOrganization) {
    addTextKeys(add, text, aliases, policy);
    return list();
  }

  const canonical = squash(text);
  add(canonical, STRENGTH.EXACT, canonicalNameParts(canonical, text, policy));
  add(withoutConjunction(text), STRENGTH.EXACT);
  aliases.forEach(alias => add(squash(alias), STRENGTH.ALIAS, WRITTEN));
  if (policy.family === 'person') addPersonKeys(add, parsePersonName(text));
  if (policy.family === 'donor') addDonorKeys(add, text);
  return list();
}
