#!/usr/bin/env node
// Lists pairs of questions in the generated bank that look like duplicates:
// the same prompt after normalization, a very similar prompt, or answer sets
// that overlap heavily. Read-only; a person decides which copy to keep.
//
//   node src/bank/tools/find-duplicates.mjs [--json]

import { readFileSync } from 'node:fs';
import { bankPaths, parseBankSource } from '../io.mjs';
import { normalizeKey, slug } from '../text.mjs';

const JACCARD_LIMIT = 0.6;
const CONTAINMENT_LIMIT = 0.8;
const TEXT_LIMIT = 0.75;
const STOP_WORDS = new Set(['name', 'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'that', 'who', 'which', 'has', 'had', 'have', 'is', 'was', 'or', 'and', 'park', 'tudor', 'school', 'one', 'by', 'with', 'from', 'as', 'its', 'pt']);

const words = text => new Set(slug(text).split('-').filter(word => word && !STOP_WORDS.has(word)));
const shared = (left, right) => [...left].filter(item => right.has(item)).length;
const jaccard = (left, right) => {
  const both = shared(left, right);
  const union = left.size + right.size - both;
  return union ? both / union : 0;
};
const round = value => Math.round(value * 100) / 100;

const questions = parseBankSource(readFileSync(bankPaths().bankOut, 'utf8')).map(question => ({
  ...question,
  textKey: normalizeKey(question.text),
  textWords: words(question.text),
  answerKeys: new Set(question.answers.map(answer => normalizeKey(answer.answer))),
}));

const pairs = [];
for (let first = 0; first < questions.length; first++) {
  for (let second = first + 1; second < questions.length; second++) {
    const left = questions[first];
    const right = questions[second];
    const both = shared(left.answerKeys, right.answerKeys);
    const answerJaccard = jaccard(left.answerKeys, right.answerKeys);
    const containment = both / Math.min(left.answerKeys.size, right.answerKeys.size);
    const textSimilarity = jaccard(left.textWords, right.textWords);
    const reasons = [
      ...(left.textKey === right.textKey ? ['same prompt'] : []),
      ...(left.textKey !== right.textKey && textSimilarity >= TEXT_LIMIT && both > 0 ? [`prompt words ${round(textSimilarity)}`] : []),
      ...(answerJaccard > JACCARD_LIMIT ? [`answer Jaccard ${round(answerJaccard)}`] : []),
      ...(containment >= CONTAINMENT_LIMIT && left.category === right.category ? [`${round(containment * 100)}% of the smaller answer set is in the other`] : []),
    ];
    if (reasons.length) pairs.push({ left: left.id, right: right.id, category: [left.category, right.category], sizes: [left.answerKeys.size, right.answerKeys.size], shared: both, textSimilarity: round(textSimilarity), reasons, texts: [left.text, right.text] });
  }
}

if (process.argv.includes('--json')) console.log(JSON.stringify(pairs, null, 2));
else {
  for (const pair of pairs) {
    console.log(`${pair.left}  <->  ${pair.right}`);
    console.log(`  ${pair.reasons.join('; ')} (answers ${pair.sizes[0]} / ${pair.sizes[1]}, shared ${pair.shared})`);
    console.log(`  ${pair.category[0]}: ${pair.texts[0]}`);
    console.log(`  ${pair.category[1]}: ${pair.texts[1]}`);
  }
  console.log(`${pairs.length} candidate pairs among ${questions.length} questions`);
}
