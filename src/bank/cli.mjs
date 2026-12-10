// Argument parsing and console output shared by the two bank scripts.

const EXIT_USAGE = 2;
const MAX_LISTED = 40;

/** parseArgs(argv, { flags, values }) -> options, or exits with a usage error. */
export function parseArgs(argv, { flags = [], values = [] }) {
  const options = {};
  for (let index = 0; index < argv.length; index++) {
    const name = argv[index].replace(/^--/, '');
    if (argv[index].startsWith('--') && flags.includes(name)) options[name] = true;
    else if (argv[index].startsWith('--') && values.includes(name) && argv[index + 1] !== undefined) options[name] = argv[++index];
    else {
      const known = [...flags, ...values.map(value => `${value} <value>`)].map(flag => `--${flag}`).join(' ');
      console.error(`Unknown or incomplete argument: ${argv[index]}\nAccepted: ${known}`);
      process.exit(EXIT_USAGE);
    }
  }
  return options;
}

const line = found => `  [${found.code}] ${found.questionId ?? 'bank'}: ${found.message}`;

export function printIssues(label, issues, print = console.log) {
  if (!issues.length) return;
  print(`${label}: ${issues.length}`);
  issues.slice(0, MAX_LISTED).forEach(found => print(line(found)));
  if (issues.length > MAX_LISTED) print(`  ... and ${issues.length - MAX_LISTED} more (see report.json)`);
}

export function printCounts(title, counts) {
  console.log(title);
  for (const [name, count] of Object.entries(counts)) console.log(`  ${name}: ${count.questions} questions, ${count.answers} answers`);
}
