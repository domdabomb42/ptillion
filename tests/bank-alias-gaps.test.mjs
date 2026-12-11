import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { grade } from '../src/grading/index.mjs';
import { LIVE_AND_RETIRED, RETIRED_QUESTIONS } from './bank-retired-questions.mjs';

// A question the bank no longer serves (src/bank/data/disabled-questions.json) keeps its aliases and is still checked.
const question = id => LIVE_AND_RETIRED.find(candidate => candidate.id === id);
const OVERLAY = JSON.parse(readFileSync(new URL('../src/bank/overlays/98-alias-gaps.json', import.meta.url), 'utf8'));
const patches = Object.entries(OVERLAY).filter(([id]) => !id.startsWith('_'));

/** Typed forms a play-through found missing: [question id, input, answer it must score as]. */
const MUST_ACCEPT = [
  ['pt-76', 'n keystone', 'Keystone Avenue'],
  ['pt-76', 'north keystone', 'Keystone Avenue'],
  ['pt-76', 'N. Keystone', 'Keystone Avenue'],
  ['pt-73', 'Traders Point Christian Academy', 'Traders Point Christian'],
  ['pt-15', 'traders point christian academy', 'Traders Point Christian'],
  ['pt-70', 'Traders Point Christian Academy', 'Traders Point Christian'],
  ['pt-9', 'Christel House Academy', 'Christel House'],
  ['pt-indiana-history-people-musicians-from-indianapolis', 'Margot the Nuclear So and So\'s', 'Margot & the Nuclear So and So\'s'],
  ['pt-indiana-history-people-musicians-from-indianapolis', 'margot the nuclear so and sos', 'Margot & the Nuclear So and So\'s'],
  ['pt-indiana-history-people-musicians-from-indianapolis', 'Margot and the Nuclear So and So\'s', 'Margot & the Nuclear So and So\'s'],
  ['pt-74', 'harry izzys northside', 'Harry & Izzy\'s'],
];

/**
 * OPEN, reported: wanted, and not reachable from the bank. The engine keeps one digit grouping per key, so
 * beside the alias "9/11 memorial" it rejects "911 memorial" whether or not that spelling is listed too.
 * These run as todo tests: they show up in the summary and turn into ordinary passes once
 * src/grading/aliases.mjs keeps an entry for each grouping that was written down.
 */
const ENGINE_OPEN = [
  ['pt-indy-places-indianapolis-monuments-memorials', '911 memorial', 'Indiana 9/11 Memorial'],
  ['pt-indiana-history-people-war-memorial-plaza-landmarks', '911 memorial', 'Indiana 9/11 Memorial'],
];

const scoresAs = (id, input, answer) => () => {
  const verdict = grade(input, question(id));
  assert.equal(verdict.outcome, 'accept');
  assert.equal(verdict.answer, answer);
};
for (const [id, input, answer] of MUST_ACCEPT) test(`${id}: "${input}" scores as ${answer}`, scoresAs(id, input, answer));
for (const [id, input, answer] of ENGINE_OPEN) test(`${id}: "${input}" scores as ${answer}`, { todo: 'needs a grading-engine change, see the comment on ENGINE_OPEN' }, scoresAs(id, input, answer));

test('the written 9/11 spellings keep scoring while the joined one is open', () => {
  for (const [id] of ENGINE_OPEN) for (const input of ['9/11 memorial', '9-11 memorial', '9 11 memorial', 'september 11 memorial', 'Indiana 9/11 Memorial']) {
    const verdict = grade(input, question(id));
    assert.equal(verdict.outcome, 'accept', `${id}: ${input}`);
    assert.equal(verdict.answer, 'Indiana 9/11 Memorial');
  }
});

test('the bare word that two Keystone streets share still asks for more', () => {
  const verdict = grade('keystone', question('pt-76'));
  assert.equal(verdict.outcome, 'more');
  assert.deepEqual([...verdict.candidates].sort(), ['Keystone Avenue', 'Keystone Crossing']);
  assert.equal(grade('keystone crossing', question('pt-76')).answer, 'Keystone Crossing');
});

test('98-alias-gaps.json adds aliases and nothing else', () => {
  assert.ok(patches.length > 0);
  for (const [id, patch] of patches) {
    assert.deepEqual(Object.keys(patch).filter(key => !key.startsWith('_')), ['aliases'], id);
    for (const [answer, aliases] of Object.entries(patch.aliases)) {
      assert.ok(Array.isArray(aliases) && aliases.length > 0, `${id}: ${answer}`);
    }
  }
});

test('every alias in 98-alias-gaps.json is in the bank, served or retired, and scores as its own answer', () => {
  for (const [id, patch] of patches) {
    const served = question(id);
    assert.ok(served, `${id} is neither served nor retired`);
    for (const [answer, aliases] of Object.entries(patch.aliases)) {
      const entry = served.answers.find(candidate => candidate.answer === answer);
      assert.ok(entry, `${id}: no answer ${answer}`);
      for (const alias of aliases) {
        assert.ok(entry.aliases?.includes(alias), `${id}: ${answer} does not carry "${alias}"`);
        const verdict = grade(alias, served);
        assert.equal(verdict.outcome, 'accept', `${id}: "${alias}"`);
        assert.equal(verdict.answer, answer, `${id}: "${alias}"`);
      }
    }
  }
});

test('the alias pass changed no tier and no answer list', () => {
  // Pinned with the promote in tests/game.test.mjs; repeated here so an alias overlay can never move them.
  assert.equal(PARK_TUDOR_QUESTIONS.length, 163);
  assert.equal(PARK_TUDOR_QUESTIONS.reduce((sum, entry) => sum + entry.answers.length, 0), 3837);
  // The 320 questions and 6771 answers pinned before the Park Tudor-specific pass are all still built (103 retired);
  // the pt4 athletics merge added 29 questions, 27 served and 2 disabled by score, and 444 served answers.
  // The final review (src/bank/data/review-retired.json) retired 61 more, one of them a question that had been
  // disabled by score, so 348 are built as live or retired; it also added 114 answers to served questions.
  // The owner's follow-up retired 3 questions with no possible 100-point answer and removed one answer (Kyle Cox).
  assert.equal(LIVE_AND_RETIRED.length, 348);
  assert.equal(RETIRED_QUESTIONS.length, 185);
  assert.equal(LIVE_AND_RETIRED.reduce((sum, entry) => sum + entry.answers.length, 0), 7335);
});

test('the 18 owner-retired questions stay in source records but never reach the live bank', () => {
  const ids = `pt-pt-history-notable-alumni pt-pt-local-parks-within-5-miles pt-pt-student-life-pt-building-years pt-pt2-alumni-arts-and-entertainment-alumni pt-pt2-alumni-division-i-athletes pt-pt2-alumni-scholars-leaders-alumni pt-pt2-alumni-tudor-hall-alumnae pt-pt2-athletics-history-individual-state-champions pt-pt2-athletics-history-state-final-head-coaches pt-pt2-clubs-competitions-pt-non-ihsaa-competition-honors pt-pt2-history-deep-foster-hall-and-orchard-people pt-pt2-history-deep-former-campus-sites pt-pt3-athletics-coach-of-the-year pt-pt3-history-board-directors-and-trustees pt-pt3-history-pre-merger-heads pt-pt3-history-young-alumni-and-phoenix-features pt-pt3-student-life-annual-arts-performances pt-pt3-student-life-arts-spaces-groups-and-programs`.split(' ');
  const served = new Set(PARK_TUDOR_QUESTIONS.map(q => q.id));
  const retired = new Set(RETIRED_QUESTIONS.map(q => q.id));
  assert.equal(ids.length, 18);
  for (const id of ids) {
    assert.ok(retired.has(id), `${id} remains in the research bank`);
    assert.ok(!served.has(id), `${id} is absent from live questions`);
  }
});
