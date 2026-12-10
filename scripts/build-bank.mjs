#!/usr/bin/env node
// Builds src/bank/generated/ParkTudorQuestions.next.mjs and report.json from
// the frozen base (src/bank/base), the overlays and the packs. The live bank
// is never read; it is only replaced with --promote, and only when the build is clean.
//
//   node scripts/build-bank.mjs [--promote] [--no-grading] [--root <dir>]

import { relative } from 'node:path';
import { runBuild, GRADING_SKIPPED, REPO_ROOT } from '../src/bank/io.mjs';
import { parseArgs, printIssues, printCounts } from '../src/bank/cli.mjs';

const EXIT_FAILED = 1;
const options = parseArgs(process.argv.slice(2), { flags: ['promote', 'no-grading'], values: ['root'] });
const root = options.root ?? REPO_ROOT;

const summarize = entries => entries.reduce((counts, entry) => ({ ...counts, [entry.kind]: (counts[entry.kind] ?? 0) + 1 }), {});

try {
  const result = await runBuild({ root, promote: Boolean(options.promote), grader: options['no-grading'] ? GRADING_SKIPPED : undefined });
  const { report } = result;
  console.log(`Bank built: ${report.totals.questions} questions, ${report.totals.answers} answers, ${report.totals.aliases} aliases`);
  console.log(`  base ${report.base.questions} questions / ${report.base.answers} answers; added ${report.added.questions} questions, ${report.added.answers} answers, ${report.added.aliases} aliases`);
  console.log(`  overlays: ${report.inputs.overlays.join(', ') || 'none'}`);
  for (const pack of report.inputs.packs) console.log(`  pack ${pack.file}: ${pack.questionsServed} of ${pack.questionsRead} questions served`);
  for (const name of report.inputs.excludedPacks) console.log(`  pack ${name}: left out by src/bank/exclude.json`);
  if (report.disabledQuestions.length) console.log(`Disabled by src/bank/exclude.json (kept in their files, not served): ${report.disabledQuestions.length}`);
  for (const question of report.disabledQuestions) console.log(`  ${question.id}: ${question.reason}`);
  printCounts('Per category', report.perCategory);
  printCounts('Per type', report.perType);
  console.log(`Dropped: ${JSON.stringify(summarize(report.dropped))} (reasons in report.json)`);
  console.log(`Grading check: ${result.grading.status}, ${result.grading.checked} inputs graded`);
  printIssues('Overlay problems', report.problems.map(found => ({ code: found.source, ...found })), console.error);
  printIssues('Validation errors', result.errors, console.error);
  printIssues('Warnings', [...result.warnings, ...report.warnings.map(found => ({ code: found.source, ...found }))]);
  console.log(`Wrote ${relative(root, result.paths.bankOut)} and ${relative(root, result.paths.reportOut)}`);
  if (options.promote) console.log(result.promoted ? `Promoted to ${relative(root, result.paths.live)}` : 'Not promoted: fix the errors above first');
  if (!result.ok) process.exitCode = EXIT_FAILED;
} catch (error) {
  console.error(`Bank build failed: ${error.message}`);
  process.exitCode = EXIT_FAILED;
}
