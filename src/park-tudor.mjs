import { PARK_TUDOR_QUESTIONS } from './ParkTudorQuestions.mjs';

export const PARK_CATEGORIES = ['Faculty & Staff', 'Athletics', 'Academics', 'Campus & Student Life', 'History & Legacy', 'First Names', 'Last Names'];

/** Day 1 of the game, and day 0 of every category's rotation. */
export const ROTATION_EPOCH = '2026-07-16';
/** The shortest no-repeat window any category with room for it gets, in days. */
export const NO_REPEAT_DAYS = 21;
/**
 * Days during which a question of an n-question category is not shown again:
 * two thirds of the cycle, at least NO_REPEAT_DAYS, and never more than the
 * n-1 days a pool of n can sustain. The remaining third is the room each new
 * cycle has to differ from the last.
 */
export const noRepeatWindow = n => Math.min(n - 1, Math.max(NO_REPEAT_DAYS, Math.floor(2 * n / 3)));

const DAY_MS = 86400000;

/*
 * The daily pick is a rotation, computed from the date and the bank alone:
 * nothing is stored, so every server gives the same puzzle for the same date.
 *
 * Per category, the questions are walked one a day in a seeded order. When
 * the walk has shown all n of them, a new order is drawn with a new seed, so
 * every question appears exactly once in each n-day cycle. A new order may
 * not place a question on a day within the no-repeat window of its last
 * showing, which is the only limit on how far a cycle can differ from the one
 * before it: a category of 22 questions or fewer keeps one fixed order, and
 * the larger the category the freer the reshuffle.
 *
 * Changing the bank:
 *  - Reordering the file, or editing a question's text or answers, changes no pick.
 *  - A question added with `since: 'YYYY-MM-DD'` joins its category on that
 *    date. Every earlier day stays exactly as it was; a new cycle over the
 *    larger pool starts on that date and still honours the no-repeat window.
 *  - A question added without `since`, removed, or moved to another category
 *    counts as having always been so: that category's days, past and future,
 *    are redrawn. The other categories never move.
 */

function hash(value) {
  let h = 2166136261;
  for (const char of value) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  // Final avalanche, so seeds that differ only in their last characters give unrelated orders.
  h ^= h >>> 16; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function dayIndex(date) {
  const time = typeof date === 'string' ? Date.parse(date) : NaN;
  if (!Number.isFinite(time)) throw new RangeError(`Not a puzzle date: ${JSON.stringify(date)}`);
  return Math.floor((time - Date.parse(ROTATION_EPOCH)) / DAY_MS);
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The category's pools over time: [{ start, pool }], each pool sorted by id, the first starting on day 0. */
function erasOf(questions) {
  const joins = questions.map(question => ({ question, day: question.since === undefined ? 0 : Math.max(0, dayIndex(question.since)) }));
  const starts = [...new Set([0, ...joins.map(join => join.day)])].sort((a, b) => a - b);
  return starts.map(start => ({ start, pool: joins.filter(join => join.day <= start).map(join => join.question).sort(byId) }));
}

/**
 * One cycle's order for a pool starting on day `start`: a seeded shuffle in
 * which no question lands on a day inside the no-repeat window of its last
 * showing. Each day takes the lowest-keyed question that is free to be shown;
 * one always is, because the window is shorter than the pool.
 */
function arrange(pool, seed, start, lastShown) {
  const window = noRepeatWindow(pool.length);
  const waiting = pool
    .map(question => ({ question, key: hash(`${seed}:${question.id}`), freeFrom: lastShown.has(question.id) ? lastShown.get(question.id) + window + 1 - start : 0 }))
    .sort((a, b) => a.key - b.key || byId(a.question, b.question));
  const order = [];
  while (waiting.length) {
    const next = waiting.findIndex(entry => entry.freeFrom <= order.length);
    if (next < 0) throw new Error(`Rotation cannot place a question on day ${start + order.length}`);
    order.push(waiting.splice(next, 1)[0].question);
  }
  return order;
}

/** day index -> question, for one category. Cycles are derived in order from day 0 and remembered. */
function createRotation(category, questions) {
  if (!questions.length) throw new Error(`Missing Park Tudor category: ${category}`);
  const eras = erasOf(questions);
  if (!eras[0].pool.length) throw new Error(`Missing Park Tudor category: ${category} (no question without a later \`since\` date)`);
  const cycles = [], lastShown = new Map();
  let nextStart = 0, era = 0;

  const extendTo = day => {
    while (nextStart <= day) {
      while (eras[era + 1]?.start <= nextStart) era++;
      const { pool } = eras[era];
      const order = arrange(pool, `${category}:${nextStart}`, nextStart, lastShown);
      // A cycle is cut short only where a later-dated question joins the pool.
      const length = Math.min(pool.length, (eras[era + 1]?.start ?? Infinity) - nextStart);
      for (let i = 0; i < length; i++) lastShown.set(order[i].id, nextStart + i);
      cycles.push({ start: nextStart, order });
      nextStart += length;
    }
  };

  return day => {
    extendTo(Math.max(day, 0));
    if (day < 0) {
      // Before the epoch the first order simply repeats, which keeps every guarantee across day 0.
      const { order } = cycles[0];
      return order[((day % order.length) + order.length) % order.length];
    }
    let low = 0, high = cycles.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (cycles[mid].start <= day) low = mid; else high = mid - 1;
    }
    return cycles[low].order[day - cycles[low].start];
  };
}

/** A picker over `bank`: date -> one question per category, in PARK_CATEGORIES order. */
export function createDailyPicker(bank) {
  let rotations = null;
  return date => {
    const day = dayIndex(date);
    rotations ??= PARK_CATEGORIES.map(category => createRotation(category, bank.filter(q => q.category === category)));
    return rotations.map(rotation => rotation(day));
  };
}

const pickDaily = createDailyPicker(PARK_TUDOR_QUESTIONS);

export function parkTudorPuzzle(date) {
  const prompts = pickDaily(date);
  return {
    date,
    dayNumber: Math.floor((Date.parse(date) - Date.parse(ROTATION_EPOCH)) / DAY_MS) + 1,
    source: 'ParkTudorQuestions',
    prompts,
  };
}

/** The question set a practice run is played on. */
export const PRACTICE_SET = 'park_practice';
const PRACTICE_POOLS = new Map(PARK_CATEGORIES.map(category => [category, PARK_TUDOR_QUESTIONS.filter(q => q.category === category).sort(byId)]));

/**
 * A practice dive: one Park Tudor question per category, drawn from `seed`
 * (the run id), so a run always gets the same questions back. Today's daily
 * questions are left out, so practice never gives away the daily answers.
 */
export function parkTudorPracticePuzzle(date, seed) {
  const daily = new Set(pickDaily(date).map(q => q.id));
  const prompts = PARK_CATEGORIES.map(category => {
    const all = PRACTICE_POOLS.get(category);
    const pool = all.filter(q => !daily.has(q.id));
    const from = pool.length ? pool : all;
    return from[hash(`${seed}:${category}`) % from.length];
  });
  return { ...parkTudorPuzzle(date), source: 'ParkTudorPractice', prompts };
}
