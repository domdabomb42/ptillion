#!/usr/bin/env node
// Compares every faculty subject question with the faculty directory: everyone whose title says
// they teach the subject must be an answer, and every answer must be such a person.
// The expected lists come from src/bank/data/faculty-roles.json through the rules below.
// Reads src/bank/generated/ParkTudorQuestions.next.mjs (disabled questions are read from the
// packs through the build, so they are checked too). Exits 1 on a difference.
//
// Usage: npm run bank:build && node src/bank/tools/faculty-subject-check.mjs

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readInputs } from '../io.mjs';
import { buildBank } from '../merge.mjs';
import { normalizeKey } from '../text.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const ROLES_FILE = join(ROOT, 'src/bank/data/faculty-roles.json');

const teaches = subject => role => role.teaches && role.subjects.includes(subject);
const titled = pattern => role => pattern.test(role.title);
const any = (...tests) => role => tests.some(test => test(role));

// Question id -> who belongs, as the pack notes and 32-faculty-directory.json state the rule.
// "also" lists people the question's own source adds to the directory rule.
export const SUBJECT_RULES = Object.freeze({
  'pt-1': { rule: 'title names English and a teaching role, any division', test: teaches('English') },
  'pt-2': { rule: 'title names History, Social Studies or Humanities', test: teaches('History and social studies') },
  'pt-3': { rule: 'title names Math: teachers, Math Fellows and the math support specialist', test: teaches('Math') },
  'pt-4': { rule: 'title names Music, band, choral, orchestra or an instrument', test: teaches('Music') },
  'pt-5': { rule: 'title names Science or Chemistry, not Computer Science', test: teaches('Science'), also: { 'Ryan Ritz': 'the Upper School computer science teacher; Park Tudor files computer science under Science (research/academics-courses.json) and pt-19 accepts its courses as science classes' } },
  'pt-pt3-faculty-world-language-teachers': { rule: 'title names French, Spanish, Chinese, Latin or World Language', test: teaches('World language') },
  'pt-pt3-faculty-art-theatre-dance-staff': { rule: 'title names art, ceramics, graphic design, theatre, drama, dance or Director of Fine Arts', test: any(role => ['Visual art', 'Theatre', 'Dance'].some(subject => role.subjects.includes(subject)), titled(/Director of Fine Arts/)) },
  'pt-pt3-faculty-upper-school-teachers': { rule: 'a teaching title that names the Upper School', test: role => role.rarityGroup === 'upper-school-teacher' },
  'pt-pt3-faculty-wellness-and-athletics-staff': { rule: 'title names Health and Wellness, Strength and Conditioning or an athletic director role', test: any(role => role.subjects.includes('Health and wellness'), titled(/Athletics? Director|Director of Athletics/)) },
  'pt-pt3-faculty-technology-staff': { rule: 'title names Technology, Help Desk, Systems or Computer Science', test: titled(/Technology|Help Desk|Systems|Computer Science/) },
  'pt-pt3-faculty-private-lesson-faculty': { rule: 'title says Private or Adjunct Faculty', test: titled(/Private|Adjunct Faculty/) },
  'pt-pt3-faculty-counselors-and-psychologists': { rule: 'title says College Counseling, Counselor or Psychologist', test: titled(/College Counseling|Counselor|Psychologist/), also: { 'Jennifer Gulino': 'the registrar is listed on the school\'s college counseling page' } },
  'pt-pt3-faculty-department-chairs-and-division-directors': { rule: 'title says Department Chair or Director of the Lower, Middle or Upper School', test: titled(/Department Chair|(?:^|, )Director of (?:the )?(?:Lower|Middle|Upper) School/) },
  'pt-pt-faculty-director-in-job-title': { rule: 'title says Director', test: titled(/Director/), also: {} },
  'pt-pt3-faculty-coordinators-and-managers': { rule: 'title says Coordinator or Manager', test: titled(/Coordinator|Manager/) },
  'pt-pt3-faculty-specialists-and-officers': { rule: 'title says Specialist or Officer', test: titled(/Specialist|Officer/) },
  'pt-pt3-faculty-assistant-and-associate-directors': { rule: 'title says Assistant Director, Associate Director, Assistant Athletic Director or Assistant Head of School', test: titled(/Assistant Director|Associate Director|Assistant Athletics? Director|Assistant Head of School/) },
  'pt-pt3-faculty-kindergarten-teachers': { rule: 'title names junior or senior kindergarten', test: role => role.subjects.includes('Kindergarten') },
  'pt-pt3-faculty-grades-1-5-classroom-teachers': { rule: 'a teacher title that names a grade from 1 to 5', test: titled(/Teacher\s*[-–]\s*(?:Grade [1-5]|(?:1st|2nd|3rd|4th|5th) Grade)/) },
  'pt-pt3-faculty-instructional-assistants': { rule: 'title says Instructional Assistant', test: titled(/Instructional Assistant/) },
  'pt-pt3-faculty-middle-school-teachers': { rule: 'a teacher title that names the Middle School', test: titled(/Teacher\s*[-–]\s*(?:Lower School\/)?Middle|Middle School French Teacher/) },
});

/** -> [{ id, text, rule, expected, missing: [name], extra: [name] }] for every rule whose question exists. */
export function checkSubjects(questions, roles) {
  return Object.entries(SUBJECT_RULES).flatMap(([id, { rule, test, also = {} }]) => {
    const question = questions.find(entry => entry.id === id);
    if (!question) return [];
    const expected = roles.filter(role => test(role) || role.name in also);
    const keysOf = answer => [answer.answer, ...(answer.aliases ?? [])].map(normalizeKey);
    const held = new Set(question.answers.flatMap(keysOf));
    const wanted = new Set(expected.map(role => normalizeKey(role.name)));
    return [{
      id,
      text: question.text,
      rule,
      also,
      expected: expected.length,
      answers: question.answers.length,
      missing: expected.filter(role => !held.has(normalizeKey(role.name))).map(role => `${role.name} (${role.title})`),
      extra: question.answers.filter(answer => !keysOf(answer).some(key => wanted.has(key))).map(answer => answer.answer),
    }];
  });
}

/** Every question as the overlays leave it, the disabled ones included. */
export function allQuestions(root = ROOT) {
  const inputs = readInputs(root);
  return buildBank({ ...inputs, excludedQuestions: [] }).questions;
}

function main() {
  const roles = JSON.parse(readFileSync(ROLES_FILE, 'utf8')).roles;
  const results = checkSubjects(allQuestions(), roles);
  const findings = results.filter(result => result.missing.length || result.extra.length);
  for (const result of results) console.log(`${result.missing.length || result.extra.length ? 'DIFF' : 'ok  '} ${result.id}: ${result.answers} answers, ${result.expected} expected${result.missing.length ? `; missing ${result.missing.join('; ')}` : ''}${result.extra.length ? `; not in the rule: ${result.extra.join('; ')}` : ''}`);
  console.log(`${results.length} questions checked, ${findings.length} with a difference`);
  if (findings.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
