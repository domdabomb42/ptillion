#!/usr/bin/env node
// Validates a bank file. Defaults to the generated bank; --live checks the
// bank the game serves today and --file checks any other bank module.
//
//   node scripts/check-bank.mjs [--live | --file <path>] [--no-grading] [--root <dir>]

import { bankPaths, runCheck, GRADING_SKIPPED, REPO_ROOT } from '../src/bank/io.mjs';
import { parseArgs, printIssues } from '../src/bank/cli.mjs';

const EXIT_FAILED = 1;
const options = parseArgs(process.argv.slice(2), { flags: ['live', 'no-grading'], values: ['file', 'root'] });
const root = options.root ?? REPO_ROOT;
const file = options.live ? bankPaths(root).live : options.file;

try {
  const result = await runCheck({ root, file, grader: options['no-grading'] ? GRADING_SKIPPED : undefined });
  console.log(`Checked ${result.file}: ${result.questions} questions`);
  console.log(`Grading check: ${result.grading.status}, ${result.grading.checked} inputs graded`);
  printIssues('Validation errors', result.errors, console.error);
  printIssues('Warnings', result.warnings);
  console.log(result.ok ? 'Bank check passed' : 'Bank check failed');
  if (!result.ok) process.exitCode = EXIT_FAILED;
} catch (error) {
  console.error(`Bank check failed: ${error.message}`);
  process.exitCode = EXIT_FAILED;
}
