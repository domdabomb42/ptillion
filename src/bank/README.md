# Question bank tooling

The game serves `src/ParkTudorQuestions.mjs`, the live bank. Nothing in this directory changes that file on its own. A build reads the frozen base, the overlays and the packs, and writes a candidate bank to `generated/`. A person then decides whether to promote it, and a promote copies the generated file over the live one.

```
npm run bank:build               # writes generated/ParkTudorQuestions.next.mjs and generated/report.json
npm run bank:check               # validates the generated bank again
npm run bank:build -- --promote  # copies the generated bank over src/ParkTudorQuestions.mjs
npm run bank:check -- --live     # validates the live bank, the file the game serves
```

Both scripts exit non-zero when a rule is broken. `--promote` does nothing unless the build is clean. `--no-grading` skips the grading-engine check and `--root <dir>` points the scripts at another checkout, which is how the tests run them.

## The base is frozen

`base/ParkTudorQuestions.base.mjs` is the original 79-question bank, byte for byte the file that was served before the first promote. Every build starts from it and never reads the live bank, so a build gives the same bytes before and after a promote and `npm run bank:build` can be run at any time. A build without the base file stops with an error.

Do not edit the base and do not edit the live bank by hand. New work goes into an overlay (to change a question that exists) or a pack (to add questions); then build, check, promote and check the live bank. Overlay files stay in `overlays/` for good: they are the record of every change, and the next build needs all of them.

## Overlays

Files in `overlays/*.json` patch questions that already exist, including pack questions, by id. They apply in file-name order, so `90-tiers.json` wins over `10-cleanups.json`. Top-level keys that start with `_` are comments, and so are `_` keys inside a patch.

```json
{
  "pt-6": {
    "type": "school",
    "text": "Name a school Park Tudor plays in boys basketball.",
    "rename": { "BJPHS": "Brebeuf Jesuit", "Old (Grade 11)": { "to": "Old", "alias": false } },
    "remove": ["An answer that is wrong"],
    "add": [{ "answer": "Covenant Christian", "tier": "rare", "aliases": ["Covenant"] }],
    "aliases": { "Brebeuf Jesuit": ["Brebeuf"] },
    "removeAliases": { "Brebeuf Jesuit": ["An alias that misfires"] },
    "tiers": { "Brebeuf Jesuit": "plankton" }
  }
}
```

Inside one patch the steps run in the order shown. A rename keeps the old name as an alias unless it says `"alias": false`. Renaming onto an answer the question already has merges the two, keeps the more common tier and lists the merge in the report. An answer can be addressed by the name it has in the base, or in its pack, even after an earlier overlay renamed it. A patch that names a missing question or answer is a build problem and fails the build; removing an answer that is already gone is only a warning.

`95-rarity.json` is written by `research/rarity/scripts/set-tiers.mjs` and is never edited by hand. It lists every answer of every question. Only two overlays set tiers, this one and `97-hand-tiers.json`; `90-tiers.json` and the overlays before it no longer hold any tier. `94-athletics-2.json` adds answers to existing Athletics questions; an `add` needs a tier, so each carries a placeholder that `95-rarity.json` replaces. `94-final-review.json` holds the final review's prompt rewrites (each keeps every listed answer valid), one category move, two renames, three removals and 114 added answers, each with a source in `research/`; `research/final-pass/_overlay.mjs` writes it, and the three raters' scores for its added answers are in `research/rarity/batches/batch-31.json`, with their provenance in `research/final-pass/batch-31-provenance.json`. `94-owner.json` holds the owner's follow-up decisions (Kyle Cox removed; short year aliases). All three sort before 95 because `set-tiers.mjs` tiers the bank as every overlay except 95 to 97 builds it, and an answer added after 95 would have no tier there. The method and the results are in `research/rarity/report.md`. After a build, `node research/rarity/scripts/self-check.mjs` checks the generated bank against that report.

`96-renames.json` holds display-name corrections only (five faculty names without the middle initial) and applies after the tiers. It is edited by hand and never sets a tier.

`97-hand-tiers.json` holds the tiers changed by hand after the rarity pass, each with a one-line reason in the patch's `_reasons` map. Patches under its `_parked` key belong to questions that are no longer served and are not read. It is the last overlay that sets a tier and sets tiers only. A change there has to keep the question valid (exactly one krillion, at least one plankton, and two common answers whenever the second-best answer scores at least 2.7), and `self-check.mjs` expects the hand tier for the answers it lists. The list is printed in `research/rarity/report.md` under "Hand corrections".

`98-alias-gaps.json` adds aliases and nothing else: ways of typing an answer that a play-through or `tools/alias-gaps.mjs` found missing, such as "N Keystone" for Keystone Avenue or a school typed with the "Academy" its own name carries. It is edited by hand. `tests/bank-alias-gaps.test.mjs` fails if a patch in it holds any key other than `aliases`, or if one of its aliases is not served or does not score.

A tier set on an answer reaches every copy of that answer. After a rename onto an existing answer the question briefly holds two answers with one name; a later `tiers` entry sets both, so the merged answer is served with the tier the overlay asked for.

`00-types.json` gives each of the 79 base questions its answer type. `10-cleanups.json` holds the mechanical fixes from `research/bank-audit.json`. Both were generated once and are now ordinary hand-edited files.

## Packs

Files in `packs/*.json` add new questions. Each one is written by a research agent and the build never writes to it.

```json
{
  "pack": "indy-places",
  "retrievedOn": "2026-12-10",
  "sources": [{ "id": "s1", "url": "https://...", "title": "..." }],
  "questions": [{
    "key": "broad-ripple-parks",
    "category": "Campus & Student Life",
    "text": "Name a ... .",
    "type": "place",
    "answers": [{ "answer": "Canonical name", "tier": "plankton", "aliases": ["short form"], "sourceIds": ["s1"] }],
    "notes": "scope and cut-off"
  }]
}
```

Deleting a question from a pack is done by hand in the pack file and recorded in `dropped-questions.json` (see below). A pack question gets the id `pt-<pack>-<key>` and is placed after the original questions, sorted by id. Sources, notes and `sourceIds` stay in the pack and never reach the served file. The builder leaves out, and lists in the report with the reason: a pack that is not valid JSON, an answer with no `sourceId` that resolves to a listed source, an answer with an invalid tier, HTML, or a broken starts-with or ends-with rule, a duplicate answer (merged into the first), and any question that still breaks a rule afterwards or repeats an existing prompt.

## Leaving a pack or a question out

`exclude.json` lists what the build skips: whole pack files under `packs`, single questions under `questions`.

```json
{
  "packs": ["pt-rosters.json"],
  "questions": [{ "id": "pt-pt2-alumni-alumni-books", "reason": "No answer is commonly known ..." }]
}
```

**Packs.** The roster pack holds current students' names. It is left out on purpose and stays out until the owner turns it on. To serve the roster questions, take it off the `packs` list, have the answers rated and tiered, and build again. An excluded pack file is not read. `pt-rosters.json` is also in `.gitignore`, so a fresh clone does not have it; a pack that is listed in `exclude.json` may be absent from disk and the build runs the same. It is printed by the build and listed in `report.json` under `inputs.excludedPacks` and under `dropped` with the reason. A name can be written with or without `.json`. An overlay that patches a question from an excluded pack fails the build as a missing question, so remove that patch too.

`pt-rosters.json` is the only pack allowed to hold student names. Its twelve questions carry the placeholder tier `rare` on every answer, so even without the exclusion the builder would leave them out for having no plankton or schooler answer. The entry in `exclude.json` is what keeps them out for good.

**Questions.** A question listed under `questions` is disabled: overlays still apply to it, and it is not served. Each entry needs an `id` and a `reason`. The build prints every disabled question with its reason and lists them in `report.json` under `disabledQuestions`, `inputs.excludedQuestions` and `dropped`. A disabled question stays in its pack file or in the base, is taken out before the duplicate-prompt screen, and so never causes another question to be dropped. An id that matches no question is a build problem and fails the build, because a typo there would serve a question that was meant to stay out. The category minimum is checked on the questions that are left.

The `questions` list is written by `research/rarity/scripts/set-tiers.mjs` and is rewritten at every run, so an entry added by hand does not last. It has two sources. The script itself disables a question when nobody has a common answer for it or when it is a small closed set of well-known answers; the reasons are in `research/rarity/report.md`. And it copies every recorded decision from `data/disabled-questions.json` and `data/review-retired.json` (see "Data files" below). To take a question out by hand for good, delete it from its pack and record it in `dropped-questions.json`.

## Data files

`data/` holds two generated files that the tier script reads. The build itself does not read them.

`data/faculty-roles.json` lists the 199 people of the school's faculty directory with the division their title states, the subjects it names and the group the tier script uses to make Upper School teachers common answers and Lower School, Middle School and back-office people rare ones. `node src/bank/tools/faculty-roles.mjs` writes it from `research/site/faculty-directory.txt`; `--check` exits 1 when the file is out of date. A title that names no division gives `unknown`; nothing is guessed.

`data/disabled-questions.json` lists the questions taken out by a decision: the ones the three judges found not to be about Park Tudor, and the faculty lists made up of Lower School or Middle School people only. `node research/pt-specific/decide.mjs` writes it from the votes in `research/pt-specific/` and explains every entry in `research/pt-specific/decisions.md`. A question without votes, such as one from a new pack, is not touched by it.

`data/review-retired.json` lists 82 retired questions (64 from the final review and owner follow-up, plus 18 retired in the mobile and rotation update), each with the rule `final-review` and a one-line reason: Lower and Middle School lists, season records and dated lists that go stale, and questions whose answers Upper Schoolers would not know. It is kept by hand (`research/final-pass/_retire.mjs` wrote it) and never overlaps `disabled-questions.json`; `set-tiers.mjs` stops with an error if an id is in both. The retired questions stay in their packs and are listed in `research/rarity/report.md` under "Retired by the final review".

After changing either file's inputs run, in this order: `node src/bank/tools/faculty-roles.mjs`, `node research/pt-specific/decide.mjs`, `node research/rarity/scripts/set-tiers.mjs`, `npm run bank:build`, `npm run bank:check`, `node research/rarity/scripts/self-check.mjs`.

`exclude.json` is required. If it is missing, cannot be read or is not valid, the build stops with an error, writes nothing and promotes nothing, because this file is what keeps the student names out. To exclude nothing on purpose, write `{ "packs": [], "questions": [] }`.

## Duplicates, the sanity sweep and alias gaps

```
node src/bank/tools/find-duplicates.mjs        # pairs with the same prompt or heavily overlapping answers
node src/bank/tools/sanity-sweep.mjs --strict  # display problems and student names in the generated bank
node src/bank/tools/alias-gaps.mjs             # typed forms of an answer that do not score; exits 1 on a finding
node src/bank/tools/faculty-subject-check.mjs  # faculty subject lists against the faculty directory; exits 1 on a difference
```

The first three read `generated/ParkTudorQuestions.next.mjs`, so run the build first. `faculty-subject-check.mjs` builds every question from the inputs, the disabled ones included, and compares each subject list (English, history, math, music, science, world language, the arts, Upper School teachers and so on) with `data/faculty-roles.json`: everyone whose title fits the rule must be an answer, and every answer must fit the rule. `find-duplicates.mjs` reports a pair when the prompts are equal after normalization, when the answer sets have a Jaccard index above 0.6, or when 80% of the smaller answer set sits inside the other and the category is the same. Many reported pairs are a broad question and a narrower one on purpose; a person decides. Every pack question deleted as a duplicate is recorded in `dropped-questions.json` with the kept question, the reason, the aliases merged into the kept question and any answer that was not carried over. The same file lists the high-overlap pairs that were kept and why.

`sanity-sweep.mjs` looks for answers shorter than two characters, answers with parentheses, wrapping quotation marks or trailing punctuation, aliases equal to their own answer, questions with more than 400 answers (the donor question is exempt), prompts that do not end in a period, and any student name that appears outside the `pt-rosters` pack. It exits 1 on a finding.

The student names are read from `research/rosters.json` or, when that file is not there, from `packs/pt-rosters.json`. Both are kept out of git. When neither exists the sweep cannot look for student names at all: it prints a warning on stderr that names were not checked, and with `--strict` it exits 2. Use `--strict` before a promote, so that "0 findings" always means the names were looked for. The last line of the output says how many names were checked and from which file.

Findings that were reviewed and are correct are listed with their reason in the `ACCEPTED` map at the top of the script. `overlays/80-sanity.json` holds the renames that came out of the first sweep.

`alias-gaps.mjs` asks the grading engine about three kinds of typed form: the old name of an answer an overlay renamed, a name with "&" or "/" typed without the symbol, and a school answer followed by "Academy", "High School" or "School" when the bank or `research/school-aliases.json` knows the school under that longer name. Forms the engine only offers back as "did you mean" are counted and left alone, except for a school's own full name, which should score outright. Gaps go into `overlays/98-alias-gaps.json`. Forms that were reviewed and should stay unaccepted are in the `IGNORED` map at the top of the script, and gaps that only an engine change can close are in `ENGINE_OPEN`.

## What is checked

The category is one of the seven and each category keeps at least five questions, with History & Legacy requiring seven. Ids are unique. Each question has a known type, text that ends with a period, at least six answers, valid tiers, at most one krillion and at least one plankton or schooler, and no two answers that are equal after normalization. Starts-with and ends-with prompts are checked letter by letter against the first name, the last name or the whole answer. An alias must be 2 to 80 characters, must not equal another answer of the same question and must not belong to two answers. Nothing may contain HTML.

The builder removes unusable aliases itself (repeats, an alias equal to its own answer, collisions, wrong length) and reports each one, so these rules only fail on a bank that was edited by hand.

When `src/grading/index.mjs` loads and passes a three-input probe, every canonical answer and every alias must grade to `accept` or `correct` for its own answer, and a failure is an error. If the engine is missing, fails the probe or throws, the same findings are warnings.

## Output

`generated/ParkTudorQuestions.next.mjs` exports `PARK_TUDOR_QUESTIONS` with one question per line: `{ id, category, text, type, answers: [{ answer, tier, aliases? }] }`. The same inputs always produce the same bytes. `generated/report.json` has totals, counts per category and type, the ids of added questions, the disabled questions, every dropped pack, question, answer and alias with its reason, overlay problems and the validation result.

A promote copies `generated/ParkTudorQuestions.next.mjs` over `src/ParkTudorQuestions.mjs` and touches nothing else. The base and the overlays stay as they are, so building again right after a promote reproduces the live bank byte for byte. `tests/game.test.mjs` and `tests/bank-alias-gaps.test.mjs` pin the live bank at 163 questions and 3837 answers and have to be updated in the same change as a promote that moves either number. `tests/bank-alias-gaps.test.mjs` and `tests/bank-division.test.mjs` also pin the 103 questions of `data/disabled-questions.json`, and `tests/bank-alias-gaps.test.mjs` pins the 185 retired questions in all (those 103 plus the 82 of `data/review-retired.json`). The grading tests that name one of those questions, or scan the whole bank, read them through `tests/bank-retired-questions.mjs`, which builds them from the same inputs.

## Layout

`merge.mjs` is the pure build (`buildBank`), with `overlay.mjs`, `packs.mjs` and `sanitize.mjs` as its steps. `validate.mjs` holds the rules. `io.mjs` reads and writes files, reads `exclude.json` and loads the grading engine. `base/` holds the frozen base bank. `tools/` holds the read-only audit scripts and `faculty-roles.mjs`, which writes `data/faculty-roles.json`. `exclude.json` and `dropped-questions.json` are the two data files next to the code; only `exclude.json` is read by the build. `data/` holds the two files described under "Data files". `scripts/build-bank.mjs` and `scripts/check-bank.mjs` are thin command-line wrappers. `tests/bank-build.test.mjs` tests the tooling with in-memory fixtures and temporary directories only; `tests/bank-alias-gaps.test.mjs` checks the alias overlay against the live bank; `tests/bank-division.test.mjs` checks the faculty roles, the division step of the tier method and the decision list.
