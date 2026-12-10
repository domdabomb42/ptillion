import test from 'node:test';
import assert from 'node:assert/strict';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { parkTudorPuzzle, createDailyPicker, PARK_CATEGORIES, ROTATION_EPOCH, NO_REPEAT_DAYS, noRepeatWindow } from '../src/park-tudor.mjs';

const DAY_MS = 86400000;
const DAYS = 730;
const dateAt = index => new Date(Date.parse(ROTATION_EPOCH) + index * DAY_MS).toISOString().slice(0, 10);
const poolOf = (bank, category) => bank.filter(q => q.category === category);
const idsByCategory = (pick, days, from = 0) => {
  const series = PARK_CATEGORIES.map(() => []);
  for (let day = from; day < from + days; day++) pick(dateAt(day)).forEach((q, slot) => series[slot].push(q.id));
  return series;
};
const livePick = date => parkTudorPuzzle(date).prompts;
const LIVE = idsByCategory(livePick, DAYS);

/** Smallest distance in days between two showings of one question, or Infinity when none repeats. */
function smallestGap(ids) {
  const last = new Map();
  let gap = Infinity;
  ids.forEach((id, day) => {
    if (last.has(id)) gap = Math.min(gap, day - last.get(id));
    last.set(id, day);
  });
  return gap;
}
const bankOf = sizes => Object.entries(sizes).flatMap(([category, n]) =>
  Array.from({ length: n }, (_, i) => ({ id: `${category}-${i}`, category, text: `${category} ${i}`, type: 'generic', answers: [] })));
const uniform = n => Object.fromEntries(PARK_CATEGORIES.map(category => [category, n]));

test('the puzzle keeps its shape: date, day number, source and one bank question per category', () => {
  const byId = new Map(PARK_TUDOR_QUESTIONS.map(q => [q.id, q]));
  assert.equal(parkTudorPuzzle(ROTATION_EPOCH).dayNumber, 1);
  for (let day = 0; day < DAYS; day++) {
    const date = dateAt(day), puzzle = parkTudorPuzzle(date);
    assert.deepEqual(Object.keys(puzzle), ['date', 'dayNumber', 'source', 'prompts']);
    assert.equal(puzzle.date, date);
    assert.equal(puzzle.dayNumber, day + 1);
    assert.equal(puzzle.source, 'ParkTudorQuestions');
    assert.deepEqual(puzzle.prompts.map(q => q.category), PARK_CATEGORIES);
    for (const prompt of puzzle.prompts) assert.equal(byId.get(prompt.id), prompt, `${prompt.id} is the bank's own question`);
  }
});

test('over 730 days every question of a category appears exactly once in each n-day cycle', () => {
  PARK_CATEGORIES.forEach((category, slot) => {
    const expected = poolOf(PARK_TUDOR_QUESTIONS, category).map(q => q.id).sort();
    const n = expected.length;
    assert.ok(n >= 2, `${category} has questions`);
    for (let start = 0; start + n <= DAYS; start += n) {
      assert.deepEqual(LIVE[slot].slice(start, start + n).sort(), expected, `${category}, cycle starting day ${start}`);
    }
  });
});

test('no question repeats within min(n-1, 21) days in any category', () => {
  assert.equal(NO_REPEAT_DAYS, 21);
  PARK_CATEGORIES.forEach((category, slot) => {
    const n = poolOf(PARK_TUDOR_QUESTIONS, category).length;
    const window = Math.min(n - 1, 21);
    assert.ok(smallestGap(LIVE[slot]) > window, `${category}: a question came back after ${smallestGap(LIVE[slot])} days, window ${window}`);
  });
});

test('larger categories get a longer window: two thirds of the cycle, never below the 21-day floor', () => {
  assert.deepEqual([1, 2, 5, 22, 23, 24, 30, 33, 45, 51, 98].map(noRepeatWindow), [0, 1, 4, 21, 21, 21, 21, 22, 30, 34, 65]);
  PARK_CATEGORIES.forEach((category, slot) => {
    const n = poolOf(PARK_TUDOR_QUESTIONS, category).length;
    assert.ok(noRepeatWindow(n) >= Math.min(n - 1, 21));
    assert.ok(smallestGap(LIVE[slot]) > noRepeatWindow(n), `${category}: gap ${smallestGap(LIVE[slot])}, window ${noRepeatWindow(n)}`);
  });
});

test('a new cycle is a new order wherever the no-repeat window leaves room for one', () => {
  PARK_CATEGORIES.forEach((category, slot) => {
    const n = poolOf(PARK_TUDOR_QUESTIONS, category).length;
    if (n <= NO_REPEAT_DAYS + 1) return;
    const cycles = [];
    for (let start = 0; start + n <= DAYS; start += n) cycles.push(LIVE[slot].slice(start, start + n).join('|'));
    assert.equal(new Set(cycles).size, cycles.length, `${category} repeats a whole cycle order`);
  });
});

test('the same date gives the same puzzle on repeated calls, in any call order, on a fresh server', async () => {
  const again = idsByCategory(livePick, DAYS);
  assert.deepEqual(again, LIVE);
  const fresh = await import('../src/park-tudor.mjs?fresh-server');
  assert.notEqual(fresh.parkTudorPuzzle, parkTudorPuzzle);
  const order = Array.from({ length: DAYS }, (_, day) => day).sort((a, b) => (a * 7919) % DAYS - (b * 7919) % DAYS);
  assert.notDeepEqual(order.slice(0, 5), [0, 1, 2, 3, 4]);
  for (const day of [DAYS - 1, ...order]) {
    assert.deepEqual(fresh.parkTudorPuzzle(dateAt(day)).prompts.map(q => q.id), LIVE.map(ids => ids[day]), `day ${day}`);
  }
});

test('the order of the bank file does not change any pick', () => {
  const reversed = createDailyPicker([...PARK_TUDOR_QUESTIONS].reverse());
  assert.deepEqual(idsByCategory(reversed, 200), LIVE.map(ids => ids.slice(0, 200)));
});

test('small and odd category sizes still rotate fully and never repeat inside the window', () => {
  for (const n of [1, 2, 3, 5, 21, 22, 23, 24, 25, 40]) {
    const bank = bankOf(uniform(n));
    const series = idsByCategory(createDailyPicker(bank), n * 12 + 5);
    series.forEach((ids, slot) => {
      const expected = poolOf(bank, PARK_CATEGORIES[slot]).map(q => q.id).sort();
      for (let start = 0; start + n <= ids.length; start += n) assert.deepEqual(ids.slice(start, start + n).sort(), expected, `n=${n}`);
      if (n > 1) assert.ok(smallestGap(ids) > Math.min(n - 1, 21), `n=${n}: gap ${smallestGap(ids)}`);
    });
  }
});

test('dates before the epoch are served and keep the same guarantees across the epoch', () => {
  const series = idsByCategory(livePick, 400, -200);
  PARK_CATEGORIES.forEach((category, slot) => {
    const n = poolOf(PARK_TUDOR_QUESTIONS, category).length;
    assert.ok(smallestGap(series[slot]) > Math.min(n - 1, 21), category);
  });
  assert.equal(parkTudorPuzzle(dateAt(-1)).dayNumber, 0);
});

test('a date that is not a date is refused instead of silently picking something', () => {
  assert.throws(() => parkTudorPuzzle('not-a-date'), /date/i);
  assert.throws(() => parkTudorPuzzle(undefined), /date/i);
});

test('a category with no question is reported by name', () => {
  const bank = bankOf(uniform(3)).filter(q => q.category !== 'Athletics');
  assert.throws(() => createDailyPicker(bank)(ROTATION_EPOCH), /Missing Park Tudor category: Athletics/);
});

test('a question added with a `since` date leaves every earlier day exactly as it was', () => {
  const before = bankOf(uniform(30));
  const joinDay = 100, category = PARK_CATEGORIES[1];
  const added = { id: 'late-arrival', category, text: 'Late', type: 'generic', answers: [], since: dateAt(joinDay) };
  const after = [added, ...before];
  const was = idsByCategory(createDailyPicker(before), 400), now = idsByCategory(createDailyPicker(after), 400);
  PARK_CATEGORIES.forEach((name, slot) => {
    assert.deepEqual(now[slot].slice(0, joinDay), was[slot].slice(0, joinDay), `${name} before the join date`);
    if (name !== category) assert.deepEqual(now[slot], was[slot], `${name} is another category and does not move at all`);
  });
  const mine = now[1];
  assert.ok(!mine.slice(0, joinDay).includes('late-arrival'));
  const firstShown = mine.indexOf('late-arrival');
  assert.ok(firstShown >= joinDay && firstShown < joinDay + 31, `shown within its first cycle, on day ${firstShown}`);
  assert.ok(smallestGap(mine) > 21, `no repeat across the join: gap ${smallestGap(mine)}`);
  const expected = poolOf(after, category).map(q => q.id).sort();
  for (let start = joinDay; start + 31 <= mine.length; start += 31) assert.deepEqual(mine.slice(start, start + 31).sort(), expected);
});

test('several questions joining on different dates, some mid-cycle, never cause a repeat inside the window', () => {
  for (const n of [2, 5, 22, 24, 30]) {
    const base = bankOf(uniform(n));
    const joins = [3, 17, 17, 40, 41, 95, 200];
    const late = joins.flatMap((day, i) => PARK_CATEGORIES.map(category => ({ id: `${category}-late-${i}`, category, text: 'Late', type: 'generic', answers: [], since: dateAt(day) })));
    const was = idsByCategory(createDailyPicker(base), 500);
    const now = idsByCategory(createDailyPicker([...base, ...late]), 500);
    now.forEach((ids, slot) => {
      assert.deepEqual(ids.slice(0, 3), was[slot].slice(0, 3));
      let size = n, from = 0;
      for (const day of [...new Set(joins)].concat(500)) {
        const window = noRepeatWindow(size);
        // From an era's first day on, its own window holds, looking back across the join as well.
        for (let d = from; d < day; d++) {
          const recent = ids.slice(Math.max(0, d - window), d);
          assert.ok(!recent.includes(ids[d]), `n=${n}, day ${d}: ${ids[d]} was shown in the previous ${window} days`);
        }
        size += joins.filter(d => d === day).length; from = day;
      }
      for (let i = 0; i < joins.length; i++) assert.ok(ids.indexOf(`${PARK_CATEGORIES[slot]}-late-${i}`) >= joins[i]);
    });
  }
});

test('a question added without `since` moves only its own category', () => {
  const before = bankOf(uniform(30));
  const added = { id: 'undated', category: PARK_CATEGORIES[2], text: 'Undated', type: 'generic', answers: [] };
  const was = idsByCategory(createDailyPicker(before), 200), now = idsByCategory(createDailyPicker([...before, added]), 200);
  PARK_CATEGORIES.forEach((name, slot) => {
    if (slot !== 2) assert.deepEqual(now[slot], was[slot], name);
  });
  assert.ok(now[2].includes('undated'));
});

test('a `since` date before the epoch means the question was always there; a malformed one is refused', () => {
  const base = bankOf(uniform(4));
  const early = { id: 'early', category: PARK_CATEGORIES[0], text: 'Early', type: 'generic', answers: [], since: dateAt(-50) };
  const series = idsByCategory(createDailyPicker([...base, early]), 10);
  assert.ok(series[0].slice(0, 5).includes('early'));
  assert.throws(() => createDailyPicker([...base, { ...early, since: 'soon' }])(ROTATION_EPOCH), /date/i);
});
