#!/usr/bin/env node
// Builds src/bank/data/faculty-roles.json from the school's faculty directory
// (research/site/faculty-directory.txt, "Name | titles"). One row per person: the division the
// title states, the subjects it names, and the group the rarity pass uses for its division step.
// Nothing is guessed: a title that names no division gives "unknown". The rules are the tables
// below; every row carries the words of the title its classification rests on.
//
// Usage: node src/bank/tools/faculty-roles.mjs [--check]
//   --check  exits 1 when the file on disk differs from what the directory gives

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DIRECTORY_FILE = join(ROOT, 'research/site/faculty-directory.txt');
export const ROLES_FILE = join(ROOT, 'src/bank/data/faculty-roles.json');

export const DIVISIONS = Object.freeze({
  upper: 'Upper School',
  middle: 'Middle School',
  lower: 'Lower School / Hilbert Early Education',
  leadership: 'all-school academic leadership',
  athletics: 'athletics',
  arts: 'arts all-school',
  staff: 'staff and administration',
  unknown: 'unknown',
});

// Words in a title that name a division. The school's own pages give the grade bands:
// Hilbert Early Education Center is junior and senior kindergarten, Lower School runs to grade 5,
// Middle School is grades 6-8 and Upper School grades 9-12 (research/site/school-pages.txt).
const NAMES_DIVISION = Object.freeze([
  ['upper', /\bUpper School\b|\bUS\b/],
  ['middle', /\bMiddle School\b|\bMS\b|\b[678]th Grade\b/],
  ['lower', /\bLower School\b|\bLS\b|\bHilbert\b|\bHC\b|Kindergarten|\bJK\b|\bGrade [1-5]\b|\b(?:1st|2nd|3rd|4th|5th) Grade\b/],
]);
const DIVISION_ORDER = Object.freeze(['upper', 'middle', 'lower']); // closest to the Upper School first

// Offices whose grade range describes the families they serve, not a division the person works in.
const OFFICE_STAFF = /Admission|Enrollment|Development|Alumni|Annual Fund|Gifts|Prospect Research/;
const STAFF_AND_ADMINISTRATION = /Facilities|Human Resources|Controller|Accounts|Financial|Communications|Retail|Help Desk|Systems|Director of Technology|Executive Assistant|Auxiliary|Safety and Security|Health Horizons|Archives|School Nurse|Equity and Inclusion/;
// Staff every student may deal with whatever the division; the rarity pass leaves them alone.
const STUDENT_FACING_STAFF = /School Nurse|Equity and Inclusion/;
const ACADEMIC_LEADERSHIP = /^Head of School$|Assistant Head of School for Academics|College Counseling|Student Learning Services|Registrar/;
const ATHLETICS = /Director of Athletics|Athletics? Director|Head Coach/;
const ARTS = /Fine Arts|Band Director|Choral Director|Orchestra Director|Theatre Director|Private .*(?:Faculty|Instructor)|Adjunct Faculty/;
const TEACHES = /Teacher|Faculty|Fellow|Instructor|Instructional Assistant|Substitute|Permanent Sub|(?:Math|Literacy) Support Specialist|Music Readiness/;

const SUBJECTS = Object.freeze([
  ['English', /\bEnglish\b/],
  ['History and social studies', /\bHistory\b|Social Stud|Humanities/],
  ['Math', /\bMath\b/],
  ['Science', /(?<!Computer )\bScience\b|\bChemistry\b/],
  ['Computer science', /Computer Science/],
  ['World language', /\bFrench\b|\bSpanish\b|\bChinese\b|\bLatin\b|World Language/],
  ['Music', /\bMusic\b|\bBand\b|\bChoral\b|\bOrchestra\b|\bPiano\b|\bVoice\b|Guitar|Percussion|\bStrings\b/],
  ['Visual art', /\bArt\b|Ceramics|Graphic Design/],
  ['Theatre', /Theatre|\bDrama\b/],
  ['Dance', /\bDance\b|Choreographer/],
  ['Health and wellness', /Health (?:and|&) Wellness|Strength and Conditioning/],
  ['Yearbook', /Yearbook/],
  ['Kindergarten', /Kindergarten|^Teacher\s*[-–]\s*JK$/],
  ['Grades 1-5 classroom', /^Teacher\s*[-–]\s*(?:Grade [1-5]|(?:1st|2nd|3rd|4th|5th) Grade)$/],
]);
const LANGUAGES = Object.freeze(['French', 'Spanish', 'Chinese', 'Latin']);

// The groups of the rarity pass (research/rarity/scripts/method.mjs holds the numbers).
// A person with several roles gets the group listed first here.
const UPPER_TEACHER = /Teacher\s*[-–]\s*(?:Middle (?:&|and) )?(?:Upper School|US)\b|Upper School .*Teacher/;
const UPPER_LEADERSHIP = /^Head of School$|^(?:Assistant )?Director of (?:the )?Upper School$|^Director of Athletics$|College Counseling|Upper School Counselor|^School Psychologist, Middle and Upper School$|Upper School Student Support|Upper School Librar/;
const UPPER_COACH = /Varsity .*Coach/;

const parts = title => title.split(/,\s+(?=[A-Z])/).map(part => part.trim()).filter(Boolean);
const firstMatch = (list, pattern) => list.find(part => pattern.test(part)) ?? null;
const SUFFIX = /,\s*Esq\.?$/; // the bank prints names without the suffix

/** One directory line -> the row saved in faculty-roles.json. */
export function classify(name, title) {
  const list = parts(title);
  const named = DIVISION_ORDER.filter(key => NAMES_DIVISION.find(([division]) => division === key)[1].test(title));
  const office = firstMatch(list, OFFICE_STAFF);
  const subjects = SUBJECTS.filter(([, pattern]) => list.some(part => pattern.test(part))).map(([subject]) => subject);
  const languages = LANGUAGES.filter(language => new RegExp(`\\b${language}\\b`).test(title));

  let division;
  let basis;
  const namedPart = key => firstMatch(list, NAMES_DIVISION.find(([division]) => division === key)[1]);
  if (!title) [division, basis] = ['unknown', 'the directory lists no title'];
  else if (firstMatch(list, UPPER_TEACHER)) [division, basis] = ['upper', firstMatch(list, UPPER_TEACHER)];
  else if (office) [division, basis] = ['staff', office];
  else if (named.length) [division, basis] = [named[0], namedPart(named[0])];
  else if (firstMatch(list, ACADEMIC_LEADERSHIP)) [division, basis] = ['leadership', firstMatch(list, ACADEMIC_LEADERSHIP)];
  else if (firstMatch(list, ATHLETICS)) [division, basis] = ['athletics', firstMatch(list, ATHLETICS)];
  else if (firstMatch(list, ARTS)) [division, basis] = ['arts', firstMatch(list, ARTS)];
  else if (firstMatch(list, STAFF_AND_ADMINISTRATION) && !firstMatch(list, /Teacher/)) [division, basis] = ['staff', firstMatch(list, STAFF_AND_ADMINISTRATION)];
  else if (firstMatch(list, TEACHES)) [division, basis] = ['unknown', `${firstMatch(list, TEACHES)}: the title names no division`];
  else [division, basis] = ['staff', list[0]];

  let rarityGroup = 'none';
  let rarityBasis = division === 'unknown' ? 'no division stated' : `${DIVISIONS[division]}: no adjustment for this role`;
  const group = (key, why) => { rarityGroup = key; rarityBasis = why; };
  if (firstMatch(list, UPPER_TEACHER)) group('upper-school-teacher', firstMatch(list, UPPER_TEACHER));
  else if (UPPER_LEADERSHIP.test(title) || firstMatch(list, UPPER_LEADERSHIP)) group('upper-school-leadership', firstMatch(list, UPPER_LEADERSHIP) ?? title);
  else if (firstMatch(list, UPPER_COACH) && firstMatch(list, TEACHES)) group('upper-school-coach', firstMatch(list, UPPER_COACH));
  else if (division === 'middle') group('middle-school', basis);
  else if (division === 'lower' && !firstMatch(list, /Coach$/)) group('lower-school', basis);
  else if (division === 'lower') rarityBasis = `${firstMatch(list, /Coach$/)}: a coach whose level the title does not state, so the Lower School adjustment is not applied`;
  else if (division === 'staff' && !firstMatch(list, STUDENT_FACING_STAFF)) group('staff', basis);

  return {
    name: name.replace(SUFFIX, ''),
    ...(SUFFIX.test(name) ? { listedAs: name } : {}),
    title,
    division: DIVISIONS[division],
    divisionsNamed: named.map(key => DIVISIONS[key]),
    subjects,
    ...(languages.length ? { languages } : {}),
    teaches: Boolean(firstMatch(list, TEACHES)) || /Director$/.test(firstMatch(list, ARTS) ?? '') && subjects.length > 0,
    basis,
    rarityGroup,
    rarityBasis,
  };
}

export function readDirectory(file = DIRECTORY_FILE) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const source = lines.find(line => line.startsWith('SOURCE:'))?.slice('SOURCE:'.length).trim() ?? '';
  const people = lines.filter(line => line.includes('|') && !line.startsWith('FORMAT:') && !line.startsWith('SOURCE:')).map(line => {
    const [name, ...rest] = line.split('|');
    return { name: name.trim(), title: rest.join('|').trim() };
  });
  return { source, people };
}

export function buildRoles() {
  const { source, people } = readDirectory();
  const rows = people.map(person => classify(person.name, person.title));
  const count = key => Object.fromEntries([...new Set(rows.map(row => row[key]))].sort().map(value => [value, rows.filter(row => row[key] === value).length]));
  return {
    _note: 'Written by src/bank/tools/faculty-roles.mjs from research/site/faculty-directory.txt. Do not edit by hand: change the rules in the tool and run it again. "division" is the division the title states (the one closest to the Upper School when it names several); "unknown" means the title names none. "basis" is the part of the title the division rests on. "rarityGroup" is the group the rarity pass uses (research/rarity/report.md, step 2).',
    source,
    people: rows.length,
    perDivision: count('division'),
    perRarityGroup: count('rarityGroup'),
    roles: rows,
  };
}

function main() {
  const text = `${JSON.stringify(buildRoles(), null, 1)}\n`;
  if (process.argv.includes('--check')) {
    const same = existsSync(ROLES_FILE) && readFileSync(ROLES_FILE, 'utf8') === text;
    console.log(same ? 'faculty-roles.json matches the directory' : 'faculty-roles.json is out of date: run node src/bank/tools/faculty-roles.mjs');
    if (!same) process.exitCode = 1;
    return;
  }
  writeFileSync(ROLES_FILE, text);
  const built = JSON.parse(text);
  console.log(JSON.stringify({ people: built.people, perDivision: built.perDivision, perRarityGroup: built.perRarityGroup }, null, 1));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
