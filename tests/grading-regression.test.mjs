// Mis-grades reported by adversarial testing. Each row failed before the
// engine was hardened; none of them may ever fail again.
//
// Row: [questionId, input, acceptable outcomes, expected answer when scoring].

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { grade } from '../src/grading/index.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { DEMO } from '../src/demo.mjs';

const QUESTIONS = new Map([...PARK_TUDOR_QUESTIONS, ...DEMO.prompts].map(question => [question.id, question]));
const SCORING = new Set(['accept', 'correct']);
const NEVER_SCORES = 'more|reject';
const SCORES = 'accept|correct';

function check([questionId, input, acceptable, answer]) {
  const result = grade(input, QUESTIONS.get(questionId));
  const label = `${questionId} ${JSON.stringify(input)} -> ${result.outcome}/${result.reason} ${result.answer ?? ''}`;
  assert.ok(acceptable.split('|').includes(result.outcome), `${label} (wanted ${acceptable})`);
  if (answer && SCORING.has(result.outcome)) assert.equal(result.answer, answer, label);
}

const PEOPLE = [
  ['pt-47', 'amy stewart', NEVER_SCORES],
  ['pt-47', 'abby schmidt', NEVER_SCORES],
  ['pt-47', 'amy salatich', NEVER_SCORES],
  ['pt-48', 'kim whitehead', NEVER_SCORES],
  ['pt-36', 'megan johnson', NEVER_SCORES],
  ['pt-60', 'megan johnson', NEVER_SCORES],
  ['pt-60', 'mandi johnson', NEVER_SCORES],
  ['pt-66', 'bryan', NEVER_SCORES],
  ['pt-66', 'davis', NEVER_SCORES],
  ['pt-66', 'gabby', NEVER_SCORES],
  ['pt-66', 'lora', NEVER_SCORES],
  ['pt-66', 'abbey', 'correct', 'Abby'],
  ['pt-26', 'john burns iii', SCORES, 'John E. Burns III'],
  ['pt-26', 'john burns', 'accept', 'John Burns'],
  ['pt-26', 'eli lilly sr', NEVER_SCORES],
  ['pt-65', 'thomas black sr', NEVER_SCORES],
  ['pt-26', 'griffiths', 'accept', 'William Griffiths'],
  ['pt-26', 'jeff risinger', SCORES, 'Jeff & Amy Risinger'],
  ['pt-26', 'amy risinger', SCORES, 'Jeff & Amy Risinger'],
  ['pt-26', 'jeff and amy risinger', SCORES, 'Jeff & Amy Risinger'],
  ['pt-26', 'clinton sharp', SCORES, 'CARMEN/Clinton Sharp'],
  ['pt-60', 'eva lemon', SCORES, 'Eva-Maria Lemon'],
  ['pt-60', 'maria lemon', SCORES, 'Eva-Maria Lemon'],
  ['pt-60', 'ying chen', SCORES, 'Ying-Sin Chen'],
  ['pt-65', 't.e. black', SCORES, 'Thomas E. Black, Jr.'],
  ['pt-26', 'jk lilly', SCORES, 'Josiah K. Lilly Jr.'],
  ['pt-26', 'j.k. lilly jr.', SCORES, 'Josiah K. Lilly Jr.'],
  ['pt-26', 'Ω中ж жñ øüñ🍕中ñ😀øß', 'reject'],
  // Launch review: a typo resolves to the nearest sibling or asks for more.
  ['pt-26', 'manda Kleiman', 'correct', 'Amanda Kleiman'],
  ['pt-26', 'lizabeth Miller', 'more'],
  ['pt-26', 'elizabeth mullr', 'correct', 'Elizabeth Muller'],
];

const COURSES = [
  ['pt-18', 'AP Calc AB', NEVER_SCORES],
  ['pt-18', 'Calc AB', NEVER_SCORES],
  ['pt-18', 'AP Calculus AB', NEVER_SCORES],
  ['pt-18', 'AP Calculus g', NEVER_SCORES],
  ['pt-18', 'AP Calc BC', SCORES, 'AP Calculus BC'],
  ['pt-16', 'English 1+', 'accept|correct|more', 'English I Plus'],
  ['pt-19', 'Science', NEVER_SCORES],
  ['pt-20', 'US Government', SCORES, 'U.S. Government and Political History'],
  ['pt-20', 'US Gov', SCORES, 'U.S. Government and Political History'],
  ['pt-20', 'United States History', SCORES, 'U.S. History'],
  ['pt-20', 'AP United States History', SCORES, 'AP U.S. History'],
  ['pt-19', 'chemisty', 'correct', 'Chemistry'],
  ['pt-19', 'ap chemisty', 'correct', 'AP Chemistry'],
  ['pt-19', 'boilogy', 'correct', 'Biology'],
  ['pt-19', 'phsyics', 'correct', 'Physics'],
  ['pt-20', 'us histroy', 'correct', 'U.S. History'],
  ['pt-19', 'AIS 1', 'accept', 'Advanced Interdisciplinary Studies I'],
  ['pt-19', 'AIS II', 'accept', 'Advanced Interdisciplinary Studies II'],
  ['pt-19', 'AIS', 'more'],
  ['pt-18', 'Alg 2', SCORES, 'Algebra II'],
  ['pt-18', 'Alg 1', SCORES, 'Algebra I'],
  ['pt-18', 'Adv Algebra 2 Trig', SCORES, 'Advanced Algebra II with Trigonometry'],
  ['pt-17', 'Adv Photography', SCORES, 'Advanced Photography'],
  ['pt-18', 'Math Seminar', SCORES, 'Mathematics Seminar'],
  ['pt-17', 'Tech Theatre 1', SCORES, 'Technical Theatre I'],
  ['pt-17', 'Tech Theater', 'more'],
  ['pt-20', 'Intro to Business', SCORES, 'Introduction to Business Administration'],
  ['pt-20', 'Intro to Business Administration', 'accept', 'Introduction to Business Administration'],
  ['pt-19', 'Intro to Biochem', SCORES, 'Introduction to Biochemistry and Organic Chemistry'],
  ['pt-19', 'Intro to Biochemistry and Organic Chemistry', 'accept', 'Introduction to Biochemistry and Organic Chemistry'],
  ['pt-19', 'Enviro Sci', SCORES, 'Environmental Science'],
  ['pt-19', 'Microbio', SCORES, 'Microbiology'],
  ['pt-16', 'AP Lang and Comp', SCORES, 'AP English Language and Composition'],
  ['pt-16', 'AP Lit and Comp', SCORES, 'AP English Literature and Composition'],
  ['pt-16', 'Creative Writing Short Stories', SCORES, 'Creative Writing: Short Stories'],
  ['pt-21', 'Spanish', 'more'],
  // Launch review: "A" in front of a course is not an article to drop.
  // AP Computer Science A puts the word "A" in pt-19; a leading "A" is still "AP" cut short.
  ['pt-19', 'A Biology', 'correct', 'AP Biology'],
  ['pt-19', 'A Chemistry', 'correct', 'AP Chemistry'],
  ['pt-17', 'A Music Theory', 'correct', 'AP Music Theory'],
  ['pt-19', 'Biology', 'accept', 'Biology'],
  ['pt-17', 'Music Theory', 'accept', 'Music Theory'],
];

const SCHOOLS = [
  ['pt-8', 'Indianapolis', NEVER_SCORES],
  ['pt-14', 'Indianapolis', NEVER_SCORES],
  ['pt-67', 'Indianapolis', NEVER_SCORES],
  ['pt-13', 'Indianapolis', NEVER_SCORES],
  ['pt-67', 'Indiana', NEVER_SCORES],
  ['pt-7', 'Central', 'more'],
  ['pt-68', 'Central', NEVER_SCORES],
  ['pt-10', 'North', 'more'],
  ['pt-71', 'North', 'more'],
  ['pt-69', 'South', NEVER_SCORES],
  ['pt-68', 'West', NEVER_SCORES],
  ['pt-68', 'Tri', NEVER_SCORES],
  ['pt-9', 'Christian', 'more'],
  ['pt-8', 'Catholic', 'more'],
  ['pt-13', 'Catholic', 'more'],
  ['pt-13', 'Lawrence', 'more'],
  ['pt-69', 'Lawrence', 'more'],
  ['pt-7', 'Bishop', NEVER_SCORES],
  ['pt-15', 'Prep', NEVER_SCORES],
  ['pt-7', 'North Central', 'accept', 'North Central'],
  ['pt-7', 'Indianapolis Shortridge', SCORES, 'Shortridge'],
  ['pt-15', 'International School of Indiana', SCORES, 'International School of Indiana'],
  ['pt-12', 'brebeuf jesuit preparatory school', SCORES, 'Brebeuf Jesuit'],
  ['pt-12', 'Brebeuf Jesuit Prep', SCORES, 'Brebeuf Jesuit'],
  ['pt-13', 'Culver Academies', SCORES, 'Culver'],
  ['pt-15', 'Anderson Prep', SCORES, 'Anderson Preparatory Academy'],
  ['pt-67', 'Anderson Prep', SCORES, 'Anderson Preparatory Academy'],
  ['pt-8', 'Mount Vernon', SCORES, 'Mt. Vernon'],
  ['pt-6', 'Indy Lutheran', SCORES, 'Indianapolis Lutheran'],
  ['pt-72', 'Arsenal Tech', SCORES, 'Arsenal Tech'],
  ['pt-72', 'Tech', 'accept|correct|more', 'Arsenal Tech'],
  ['pt-7', 'Purdue Poly', SCORES, 'Purdue Polytechnic Broad Ripple'],
  ['pt-9', 'Purdue Poly', SCORES, 'Purdue Polytechnic'],
  ['pt-7', 'ISI', 'accept', 'International School of Indiana'],
  ['pt-12', 'Brebuef', 'correct', 'Brebeuf Jesuit'],
  ['pt-7', 'Chatterd', 'correct', 'Bishop Chatard'],
  ['pt-7', 'atucks', 'correct', 'Crispus Attucks'],
  ['pt-6', 'shortrige', 'correct', 'Shortridge'],
  ['pt-68', 'Secina', 'correct', 'Scecina'],
  // Launch review: a place name is not optional in front of a generic school word.
  ['pt-6', 'University of Indianapolis', 'reject'],
  ['pt-7', 'University of Indianapolis', 'reject'],
  ['pt-6', 'Indiana University', 'reject'],
  ['pt-7', 'Indiana University', 'reject'],
  ['pt-7', 'University', 'accept', 'University'],
  ['pt-6', 'University', 'accept', 'University'],
];

const PLACES = [
  ['pt-76', '6 5', NEVER_SCORES],
  ['pt-76', '8 2', NEVER_SCORES],
  ['pt-76', '9th 6th', NEVER_SCORES],
  ['pt-76', '6th and 2nd', NEVER_SCORES],
  ['pt-76', 'sixth and second', NEVER_SCORES],
  ['pt-76', '6th street 5th street', NEVER_SCORES],
  ['pt-76', '8th & 2nd', NEVER_SCORES],
  ['pt-76', 'sixty second', 'accept', '62nd Street'],
  ['pt-76', 'way', NEVER_SCORES],
  ['pt-74', 'athens on 8th and 6th', NEVER_SCORES],
  ['pt-74', '3 and 17 burger', NEVER_SCORES],
  ['pt-74', '31 7 burger', NEVER_SCORES],
  ['pt-74', 'seasons 5 and 2', NEVER_SCORES],
  ['pt-22', 'studio 7 and 2', NEVER_SCORES],
  ['pt-22', 'studio 7 2', NEVER_SCORES],
  ['p3', 'lebron james jr', 'correct|more|reject', 'LeBron James'],
  ['p3', 'michael jordan jr', 'correct|more|reject', 'Michael Jordan'],
  ['pt-22', 'chem club', SCORES, 'Chemistry Club'],
  ['pt-22', 'biology club', SCORES, 'Bio Club'],
  ['pt-74', 'fish', NEVER_SCORES],
  ['pt-74', 'sports', NEVER_SCORES],
  ['pt-74', 'monon', NEVER_SCORES],
  ['pt-74', 'italy', NEVER_SCORES],
  ['pt-74', 'bbq', NEVER_SCORES],
  ['pt-74', 'tea', NEVER_SCORES],
  ['pt-74', 'pie', NEVER_SCORES],
  ['pt-74', 'mexican', NEVER_SCORES],
  ['pt-74', 'chinese', NEVER_SCORES],
  ['pt-74', 'brazilian', NEVER_SCORES],
  ['pt-74', 'chinese restaurant', NEVER_SCORES],
  ['pt-74', 'mexican restaurant', NEVER_SCORES],
  ['pt-74', 'diner', NEVER_SCORES],
  ['pt-74', 'tacos', NEVER_SCORES],
  ['pt-74', 'red', NEVER_SCORES],
  ['pt-22', 'football', NEVER_SCORES],
  ['pt-22', 'sports', NEVER_SCORES],
  ['pt-22', 'winter', NEVER_SCORES],
  ['pt-22', 'america', NEVER_SCORES],
  ['pt-22', 'change', NEVER_SCORES],
  ['pt-22', 'business', NEVER_SCORES],
  ['pt-22', 'women', 'more'],
  ['pt-22', 'public', NEVER_SCORES],
  ['pt-25', 'family', NEVER_SCORES],
  ['pt-25', 'health', NEVER_SCORES],
  ['pt-25', 'fine', NEVER_SCORES],
  ['pt-25', 'education', NEVER_SCORES],
  ['pt-27', 'king', NEVER_SCORES],
  ['pt-27', 'teacher', NEVER_SCORES],
  ['pt-27', 'parent', NEVER_SCORES],
  ['p1', 'potato', NEVER_SCORES],
  ['p1', 'potatoes', NEVER_SCORES],
  ['pt-23', 'girls voleyball', 'correct', 'Girls Volleyball'],
  ['pt-23', 'boys voleyball', 'correct', 'Boys Volleyball'],
  ['pt-23', 'boys vollyball', 'correct', 'Boys Volleyball'],
  ['pt-23', 'mens volleyball', SCORES, 'Boys Volleyball'],
  // Volleyball is now a bank alias of Girls Volleyball, so the typo has one target.
  ['pt-23', 'volleybal', 'correct', 'Girls Volleyball'],
  ['pt-25', 'ayers', SCORES, 'Ayres Auditorium'],
  ['pt-25', 'ayers auditorium', SCORES, 'Ayres Auditorium'],
  ['pt-25', 'ruth lily', 'correct', 'Ruth Lilly Science Center'],
  ['pt-25', 'lily science center', 'correct', 'Ruth Lilly Science Center'],
  ['pt-23', 'swiming', 'correct', 'Swimming & Diving'],
  ['p3', 'nowitski', 'correct', 'Dirk Nowitzki'],
  ['p3', 'petit', 'correct', 'Bob Pettit'],
  ['pt-23', 'swim', SCORES, 'Swimming & Diving'],
  ['pt-23', 'swim team', SCORES, 'Swimming & Diving'],
  ['pt-23', 'swim and dive', SCORES, 'Swimming & Diving'],
  ['pt-23', 'cheer', SCORES, 'Cheerleading'],
  ['pt-23', 'football team', SCORES, 'Football'],
  ['pt-23', 'varsity football', SCORES, 'Football'],
  ['pt-75', 'carmel indiana', SCORES, 'Carmel'],
  ['pt-75', 'carmel, indiana', SCORES, 'Carmel'],
  ['pt-75', 'indianapolis indiana', SCORES, 'Indianapolis'],
  ['pt-75', 'the city of carmel', SCORES, 'Carmel'],
  ['pt-75', 'city of lawrence', SCORES, 'Lawrence'],
  ['pt-74', 'chipotle mexican grill', SCORES, 'Chipotle'],
  ['pt-74', 'dunkin donuts', SCORES, "Dunkin'"],
  ['pt-22', 'robotics team', SCORES, 'Panther Robotics'],
  ['pt-22', 'model united nations', SCORES, 'Model UN'],
  ['pt-74', 'dq', SCORES, 'DQ Grill & Chill'],
  ['pt-25', 'hilbert hall', 'correct', 'Hilbert Early Education Center'],
  ['pt-74', 'northside kitchen', 'correct|more', 'Northside Kitchenette'],
];

const GROUPS = { people: PEOPLE, courses: COURSES, schools: SCHOOLS, 'places, clubs, sports and streets': PLACES };

for (const [name, rows] of Object.entries(GROUPS)) {
  test(`reported mis-grades stay fixed: ${name}`, () => {
    const failures = [];
    for (const row of rows) {
      try {
        check(row);
      } catch (error) {
        failures.push(error.message);
      }
    }
    assert.deepEqual(failures, []);
  });
}

// Every attack-suite row the engine grades as its author expected. The file
// is a snapshot, so the suite does not depend on the research folder.
const ATTACK_ROWS_URL = new URL('./grading-attack-cases.json', import.meta.url);
const MIN_ATTACK_ROWS = 2500;

test('attack-suite snapshot rows all still grade as expected', () => {
  const rows = JSON.parse(readFileSync(ATTACK_ROWS_URL, 'utf8'));
  assert.ok(rows.length >= MIN_ATTACK_ROWS, `only ${rows.length} snapshot rows`);
  const failures = [];
  for (const row of rows) {
    try {
      check(row);
    } catch (error) {
      failures.push(error.message);
    }
  }
  assert.deepEqual(failures, []);
});
