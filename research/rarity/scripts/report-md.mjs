// Renders research/rarity/report.md from the report object. Pure: no file access.

import { RATERS, TIER_ORDER, WORKBOOK_SCORE } from './method.mjs';

const POINTS = Object.freeze({ plankton: 10, schooler: 30, rare: 60, deepcut: 85, krillion: 100 });
const cell = value => String(value ?? '').replace(/\|/g, '\\|');
const table = (headers, rows) => [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n');
const raterScores = entry => RATERS.map(rater => entry.scores[rater]).join(', ');
const percent = (part, whole) => `${(100 * part / whole).toFixed(1)}%`;
const entityScore = entry => `${entry.g.toFixed(2)} (${entry.appearances})`;
const scoreCells = entry => [raterScores(entry), entry.workbookTier ?? 'none', entry.q.toFixed(2), entityScore(entry), entry.final.toFixed(2)];
const SCORE_HEADERS = ['Raters (student, community, timer)', 'Workbook tier', 'Own score', 'Average everywhere (questions)', 'Final score'];

function method(report) {
  const workbook = Object.entries(WORKBOOK_SCORE).map(([tier, score]) => `${tier} ${score}`).join(', ');
  return `## How tiers are set

Every answer gets one number, its final score, and the tier follows from that number alone. The script makes no exceptions for particular answers and has no second pass that corrects the first. The few tiers changed by hand afterwards are kept in a separate file and listed under "Hand corrections".

**1. The answer's own score.** Three raters, one rating as a current student, one as the wider school community and one as a player with the timer running, each scored every answer from 1 (almost nobody would type this for this prompt) to 5 (what most students would type). If the answer was in your workbook, your tier is turned into a score (${workbook}) and counted as a fourth rater with the same weight as the others. The own score is the plain average of those three or four numbers. Your workbook tier is one voice among four: it pulls the result toward your ranking and no longer overrules the raters.

**2. The same thing in other questions.** A teacher, school, place or club that appears in several questions should not be common in one and unheard-of in the next. For every answer the script also works out the average of its own scores over every question it appears in. When it appears in three or more questions, the final score is three quarters its own score in this question and one quarter that overall average. In one or two questions, the final score is simply the own score. Two answers count as the same thing when they are the same kind of answer (person, school, place, and so on) and have the same name, or the name of one is an accepted alias of the other.

**3. From score to tier.** Final score 4.2 or more is plankton (${POINTS.plankton} points), 3.2 or more is schooler (${POINTS.schooler}), 2.2 or more is rare (${POINTS.rare}), anything lower is deepcut (${POINTS.deepcut}). Three shape rules are then applied, always by moving the answers at the top of the list: a question with no plankton gets its highest-scoring answer promoted to plankton, a question with fewer than two plankton-or-schooler answers gets its next highest-scoring answer promoted to schooler, and a question with more plankton than the larger of 8 or 15% of its answers gets its lowest-scoring plankton demoted to schooler. Because only the top of the ordered list ever moves, an answer with a lower score never ends up with a more common tier than an answer with a higher score in the same question. The script checks this for every question and stops if it is ever false.

**4. The krillion (${POINTS.krillion} points).** One answer per question. It must come from the lowest-scoring quarter of the question (at least the three lowest; answers tied with the last of them are included), its own score must be 2.0 or less, its average over all its questions must be 2.5 or less (so a school or teacher who is well known elsewhere cannot be a krillion here), its name must have at least four characters, and in the donor question it must not be someone who is listed twice. Among the answers that pass, the one most raters named as their "gem" for the question wins; ties go to the lower final score, then to the answer that is not already a krillion in another question, then alphabetically. If no rater's gem passes, the lowest-scoring answer that passes is taken. Questions are handled in order of their id, and nothing may be the krillion of more than two questions.

**5. Questions that cannot be served.** A question is disabled when its best answer has a final score below 3.2, because then nobody has a common answer to give. It is also disabled when it has 10 or fewer answers and every one of them has an own score of 3 or more, because then every answer is well known and none can honestly be rare. A disabled question stays in its file and is listed in \`src/bank/exclude.json\` with its reason; the builder leaves it out and says so.

### Readings chosen where the method left room

- "Lowest quarter" is the number of answers divided by four, rounded up, and never fewer than three. Answers tied with the last one in that group are included, so the alphabet never decides who is a candidate.
- A question where no answer passes the krillion tests is served without a krillion. The live bank already has questions with none. Giving those questions a krillion would mean awarding 100 points for an answer that fails the tests above.
- The krillion counts as a deepcut for the "lower score never has a more common tier" check. It is chosen from the deepcut range by the raters' gem votes, so it is not always the single lowest-scoring answer.
- The overall average in step 2 uses every question that was rated, including the disabled ones.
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

${report.totals.servedQuestionsWithKrillion} served questions have a krillion and ${report.totals.servedQuestionsWithoutKrillion} do not. ${report.totals.shapeRepairs} answers were moved by the shape rules of step 3 (listed at the end). ${report.totals.entitiesSmoothed} of the ${report.totals.entities} distinct people, schools, places and other things appear in three or more questions and were smoothed in step 2.
`;
}

function disabledSection(report) {
  const rows = report.disabled.map(entry => [entry.questionId, entry.question, entry.category, entry.answers, entry.reason, entry.best.map(best => `${best.answer} ${best.final.toFixed(2)}`).join('; ')]);
  const none = report.servedWithoutKrillion.map(entry => [entry.questionId, entry.question, entry.answers, entry.lowest.map(low => `${low.answer}: own ${low.q.toFixed(2)}, everywhere ${low.g.toFixed(2)}`).join('; ')]);
  return `## Questions disabled and why

${report.disabled.length ? table(['Question id', 'Prompt', 'Category', 'Answers', 'Why', 'Its three best answers and their final scores'], rows) : 'None.'}

These questions keep their tiers in the overlay, so removing one from the \`questions\` list in \`src/bank/exclude.json\` would serve it again. The next run of the tier script puts it back on the list for as long as the scores say the same thing.

## Questions served without a krillion

No answer of these questions passes the krillion tests of step 4. Their lowest-scoring answers are either not obscure enough here (own score above 2.0), well known in other questions (average everywhere above 2.5), or already the krillion of two other questions.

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

${hand.length} tiers in ${questions} questions were changed by hand after the script ran. A sceptical read of the result found them: in most a name that is well known across the school was scored too rare for one prompt, and in three questions the krillion was moved or dropped. They are kept in \`src/bank/overlays/97-hand-tiers.json\`, which applies last, sets tiers only and gives a reason for every entry. The tables above show the script's result before these changes. \`self-check.mjs\` expects the hand tier for these answers and leaves them out of the "lower score never has a more common tier" count.

${table(['Question id', 'Answer', 'Final score', 'Tier by script', 'Tier by hand', 'Why'], rows)}
`;
}

function limits(report) {
  const examples = report.entitiesWithSeveralNames.filter(group => group.names.length >= 3).slice(0, 8).map(group => `- ${group.names.join(' = ')}`).join('\n');
  return `## Things to know

- Step 2 matches by name. ${report.entitiesWithSeveralNames.length} things are matched under more than one spelling, and all of them are listed in \`report.json\` under \`entitiesWithSeveralNames\`. A short name that means two different things is treated as one: "Penn" the Indiana high school and "Penn" the university share an average, and so do "Washington" the high school and "Washington" the Big Ten university. The effect is limited to one quarter of the final score. Some of the longer groups:
${examples}
- Two answers of the same question are never treated as the same thing, even when an alias connects them ("Boys Golf" and "Girls Golf").
- The five faculty display-name corrections (for example Camille Wiggins, without the middle initial) are in \`src/bank/overlays/96-renames.json\`. That file sets no tier. Both spellings count as the same person in step 2.
- The roster pack with current students' names is still left out by \`src/bank/exclude.json\` and was not rated.
- Nothing here re-rates an answer. The inputs are the three rating sets in \`research/rarity/ratings/\` and the workbook tiers recorded in \`research/rarity/batches/\`.

## Running it again

\`\`\`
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
    disabledSection(report),
    workbookSection(report),
    krillionSection(report),
    repairSection(report),
    handSection(report, hand),
    limits(report),
  ].filter(Boolean).join('\n');
}
