import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fold,
  squash,
  tokenize,
  romanToNumber,
  numberToRoman,
  canonicalizeNumbers,
  isDigitToken,
  digitSignature,
} from '../src/grading/normalize.mjs';

test('fold strips accents, case, punctuation and extra whitespace', () => {
  assert.equal(fold('São Tomé & Príncipe'), 'sao tome and principe');
  assert.equal(fold("McDonald's"), 'mcdonalds');
  assert.equal(fold('McDonald’s'), 'mcdonalds');
  assert.equal(fold('Chick-fil-A'), 'chick fil a');
  assert.equal(fold('  T.J.   Gee '), 't j gee');
  assert.equal(fold(null), '');
  assert.equal(fold(42), '42');
});

test('squash matches the legacy normalize() output', () => {
  assert.equal(squash('São Tomé & Príncipe'), 'saotomeandprincipe');
  assert.equal(squash('Chick-fil-A'), 'chickfila');
  assert.equal(squash('  '), '');
});

test('tokenize splits folded text and returns no empty tokens', () => {
  assert.deepEqual(tokenize('AP U.S. History'), ['ap', 'u', 's', 'history']);
  assert.deepEqual(tokenize('Baker-Alfeld'), ['baker', 'alfeld']);
  assert.deepEqual(tokenize(' ... '), []);
});

test('Roman numerals convert both ways for I through X only', () => {
  const expected = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
  expected.forEach((roman, index) => {
    assert.equal(romanToNumber(roman), index + 1);
    assert.equal(numberToRoman(index + 1), roman);
  });
  assert.equal(romanToNumber('xi'), null);
  assert.equal(romanToNumber('mix'), null);
  assert.equal(numberToRoman(11), null);
  assert.equal(numberToRoman(0), null);
});

test('canonicalizeNumbers turns ordinals and number words into digits', () => {
  assert.deepEqual(canonicalizeNumbers(['62nd', 'street']), ['62', 'street']);
  assert.deepEqual(canonicalizeNumbers(['sixty', 'second', 'street']), ['62', 'street']);
  assert.deepEqual(canonicalizeNumbers(['twenty', 'tap']), ['20', 'tap']);
  assert.deepEqual(canonicalizeNumbers(['seasons', 'fifty', 'two']), ['seasons', '52']);
  assert.deepEqual(canonicalizeNumbers(['girl', 'two', 'girl']), ['girl', '2', 'girl']);
  assert.deepEqual(canonicalizeNumbers(['1st', '3rd', 'ninth', 'thirtieth']), ['1', '3', '9', '30']);
});

test('Roman numerals are converted only when asked', () => {
  assert.deepEqual(canonicalizeNumbers(['algebra', 'ii']), ['algebra', 'ii']);
  assert.deepEqual(canonicalizeNumbers(['algebra', 'ii'], { roman: true }), ['algebra', '2']);
  assert.deepEqual(canonicalizeNumbers(['french', 'v', 'ap'], { roman: true }), ['french', '5', 'ap']);
  assert.deepEqual(canonicalizeNumbers(['algebra', 'two'], { roman: true }), ['algebra', '2']);
});

test('digit helpers identify protected tokens', () => {
  assert.equal(isDigitToken('62'), true);
  assert.equal(isDigitToken('62nd'), false);
  assert.equal(digitSignature(['62', 'street']), '62');
  assert.equal(digitSignature(['girl', '2', 'girl', '7']), '2 7');
  assert.equal(digitSignature(['street']), '');
});

test('helpers never mutate their inputs', () => {
  const tokens = Object.freeze(['sixty', 'second', 'street']);
  assert.deepEqual(canonicalizeNumbers(tokens), ['62', 'street']);
  assert.deepEqual(tokens, ['sixty', 'second', 'street']);
});
