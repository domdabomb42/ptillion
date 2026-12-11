// Renders research/rarity/report.md from the report object. Pure: no file access.

import { RATERS, TIER_ORDER, WORKBOOK_SCORE, DIVISION_ADJUSTMENT } from './method.mjs';

const POINTS = Object.freeze({ plankton: 10, schooler: 30, rare: 60, deepcut: 85, krillion: 100 });
const cell = value => String(value ?? '').replace(/\|/g, '\\|');
const table = (headers, rows) => [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n');
const raterScores = entry => RATERS.map(rater => entry.scores[rater]).join(', ');
const percent = (part, whole) => `${(100 * part / whole).toFixed(1)}%`;
const entityScore = entry => `${entry.g.toFixed(2)} (${entry.appearances})`;
const signed = value => (value > 0 ? `+${value}` : value < 0 ? `\u2212${Math.abs(value)}` : '0');
const GROUP_NAMES = Object.freeze({
  'upper-school-teacher': 'Upper School teacher',
  'upper-school-leadership': 'Leadership and counselling an Upper School student deals with',
  'upper-school-coach': 'Varsity coach who is also faculty',
  'middle-school': 'Middle School',
  'lower-school': 'Lower School and Hilbert Early Education',
  staff: 'Staff and administration, no student-facing Upper School role',
  none: 'No division stated, or an all-school role not named above',
});
const scoreCells = entry => [raterScores(entry), entry.workbookTier ?? 'none', entry.q.toFixed(2), entityScore(entry), entry.final.toFixed(2)];
const SCORE_HEADERS = ['Raters (student, community, timer)', 'Workbook tier', 'Own score', 'Average everywhere (questions)', 'Final score'];

function method(report) {
  const workbook = Object.entries(WORKBOOK_SCORE).map(([tier, score]) => `${tier} ${score}`).join(', ');
  return `## How tiers are set

Every answer gets one number, its final score, and the tier follows from that number alone. The script makes no exceptions for particular answers and has no second pass that corrects the first. The few tiers changed by hand afterwards are kept in a separate file and listed under "Hand corrections".

**1. The raters' score.** Three raters, one rating as a current student, one as the wider school community and one as a player with the timer running, each scored every answer from 1 (almost nobody would type this for this prompt) to 5 (what most students would type). If the answer was in your workbook, your tier is turned into a score (${workbook}) and counted as a fourth rater with the same weight as the others. The raters' score is the plain average of those three or four numbers. Your workbook tier is one voice among four: it pulls the result toward your ranking and no longer overrules the raters.

**2. Who the person is at the school.** The game is played by Upper School students, and the raters did not have the faculty directory open. A student in grade 9 to 12 sees an Upper School teacher every day and has probably never met a kindergarten teacher or the controller, so the raters' score of a faculty or staff member is moved by where that person works:

${table(['Who', 'Change to the score'], Object.entries(DIVISION_ADJUSTMENT).map(([group, value]) => [GROUP_NAMES[group], signed(value)]))}

The result is kept between 1 and 5 and is called the answer's own score. Where each person works comes from the titles in the school's faculty directory. All 199 people are listed in \`src/bank/data/faculty-roles.json\` with the words of the title the decision rests on. Nobody's division is guessed: "Teacher - Health and Wellness" or "Math Fellow" names no division, so those people are not moved. Someone with two roles gets the one nearest the Upper School: a Middle School science teacher who is the varsity softball head coach counts as a varsity coach. The leadership row is the Head of School, the director and assistant director of the Upper School, the Director of Athletics, the college counsellors, and the Upper School counsellor, psychologist, student support specialist and library assistant. The staff row is admissions, development, finance, facilities, technology, communications and similar offices; the school nurse and the Director of Equity and Inclusion are left unmoved.

Two limits apply. The step only touches answers that are people (the donor list is left alone, because a donor who shares a name with an employee is usually someone else), and only when the answer or one of its accepted spellings is the person's full name in the directory. And in a question that is about one division, that division's own people are not moved: in "Name a Park Tudor Upper School teacher" every answer is an Upper School teacher, so adding the same amount to all of them would only push the whole list toward plankton.

**3. The same thing in other questions.** A teacher, school, place or club that appears in several questions should not be common in one and unheard-of in the next. For every answer the script also works out the average of its own scores over every question it appears in. When it appears in three or more questions, the final score is three quarters its own score in this question and one quarter that overall average. In one or two questions, the final score is simply the own score. Two answers count as the same thing when they are the same kind of answer (person, school, place, and so on) and have the same name, or the name of one is an accepted alias of the other. Two limits keep different facts apart. A plain value such as a year or a number counts as the same thing only under the same name in the same category, and never through an alias, because the year a building opened and the year a team won a sectional are different facts and "21" is not "2021". And a school is joined through an alias only to a school in the same category, so a college such as Herron School of Art is not joined to the high school Herron.

**4. From score to tier.** Final score 4.2 or more is plankton (${POINTS.plankton} points), 3.2 or more is schooler (${POINTS.schooler}), 2.2 or more is rare (${POINTS.rare}), anything lower is deepcut (${POINTS.deepcut}). Three shape rules are then applied, always by moving the answers at the top of the list: a question with no plankton gets its highest-scoring answer promoted to plankton, a question with fewer than two plankton-or-schooler answers gets its next highest-scoring answer promoted to schooler when that answer's final score is 2.7 or more (an obscure answer is not passed off as common, so such a question is served with one common answer), and a question with more plankton than the larger of 8 or 15% of its answers gets its lowest-scoring plankton demoted to schooler. Because only the top of the ordered list ever moves, an answer with a lower score never ends up with a more common tier than an answer with a higher score in the same question. The script checks this for every question and stops if it is ever false.

**5. The krillion (${POINTS.krillion} points).** One answer per question. It must come from the lowest-scoring quarter of the question (at least the three lowest; answers tied with the last of them are included), its own score must be 2.0 or less, its average over all its questions must be 2.5 or less (so a school or teacher who is well known elsewhere cannot be a krillion here), its name must have at least four characters, and in the donor question it must not be someone who is listed twice. Among the answers that pass, the one most raters named as their "gem" for the question wins; ties go to the lower final score, then to the answer that is not already a krillion in another question, then alphabetically. If no rater's gem passes, the lowest-scoring answer that passes is taken. Questions are handled in order of their id, and nothing may be the krillion of more than two questions.

An Upper School teacher is the last choice for the 100 points. If anyone else passes the tests, that answer is taken, whatever the gem votes say. People from the leadership and varsity-coach rows are passed over in the same way as long as someone from outside those rows passes. When every answer that passes is an Upper School teacher, the one with the lowest final score is the krillion.

**6. Questions that are not served.** A question is disabled when its best answer has a final score below 3.2, because then nobody has a common answer to give. It is also disabled when it has 10 or fewer answers and every one of them has an own score of 3 or more, because then every answer is well known and none can honestly be rare. A third group is disabled by a recorded decision and not by the scores: questions the three judges found not to be about Park Tudor, and faculty lists made up of Lower School or Middle School people only. Those decisions are explained in \`research/pt-specific/decisions.md\` and kept in \`src/bank/data/disabled-questions.json\`. The final review retired more questions as duplicates, Lower or Middle School only, generic or incomplete; they are kept by hand, with a reason each, in \`src/bank/data/review-retired.json\`. A disabled question stays in its file and is listed in \`src/bank/exclude.json\` with its reason; the builder leaves it out and says so.

### Readings chosen where the method left room

- "Lowest quarter" is the number of answers divided by four, rounded up, and never fewer than three. Answers tied with the last one in that group are included, so the alphabet never decides who is a candidate.
- A question where no answer passes the krillion tests is served without a krillion. The live bank already has questions with none. Giving those questions a krillion would mean awarding 100 points for an answer that fails the tests above.
- The krillion counts as a deepcut for the "lower score never has a more common tier" check. It is chosen from the deepcut range by the raters' gem votes, so it is not always the single lowest-scoring answer.
- The overall average in step 3 uses every question that was rated, including the disabled ones, and is an average of own scores, so it already carries the division change of step 2.
- The krillion tests of step 5 (own score 2.0 or less, average 2.5 or less) use the own score after step 2. An Upper School teacher the raters scored 1.5 has an own score of 2.1 and cannot be a krillion.
- A coach whose title does not say "varsity" has no stated level. The step treats that role as unknown and does not apply the Lower School change to such a person (one case, a grade 5 teacher who coaches volleyball).
- A title that names two divisions counts as the one nearer the Upper School ("Lower School/Middle School Art" is Middle School; "Middle & Upper School Drama" is Upper School).
- A rated answer that a later overlay removed from the bank is ignored. An answer that was never rated still stops the script.
- "Closed set" is read as any question with 10 or fewer answers. The bank has no field that marks a list as complete.
- The 15% plankton cap is rounded down. "Id order" is plain text order of the question ids.
- Disabled questions do not get a krillion and do not use up an answer's two krillion slots.
- A difference from your workbook tier is counted on the five-step ladder plankton, schooler, rare, deepcut, krillion.
`;
}

function distributionSection(report) {
  const { overall, perCategory } = report.distribution;
  const row = (name, counts) => [name, counts.questions, counts.answers, ...TIER_ORDER.map(tier => `${counts[tier]} (${percent(counts[tier], counts.answers)})`)];
  return `## Tier distribution

Served questions only. ${report.totals.questionsServed} questions and ${report.totals.answersServed} answers are served; ${report.totals.questionsDisabled} questions are disabled.

${table(['Category', 'Questions', 'Answers', ...TIER_ORDER], [...Object.entries(perCategory).map(([name, counts]) => row(name, counts)), row('**All**', overall)])}

${report.totals.servedQuestionsWithKrillion} served questions have a krillion and ${report.totals.servedQuestionsWithoutKrillion} do not. ${report.totals.shapeRepairs} answers were moved by the shape rules of step 4 (listed at the end). ${report.totals.entitiesSmoothed} of the ${report.totals.entities} distinct people, schools, places and other things appear in three or more questions and were smoothed in step 3.
`;
}

function divisionSection(report) {
  const effect = report.divisionEffect;
  const tiers = counts => TIER_ORDER.map(tier => counts[tier]).join(' / ');
  const share = counts => {
    const all = TIER_ORDER.reduce((sum, tier) => sum + counts[tier], 0);
    return all ? percent(counts.plankton + counts.schooler, all) : 'n/a';
  };
  const groups = Object.entries(effect.perGroup).map(([group, row]) => [GROUP_NAMES[group], signed(row.adjustment), row.people, row.answers, tiers(row.before), tiers(row.after), share(row.before), share(row.after)]);
  const movers = effect.movers.map(row => [row.person, row.title, GROUP_NAMES[row.divisionGroup], row.questions, row.moreCommon, row.rarer, tiers(row.before), tiers(row.after)]);
  return `## What the division step changed

The same method was run twice, with step 2 and without it, and compared on the served questions. ${effect.peopleMatched} people of the faculty directory are answers in served questions, ${effect.answersMatched} times in all. ${effect.answersWhoseTierChanged} of those answers have a different tier because of the step. Tier counts are written plankton / schooler / rare / deepcut / krillion; "common" is the share that is plankton or schooler.

${table(['Who', 'Change', 'People', 'Answers', 'Tiers without the step', 'Tiers with the step', 'Common without', 'Common with'], groups)}

### The ${effect.movers.length} people whose tiers changed most

Ranked by the number of tier steps moved over all their served questions. "More common" and "Rarer" count the questions in which the person moved in that direction. Becoming a krillion or giving the krillion up counts as one step between deepcut and krillion, which is why a few people appear with the same tier counts on both sides: their 100-point answer moved from one question to another.

${table(['Person', 'Title in the directory', 'Counted as', 'Questions', 'More common in', 'Rarer in', 'Tiers without the step', 'Tiers with the step'], movers)}
`;
}

function disabledSection(report) {
  const byScore = report.disabled.filter(entry => entry.rule === 'no-common-answer' || entry.rule === 'closed-set-all-known');
  const review = report.disabled.filter(entry => entry.rule === 'final-review');
  const decided = report.disabled.length - byScore.length - review.length;
  const reviewRows = review.map(entry => [entry.questionId, entry.question, entry.category, entry.answers, entry.reason]);
  const rows = byScore.map(entry => [entry.questionId, entry.question, entry.category, entry.answers, entry.reason, entry.best.map(best => `${best.answer} ${best.final.toFixed(2)}`).join('; ')]);
  const none = report.servedWithoutKrillion.map(entry => [entry.questionId, entry.question, entry.answers, entry.lowest.map(low => `${low.answer}: own ${low.q.toFixed(2)}, everywhere ${low.g.toFixed(2)}`).join('; ')]);
  return `## Questions disabled and why

${report.disabled.length} questions are disabled. ${decided} of them are out by a recorded decision (not about Park Tudor, or a list of Lower School or Middle School people only); each is listed with the judges' votes in \`research/pt-specific/decisions.md\`. ${review.length} were retired by the final review and are listed below with the reason kept in \`src/bank/data/review-retired.json\`. The other ${byScore.length} are out because of their scores:

${byScore.length ? table(['Question id', 'Prompt', 'Category', 'Answers', 'Why', 'Its three best answers and their final scores'], rows) : 'None.'}

### Retired by the final review

${reviewRows.length ? table(['Question id', 'Prompt', 'Category', 'Answers', 'Why'], reviewRows) : 'None.'}

Disabled questions keep their tiers in the overlay. The \`questions\` list in \`src/bank/exclude.json\` is rewritten at every run of the tier script, so an edit there does not last: a score-disabled question comes back when its scores change, and a decision is changed in \`research/pt-specific/decide.mjs\` or \`src/bank/data/review-retired.json\`.

## Questions served without a krillion

No answer of these questions passes the krillion tests of step 5. Their lowest-scoring answers are either not obscure enough here (own score above 2.0), well known in other questions (average everywhere above 2.5), or already the krillion of two other questions.

${none.length ? table(['Question id', 'Prompt', 'Answers', 'Its three lowest answers'], none) : 'None.'}
`;
}

function workbookSection(report) {
  const rows = report.workbookDifferences.map(entry => [entry.questionId, entry.answer, entry.workbookTier, entry.tier, raterScores(entry), entry.q.toFixed(2), entityScore(entry), entry.final.toFixed(2)]);
  const rarer = report.workbookDifferences.filter(entry => entry.steps > 0).length;
  return `## Answers two or more tiers away from your workbook

${report.totals.answersWithWorkbookTier} answers have a workbook tier. ${rows.length} of the served ones ended two or more tiers away from it: ${rarer} became rarer and ${rows.length - rarer} became more common. "Own score" already includes the workbook tier as a fourth rater. "Average everywhere" is the answer's average over all its questions, with the number of questions in brackets.

${rows.length ? table(['Question id', 'Answer', 'Workbook tier', 'New tier', 'Raters (student, community, timer)', 'Own score', 'Average everywhere (questions)', 'Final score'], rows) : 'None.'}
`;
}

function krillionSection(report) {
  const rows = report.krillions.map(entry => [entry.questionId, entry.question, entry.answer, ...scoreCells(entry), entry.nominations]);
  const byVotes = count => report.krillions.filter(entry => entry.nominations === count).length;
  return `## Every krillion

${report.krillions.length} krillions. ${byVotes(3)} were named as the gem by all three raters, ${byVotes(2)} by two, ${byVotes(1)} by one, and ${byVotes(0)} are the lowest-scoring candidate because no rater's gem passed the tests. The highest own score of any krillion is ${Math.max(...report.krillions.map(entry => entry.q)).toFixed(2)}.

${table(['Question id', 'Prompt', 'Krillion', ...SCORE_HEADERS, 'Gem votes'], rows)}
`;
}

function repairSection(report) {
  const rows = report.shapeRepairs.map(entry => [entry.questionId, entry.answer, entry.final.toFixed(2), entry.from, entry.to, entry.reason]);
  return `## Answers moved by the shape rules

${rows.length ? table(['Question id', 'Answer', 'Final score', 'Tier by score', 'Tier given', 'Why'], rows) : 'None.'}
`;
}

function handSection(report, hand) {
  if (!hand.length) return '';
  const scored = new Map(report.questions.flatMap(question => question.answers.map(answer => [`${question.id}\u0000${answer.answer}`, answer])));
  const rows = hand.map(entry => {
    const before = scored.get(`${entry.questionId}\u0000${entry.answer}`);
    return [entry.questionId, entry.answer, before ? before.final.toFixed(2) : 'n/a', before?.tier ?? 'n/a', entry.tier, entry.reason];
  });
  const questions = new Set(hand.map(entry => entry.questionId)).size;
  return `## Hand corrections

${hand.length} tiers in ${questions} questions were changed by hand after the script ran. A sceptical read of the result found them: a name students know that was scored too rare for one prompt, or a krillion that was moved or dropped. The hand corrections for well-known Upper School faculty that an earlier version needed are gone: step 2 now gives those people the more common tier by rule. They are kept in \`src/bank/overlays/97-hand-tiers.json\`, which applies last, sets tiers only and gives a reason for every entry. The tables above show the script's result before these changes. \`self-check.mjs\` expects the hand tier for these answers and leaves them out of the "lower score never has a more common tier" count.

${table(['Question id', 'Answer', 'Final score', 'Tier by script', 'Tier by hand', 'Why'], rows)}
`;
}

function limits(report) {
  const examples = report.entitiesWithSeveralNames.filter(group => group.names.length >= 3).slice(0, 8).map(group => `- ${group.names.join(' = ')}`).join('\n');
  return `## Things to know

- Step 2 goes by the title printed in the directory. It cannot know that a Lower School teacher also coaches a varsity team unless the title says so, and it treats every Upper School teacher alike whatever they teach.
- Step 3 matches by name. ${report.entitiesWithSeveralNames.length} things are matched under more than one spelling, and all of them are listed in \`report.json\` under \`entitiesWithSeveralNames\`. A short name that means two different things is treated as one: "Penn" the Indiana high school and "Penn" the university share an average, and so do "Washington" the high school and "Washington" the Big Ten university. The effect is limited to one quarter of the final score. Some of the longer groups:
${examples}
- Two answers of the same question are never treated as the same thing, even when an alias connects them ("Boys Golf" and "Girls Golf").
- The five faculty display-name corrections (for example Camille Wiggins, without the middle initial) are in \`src/bank/overlays/96-renames.json\`. That file sets no tier. Both spellings count as the same person in step 2.
- The roster pack with current students' names is still left out by \`src/bank/exclude.json\` and was not rated.
- Nothing here re-rates an answer. The inputs are the three rating sets in \`research/rarity/ratings/\` and the workbook tiers recorded in \`research/rarity/batches/\`.

## Running it again

\`\`\`
node src/bank/tools/faculty-roles.mjs           # only after the faculty directory file changed: rewrites src/bank/data/faculty-roles.json
node research/pt-specific/decide.mjs            # only after the votes or the rule changed: rewrites src/bank/data/disabled-questions.json
node research/rarity/scripts/set-tiers.mjs      # writes 95-rarity.json, the questions list in exclude.json, report.json and this file
npm run bank:build && npm run bank:check
node research/rarity/scripts/self-check.mjs     # checks the built bank against this report
\`\`\`

The files of the earlier method are kept, unused, in \`research/rarity/archive/old-method/\`.
`;
}

export function renderMarkdown(report, hand = []) {
  return [
    `# How rare is each answer

This report explains how every answer in the staged question bank got its tier, and lists the results you may want to look at. It is written by \`research/rarity/scripts/set-tiers.mjs\`; the full numbers for every answer are in \`research/rarity/report.json\`.
`,
    method(report),
    distributionSection(report),
    divisionSection(report),
    disabledSection(report),
    workbookSection(report),
    krillionSection(report),
    repairSection(report),
    handSection(report, hand),
    limits(report),
  ].filter(Boolean).join('\n');
}
