// The tier method, as pure functions. No file access: plain data in, new data out,
// so the same ratings always give the same tiers. set-tiers.mjs is the only caller.
//
// A row is one answer of one question:
//   { questionId, type, answer, display, aliases, scores: { rater: 1-5 }, workbookTier, nominations, shared,
//     divisionGroup, divisionExempt }
// and gains raw, adjustment, q, entity, appearances, g, final, tier as the steps run.
// divisionGroup is the person's group in src/bank/data/faculty-roles.json, or null when the
// answer is not a person in the faculty directory.

import { normalizeKey, compareText } from '../../../src/bank/text.mjs';

export const RATERS = Object.freeze(['student', 'community', 'timer']);
export const LADDER = Object.freeze(['plankton', 'schooler', 'rare', 'deepcut']); // most common first
export const KRILLION = 'krillion';
export const TIER_ORDER = Object.freeze([...LADDER, KRILLION]);

// Step 1: the owner's workbook tier counts as one more rater.
export const WORKBOOK_SCORE = Object.freeze({ plankton: 5, schooler: 4, rare: 2.5, deepcut: 1.5, krillion: 1 });
// Step 2: who the person is at the school. The players are Upper School students and the raters
// did not have the faculty directory open, so the own score of a directory person moves by division.
export const DIVISION_ADJUSTMENT = Object.freeze({
  'upper-school-teacher': 0.6,
  'upper-school-leadership': 0.4, // Head of School, Upper School director and deans, athletic director, college counselors, Upper School counselors and librarians
  'upper-school-coach': 0.3, // a varsity coach who is also faculty
  'middle-school': -0.6,
  'lower-school': -1.0, // Lower School and the Hilbert Early Education Center
  staff: -0.5, // staff and administration with no student-facing Upper School role
  none: 0, // no division stated, or an all-school role the list above does not name
});
export const SCORE_FLOOR = 1;
export const SCORE_CEILING = 5;
export const UPPER_SCHOOL_GROUPS = Object.freeze(['upper-school-teacher', 'upper-school-leadership', 'upper-school-coach']);
export const UPPER_SCHOOL_TEACHER = 'upper-school-teacher';
// A prompt about one division: that division's own people are not adjusted in it.
const PROMPT_DIVISIONS = Object.freeze([
  [/\bUpper School\b/i, UPPER_SCHOOL_GROUPS],
  [/\bMiddle(?: School\b| or Upper| and Upper| & Upper)/i, ['middle-school']],
  [/\bLower(?: School\b|, Middle| or Middle| and Middle)|kindergarten|grades 1 through 5|instructional assistant|\bHilbert\b/i, ['lower-school']],
]);
// Step 3: smoothing toward the entity's average over all its questions.
export const SMOOTHING_MIN_QUESTIONS = 3;
const GENERIC_TYPE = 'generic';
const SAME_CATEGORY_ALIAS_TYPES = Object.freeze(['school']);
export const OWN_WEIGHT = 0.75;
export const ENTITY_WEIGHT = 0.25;
// Step 4: fixed cut-offs and the shape every question must have.
export const CUT_OFFS = Object.freeze([[4.2, 'plankton'], [3.2, 'schooler'], [2.2, 'rare']]);
export const MIN_PLANKTON = 1;
export const MIN_COMMON = 2;
// The second common answer is only made by promotion when its final score is at least this; an
// obscure answer (a back-office person, a head of school from 1950) is not passed off as common.
export const PROMOTE_MIN_FINAL = 2.7;
export const PLANKTON_FLOOR = 8;
export const PLANKTON_SHARE = 0.15;
// Step 5: who may be the krillion.
export const CANDIDATE_SHARE = 0.25;
export const MIN_CANDIDATES = 3;
export const KRILLION_MAX_Q = 2.0;
export const KRILLION_MAX_G = 2.5;
export const KRILLION_MIN_LENGTH = 4;
export const KRILLION_MAX_PER_ENTITY = 2;
// Step 6: questions that cannot be served.
export const SERVABLE_BEST_FINAL = 3.2;
export const CLOSED_SET_SIZE = 10;
export const CLOSED_SET_MIN_Q = 3;

const PRECISION = 1e6;
export const tidy = value => Math.round(value * PRECISION) / PRECISION; // removes floating-point noise before any comparison
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const isCommon = tier => tier === 'plankton' || tier === 'schooler';

export const tierFromFinal = final => (CUT_OFFS.find(([floor]) => final >= floor) ?? [0, 'deepcut'])[1];
/** Rank on the four-step ladder; the krillion sits with the deepcuts, it is a designation and not a fifth rarity level. */
export const rank = tier => LADDER.indexOf(tier === KRILLION ? 'deepcut' : tier);
export const planktonCap = count => Math.max(PLANKTON_FLOOR, Math.floor(count * PLANKTON_SHARE));

// ---------------------------------------------------------------- step 1

/** The mean of the raters' scores and, when there is one, the workbook tier's score. */
export function rawScore(row) {
  const rated = RATERS.map(rater => row.scores[rater]).filter(Number.isFinite);
  const workbook = row.workbookTier in WORKBOOK_SCORE ? [WORKBOOK_SCORE[row.workbookTier]] : [];
  const all = [...rated, ...workbook];
  if (!all.length) throw new Error(`${row.questionId}: "${row.answer}" has no score at all`);
  return tidy(mean(all));
}

// ---------------------------------------------------------------- step 2

/** The division groups a prompt is about; their people are not adjusted in that question. */
export function exemptGroups(text) {
  return PROMPT_DIVISIONS.filter(([pattern]) => pattern.test(text)).flatMap(([, groups]) => groups);
}

/** What step 2 adds to the raw score of this row: 0 for anyone who is not a directory person. */
export function divisionAdjustment(row) {
  if (!row.divisionGroup || row.divisionExempt) return 0;
  return DIVISION_ADJUSTMENT[row.divisionGroup] ?? 0;
}

export const clampScore = value => Math.min(SCORE_CEILING, Math.max(SCORE_FLOOR, value));

/** q, the own score: the raw score plus the division adjustment, kept inside 1 to 5. */
export function ownScore(row, { division = true } = {}) {
  return tidy(clampScore(rawScore(row) + (division ? divisionAdjustment(row) : 0)));
}

// ---------------------------------------------------------------- step 3

/**
 * Groups rows into entities. Two answers of the same answer type are one entity when they have
 * the same name, or when the name of one is an alias of the other. Two answers that merely share
 * an alias ("Smith") are not joined. Two answers of one question are different things by
 * definition, so a join that would put them in one group is refused ("Boys Golf" and "Girls Golf"
 * both carry the alias "Golf" somewhere, and stay apart).
 * Answers of type generic (numbers, years, publications) are joined only to the same name in the
 * same category and never through an alias: the year 2021 of a building and the year 2021 of a
 * tennis title are different facts, and "21" is not "2021". A school is joined through an alias
 * only to a school answer of the same category, so the college "Herron School of Art" (alias
 * "Herron") stays apart from the high school Herron.
 * Joins run in a fixed order: equal names first, then aliases sorted by type, alias and question.
 * -> Map(row -> entity id); the id is the type and the smallest name key of the group.
 */
export function groupEntities(rows) {
  const nameKey = row => (row.type === GENERIC_TYPE
    ? `${row.type}\u0000${row.category ?? ''}\u0000${normalizeKey(row.display)}`
    : `${row.type}\u0000${normalizeKey(row.display)}`);
  const groups = new Map(); // name key -> { rows, questions }
  for (const row of rows) {
    const group = groups.get(nameKey(row)) ?? { rows: [], questions: new Set() };
    groups.set(nameKey(row), { rows: [...group.rows, row], questions: new Set([...group.questions, row.questionId]) });
  }
  const groupOf = new Map([...groups.values()].flatMap(group => group.rows.map(row => [row, group])));
  const links = rows
    .filter(row => row.type !== GENERIC_TYPE)
    .flatMap(row => row.aliases.map(alias => ({ row, key: `${row.type}\u0000${normalizeKey(alias)}` })))
    .filter(link => groups.has(link.key))
    .filter(link => !SAME_CATEGORY_ALIAS_TYPES.includes(link.row.type) || groups.get(link.key).rows.some(row => row.category === link.row.category))
    .sort((a, b) => compareText(a.key, b.key) || compareText(a.row.questionId, b.row.questionId) || compareText(a.row.answer, b.row.answer));
  for (const link of links) {
    const left = groupOf.get(link.row);
    const right = groupOf.get(groups.get(link.key).rows[0]);
    if (left === right || [...left.questions].some(id => right.questions.has(id))) continue;
    const merged = { rows: [...left.rows, ...right.rows], questions: new Set([...left.questions, ...right.questions]) };
    for (const row of merged.rows) groupOf.set(row, merged);
  }
  const ids = new Map();
  for (const group of new Set(groupOf.values())) {
    const first = group.rows[0];
    const scope = first.type === GENERIC_TYPE ? `${first.category ?? ''}:` : ''; // one year in two categories is two entities
    const id = `${first.type}:${scope}${group.rows.map(row => normalizeKey(row.display)).sort(compareText)[0]}`;
    for (const row of group.rows) ids.set(row, id);
  }
  return ids;
}

/** Adds raw, adjustment, q, entity, appearances, g and final to every row. `division: false` leaves step 2 out. */
export function scoreRows(rows, { division = true } = {}) {
  const scored = rows.map(row => ({ ...row, raw: rawScore(row), adjustment: division ? divisionAdjustment(row) : 0, q: ownScore(row, { division }) }));
  const ids = groupEntities(scored);
  const groups = new Map();
  for (const row of scored) groups.set(ids.get(row), [...(groups.get(ids.get(row)) ?? []), row]);
  return scored.map(row => {
    const group = groups.get(ids.get(row));
    const appearances = new Set(group.map(member => member.questionId)).size;
    const g = tidy(mean(group.map(member => member.q)));
    const final = appearances >= SMOOTHING_MIN_QUESTIONS ? tidy(OWN_WEIGHT * row.q + ENTITY_WEIGHT * g) : row.q;
    return { ...row, entity: ids.get(row), appearances, g, final };
  });
}

// ---------------------------------------------------------------- step 4

const mostCommonFirst = (a, b) => b.final - a.final || compareText(a.answer, b.answer);

/**
 * Tiers the rows of one question and repairs the shape. Only the top of the ordered list is
 * promoted and only the bottom of the plankton block is demoted, so tiers never invert.
 * -> { rows (most common first), repairs: [{ answer, from, to, reason }] }
 */
export function tierRows(rows) {
  const ordered = [...rows].sort(mostCommonFirst).map(row => ({ ...row, cutOffTier: tierFromFinal(row.final), tier: tierFromFinal(row.final) }));
  const repairs = [];
  const move = (index, tier, reason) => {
    repairs.push({ answer: ordered[index].display, from: ordered[index].tier, to: tier, final: ordered[index].final, reason });
    ordered[index] = { ...ordered[index], tier };
  };
  for (let index = 0; index < MIN_PLANKTON && index < ordered.length; index++) {
    if (ordered[index].tier !== 'plankton') move(index, 'plankton', 'no plankton: the highest-scoring answer was promoted');
  }
  for (let index = 0; index < MIN_COMMON && index < ordered.length; index++) {
    if (isCommon(ordered[index].tier) || ordered[index].final < PROMOTE_MIN_FINAL) continue;
    move(index, 'schooler', 'fewer than two common answers: the next highest-scoring answer was promoted');
  }
  const cap = planktonCap(ordered.length);
  const planktons = ordered.filter(row => row.tier === 'plankton').length;
  for (let index = planktons - 1; index >= cap; index--) move(index, 'schooler', `more than ${cap} plankton: the lowest-scoring plankton was demoted`);
  return { rows: ordered, repairs };
}

/** Pairs where the answer with the lower final has the more common tier. Must be zero. */
export function inversions(rows) {
  const found = [];
  for (const low of rows) for (const high of rows) if (low.final < high.final && rank(low.tier) < rank(high.tier)) found.push([low.display, high.display]);
  return found;
}

// ---------------------------------------------------------------- step 6

/** -> a reason when the question cannot be served, else null. */
export function unservable(rows) {
  const best = [...rows].sort(mostCommonFirst)[0];
  if (best.final < SERVABLE_BEST_FINAL) {
    return { rule: 'no-common-answer', reason: `No answer is commonly known: the best one, "${best.display}", scores ${best.final.toFixed(2)} out of 5, below the ${SERVABLE_BEST_FINAL} an answer needs to be a schooler.` };
  }
  const lowest = [...rows].sort((a, b) => a.q - b.q || compareText(a.answer, b.answer))[0];
  if (rows.length <= CLOSED_SET_SIZE && lowest.q >= CLOSED_SET_MIN_Q) {
    return { rule: 'closed-set-all-known', reason: `A closed list of ${rows.length} answers that are all well known: the least known, "${lowest.display}", still scores ${lowest.q.toFixed(2)} out of 5, so no answer can honestly be rare or the krillion.` };
  }
  return null;
}

// ---------------------------------------------------------------- step 5

/** The lowest quarter of the question by final, never fewer than three, ties with the last one included. */
export function lowestQuartile(rows) {
  const ascending = [...rows].sort((a, b) => a.final - b.final || compareText(a.answer, b.answer));
  const size = Math.min(ascending.length, Math.max(MIN_CANDIDATES, Math.ceil(ascending.length * CANDIDATE_SHARE)));
  const limit = ascending[size - 1].final;
  return ascending.filter(row => row.final <= limit);
}

/**
 * Picks the krillion of one question. `held` is Map(entity -> number of questions where it is
 * already the krillion), built from the questions processed before this one.
 * -> { row, how } or null when no answer qualifies.
 */
export function pickKrillion(rows, held, { division = true } = {}) {
  const count = row => held.get(row.entity) ?? 0;
  // 0: anyone outside the Upper School groups; 1: Upper School leadership and coaches; 2: Upper School teachers.
  // A later group is only reached when the groups before it have no candidate.
  const standing = row => (!division ? 0 : row.divisionGroup === UPPER_SCHOOL_TEACHER ? 2 : UPPER_SCHOOL_GROUPS.includes(row.divisionGroup) ? 1 : 0);
  const candidates = lowestQuartile(rows).filter(row => row.q <= KRILLION_MAX_Q
    && row.g <= KRILLION_MAX_G
    && row.display.length >= KRILLION_MIN_LENGTH
    && !row.shared
    && count(row) < KRILLION_MAX_PER_ENTITY);
  if (!candidates.length) return null;
  const best = Math.min(...candidates.map(standing));
  const pool = candidates.filter(row => standing(row) === best);
  const teachersOnly = best === 2;
  const order = (a, b) => (teachersOnly ? a.final - b.final : 0)
    || b.nominations - a.nominations
    || a.final - b.final
    || Math.min(count(a), 1) - Math.min(count(b), 1)
    || compareText(a.display, b.display);
  const row = [...pool].sort(order)[0];
  const how = teachersOnly
    ? 'every candidate is an Upper School teacher: the lowest-scoring one was taken'
    : row.nominations > 0 ? `named as the gem by ${row.nominations} of 3 raters` : 'no rater\'s gem qualified: lowest score among the candidates';
  return { row, candidates: candidates.length, passedOver: candidates.length - pool.length, how };
}

/**
 * Runs steps 4 to 6 over every question.
 *   questions [{ id, ..., rows, editorial }] with scored rows; processed in id order (plain string order).
 *   editorial is null or the { rule, reason } of a question taken out by a decision recorded in
 *   src/bank/data/disabled-questions.json; it wins over the two score rules of step 6.
 * -> [{ ...question, rows, repairs, disabled: null | { rule, reason }, krillion: null | { answer, how } }] in the order given.
 */
export function tierQuestions(questions, { division = true } = {}) {
  const held = new Map();
  const results = new Map();
  for (const question of [...questions].sort((a, b) => compareText(a.id, b.id))) {
    const { rows, repairs } = tierRows(question.rows);
    const broken = inversions(rows);
    if (broken.length) throw new Error(`${question.id}: tiers are not monotonic in the final score: ${JSON.stringify(broken[0])}`);
    const disabled = question.editorial ?? unservable(rows);
    const pick = disabled ? null : pickKrillion(rows, held, { division });
    if (pick) held.set(pick.row.entity, (held.get(pick.row.entity) ?? 0) + 1);
    const crowned = rows.map(row => (pick && row === pick.row ? { ...row, tier: KRILLION } : row));
    results.set(question.id, { ...question, rows: crowned, repairs, disabled, krillion: pick ? { answer: pick.row.display, how: pick.how, candidates: pick.candidates } : null });
  }
  return questions.map(question => results.get(question.id));
}
