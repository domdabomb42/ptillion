import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../src/bank/constants.mjs';
import { applyOverlay, buildBank } from '../src/bank/merge.mjs';
import { validateBank, checkGrading, letterConstraint } from '../src/bank/validate.mjs';
import { serializeBank, parseBankSource, bankPaths, runBuild, runCheck, readExclusions } from '../src/bank/io.mjs';
import { PARK_CATEGORIES } from '../src/park-tudor.mjs';

// ---------------------------------------------------------------- fixtures

const TREES = ['Alder Hall', 'Birch Hall', 'Cedar Hall', 'Dogwood Hall', 'Elm Hall', 'Fir Hall'];
const TREE_TIERS = ['plankton', 'schooler', 'rare', 'rare', 'deepcut', 'krillion'];
const QUESTIONS_PER_CATEGORY = 5;

const treeAnswers = () => TREES.map((answer, index) => ({ answer, tier: TREE_TIERS[index] }));

/** Five per category, plus two more history questions to meet its seven-question minimum. */
function baseBank() {
  const total = CATEGORIES.length * QUESTIONS_PER_CATEGORY;
  return Array.from({ length: total + 2 }, (_, index) => ({
    id: `pt-${index + 1}`,
    category: index >= total ? 'History & Legacy' : CATEGORIES[index % CATEGORIES.length],
    text: `Name a building in group ${index + 1}.`,
    answers: treeAnswers(),
  }));
}

/** The same bank after a build: every question typed. */
const servedBank = () => baseBank().map(question => ({ ...question, type: 'place' }));

const typesOverlay = () => ({
  name: '00-types.json',
  data: Object.fromEntries(baseBank().map(question => [question.id, { type: 'place' }])),
});

const SOURCES = [{ id: 's1', url: 'https://example.org/list', title: 'A public list' }];
const sourced = answers => answers.map(answer => ({ sourceIds: ['s1'], ...answer }));

function packQuestion(key, overrides = {}) {
  return {
    key,
    category: 'Athletics',
    text: `Name a hall for ${key}.`,
    type: 'place',
    answers: sourced(treeAnswers()),
    notes: 'fixture notes that must never be served',
    ...overrides,
  };
}

const pack = (name, questions) => ({
  name: `${name}.json`,
  data: { pack: name, retrievedOn: '2026-12-10', sources: SOURCES, questions },
});

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const build = ({ base = baseBank(), overlays = [typesOverlay()], packs = [] } = {}) =>
  buildBank(deepFreeze({ base, overlays, packs }));

const find = (questions, id) => questions.find(question => question.id === id);
const answerNames = question => question.answers.map(answer => answer.answer);
const codes = issues => issues.map(issue => issue.code);

/** Applies one patch to pt-1 of a typed bank and returns the patched question plus the logs. */
function patchFirst(patch, questions = servedBank()) {
  const result = applyOverlay(deepFreeze(questions), deepFreeze({ 'pt-1': patch }), 'test.json');
  return { ...result, question: find(result.questions, 'pt-1') };
}

/** Replaces one served question and validates the whole bank. */
function validateWith(change, id = 'pt-1') {
  const questions = servedBank().map(question => (question.id === id ? change(question) : question));
  return validateBank(questions);
}

const withAnswers = change => question => ({ ...question, answers: change(question.answers) });

// --------------------------------------------------------------- constants

test('bank categories match the categories the game schedules', () => {
  assert.deepEqual([...CATEGORIES], [...PARK_CATEGORIES]);
});

// ---------------------------------------------------------------- overlays

test('overlay rename keeps position and tier and keeps the old name as an alias', () => {
  const { question, problems } = patchFirst({ rename: { 'Birch Hall': 'Birchwood Commons' } });
  assert.deepEqual(problems, []);
  assert.equal(question.answers[1].answer, 'Birchwood Commons');
  assert.equal(question.answers[1].tier, 'schooler');
  assert.deepEqual(question.answers[1].aliases, ['Birch Hall']);
  assert.equal(question.answers.length, TREES.length);
});

test('overlay rename with alias:false drops the old name entirely', () => {
  const { question } = patchFirst({ rename: { 'Birch Hall': { to: 'Birchwood Commons', alias: false } } });
  assert.equal(question.answers[1].answer, 'Birchwood Commons');
  assert.deepEqual(question.answers[1].aliases ?? [], []);
});

test('overlay rename onto an existing answer merges the two and reports it', () => {
  const overlay = { name: '10-merge.json', data: { 'pt-1': { rename: { 'Fir Hall': 'Alder Hall' } } } };
  const { questions, report } = build({ overlays: [typesOverlay(), overlay] });
  const question = find(questions, 'pt-1');
  assert.deepEqual(answerNames(question), TREES.slice(0, -1));
  // Alder Hall was plankton and Fir Hall krillion: the more common tier wins.
  assert.equal(question.answers[0].tier, 'plankton');
  assert.deepEqual(question.answers[0].aliases, ['Fir Hall']);
  assert.ok(report.dropped.some(entry => entry.kind === 'answer' && entry.questionId === 'pt-1' && /merged/.test(entry.reason)));
});

test('overlay rename that was already applied is a no-op, an unknown answer is a problem', () => {
  const applied = patchFirst({ rename: { 'Old Name': 'Alder Hall' } });
  assert.deepEqual(applied.problems, []);
  assert.deepEqual(answerNames(applied.question), TREES);

  const missing = patchFirst({ rename: { 'Old Name': 'New Name' } });
  assert.equal(missing.problems.length, 1);
  assert.match(missing.problems[0].message, /Old Name/);
});

test('overlay remove deletes the answer and reports the drop', () => {
  const { question, dropped, problems } = patchFirst({ remove: ['Cedar Hall'] });
  assert.deepEqual(problems, []);
  assert.deepEqual(answerNames(question), TREES.filter(name => name !== 'Cedar Hall'));
  assert.ok(dropped.some(entry => entry.answer === 'Cedar Hall' && /removed by overlay/.test(entry.reason)));
});

test('overlay remove of an answer that is not there is a warning, not a failure', () => {
  const { problems, warnings } = patchFirst({ remove: ['Nowhere Hall'] });
  assert.deepEqual(problems, []);
  assert.equal(warnings.length, 1);
});

test('overlay add appends new answers with their aliases', () => {
  const { question } = patchFirst({ add: [{ answer: 'Ginkgo Hall', tier: 'rare', aliases: ['Ginkgo'] }] });
  assert.deepEqual(answerNames(question), [...TREES, 'Ginkgo Hall']);
  assert.deepEqual(question.answers.at(-1), { answer: 'Ginkgo Hall', tier: 'rare', aliases: ['Ginkgo'], origin: 'overlay:test.json' });
});

test('overlay add of an answer that already exists only merges aliases', () => {
  const { question } = patchFirst({ add: [{ answer: 'alder hall', tier: 'krillion', aliases: ['The Alder'] }] });
  assert.equal(question.answers.length, TREES.length);
  assert.equal(question.answers[0].answer, 'Alder Hall');
  assert.equal(question.answers[0].tier, 'plankton');
  assert.deepEqual(question.answers[0].aliases, ['The Alder']);
});

test('overlay aliases, tiers, text and type patch the named question only', () => {
  const { questions, question, problems } = patchFirst({
    type: 'school',
    text: 'Name a renamed building.',
    aliases: { 'Elm Hall': ['Elm', 'The Elm'] },
    tiers: { 'Elm Hall': 'rare' },
  });
  assert.deepEqual(problems, []);
  assert.equal(question.type, 'school');
  assert.equal(question.text, 'Name a renamed building.');
  assert.deepEqual(question.answers[4].aliases, ['Elm', 'The Elm']);
  assert.equal(question.answers[4].tier, 'rare');
  assert.deepEqual(find(questions, 'pt-2'), find(servedBank(), 'pt-2'));
});

test('overlay problems: unknown question, unknown key, missing alias target, invalid tier', () => {
  const unknownQuestion = applyOverlay(servedBank(), { 'pt-999': { type: 'school' } }, 'test.json');
  assert.match(unknownQuestion.problems[0].message, /pt-999/);
  assert.equal(patchFirst({ renmae: {} }).problems.length, 1);
  assert.equal(patchFirst({ aliases: { 'Nowhere Hall': ['Nowhere'] } }).problems.length, 1);
  assert.equal(patchFirst({ tiers: { 'Elm Hall': 'legendary' } }).problems.length, 1);
  assert.equal(patchFirst({ type: 'spaceship' }).problems.length, 1);
});

test('overlay keys starting with an underscore are comments', () => {
  const result = applyOverlay(servedBank(), { _about: 'why this file exists' }, 'test.json');
  assert.deepEqual(result.problems, []);
});

test('overlays apply in file-name order, so a later file wins', () => {
  const first = { name: '10-a.json', data: { 'pt-1': { tiers: { 'Elm Hall': 'rare' } } } };
  const second = { name: '20-b.json', data: { 'pt-1': { tiers: { 'Elm Hall': 'schooler' } } } };
  const forward = build({ overlays: [typesOverlay(), first, second] });
  const reversed = build({ overlays: [second, first, typesOverlay()] });
  assert.equal(find(forward.questions, 'pt-1').answers[4].tier, 'schooler');
  assert.equal(serializeBank(forward.questions), serializeBank(reversed.questions));
});

test('a later overlay may still use the name an answer had before an earlier rename', () => {
  const first = { name: '10-a.json', data: { 'pt-1': { rename: { 'Elm Hall': { to: 'Elm Commons', alias: false } } } } };
  const second = {
    name: '20-b.json',
    data: { 'pt-1': { tiers: { 'Elm Hall': 'rare' }, aliases: { 'Elm Hall': ['The Elm'] }, rename: { 'Fir Hall': 'Fir Lodge' } } },
  };
  const third = { name: '30-c.json', data: { 'pt-1': { rename: { 'Elm Hall': 'Elm Pavilion' }, remove: ['Fir Hall'] } } };
  const two = build({ overlays: [typesOverlay(), first, second] });
  assert.deepEqual(two.report.problems, []);
  assert.deepEqual(find(two.questions, 'pt-1').answers[4], { answer: 'Elm Commons', tier: 'rare', aliases: ['The Elm'] });

  const three = build({ overlays: [typesOverlay(), first, second, third] });
  assert.deepEqual(three.report.problems, []);
  const question = find(three.questions, 'pt-1');
  assert.deepEqual(question.answers[4], { answer: 'Elm Pavilion', tier: 'rare', aliases: ['Elm Hall', 'The Elm'] });
  assert.ok(!answerNames(question).some(name => name.startsWith('Fir')));
  assert.ok(!serializeBank(three.questions).includes('"was"'));
});

test('overlay removeAliases deletes the named aliases and nothing else', () => {
  const withAliases = servedBank().map(question => (question.id === 'pt-1'
    ? { ...question, answers: question.answers.map((answer, index) => (index === 0 ? { ...answer, aliases: ['Alder', 'The Alder'] } : answer)) }
    : question));
  const { question, problems, dropped } = patchFirst({ removeAliases: { 'Alder Hall': ['the alder'] } }, withAliases);
  assert.deepEqual(problems, []);
  assert.deepEqual(question.answers[0].aliases, ['Alder']);
  assert.ok(dropped.some(entry => entry.kind === 'alias' && entry.alias === 'The Alder'));
  assert.equal(patchFirst({ removeAliases: { 'Nowhere Hall': ['x'] } }, withAliases).problems.length, 1);
});

test('a build problem in an overlay is carried into the report', () => {
  const broken = { name: '10-broken.json', data: { 'pt-1': { rename: { 'Old Name': 'New Name' } } } };
  const { report } = build({ overlays: [typesOverlay(), broken] });
  assert.equal(report.problems.length, 1);
  assert.equal(report.problems[0].source, '10-broken.json');
});

// ------------------------------------------------------- ids and ordering

test('existing ids and their order survive a build', () => {
  const packs = [pack('zeta', [packQuestion('halls')])];
  const { questions } = build({ packs });
  const baseIds = baseBank().map(question => question.id);
  assert.deepEqual(questions.slice(0, baseIds.length).map(question => question.id), baseIds);
});

test('pack questions get pt-<pack>-<key> ids, ordered by pack then key', () => {
  const packs = [
    pack('zeta', [packQuestion('second-key'), packQuestion('first-key')]),
    pack('alpha', [packQuestion('only-key')]),
  ];
  const { questions, report } = build({ packs });
  const added = questions.slice(baseBank().length).map(question => question.id);
  assert.deepEqual(added, ['pt-alpha-only-key', 'pt-zeta-first-key', 'pt-zeta-second-key']);
  assert.deepEqual(report.added.questionIds, added);
  assert.equal(report.added.questions, 3);
  assert.equal(report.added.answers, 3 * TREES.length);
});

test('an overlay can patch a pack question by its generated id', () => {
  const overlay = { name: '20-pack-fix.json', data: { 'pt-alpha-halls': { aliases: { 'Elm Hall': ['The Elm'] } } } };
  const { questions, report } = build({ overlays: [typesOverlay(), overlay], packs: [pack('alpha', [packQuestion('halls')])] });
  assert.deepEqual(report.problems, []);
  assert.deepEqual(find(questions, 'pt-alpha-halls').answers[4].aliases, ['The Elm']);
});

test('the builder does not modify its inputs', () => {
  const overlay = { name: '10-x.json', data: { 'pt-1': { rename: { 'Fir Hall': 'Alder Hall' }, remove: ['Elm Hall'] } } };
  assert.doesNotThrow(() => build({ overlays: [typesOverlay(), overlay], packs: [pack('alpha', [packQuestion('halls')])] }));
});

// ------------------------------------------------------------------- packs

test('served output carries type and aliases but no source metadata', () => {
  const question = packQuestion('halls', {
    answers: sourced(treeAnswers().map((answer, index) => (index === 0 ? { ...answer, aliases: ['Alder'] } : answer))),
  });
  const { questions } = build({ packs: [pack('alpha', [question])] });
  const served = find(questions, 'pt-alpha-halls');
  assert.deepEqual(Object.keys(served), ['id', 'category', 'text', 'type', 'answers']);
  assert.deepEqual(served.answers[0], { answer: 'Alder Hall', tier: 'plankton', aliases: ['Alder'] });
  assert.deepEqual(Object.keys(served.answers[1]), ['answer', 'tier']);
  const text = serializeBank(questions);
  for (const leaked of ['sourceIds', 'example.org', 'fixture notes', 'retrievedOn', 'origin']) assert.ok(!text.includes(leaked), leaked);
});

test('a pack answer without a resolvable sourceId is dropped and reported', () => {
  const answers = [
    ...sourced(treeAnswers()),
    { answer: 'Ginkgo Hall', tier: 'rare' },
    { answer: 'Hazel Hall', tier: 'rare', sourceIds: ['s404'] },
  ];
  const { questions, report } = build({ packs: [pack('alpha', [packQuestion('halls', { answers })])] });
  assert.deepEqual(answerNames(find(questions, 'pt-alpha-halls')), TREES);
  const reasons = report.dropped.filter(entry => entry.kind === 'answer').map(entry => entry.answer);
  assert.deepEqual(reasons, ['Ginkgo Hall', 'Hazel Hall']);
});

test('pack questions that break a rule are left out and reported with the reason', () => {
  const twoKrillion = sourced(treeAnswers().map((answer, index) => (index === 4 ? { ...answer, tier: 'krillion' } : answer)));
  const packs = [pack('alpha', [
    packQuestion('good'),
    packQuestion('bad-category', { category: 'Sports' }),
    packQuestion('too-few', { answers: sourced(treeAnswers().slice(0, 5)) }),
    packQuestion('two-krillion', { answers: twoKrillion }),
    packQuestion('no-period', { text: 'Name a hall without a full stop' }),
  ])];
  const { questions, report } = build({ packs });
  assert.deepEqual(questions.slice(baseBank().length).map(question => question.id), ['pt-alpha-good']);
  const droppedIds = report.dropped.filter(entry => entry.kind === 'question').map(entry => entry.questionId).sort();
  assert.deepEqual(droppedIds, ['pt-alpha-bad-category', 'pt-alpha-no-period', 'pt-alpha-too-few', 'pt-alpha-two-krillion']);
  assert.ok(report.dropped.every(entry => typeof entry.reason === 'string' && entry.reason.length > 0));
});

test('a pack question that repeats an existing question text is dropped', () => {
  const repeat = packQuestion('repeat', { text: 'name a building in group 1' + '.' });
  const { questions, report } = build({ packs: [pack('alpha', [repeat])] });
  assert.equal(questions.length, baseBank().length);
  assert.match(report.dropped.find(entry => entry.kind === 'question').reason, /pt-1/);
});

test('bad pack answers are dropped one by one: invalid tier, HTML, broken letter rule', () => {
  const answers = sourced([
    ...treeAnswers(),
    { answer: 'Ginkgo Hall', tier: 'mythic' },
    { answer: '<b>Hazel</b> Hall', tier: 'rare' },
  ]);
  const letters = packQuestion('letters', {
    text: 'Name a hall that starts with A.',
    answers: sourced(['Alder', 'Apple', 'Ash', 'Aspen', 'Acacia', 'Almond', 'Birch'].map((answer, index) => ({ answer, tier: TREE_TIERS[index] ?? 'rare' }))),
  });
  const { questions, report } = build({ packs: [pack('alpha', [packQuestion('halls', { answers }), letters])] });
  assert.deepEqual(answerNames(find(questions, 'pt-alpha-halls')), TREES);
  assert.ok(!answerNames(find(questions, 'pt-alpha-letters')).includes('Birch'));
  assert.equal(report.dropped.filter(entry => entry.kind === 'answer').length, 3);
});

test('duplicate pack answers are merged and their aliases kept', () => {
  const answers = sourced([...treeAnswers(), { answer: 'ALDER HALL', tier: 'rare', aliases: ['Alder'] }]);
  const { questions } = build({ packs: [pack('alpha', [packQuestion('halls', { answers })])] });
  const served = find(questions, 'pt-alpha-halls');
  assert.deepEqual(answerNames(served), TREES);
  assert.deepEqual(served.answers[0].aliases, ['Alder']);
});

test('colliding, redundant and out-of-range aliases are removed and reported', () => {
  const aliasFor = {
    'Alder Hall': ['Birch Hall', 'Shared', 'alder hall', 'A', 'x'.repeat(81), 'Alder', 'ALDER'],
    'Cedar Hall': ['shared', 'Cedar'],
  };
  const answers = sourced(treeAnswers().map(answer => ({ ...answer, aliases: aliasFor[answer.answer] ?? [] })));
  const { questions, report } = build({ packs: [pack('alpha', [packQuestion('halls', { answers })])] });
  const served = find(questions, 'pt-alpha-halls');
  assert.deepEqual(served.answers[0].aliases, ['Alder']);
  assert.deepEqual(served.answers[2].aliases, ['Cedar']);
  assert.equal(report.dropped.filter(entry => entry.kind === 'alias').length, 7);
  assert.deepEqual(validateBank(questions).errors, []);
});

test('an unreadable pack is skipped and reported, the rest of the build goes on', () => {
  const packs = [{ name: 'half-written.json', error: 'Unexpected end of JSON input' }, pack('alpha', [packQuestion('halls')])];
  const { questions, report } = build({ packs });
  assert.ok(find(questions, 'pt-alpha-halls'));
  assert.ok(report.dropped.some(entry => entry.kind === 'pack' && entry.source === 'half-written.json'));
});

test('the report counts questions, answers and aliases per category and type', () => {
  const question = packQuestion('halls', {
    type: 'school',
    answers: sourced(treeAnswers().map((answer, index) => (index === 0 ? { ...answer, aliases: ['Alder'] } : answer))),
  });
  const { report } = build({ packs: [pack('alpha', [question])] });
  assert.deepEqual(report.totals, { questions: 38, answers: 38 * TREES.length, aliases: 1 });
  assert.deepEqual(report.perCategory.Athletics, { questions: 6, answers: 36 });
  assert.deepEqual(report.perType, { place: { questions: 37, answers: 222 }, school: { questions: 1, answers: 6 } });
  assert.equal(report.added.aliases, 1);
});

// -------------------------------------------------------------- validation

test('a clean bank validates without errors', () => {
  assert.deepEqual(validateBank(servedBank()).errors, []);
});

test('validation: category must be one of the seven', () => {
  assert.ok(codes(validateWith(question => ({ ...question, category: 'Sports' })).errors).includes('category-invalid'));
});

test('validation: every non-history category keeps at least five questions', () => {
  const questions = servedBank().filter(question => question.id !== 'pt-1');
  const { errors } = validateBank(questions);
  assert.deepEqual(codes(errors), ['category-min']);
  assert.match(errors[0].message, new RegExp(CATEGORIES[0].replace('&', '\\&')));
});

test('validation: History & Legacy keeps at least seven questions', () => {
  const questions = servedBank().filter(question => question.id !== 'pt-36');
  const { errors } = validateBank(questions);
  assert.deepEqual(codes(errors), ['category-min']);
  assert.match(errors[0].message, /History & Legacy has 6 questions; at least 7 required/);
});

test('validation: ids are unique', () => {
  assert.ok(codes(validateWith(question => ({ ...question, id: 'pt-1' }), 'pt-8').errors).includes('id-duplicate'));
});

test('validation: type must be a known answer type', () => {
  assert.ok(codes(validateWith(({ type, ...question }) => question).errors).includes('type-invalid'));
  assert.ok(codes(validateWith(question => ({ ...question, type: 'spaceship' })).errors).includes('type-invalid'));
});

test('validation: a question needs at least six answers', () => {
  assert.deepEqual(codes(validateWith(withAnswers(answers => answers.slice(0, 5))).errors), ['answers-min']);
});

test('validation: no duplicate answers after normalization', () => {
  const result = validateWith(withAnswers(answers => [...answers, { answer: 'alder-hall', tier: 'rare' }]));
  assert.deepEqual(codes(result.errors), ['answer-duplicate']);
});

test('validation: at most one krillion', () => {
  const result = validateWith(withAnswers(answers => answers.map((answer, index) => (index === 4 ? { ...answer, tier: 'krillion' } : answer))));
  assert.deepEqual(codes(result.errors), ['krillion-max']);
});

test('validation: at least one plankton or schooler', () => {
  const result = validateWith(withAnswers(answers => answers.map((answer, index) => (index < 2 ? { ...answer, tier: 'rare' } : answer))));
  assert.deepEqual(codes(result.errors), ['common-min']);
});

test('validation: tier must be valid', () => {
  const result = validateWith(withAnswers(answers => answers.map((answer, index) => (index === 2 ? { ...answer, tier: 'mythic' } : answer))));
  assert.deepEqual(codes(result.errors), ['tier-invalid']);
});

test('validation: starts-with and ends-with questions are checked letter by letter', () => {
  const people = names => () => names.map((answer, index) => ({ answer, tier: TREE_TIERS[index] }));
  const good = ['Anna Lee', 'Aaron Burr Jr.', 'Álvaro Soto', 'A.J. McIntosh', 'Abby Stone', 'Amy Wu'];
  const startsFirst = question => ({ ...question, type: 'person', text: 'Name a teacher whose first name starts with A.', answers: people(good)() });
  assert.deepEqual(validateWith(startsFirst).errors, []);

  const broken = question => ({ ...startsFirst(question), answers: people([...good.slice(0, 5), 'Brian Adams'])() });
  const result = validateWith(broken);
  assert.deepEqual(codes(result.errors), ['letter-constraint']);
  assert.match(result.errors[0].message, /Brian Adams/);

  const endsLast = question => ({
    ...question,
    type: 'person',
    text: 'Name a teacher whose last name ends with R.',
    answers: people(['Aaron Burr Jr.', 'Amy Miller', 'Ann Baker III', 'Al Carter', 'Abe Fisher', 'Ada Lovelace'])(),
  });
  const endsResult = validateWith(endsLast);
  assert.deepEqual(codes(endsResult.errors), ['letter-constraint']);
  assert.match(endsResult.errors[0].message, /Ada Lovelace/);
});

test('letterConstraint reads the part, the direction and the letter from the prompt', () => {
  assert.deepEqual(letterConstraint('Name a Park Tudor faculty member whose first name starts with A.'), { part: 'first', op: 'starts', letter: 'a' });
  assert.deepEqual(letterConstraint('Name a Park Tudor faculty member whose last name ends with Y.'), { part: 'last', op: 'ends', letter: 'y' });
  assert.deepEqual(letterConstraint('Name an Indiana county that begins with the letter M.'), { part: 'whole', op: 'starts', letter: 'm' });
  assert.equal(letterConstraint('Name a word that starts with a vowel.'), null);
  assert.equal(letterConstraint('Name a Park Tudor building.'), null);
});

test('validation: an alias may not equal another answer', () => {
  const result = validateWith(withAnswers(answers => answers.map((answer, index) => (index === 0 ? { ...answer, aliases: ['birch hall'] } : answer))));
  assert.deepEqual(codes(result.errors), ['alias-collision']);
});

test('validation: one alias may not point at two answers', () => {
  const result = validateWith(withAnswers(answers => answers.map((answer, index) => (index < 2 ? { ...answer, aliases: ['The Hall'] } : answer))));
  assert.deepEqual(codes(result.errors), ['alias-collision']);
});

test('validation: aliases must be 2 to 80 characters', () => {
  const withAlias = alias => withAnswers(answers => answers.map((answer, index) => (index === 0 ? { ...answer, aliases: [alias] } : answer)));
  assert.deepEqual(codes(validateWith(withAlias('A')).errors), ['alias-length']);
  assert.deepEqual(codes(validateWith(withAlias('x'.repeat(81))).errors), ['alias-length']);
  assert.deepEqual(validateWith(withAlias('x'.repeat(80))).errors, []);
});

test('validation: text ends with a period', () => {
  assert.deepEqual(codes(validateWith(question => ({ ...question, text: 'Name a building' })).errors), ['text-period']);
});

test('validation: no HTML in answers or aliases', () => {
  const inAnswer = validateWith(withAnswers(answers => answers.map((answer, index) => (index === 0 ? { ...answer, answer: 'Alder <i>Hall</i>' } : answer))));
  assert.deepEqual(codes(inAnswer.errors), ['html']);
  const inAlias = validateWith(withAnswers(answers => answers.map((answer, index) => (index === 0 ? { ...answer, aliases: ['Alder &amp; Co'] } : answer))));
  assert.deepEqual(codes(inAlias.errors), ['html']);
});

// ----------------------------------------------------------------- grading

const aliased = () => servedBank().map(question => (question.id === 'pt-1'
  ? { ...question, answers: question.answers.map((answer, index) => (index === 0 ? { ...answer, aliases: ['Alder'] } : answer)) }
  : question));

/** A grader that accepts exact canonicals and aliases, except the inputs listed as broken. */
const stubGrade = (broken = []) => (input, question) => {
  if (broken.includes(input)) return { outcome: 'reject', reason: 'no-match' };
  const hit = question.answers.find(answer => answer.answer === input || (answer.aliases ?? []).includes(input));
  return hit ? { outcome: 'accept', answer: hit.answer, tier: hit.tier } : { outcome: 'reject', reason: 'no-match' };
};

test('grading check passes when every canonical and alias grades to its own answer', () => {
  const result = checkGrading(aliased(), { status: 'ok', grade: stubGrade() });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.checked, 37 * TREES.length + 1);
});

test('grading check reports an alias the engine does not accept as an error', () => {
  const result = checkGrading(aliased(), { status: 'ok', grade: stubGrade(['Alder']) });
  assert.deepEqual(codes(result.errors), ['grading']);
  assert.match(result.errors[0].message, /Alder/);
  assert.equal(result.errors[0].questionId, 'pt-1');
});

test('grading check treats a match on the wrong answer as a failure', () => {
  const wrong = () => ({ outcome: 'correct', answer: 'Birch Hall', tier: 'schooler' });
  const result = checkGrading(servedBank().slice(0, 1), { status: 'ok', grade: wrong });
  assert.equal(result.errors.length, TREES.length - 1);
});

test('grading failures are warnings while the engine is incomplete, and skipped when it is absent', () => {
  const incomplete = checkGrading(aliased(), { status: 'incomplete', grade: stubGrade(['Alder']), detail: 'probe failed' });
  assert.deepEqual(incomplete.errors, []);
  assert.ok(codes(incomplete.warnings).includes('grading'));

  const absent = checkGrading(aliased(), { status: 'absent', detail: 'Cannot find module' });
  assert.deepEqual(absent.errors, []);
  assert.deepEqual(codes(absent.warnings), ['grading-unavailable']);
  assert.equal(absent.checked, 0);
});

test('a grader that throws is reported as a warning, never as a crash', () => {
  const thrower = () => { throw new Error('half-written engine'); };
  const result = checkGrading(servedBank().slice(0, 1), { status: 'ok', grade: thrower });
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.length > 0);
});

// ------------------------------------------------- serialization and files

test('serializeBank round-trips through parseBankSource', () => {
  const { questions } = build({ packs: [pack('alpha', [packQuestion('halls')])] });
  assert.deepEqual(parseBankSource(serializeBank(questions)), questions);
});

test('parseBankSource reads the single-line format of the current bank', () => {
  const legacy = `// header\n// second line\nexport const PARK_TUDOR_QUESTIONS = ${JSON.stringify(baseBank())};`;
  assert.deepEqual(parseBankSource(legacy), baseBank());
});

test('two in-memory builds are identical, whatever order the inputs arrive in', () => {
  const overlays = [typesOverlay(), { name: '10-x.json', data: { 'pt-3': { aliases: { 'Elm Hall': ['Zed', 'Elm'] } } } }];
  const packs = [pack('zeta', [packQuestion('b'), packQuestion('a')]), pack('alpha', [packQuestion('c')])];
  const first = build({ overlays, packs });
  const second = build({ overlays: [...overlays].reverse(), packs: [...packs].reverse() });
  assert.equal(serializeBank(first.questions), serializeBank(second.questions));
  assert.equal(JSON.stringify(first.report), JSON.stringify(second.report));
});

const BASE_HEADER = '// fixture bank\n';
const baseSource = () => `${BASE_HEADER}export const PARK_TUDOR_QUESTIONS = ${JSON.stringify(baseBank())};`;
const NO_GRADER = { status: 'absent', detail: 'test' };
// What the fixture serves before any promote: deliberately not the base, so a build that read it would differ.
const LIVE_SOURCE = '// fixture live bank\nexport const PARK_TUDOR_QUESTIONS = [];\n';
const NOTHING_EXCLUDED = { packs: [], questions: [] };

/** A throwaway repo root holding a base bank, overlays and packs. */
function fixtureRoot({ overlays = [typesOverlay()], packs = [pack('alpha', [packQuestion('halls')])], rawPacks = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ptillion-bank-'));
  const paths = bankPaths(root);
  mkdirSync(paths.overlays, { recursive: true });
  mkdirSync(paths.packs, { recursive: true });
  mkdirSync(dirname(paths.base), { recursive: true });
  writeFileSync(paths.base, baseSource());
  writeFileSync(paths.live, LIVE_SOURCE);
  writeFileSync(paths.exclude, JSON.stringify(NOTHING_EXCLUDED));
  for (const overlay of overlays) writeFileSync(join(paths.overlays, overlay.name), JSON.stringify(overlay.data, null, 2));
  for (const item of packs) writeFileSync(join(paths.packs, item.name), JSON.stringify(item.data, null, 2));
  for (const [name, text] of Object.entries(rawPacks)) writeFileSync(join(paths.packs, name), text);
  return { root, paths };
}

function withRoot(options, run) {
  const fixture = fixtureRoot(options);
  return Promise.resolve(run(fixture)).finally(() => rmSync(fixture.root, { recursive: true, force: true }));
}

test('a build writes the generated bank and report and leaves the live bank alone', () => withRoot({}, async ({ root, paths }) => {
  const result = await runBuild({ root, grader: NO_GRADER });
  assert.equal(result.ok, true);
  assert.equal(result.promoted, false);
  assert.equal(readFileSync(paths.live, 'utf8'), LIVE_SOURCE);
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());
  const generated = parseBankSource(readFileSync(paths.bankOut, 'utf8'));
  assert.equal(generated.length, 38);
  const report = JSON.parse(readFileSync(paths.reportOut, 'utf8'));
  assert.equal(report.totals.questions, 38);
  assert.deepEqual(report.validation.errors, []);
}));

test('two builds on disk are byte-identical', () => withRoot({}, async ({ root, paths }) => {
  await runBuild({ root, grader: NO_GRADER });
  const first = [readFileSync(paths.bankOut), readFileSync(paths.reportOut)];
  rmSync(paths.generated, { recursive: true });
  await runBuild({ root, grader: NO_GRADER });
  assert.ok(first[0].equals(readFileSync(paths.bankOut)));
  assert.ok(first[1].equals(readFileSync(paths.reportOut)));
}));

test('a half-written pack file does not stop the build', () => withRoot({ rawPacks: { 'broken.json': '{"pack": "broken", "questions": [' } }, async ({ root, paths }) => {
  const result = await runBuild({ root, grader: NO_GRADER });
  assert.equal(result.ok, true);
  const report = JSON.parse(readFileSync(paths.reportOut, 'utf8'));
  assert.ok(report.dropped.some(entry => entry.kind === 'pack' && entry.source === 'broken.json'));
}));

test('--promote copies the generated bank over the live one, and a rebuild changes nothing', () => withRoot({}, async ({ root, paths }) => {
  const result = await runBuild({ root, promote: true, grader: NO_GRADER });
  assert.equal(result.promoted, true);
  const promoted = readFileSync(paths.live);
  assert.ok(promoted.equals(readFileSync(paths.bankOut)));
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());

  const again = await runBuild({ root, grader: NO_GRADER });
  assert.equal(again.ok, true);
  assert.ok(promoted.equals(readFileSync(paths.bankOut)));
  assert.ok(promoted.equals(readFileSync(paths.live)));
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());
}));

test('--promote refuses while validation fails', () => withRoot({ overlays: [] }, async ({ root, paths }) => {
  const result = await runBuild({ root, promote: true, grader: NO_GRADER });
  assert.equal(result.ok, false);
  assert.equal(result.promoted, false);
  assert.ok(codes(result.errors).includes('type-invalid'));
  assert.equal(readFileSync(paths.live, 'utf8'), LIVE_SOURCE);
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());
}));

test('runCheck validates the generated bank and fails cleanly when there is none', () => withRoot({}, async ({ root }) => {
  const missing = await runCheck({ root, grader: NO_GRADER });
  assert.equal(missing.ok, false);
  await runBuild({ root, grader: NO_GRADER });
  const checked = await runCheck({ root, grader: NO_GRADER });
  assert.equal(checked.ok, true);
  assert.equal(checked.questions, 38);
}));

// --------------------------------------------------------------------- CLI

const script = name => fileURLToPath(new URL(`../scripts/${name}`, import.meta.url));
const runScript = (name, args) => spawnSync(process.execPath, [script(name), ...args], { encoding: 'utf8' });

test('CLI: build exits 0, writes only under generated/, and check agrees', () => withRoot({}, ({ root, paths }) => {
  const built = runScript('build-bank.mjs', ['--root', root, '--no-grading']);
  assert.equal(built.status, 0, built.stderr + built.stdout);
  assert.equal(readFileSync(paths.live, 'utf8'), LIVE_SOURCE);
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());
  assert.ok(existsSync(paths.bankOut));
  assert.match(built.stdout, /38 questions/);

  const checked = runScript('check-bank.mjs', ['--root', root, '--no-grading']);
  assert.equal(checked.status, 0, checked.stderr + checked.stdout);
}));

test('CLI: validation errors give a non-zero exit and never promote', () => withRoot({ overlays: [] }, ({ root, paths }) => {
  const built = runScript('build-bank.mjs', ['--root', root, '--no-grading', '--promote']);
  assert.equal(built.status, 1);
  assert.match(built.stdout + built.stderr, /type-invalid/);
  assert.equal(readFileSync(paths.live, 'utf8'), LIVE_SOURCE);
  assert.equal(readFileSync(paths.base, 'utf8'), baseSource());

  const checked = runScript('check-bank.mjs', ['--root', root, '--no-grading']);
  assert.equal(checked.status, 1);
}));

test('CLI: an unknown flag is refused', () => withRoot({}, ({ root }) => {
  const built = runScript('build-bank.mjs', ['--root', root, '--promot']);
  assert.equal(built.status, 2);
}));

// ------------------------------------------------------ disabled questions

const DISABLED = [{ id: 'pt-alpha-halls', reason: 'no answer is commonly known' }];
const hallsPack = () => [pack('alpha', [packQuestion('halls'), packQuestion('lawns', { text: 'Name a campus lawn.' })])];

test('a question listed in excludedQuestions is left out, reported with its reason and kept out of the totals', () => {
  const { questions, report } = buildBank(deepFreeze({ base: baseBank(), overlays: [typesOverlay()], packs: hallsPack(), excludedQuestions: DISABLED }));
  assert.equal(find(questions, 'pt-alpha-halls'), undefined);
  assert.ok(find(questions, 'pt-alpha-lawns'));
  assert.equal(report.totals.questions, 38);
  assert.deepEqual(report.inputs.excludedQuestions, ['pt-alpha-halls']);
  assert.equal(report.disabledQuestions.length, 1);
  assert.equal(report.disabledQuestions[0].reason, DISABLED[0].reason);
  assert.equal(report.disabledQuestions[0].answers, TREES.length);
  const drop = report.dropped.find(entry => entry.questionId === 'pt-alpha-halls');
  assert.equal(drop.source, 'exclude.json');
  assert.match(drop.reason, /no answer is commonly known/);
  assert.deepEqual(report.problems, []);
  assert.deepEqual(report.inputs.packs, [{ file: 'alpha.json', questionsRead: 2, questionsServed: 1 }]);
});

test('a base question can be disabled, and an overlay may still patch a disabled question', () => {
  const overlays = [typesOverlay(), { name: '50-tiers.json', data: { 'pt-1': { tiers: { [TREES[1]]: 'plankton' } } } }];
  const { questions, report } = buildBank(deepFreeze({ base: baseBank(), overlays, excludedQuestions: [{ id: 'pt-1', reason: 'closed set' }] }));
  assert.equal(find(questions, 'pt-1'), undefined);
  assert.equal(questions.length, baseBank().length - 1);
  assert.deepEqual(report.problems, []);
});

test('a disabled question does not make a later question with the same prompt a duplicate', () => {
  const packs = [pack('alpha', [packQuestion('halls')]), pack('beta', [packQuestion('halls')])];
  const kept = buildBank(deepFreeze({ base: baseBank(), overlays: [typesOverlay()], packs }));
  assert.equal(find(kept.questions, 'pt-beta-halls'), undefined);
  const { questions } = buildBank(deepFreeze({ base: baseBank(), overlays: [typesOverlay()], packs, excludedQuestions: DISABLED }));
  assert.ok(find(questions, 'pt-beta-halls'));
});

test('disabling a question that does not exist is a build problem', () => {
  const { report } = buildBank(deepFreeze({ base: baseBank(), overlays: [typesOverlay()], excludedQuestions: [{ id: 'pt-typo', reason: 'x' }] }));
  assert.equal(report.problems.length, 1);
  assert.equal(report.problems[0].questionId, 'pt-typo');
});

const writeExclude = (paths, data) => writeFileSync(paths.exclude, typeof data === 'string' ? data : JSON.stringify(data));

test('readExclusions reads packs and questions, and refuses a missing file', () => withRoot({}, ({ paths }) => {
  assert.deepEqual(readExclusions(paths.exclude), { packs: [], questions: [] });
  rmSync(paths.exclude);
  assert.throws(() => readExclusions(paths.exclude), /exclude\.json is missing/);
  writeExclude(paths, { _comment: 'x', packs: ['pt-rosters'], questions: [{ id: ' pt-b ', reason: 'two' }, { id: 'pt-a', reason: 'one' }] });
  assert.deepEqual(readExclusions(paths.exclude), { packs: ['pt-rosters.json'], questions: [{ id: 'pt-a', reason: 'one' }, { id: 'pt-b', reason: 'two' }] });
  writeExclude(paths, ['old-style.json']);
  assert.deepEqual(readExclusions(paths.exclude), { packs: ['old-style.json'], questions: [] });
}));

test('readExclusions refuses a file it cannot use: bad JSON, a question without a reason, a repeated id', () => withRoot({}, ({ paths }) => {
  for (const bad of ['{"packs": [', {}, { packs: 'x' }, { questions: ['pt-1'] }, { questions: [{ id: 'pt-1' }] }, { questions: [{ id: 'pt-1', reason: ' ' }] }, { questions: [{ id: 'pt-1', reason: 'a' }, { id: 'pt-1', reason: 'b' }] }]) {
    writeExclude(paths, bad);
    assert.throws(() => readExclusions(paths.exclude), /exclude\.json/);
  }
}));

test('a build on disk skips the packs and questions in exclude.json and lists them in report.json', () => withRoot({ packs: [...hallsPack(), pack('secret', [packQuestion('names', { text: 'Name a secret.' })])] }, async ({ root, paths }) => {
  writeExclude(paths, { packs: ['secret.json'], questions: DISABLED });
  const result = await runBuild({ root, grader: NO_GRADER });
  assert.equal(result.ok, true);
  const ids = parseBankSource(readFileSync(paths.bankOut, 'utf8')).map(question => question.id);
  assert.ok(ids.includes('pt-alpha-lawns'));
  assert.ok(!ids.includes('pt-alpha-halls'));
  assert.ok(!ids.some(id => id.startsWith('pt-secret')));
  const report = JSON.parse(readFileSync(paths.reportOut, 'utf8'));
  assert.deepEqual(report.inputs.excludedPacks, ['secret.json']);
  assert.deepEqual(report.inputs.excludedQuestions, ['pt-alpha-halls']);
  assert.deepEqual(report.disabledQuestions.map(question => [question.id, question.reason]), [['pt-alpha-halls', DISABLED[0].reason]]);
  assert.ok(JSON.parse(readFileSync(join(paths.packs, 'alpha.json'), 'utf8')).questions.some(question => question.key === 'halls'));
}));

test('a build on disk fails, and does not promote, when exclude.json names a missing question', () => withRoot({}, async ({ root, paths }) => {
  writeExclude(paths, { questions: [{ id: 'pt-alpha-hallz', reason: 'typo' }] });
  const result = await runBuild({ root, promote: true, grader: NO_GRADER });
  assert.equal(result.ok, false);
  assert.equal(result.promoted, false);
}));

test('CLI: the build prints each disabled question with its reason', () => withRoot({ packs: hallsPack() }, ({ root, paths }) => {
  writeExclude(paths, { questions: DISABLED });
  const built = runScript('build-bank.mjs', ['--root', root, '--no-grading']);
  assert.equal(built.status, 0, built.stderr);
  assert.match(built.stdout, /Disabled by src\/bank\/exclude\.json[^\n]*: 1\n\s+pt-alpha-halls: no answer is commonly known/);
}));

test('a tier set after a rename-merge is the tier the merged answer is served with', () => {
  const overlays = [
    typesOverlay(),
    { name: '20-merge.json', data: { 'pt-1': { add: [{ answer: 'Grove Hall', tier: 'rare' }, { answer: 'Heath Hall', tier: 'rare' }], rename: { [TREES[0]]: TREES[1] } } } },
    { name: '95-tiers.json', data: { 'pt-1': { tiers: { [TREES[1]]: 'deepcut' } } } },
  ];
  const { questions, report } = build({ overlays });
  const merged = find(questions, 'pt-1').answers.filter(answer => answer.answer === TREES[1]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].tier, 'deepcut');
  assert.deepEqual(report.problems, []);
});

// ------------------------------------------------- frozen base and exclude.json

const RENAME_OVERLAY = { name: '10-rename.json', data: { 'pt-1': { rename: { 'Alder Hall': 'Alder House' } } } };

test('the builder reads the frozen base under src/bank/base, never the live bank', () => {
  const root = resolve('/repo'), paths = bankPaths(root);
  assert.equal(paths.base, join(root, 'src', 'bank', 'base', 'ParkTudorQuestions.base.mjs'));
  assert.equal(paths.live, join(root, 'src', 'ParkTudorQuestions.mjs'));
});

test('a rebuild after a promote is clean and byte-identical even when an overlay renames an answer', () => withRoot({ overlays: [typesOverlay(), RENAME_OVERLAY] }, async ({ root, paths }) => {
  const first = await runBuild({ root, promote: true, grader: NO_GRADER });
  assert.equal(first.promoted, true);
  const promoted = readFileSync(paths.live);
  const again = await runBuild({ root, promote: true, grader: NO_GRADER });
  assert.equal(again.ok, true);
  assert.deepEqual(again.report.problems, []);
  assert.deepEqual(again.report.warnings, []);
  assert.ok(promoted.equals(readFileSync(paths.bankOut)));
  assert.ok(promoted.equals(readFileSync(paths.live)));
}));

test('CLI: check --live validates the served bank, not the base', () => withRoot({}, ({ root }) => {
  runScript('build-bank.mjs', ['--root', root, '--no-grading', '--promote']);
  const checked = runScript('check-bank.mjs', ['--root', root, '--no-grading', '--live']);
  assert.equal(checked.status, 0, checked.stderr + checked.stdout);
  assert.match(checked.stdout, /src[\\/]ParkTudorQuestions\.mjs: 38 questions/);
}));

test('a build without exclude.json fails, writes nothing and never promotes', () => withRoot({}, async ({ root, paths }) => {
  rmSync(paths.exclude);
  await assert.rejects(runBuild({ root, promote: true, grader: NO_GRADER }), /exclude\.json is missing/);
  assert.equal(existsSync(paths.bankOut), false);
  assert.equal(readFileSync(paths.live, 'utf8'), LIVE_SOURCE);
  const built = runScript('build-bank.mjs', ['--root', root, '--no-grading']);
  assert.equal(built.status, 1);
  assert.match(built.stderr, /exclude\.json is missing/);
}));

test('a build with an unreadable exclude.json fails', () => withRoot({}, async ({ root, paths }) => {
  rmSync(paths.exclude);
  mkdirSync(paths.exclude);
  await assert.rejects(runBuild({ root, grader: NO_GRADER }), /exclude\.json cannot be read/);
  assert.equal(existsSync(paths.bankOut), false);
}));

test('an excluded pack whose file is not on disk does not stop the build', () => withRoot({}, async ({ root, paths }) => {
  writeExclude(paths, { packs: ['pt-rosters.json'], questions: [] });
  assert.equal(existsSync(join(paths.packs, 'pt-rosters.json')), false);
  const result = await runBuild({ root, grader: NO_GRADER });
  assert.equal(result.ok, true);
  assert.deepEqual(result.report.inputs.excludedPacks, ['pt-rosters.json']);
  assert.deepEqual(result.report.problems, []);
}));

// ------------------------------------------------------------ sanity sweep

const sweep = (root, args = []) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/bank/tools/sanity-sweep.mjs', import.meta.url)), '--root', root, ...args], { encoding: 'utf8' });
const ROSTER_NAME = 'Alder Hall';
const writeResearchRoster = root => {
  mkdirSync(join(root, 'research'), { recursive: true });
  writeFileSync(join(root, 'research', 'rosters.json'), JSON.stringify({ teams: [{ sport: 'Chess', names: [ROSTER_NAME] }] }));
};
const rosterPack = () => pack('pt-rosters', [packQuestion('chess', { text: 'Name a chess player.', answers: [{ answer: ROSTER_NAME, tier: 'rare', sourceIds: ['s1'] }] })]);

test('sanity sweep: without any roster source it warns that names were not checked, and --strict fails', () => withRoot({}, async ({ root }) => {
  await runBuild({ root, grader: NO_GRADER });
  const plain = sweep(root);
  assert.equal(plain.status, 0, plain.stderr + plain.stdout);
  assert.match(plain.stderr, /WARNING: student names were NOT checked/);
  assert.match(plain.stderr, /research[\\/]rosters\.json/);
  assert.match(plain.stderr, /pt-rosters\.json/);
  assert.doesNotMatch(plain.stdout, /roster names checked/);
  const strict = sweep(root, ['--strict']);
  assert.notEqual(strict.status, 0);
  assert.match(strict.stderr, /WARNING: student names were NOT checked/);
}));

test('sanity sweep: finds a roster name from research/rosters.json in a served question', () => withRoot({}, async ({ root }) => {
  await runBuild({ root, grader: NO_GRADER });
  writeResearchRoster(root);
  const found = sweep(root, ['--strict']);
  assert.equal(found.status, 1);
  assert.match(found.stdout, /\[roster-name-outside-roster-pack\] pt-1: Alder Hall/);
  assert.match(found.stdout, /1 roster names checked/);
  assert.equal(found.stderr, '');
}));

test('sanity sweep: falls back to the excluded roster pack for the names', () => withRoot({ packs: [pack('alpha', [packQuestion('halls')]), rosterPack()] }, async ({ root, paths }) => {
  writeExclude(paths, { packs: ['pt-rosters.json'], questions: [] });
  await runBuild({ root, grader: NO_GRADER });
  const found = sweep(root, ['--strict']);
  assert.equal(found.status, 1);
  assert.match(found.stdout, /\[roster-name-outside-roster-pack\] pt-1: Alder Hall/);
  assert.match(found.stdout, /1 roster names checked \(from src[\\/]bank[\\/]packs[\\/]pt-rosters\.json\)/);
}));
