import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import * as method from '../research/rarity/scripts/method.mjs';
import { classify, buildRoles, DIVISIONS } from '../src/bank/tools/faculty-roles.mjs';
import { checkSubjects, allQuestions } from '../src/bank/tools/faculty-subject-check.mjs';

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const ROLES = readJson('../src/bank/data/faculty-roles.json');
const DECISIONS = readJson('../src/bank/data/disabled-questions.json');
const EXCLUDE = readJson('../src/bank/exclude.json');
const roleOf = name => ROLES.roles.find(role => role.name === name);

// ------------------------------------------------------------ faculty roles

test('faculty-roles.json is what the tool makes of the directory, all 199 people', () => {
  assert.deepEqual(ROLES, JSON.parse(JSON.stringify(buildRoles())));
  assert.equal(ROLES.roles.length, 199);
  assert.equal(new Set(ROLES.roles.map(role => role.name)).size, 199);
  for (const role of ROLES.roles) {
    assert.ok(Object.values(DIVISIONS).includes(role.division), role.name);
    assert.ok(role.rarityGroup in method.DIVISION_ADJUSTMENT, role.name);
    assert.ok(role.basis, role.name);
  }
});

test('a title is read for the division it states, and nothing is guessed', () => {
  const cases = [
    ['Teacher - Upper School English', DIVISIONS.upper, 'upper-school-teacher'],
    ['Teacher - US French', DIVISIONS.upper, 'upper-school-teacher'],
    ['Theatre Director, Teacher - Middle & Upper School Drama', DIVISIONS.upper, 'upper-school-teacher'],
    ['Assistant Director of Communications, Upper School Yearbook Teacher', DIVISIONS.upper, 'upper-school-teacher'],
    ['Associate Director of College Counseling, Teacher - Upper School Social Studies', DIVISIONS.upper, 'upper-school-teacher'],
    ['Head of School', DIVISIONS.leadership, 'upper-school-leadership'],
    ['Director of Upper School', DIVISIONS.upper, 'upper-school-leadership'],
    ['Director of Athletics', DIVISIONS.athletics, 'upper-school-leadership'],
    ['Senior Associate Director of College Counseling', DIVISIONS.leadership, 'upper-school-leadership'],
    ['Upper School Counselor', DIVISIONS.upper, 'upper-school-leadership'],
    ['Upper School Library Assistant', DIVISIONS.upper, 'upper-school-leadership'],
    ['Boys Varsity Basketball Head Coach, Teacher – Health & Wellness', DIVISIONS.athletics, 'upper-school-coach'],
    ['Teacher - Middle School Science - 8th Grade, Varsity Softball Head Coach', DIVISIONS.middle, 'upper-school-coach'],
    ['Teacher – Middle School English, 6th Grade', DIVISIONS.middle, 'middle-school'],
    ['Teacher – Lower School/Middle School Art', DIVISIONS.middle, 'middle-school'],
    ['Middle School Athletic Director, Wellness Building Coordinator', DIVISIONS.middle, 'middle-school'],
    ['Teacher - Senior Kindergarten', DIVISIONS.lower, 'lower-school'],
    ['Teacher - 5th Grade English', DIVISIONS.lower, 'lower-school'],
    ['Lower School Instructional Assistant', DIVISIONS.lower, 'lower-school'],
    ['Teacher - Hilbert Center/Lower School Music', DIVISIONS.lower, 'lower-school'],
    ['Teacher - 5th Grade Science, Volleyball Coach', DIVISIONS.lower, 'none'],
    ['Assistant Director of Admissions, Grades 9-12', DIVISIONS.staff, 'staff'],
    ['Assistant Director of Admissions, Grades JK-5', DIVISIONS.staff, 'staff'],
    ['Controller', DIVISIONS.staff, 'staff'],
    ['School Nurse', DIVISIONS.staff, 'none'],
    ['Assistant Athletic Director', DIVISIONS.athletics, 'none'],
    ['Band Director', DIVISIONS.arts, 'none'],
    ['Private Voice Faculty', DIVISIONS.arts, 'none'],
    ['Teacher - Health and Wellness', DIVISIONS.unknown, 'none'],
    ['Teacher - French', DIVISIONS.unknown, 'none'],
    ['Math Fellow', DIVISIONS.unknown, 'none'],
    ['Instructional Assistant', DIVISIONS.unknown, 'none'],
    ['', DIVISIONS.unknown, 'none'],
  ];
  for (const [title, division, group] of cases) {
    const row = classify('Test Person', title);
    assert.equal(row.division, division, title);
    assert.equal(row.rarityGroup, group, title);
  }
});

test('subjects come from the title: computer science is not science, an admissions grade range is not kindergarten', () => {
  assert.deepEqual(roleOf('Ryan Ritz').subjects, ['Computer science']);
  assert.deepEqual(roleOf('Les McSparrin').subjects, ['Science']);
  assert.deepEqual(roleOf('Beth Whitehead').subjects, []);
  assert.deepEqual(roleOf('Stephen Greiner').subjects, ['Kindergarten']);
  assert.deepEqual(roleOf('Francisco Hidalgo').languages, ['Spanish']);
  assert.equal(roleOf('Camille T. Wiggins').listedAs, 'Camille T. Wiggins, Esq.');
  assert.equal(ROLES.roles.filter(role => role.rarityGroup === 'upper-school-teacher').length, 42);
});

test('every faculty subject list holds exactly the people whose title fits its rule', () => {
  const results = checkSubjects(allQuestions(), ROLES.roles);
  assert.ok(results.length >= 17);
  for (const result of results) {
    assert.deepEqual(result.missing, [], `${result.id}: missing`);
    assert.deepEqual(result.extra, [], `${result.id}: should not be there`);
  }
});

// ------------------------------------------------------------ the division step

const row = (over = {}) => ({ questionId: 'q', type: 'person', answer: 'A Person', display: 'A Person', aliases: [], scores: { student: 3, community: 3, timer: 3 }, workbookTier: null, nominations: 0, shared: false, divisionGroup: null, divisionExempt: false, ...over });

test('the own score moves by division and stays between 1 and 5', () => {
  assert.deepEqual(method.DIVISION_ADJUSTMENT, { 'upper-school-teacher': 0.6, 'upper-school-leadership': 0.4, 'upper-school-coach': 0.3, 'middle-school': -0.6, 'lower-school': -1.0, staff: -0.5, none: 0 });
  assert.equal(method.ownScore(row()), 3);
  assert.equal(method.ownScore(row({ divisionGroup: 'upper-school-teacher' })), 3.6);
  assert.equal(method.ownScore(row({ divisionGroup: 'upper-school-leadership' })), 3.4);
  assert.equal(method.ownScore(row({ divisionGroup: 'upper-school-coach' })), 3.3);
  assert.equal(method.ownScore(row({ divisionGroup: 'middle-school' })), 2.4);
  assert.equal(method.ownScore(row({ divisionGroup: 'lower-school' })), 2);
  assert.equal(method.ownScore(row({ divisionGroup: 'staff' })), 2.5);
  assert.equal(method.ownScore(row({ divisionGroup: 'none' })), 3);
  assert.equal(method.ownScore(row({ divisionGroup: 'lower-school', scores: { student: 1, community: 2, timer: 1 } })), 1);
  assert.equal(method.ownScore(row({ divisionGroup: 'upper-school-teacher', scores: { student: 5, community: 5, timer: 5 } })), 5);
  assert.equal(method.ownScore(row({ divisionGroup: 'lower-school' }), { division: false }), 3);
});

test('a prompt about one division leaves that division\'s own people alone', () => {
  assert.deepEqual(method.exemptGroups('Name a Park Tudor English teacher.'), []);
  assert.deepEqual(method.exemptGroups('Name a Park Tudor Upper School teacher.'), method.UPPER_SCHOOL_GROUPS);
  assert.deepEqual(method.exemptGroups('Name a Park Tudor Middle School teacher.'), ['middle-school']);
  assert.deepEqual(method.exemptGroups('Name a Park Tudor junior kindergarten or senior kindergarten teacher.'), ['lower-school']);
  assert.deepEqual(method.exemptGroups('Name a Park Tudor classroom teacher in grades 1 through 5.'), ['lower-school']);
  assert.deepEqual(method.exemptGroups('Name a Park Tudor instructional assistant.'), ['lower-school']);
  assert.equal(method.exemptGroups('Name a Park Tudor academic department chair or the director of the Lower, Middle or Upper School.').length, 5);
  assert.equal(method.ownScore(row({ divisionGroup: 'upper-school-teacher', divisionExempt: true })), 3);
  assert.equal(method.ownScore(row({ divisionGroup: 'middle-school', divisionExempt: true })), 3);
});

test('scoreRows carries the raw score and the adjustment, and tiers stay monotonic in the final score', () => {
  const rows = [
    row({ answer: 'Upper Teacher', display: 'Upper Teacher', divisionGroup: 'upper-school-teacher', scores: { student: 4, community: 4, timer: 3 } }),
    row({ answer: 'Lower Teacher', display: 'Lower Teacher', divisionGroup: 'lower-school', scores: { student: 4, community: 4, timer: 4 } }),
    row({ answer: 'Outside Coach', display: 'Outside Coach', scores: { student: 2, community: 3, timer: 2 } }),
  ];
  const scored = method.scoreRows(rows);
  assert.deepEqual(scored.map(entry => [entry.raw, entry.adjustment, entry.q]), [[3.666667, 0.6, 4.266667], [4, -1, 3], [2.333333, 0, 2.333333]]);
  const { rows: tiered } = method.tierRows(scored);
  // Lower Teacher's final of 3 is rare by the cut-offs and is promoted as the second common answer (3 >= 2.7).
  assert.deepEqual(tiered.map(entry => [entry.answer, entry.tier]), [['Upper Teacher', 'plankton'], ['Lower Teacher', 'schooler'], ['Outside Coach', 'rare']]);
  assert.deepEqual(method.inversions(tiered), []);
  assert.deepEqual(method.scoreRows(rows, { division: false }).map(entry => entry.q), [3.666667, 4, 2.333333]);
});

test('a second common answer is promoted only from a final score of 2.7 up', () => {
  const plain = (answer, scores) => row({ answer, display: answer, scores });
  const below = method.tierRows(method.scoreRows([plain('Known', { student: 5, community: 5, timer: 5 }), plain('Obscure', { student: 3, community: 3, timer: 2 }), plain('Rarer', { student: 1, community: 1, timer: 1 })]));
  assert.deepEqual(below.rows.map(entry => [entry.answer, entry.tier]), [['Known', 'plankton'], ['Obscure', 'rare'], ['Rarer', 'deepcut']]);
  assert.deepEqual(below.repairs, []);
  const above = method.tierRows(method.scoreRows([plain('Known', { student: 5, community: 5, timer: 5 }), plain('Fair', { student: 3, community: 3, timer: 3 }), plain('Rarer', { student: 1, community: 1, timer: 1 })]));
  assert.deepEqual(above.rows.map(entry => [entry.answer, entry.tier]), [['Known', 'plankton'], ['Fair', 'schooler'], ['Rarer', 'deepcut']]);
  assert.equal(above.repairs.length, 1);
});

test('a year or number joins only the same name in the same category, and never through an alias', () => {
  const value = (questionId, category, display, aliases = []) => row({ questionId, category, type: 'generic', answer: display, display, aliases });
  const rows = [
    value('building-years', 'Campus & Student Life', '2021', ["'21"]),
    value('tennis-years', 'Athletics', '2021'),
    value('fast-facts', 'Academics', '21'),
    value('other-tennis-years', 'Athletics', '2021'),
  ];
  const ids = method.groupEntities(rows);
  const [building, tennis, facts, otherTennis] = rows.map(entry => ids.get(entry));
  assert.notEqual(building, tennis);
  assert.notEqual(facts, building);
  assert.equal(tennis, otherTennis);
});

test('a school joins another school through an alias only within one category', () => {
  const school = (questionId, category, display, aliases = []) => row({ questionId, category, type: 'school', answer: display, display, aliases });
  const rows = [
    school('opponents', 'Athletics', 'Herron'),
    school('colleges', 'Academics', 'Herron School of Art', ['Herron']),
    school('other-opponents', 'Athletics', 'North Central', ['NC']),
    school('more-opponents', 'Athletics', 'NC'),
  ];
  const ids = method.groupEntities(rows);
  const [herron, art, northCentral, nc] = rows.map(entry => ids.get(entry));
  assert.notEqual(herron, art);
  assert.equal(northCentral, nc);
});

const candidate = (name, group, final, nominations = 0) => ({ ...row({ answer: name, display: name, divisionGroup: group, nominations }), q: final, g: final, final, entity: `person:${name}` });
const filler = ['Well Known One', 'Well Known Two', 'Well Known Three', 'Well Known Four', 'Well Known Five', 'Well Known Six'].map(name => candidate(name, null, 4.5));

test('an Upper School teacher is the krillion only when nobody else qualifies, and then the lowest-scored one', () => {
  const teacherGem = candidate('Gem Teacher', 'upper-school-teacher', 1.2, 3);
  const outsider = candidate('Lower School Aide', 'lower-school', 1.6);
  assert.equal(method.pickKrillion([...filler, teacherGem, outsider], new Map()).row.answer, 'Lower School Aide');
  assert.equal(method.pickKrillion([...filler, teacherGem, outsider], new Map()).passedOver, 1);
  assert.equal(method.pickKrillion([...filler, teacherGem, outsider], new Map(), { division: false }).row.answer, 'Gem Teacher');

  const lowerTeacher = candidate('Quiet Teacher', 'upper-school-teacher', 1.1);
  const onlyTeachers = method.pickKrillion([...filler, teacherGem, lowerTeacher], new Map());
  assert.equal(onlyTeachers.row.answer, 'Quiet Teacher');
  assert.match(onlyTeachers.how, /every candidate is an Upper School teacher/);

  const counsellor = candidate('College Counsellor', 'upper-school-leadership', 1.3, 2);
  assert.equal(method.pickKrillion([...filler, teacherGem, counsellor], new Map()).row.answer, 'College Counsellor');
  assert.equal(method.pickKrillion([...filler, counsellor, outsider], new Map()).row.answer, 'Lower School Aide');
});

test('a recorded decision disables a question before the scores are asked', () => {
  const rows = method.scoreRows([row({ scores: { student: 5, community: 5, timer: 5 } }), row({ answer: 'Second', display: 'Second' }), row({ answer: 'Third', display: 'Third', scores: { student: 1, community: 1, timer: 1 } })]);
  const [kept, out] = method.tierQuestions([
    { id: 'a', rows: rows.map(entry => ({ ...entry, questionId: 'a' })), editorial: null },
    { id: 'b', rows: rows.map(entry => ({ ...entry, questionId: 'b' })), editorial: { rule: 'not-park-tudor-specific', reason: 'generic' } },
  ]);
  assert.equal(kept.disabled, null);
  assert.deepEqual(out.disabled, { rule: 'not-park-tudor-specific', reason: 'generic' });
  assert.equal(out.krillion, null);
});

// ------------------------------------------------------------ the served bank

const TIER_RANK = { plankton: 0, schooler: 1, rare: 2, deepcut: 3, krillion: 4 };
const groupOf = new Map(ROLES.roles.map(role => [role.name, role.rarityGroup]));
const peopleAnswers = PARK_TUDOR_QUESTIONS.filter(question => question.type === 'person')
  .flatMap(question => question.answers.map(answer => ({ id: question.id, ...answer, group: groupOf.get(answer.answer) })))
  .filter(answer => answer.group);

test('in the served bank Upper School teachers are the common answers and the younger divisions the rare ones', () => {
  const share = (group, test) => {
    const list = peopleAnswers.filter(answer => answer.group === group);
    assert.ok(list.length > 50, group);
    return list.filter(test).length / list.length;
  };
  const common = answer => TIER_RANK[answer.tier] <= TIER_RANK.schooler;
  assert.ok(share('upper-school-teacher', common) > 0.8);
  assert.ok(share('lower-school', common) === 0);
  assert.ok(share('middle-school', common) < 0.05);
  assert.ok(share('staff', common) < 0.05);
  assert.deepEqual(peopleAnswers.filter(answer => answer.group === 'upper-school-teacher' && answer.tier === 'krillion'), []);
});

test('no served question is on the decision list, no original is disabled, history keeps seven and other categories keep twelve', () => {
  const served = new Set(PARK_TUDOR_QUESTIONS.map(question => question.id));
  const excluded = new Set(EXCLUDE.questions.map(entry => entry.id));
  assert.equal(DECISIONS.questions.length, 103);
  for (const entry of DECISIONS.questions) {
    assert.ok(entry.reason && entry.rule in DECISIONS.rules, entry.id);
    assert.ok(excluded.has(entry.id), `${entry.id} is not in exclude.json`);
    assert.equal(served.has(entry.id), false, `${entry.id} is served`);
    assert.doesNotMatch(entry.id, /^pt-\d+$/);
  }
  for (let number = 1; number <= 79; number++) assert.ok(served.has(`pt-${number}`), `pt-${number} is not served`);
  assert.ok(EXCLUDE.packs.includes('pt-rosters.json'));
  const perCategory = {};
  for (const question of PARK_TUDOR_QUESTIONS) perCategory[question.category] = (perCategory[question.category] ?? 0) + 1;
  assert.equal(Object.keys(perCategory).length, 7);
  for (const [category, count] of Object.entries(perCategory)) assert.ok(count >= (category === 'History & Legacy' ? 7 : 12), `${category}: ${count}`);
  for (const text of ['Name a course in the standard American high school math sequence.', 'Name a Lilly family member or a president or CEO of Eli Lilly and Company.']) {
    assert.equal(PARK_TUDOR_QUESTIONS.some(question => question.text === text), false, text);
  }
  assert.ok(PARK_TUDOR_QUESTIONS.some(question => question.text === 'Name a Park Tudor math teacher.'));
});
