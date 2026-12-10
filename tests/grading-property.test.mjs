import test from 'node:test';
import assert from 'node:assert/strict';
import { grade } from '../src/grading/index.mjs';
import { expandAnswer, STRENGTH } from '../src/grading/aliases.mjs';
import { inferType } from '../src/grading/types.mjs';
import { squash } from '../src/grading/normalize.mjs';
// Every scan below covers the served questions and the ones that are built but no longer served
// (tests/bank-retired-questions.mjs), the same 320 questions these lists were written against.
import { LIVE_AND_RETIRED as PARK_TUDOR_QUESTIONS } from './bank-retired-questions.mjs';

// True duplicates in the bank: two answers in one question that are the same
// person or couple written two ways, so each one's canonical spelling is also
// an accepted spelling of the other. The engine is not loosened for these.
// Typing either canonical exactly still scores that entry, but anything
// shorter (the surname, one partner, a nickname) fits both and returns "more".
// Fix by merging the pair in the bank.
export const KNOWN_BANK_CONFLICTS = Object.freeze([
  // The promoted bank merged the four couples listed twice in pt-26 and Jenny into Jennifer Mehringer.
  { id: 'pt-26', answers: ['Mitch Poetter', 'Mitchell Poetter'] },
  { id: 'pt-26', answers: ['Will Zink', 'William Zink'] },
].map(conflict => Object.freeze(conflict)));

// Canonical answers whose plain lower-case spelling does not score, row for row. The old bank had none.
// In every one the plain spelling is not the answer any more: deleting "/" or "." joins
// two numbers ("7th/8th" -> "7th8th", "4.0" -> "40", "9/11" -> "911"), and the engine never reads two
// numbers as one. With a space where the punctuation was, every one of these answers scores.
// "Margot & the Nuclear So and So's" typed without the "&" was on this list until overlay
// 98-alias-gaps.json gave it that spelling as an alias.
// OPEN, reported: "911 memorial" is rejected although a player may well type it. An alias cannot fix
// it, because the engine keeps one digit grouping per key (see tests/bank-alias-gaps.test.mjs).
const plainReject = (id, answer, typed) => Object.freeze({ id, kind: 'plain', answer, typed, outcome: 'reject', winner: null });
export const KNOWN_PLAIN_REJECTS = Object.freeze([
  plainReject('pt-indiana-history-people-war-memorial-plaza-landmarks', 'Indiana 9/11 Memorial', 'indiana 911 memorial'),
  plainReject('pt-indy-places-indianapolis-monuments-memorials', 'Indiana 9/11 Memorial', 'indiana 911 memorial'),
  plainReject('pt-pt2-arts-publications-arts-events-2022-2026', '7th/8th Grade Choir Concert', '7th8th grade choir concert'),
  plainReject('pt-pt2-arts-publications-arts-events-2022-2026', '7th/8th Grade Instrumental Concert', '7th8th grade instrumental concert'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '4.0', '40'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '3.0', '30'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '2.0', '20'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '1.0', '10'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '3.667', '3667'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '3.333', '3333'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '2.667', '2667'),
  plainReject('pt-pt2-programs-numbers-gpa-scale-values', '2.333', '2333'),
  plainReject('pt-pt3-student-life-basketball-team-levels', '7th/8th Boys', '7th8th boys'),
  plainReject('pt-pt3-student-life-basketball-team-levels', '7th/8th Girls', '7th8th girls'),
]);

/** Pairs whose canonical spellings are each an accept-level key of the other. */
function findTrueDuplicates() {
  const duplicates = [];
  for (const question of PARK_TUDOR_QUESTIONS) {
    const type = inferType(question);
    const accepted = question.answers.map(answer => new Set(
      expandAnswer(answer, type).filter(entry => entry.strength >= STRENGTH.ALIAS).map(entry => entry.key),
    ));
    const canonical = question.answers.map(answer => squash(answer.answer));
    for (let first = 0; first < canonical.length; first++) {
      for (let second = first + 1; second < canonical.length; second++) {
        if (accepted[first].has(canonical[second]) && accepted[second].has(canonical[first])) {
          const answers = [question.answers[first].answer, question.answers[second].answer].sort();
          duplicates.push({ id: question.id, answers });
        }
      }
    }
  }
  return duplicates.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }) || a.answers[0].localeCompare(b.answers[0]));
}

const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;
const plainSpellings = answer => {
  const lower = answer.toLowerCase();
  return [...new Set([
    lower.replace(PUNCTUATION, '').replace(/\s+/g, ' ').trim(),
    lower.replace(PUNCTUATION, ' ').replace(/\s+/g, ' ').trim(),
  ])];
};

function findConflicts() {
  const conflicts = [];
  for (const question of PARK_TUDOR_QUESTIONS) {
    for (const { answer } of question.answers) {
      const exact = grade(answer, question);
      if (exact.outcome !== 'accept' || exact.answer !== answer) {
        conflicts.push({ id: question.id, kind: 'exact', answer, outcome: exact.outcome, winner: exact.answer ?? null });
      }
      for (const typed of plainSpellings(answer)) {
        const plain = grade(typed, question);
        const scores = plain.outcome === 'accept' || plain.outcome === 'correct';
        if (!scores || plain.answer !== answer) {
          conflicts.push({ id: question.id, kind: 'plain', answer, typed, outcome: plain.outcome, winner: plain.answer ?? null });
        }
      }
    }
  }
  return conflicts;
}

test('every canonical answer scores itself, typed exactly or in plain lower case', () => {
  assert.deepEqual(findConflicts(), KNOWN_PLAIN_REJECTS.map(conflict => ({ ...conflict })));
});

test('a known plain reject scores once the removed punctuation is typed as a space', () => {
  const spaced = answer => answer.toLowerCase().replace(/[\/.]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  for (const { id, answer } of KNOWN_PLAIN_REJECTS.filter(conflict => /\d/.test(conflict.answer))) {
    const question = PARK_TUDOR_QUESTIONS.find(candidate => candidate.id === id);
    const result = grade(spaced(answer), question);
    assert.deepEqual([result.outcome, result.answer], ['accept', answer], `${id}: ${spaced(answer)}`);
  }
});

test('no two answers in a question accept the same exact input', () => {
  for (const question of PARK_TUDOR_QUESTIONS) {
    const winners = new Set();
    for (const { answer } of question.answers) {
      const result = grade(answer, question);
      assert.equal(result.outcome, 'accept', `${question.id}: ${answer}`);
      assert.equal(winners.has(result.answer), false, `${question.id}: two inputs score ${result.answer}`);
      winners.add(result.answer);
    }
    assert.equal(winners.size, question.answers.length, question.id);
  }
});

test('true duplicates in the bank are exactly the known list', () => {
  assert.deepEqual(findTrueDuplicates(), KNOWN_BANK_CONFLICTS.map(conflict => ({ ...conflict })));
});

test('a known duplicate pair asks for more instead of guessing', () => {
  for (const { id, answers } of KNOWN_BANK_CONFLICTS) {
    const question = PARK_TUDOR_QUESTIONS.find(candidate => candidate.id === id);
    const surname = answers[0].split(' ').at(-1);
    const result = grade(surname, question);
    assert.equal(result.outcome, 'more', `${id}: ${surname}`);
    for (const answer of answers) assert.ok(result.candidates.includes(answer), `${id}: ${answer}`);
  }
});

test('grading is deterministic and never returns an answer outside the question', () => {
  const probes = ['Sarah', 'Christian', 'Algebra', 'Burger', '62nd', 'Aaron', 'zzzz', 'North', 'the', 'a', '2'];
  for (const question of PARK_TUDOR_QUESTIONS) {
    const names = new Set(question.answers.map(a => a.answer));
    for (const probe of probes) {
      const first = grade(probe, question);
      assert.deepEqual(grade(probe, question), first);
      if (first.answer !== undefined) assert.ok(names.has(first.answer), `${question.id}: ${probe}`);
      if (first.outcome === 'more') assert.ok(first.candidates.length >= 1 && first.answer === undefined);
      if (first.outcome === 'reject') assert.equal(first.answer, undefined);
    }
  }
});
