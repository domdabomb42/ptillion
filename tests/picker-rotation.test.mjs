import test from 'node:test';
import assert from 'node:assert/strict';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { parkTudorPuzzle, parkTudorPracticePuzzle, createDailyPicker, PARK_CATEGORIES, ROTATION_EPOCH, noRepeatWindow } from '../src/park-tudor.mjs';

const DAYS = 730, DAY_MS = 86400000, HISTORY = 'History & Legacy';
const OTHERS = PARK_CATEGORIES.filter(category => category !== HISTORY);
const dateAt = day => new Date(Date.parse(ROTATION_EPOCH) + day * DAY_MS).toISOString().slice(0, 10);
const bankOf = n => PARK_CATEGORIES.flatMap(category => Array.from({ length: n }, (_, i) => ({ id: `${category}-${i}`, category, text: `${category} ${i}`, answers: [] })));
const livePick = date => parkTudorPuzzle(date).prompts;
const seriesOf = (pick, days = DAYS) => {
  const series = new Map(PARK_CATEGORIES.map(category => [category, []]));
  for (let day = 0; day < days; day++) for (const question of pick(dateAt(day))) series.get(question.category).push(question.id);
  return series;
};
const LIVE = seriesOf(livePick);
function smallestGap(ids) {
  const last = new Map(); let gap = Infinity;
  ids.forEach((id, index) => { if (last.has(id)) gap = Math.min(gap, index - last.get(id)); last.set(id, index); });
  return gap;
}

test('730 games have seven distinct questions, six guaranteed categories, and fair extra slots', () => {
  const bank = new Map(PARK_TUDOR_QUESTIONS.map(q => [q.id, q]));
  const extraCounts = new Map(OTHERS.map(category => [category, 0]));
  for (let day = 0; day < DAYS; day++) {
    const date = dateAt(day), puzzle = parkTudorPuzzle(date);
    assert.equal(puzzle.date, date);
    assert.equal(puzzle.dayNumber, day + 1);
    assert.equal(puzzle.source, 'ParkTudorQuestions');
    assert.equal(puzzle.prompts.length, 7);
    assert.equal(new Set(puzzle.prompts.map(q => q.id)).size, 7, date);
    for (const question of puzzle.prompts) assert.equal(question, bank.get(question.id));
    for (const category of OTHERS) assert.ok(puzzle.prompts.some(q => q.category === category), `${date}: ${category}`);
    assert.equal(puzzle.prompts.filter(q => q.category === HISTORY).length, day % 2 === 0 ? 1 : 0, date);
    if (day % 2) {
      const extra = OTHERS.find(category => puzzle.prompts.filter(q => q.category === category).length === 2);
      assert.ok(extra, date);
      extraCounts.set(extra, extraCounts.get(extra) + 1);
    }
  }
  assert.ok(Math.max(...extraCounts.values()) - Math.min(...extraCounts.values()) <= 1);
});

test('all seven history questions appear before any repeat and advance only on history days', () => {
  const expected = PARK_TUDOR_QUESTIONS.filter(q => q.category === HISTORY).map(q => q.id).sort();
  const ids = LIVE.get(HISTORY);
  assert.equal(expected.length, 7);
  assert.equal(ids.length, DAYS / 2);
  for (let start = 0; start + 7 <= ids.length; start += 7) assert.deepEqual(ids.slice(start, start + 7).sort(), expected);
});

test('all category rotations include extra selections, cycle fully, and maintain no-repeat windows', () => {
  for (const category of PARK_CATEGORIES) {
    const expected = PARK_TUDOR_QUESTIONS.filter(q => q.category === category).map(q => q.id).sort();
    const ids = LIVE.get(category), n = expected.length;
    for (let start = 0; start + n <= ids.length; start += n)
      assert.deepEqual(ids.slice(start, start + n).sort(), expected, `${category} at selection ${start}`);
    assert.ok(smallestGap(ids) > noRepeatWindow(n), `${category}: ${smallestGap(ids)}`);
  }
});

test('daily picks are deterministic across call order, fresh servers and bank ordering', async () => {
  const expected = Array.from({ length: DAYS }, (_, day) => livePick(dateAt(day)).map(q => q.id));
  const fresh = await import('../src/park-tudor.mjs?fresh-server');
  const reversed = createDailyPicker([...PARK_TUDOR_QUESTIONS].reverse());
  for (let day = DAYS - 1; day >= 0; day--) {
    assert.deepEqual(fresh.parkTudorPuzzle(dateAt(day)).prompts.map(q => q.id), expected[day]);
    assert.deepEqual(reversed(dateAt(day)).map(q => q.id), expected[day]);
  }
});

test('practice follows the 50 percent history schedule, excludes daily picks and has no duplicates', () => {
  for (let day = 0; day < DAYS; day++) {
    const date = dateAt(day), daily = new Set(livePick(date).map(q => q.id));
    const prompts = parkTudorPracticePuzzle(date, `run-${day}`).prompts;
    assert.equal(prompts.length, 7);
    assert.equal(new Set(prompts.map(q => q.id)).size, 7, date);
    assert.ok(prompts.every(q => !daily.has(q.id)), date);
    assert.equal(prompts.filter(q => q.category === HISTORY).length, day % 2 === 0 ? 1 : 0);
  }
});

test('small and odd pools fully rotate by selection, including replacement slots', () => {
  for (const n of [2, 3, 5, 7, 21, 22, 23, 24, 25, 40]) {
    const bank = bankOf(n), series = seriesOf(createDailyPicker(bank), n * 24 + 24);
    for (const category of PARK_CATEGORIES) {
      const ids = series.get(category), expected = bank.filter(q => q.category === category).map(q => q.id).sort();
      for (let start = 0; start + n <= ids.length; start += n) assert.deepEqual(ids.slice(start, start + n).sort(), expected);
      assert.ok(smallestGap(ids) > noRepeatWindow(n), `${category}, n=${n}`);
    }
  }
});

test('dated additions preserve all earlier games and unrelated category picks', () => {
  const before = bankOf(30), category = 'Athletics', join = 101;
  const added = { id: 'late-arrival', category, text: 'Late', answers: [], since: dateAt(join) };
  const oldPick = createDailyPicker(before), newPick = createDailyPicker([added, ...before]);
  let seen = false;
  for (let day = 0; day < 400; day++) {
    const prior = oldPick(dateAt(day)), current = newPick(dateAt(day));
    if (day < join) assert.deepEqual(current.map(q => q.id), prior.map(q => q.id), `day ${day}`);
    else for (const other of PARK_CATEGORIES.filter(name => name !== category))
      assert.deepEqual(current.filter(q => q.category === other).map(q => q.id), prior.filter(q => q.category === other).map(q => q.id));
    if (day < join) assert.ok(!current.some(q => q.id === added.id));
    seen ||= current.some(q => q.id === added.id);
  }
  assert.ok(seen);
});

test('invalid dates and missing categories fail clearly', () => {
  assert.throws(() => parkTudorPuzzle('not-a-date'), /date/i);
  assert.throws(() => parkTudorPuzzle(undefined), /date/i);
  assert.throws(() => createDailyPicker(bankOf(3).filter(q => q.category !== 'Athletics'))(ROTATION_EPOCH), /Missing Park Tudor category: Athletics/);
  assert.throws(() => createDailyPicker([...bankOf(3), { id: 'bad', category: 'Athletics', since: 'soon' }])(ROTATION_EPOCH), /date/i);
});

test('dates before the epoch remain deterministic and contain seven distinct questions', () => {
  const picker = createDailyPicker(PARK_TUDOR_QUESTIONS);
  for (let day = -30; day < 0; day++) {
    const date = dateAt(day), ids = picker(date).map(q => q.id);
    assert.equal(ids.length, 7);
    assert.equal(new Set(ids).size, 7, date);
    assert.deepEqual(ids, picker(date).map(q => q.id));
  }
  assert.equal(parkTudorPuzzle(dateAt(-1)).dayNumber, 0);
});
