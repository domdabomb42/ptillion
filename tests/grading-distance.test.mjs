import test from 'node:test';
import assert from 'node:assert/strict';
import {
  damerauLevenshtein,
  allowanceFor,
  MIN_FUZZY_LENGTH,
  LONG_FUZZY_LENGTH,
} from '../src/grading/distance.mjs';

test('distance counts insertions, deletions and substitutions', () => {
  assert.equal(damerauLevenshtein('kitten', 'sitting'), 3);
  assert.equal(damerauLevenshtein('yttrum', 'yttrium'), 1);
  assert.equal(damerauLevenshtein('same', 'same'), 0);
  assert.equal(damerauLevenshtein('', 'abc'), 3);
  assert.equal(damerauLevenshtein('abc', ''), 3);
});

test('an adjacent transposition is a single edit', () => {
  assert.equal(damerauLevenshtein('abcd', 'abdc'), 1);
  assert.equal(damerauLevenshtein('mocktrail', 'mocktrial'), 1);
  assert.equal(damerauLevenshtein('ca', 'abc'), 3);
});

test('the limit triggers an early exit that reports limit + 1', () => {
  assert.equal(damerauLevenshtein('aaaa', 'zzzzzzzz', 2), 3);
  assert.equal(damerauLevenshtein('abcdefgh', 'abcdefgh', 0), 0);
  assert.equal(damerauLevenshtein('abcdefgh', 'abcdefgx', 0), 1);
  assert.equal(damerauLevenshtein('algebra1', 'algebra2', 2), 1);
  assert.equal(damerauLevenshtein('short', 'muchlongerword', 1), 2);
});

test('allowance scales with length', () => {
  assert.equal(MIN_FUZZY_LENGTH, 4);
  assert.equal(LONG_FUZZY_LENGTH, 8);
  assert.equal(allowanceFor(0), 0);
  assert.equal(allowanceFor(3), 0);
  assert.equal(allowanceFor(4), 1);
  assert.equal(allowanceFor(7), 1);
  assert.equal(allowanceFor(8), 2);
  assert.equal(allowanceFor(40), 2);
});
