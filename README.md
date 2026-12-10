# PTillion 🐈‍⬛

An independent, open-source Park Tudor daily rare-answer trivia game. Run locally at **http://localhost:3051**.

Seven prompts, 25 seconds each. Rarer answers score more points and move the panther right across a pixel-art campus route. The six scenes are a football field with a cheering crowd, a modern gym with active lifters and study tables, a busy hallway, a classroom with teaching and writing, the hallway again, and a wood lounge with conversations. Every 70 points reaches the next scene, so a first-round Panther Pull moves you into the gym. The supplied panther sits between answers and alternates two running poses while traveling. The game also includes answer correction and rejection, six rarity tiers, synthesized audio, results, answer review, sharing, practice, settings, dive buddies, and a browser logbook.

The field has a central stand with a parking lot behind it, trees on the left, a path on the right, and a red sideline team led by Mr. Summerville. Glowing labels identify the named teachers and coaches in each indoor scene.

**Source:** [Original upstream project](https://github.com/VulcanEon/openkrillion.com-service). Application code and original procedural assets are MIT licensed; the supplied Park Tudor logo is separate. This project is independent of, and not affiliated with, [the original game](https://krillion.io). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party assets and reference data.

## Run locally

Use Node.js 24 or newer and npm. No cloud account, API key, AI model, or production database is needed for the sample game.

```sh
git clone https://github.com/domdabomb42/ptillion.git
cd ptillion
npm ci
npm run build
npm run db:local
npm run dev
```

Open `http://localhost:3051`. Wrangler runs a local Worker, SQLite-backed D1, and local R2 emulation. Their data stays in the ignored `.wrangler/` folder. The zero database identifier in `wrangler.jsonc` is deliberately a placeholder; local development works with it.

The daily dive uses the separate `src/ParkTudorQuestions.mjs` bank: 320 questions and 6,771 ranked answers in seven categories. It grew from the workbook's 79 playable questions, which are kept unchanged as the base under `src/bank/base/`; the rest comes from researched question packs and from overlays that correct, rename and re-tier answers. The file is generated, so it is never edited by hand (see [Question bank](#question-bank)). The game deterministically selects one question from each of seven categories per New York day. Practice retains the original sample/reference bank. The workbook's research-only sheets are not served to players. No player answers are sent to the reference service; its optional synchronization can be disabled with `REFERENCE_SYNC=false`.

## Question bank

`src/ParkTudorQuestions.mjs` is built from three inputs under `src/bank/`: the frozen 79-question base, the overlays that patch existing questions, and the packs that add new ones. To change the bank, edit or add an overlay or a pack, then:

```sh
npm run bank:build               # writes the candidate bank and a report under src/bank/generated/
npm run bank:check               # validates the candidate
npm run bank:build -- --promote  # copies the candidate over src/ParkTudorQuestions.mjs
npm run bank:check -- --live     # validates the bank the game serves
```

Both commands exit non-zero when a rule is broken, and a promote does nothing unless the build is clean. The build never reads the live bank, so running it again after a promote reproduces the same bytes. `src/bank/exclude.json` is required: it keeps the pack with current students' names (`src/bank/packs/pt-rosters.json`, which is not in git) and a few disabled questions out of the served bank. Formats, rules, the exclusion list and the audit tools are documented in [src/bank/README.md](src/bank/README.md).

## Grading

The server grades every typed answer with `grade(input, question)` in `src/grading/`, and each answer gets one of four outcomes. `accept` scores the answer; `correct` means the input is close to exactly one answer, so the player is asked "did you mean …?" before it scores; `more` means the input fits several answers, and the player is told to add detail without any answer being named; `reject` means nothing plausible matched. The engine runs only on the server, and `npm run bank:check` verifies that every answer and alias in the bank is accepted for its own answer.

## Architecture

```text
Browser: pixel-art campus canvas + HTML game + Web Audio
                 |
                 v
Cloudflare Worker: server timing, matching, scoring, ownership
       |                       |
       v                       v
 D1 / local SQLite        private R2
 puzzles, runs, answers    snapshots + public asset namespace
```

The server owns the score and round deadline. The essential `ok_player` cookie is HttpOnly, SameSite=Lax, and Secure over HTTPS. Answers are hidden until the dive is completed. Daily results and practice are separate; population comparisons use this service's completed daily dives, not the original game's player statistics. A small timed-submission network grace period does not allow late manual requests to revive a round.

`src/config.mjs` holds public product facts. The Worker renders `/llms.txt`, `/pricing.md`, `/models.md`, and `/llms-full.txt` from those same facts; `npm run build` also generates matching checked-in documentation snapshots. There are no AI models, paid plans, credits, subscriptions, account login, or multiplayer in this release.

The homepage includes a native, accessible expandable guide with over 1,500 English words. Its content is delivered in the initial HTML to every visitor. English and Chinese help/AI prompts are available through `?lang=en` and `?lang=zh`; game questions and the long reference guide currently remain English. Five local brand icons open public product questions in ChatGPT, Claude, Perplexity, Google AI Mode, and Grok. Opening a provider link does not guarantee its answer or a citation.

## Deploy your own copy

### Vercel

This repository can run on Vercel with a persistent [Turso/libSQL](https://docs.turso.tech/) database. The `public/` files are served statically; `api/entry.js` runs the game API and server-rendered pages. Vercel cannot use the local Cloudflare D1 database, so create a Turso database before deploying.

1. Create a Turso database and an auth token. Keep the token private.
2. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in your local environment, then run `npm run db:vercel` once to apply the four migrations. The command is safe to rerun.
3. Import `domdabomb42/ptillion` into Vercel. The checked-in `vercel.json` runs `npm run build` and routes dynamic pages and `/api/*` to the Node function.
4. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel project environment variables. Set `SITE_URL` to the final public origin (for example, `https://ptillion.example`) for canonical links and the sitemap. Without `SITE_URL`, preview deployments use their Vercel URL.
5. Deploy. `/api/health` should report `ok: true` and `database: true`. The R2 storage flag is false on Vercel; the game and bundled assets do not require R2.

`REFERENCE_SYNC` defaults to `false`. It affects the normal practice bank only; the Park Tudor daily bank is bundled with the app. The Cloudflare instructions below remain available for a separate Worker deployment.

### Cloudflare

1. Run `npx wrangler login` in your own Cloudflare account.
2. Create resources: `npx wrangler d1 create YOUR_DATABASE` and `npx wrangler r2 bucket create YOUR_BUCKET`.
3. Copy `wrangler.jsonc` to the ignored `wrangler.production.jsonc`. Set a unique Worker name, your database ID/name, bucket name, account ID, and `SITE_URL`. Set `LOCAL_DEVELOPMENT=false`.
4. Add your custom domain, or a zone route such as `example.com/*` when that host already has proxied DNS records. Keep a `www` redirect if used. Set `workers_dev` as desired.
5. Update `src/config.mjs`, canonical URLs in `src/worker.mjs`, and public brand/guide copy for your own domain. The supplied code describes the deployed PTillion site.
6. Optional runtime variables: `GA4_ID`, `CLARITY_ID`, `BING_VERIFY`, `GSC_VERIFY`. The supplied production Plausible public script URL is in `src/config.mjs`; replace it with your own site's script. Analytics only load on the configured production hostname, are disabled for automated browser runs, and never receive raw answers through custom events.
7. Apply migrations and publish:

```sh
npm run db:remote
npm run deploy
```

To enable reference synchronization, set `REFERENCE_SYNC=true`; the first request for a new day can synchronize and cache its validated snapshot. Optional cron entries `5 4 * * *` and `5 5 * * *` cover New York midnight in both DST seasons. The date validator prevents mixing prompts and answer lists from different days.

For an optional authenticated manual refresh, set `ADMIN_TOKEN` using `npx wrangler secret put ADMIN_TOKEN --config wrangler.production.jsonc`, then POST `/api/admin/sync` with its Bearer token. This endpoint is unavailable when the secret is unset. Never commit tokens, `.dev.vars`, production binding configuration, SQLite files, or bucket dumps.

The R2 bucket remains private. Only objects under `assets/` can be served through `/media/assets/...`; puzzle snapshots are not exposed by that route. The build supplies static OG/favicon assets. If using R2 for a share image, upload `public/assets/og.png` to your bucket's `assets/og.png` key with `Content-Type: image/png`.

## Validation

```sh
npm test
npm run build
npm run bank:build
npm run bank:check
npm run bank:check -- --live
npm run check
node scripts/browser-audit.mjs http://localhost:3051 output/playwright/audit
npm run test:audio
npm run test:mobile
npm run test:art
```

The art audit samples five depth zones and all six outcome effects on desktop and mobile. Companion SVGs are generated from original pixel geometry in `scripts/pixel-art.mjs`; scenery is drawn and cached by `public/seascape.mjs`, without downloading any reference artwork at build or runtime. The mobile flow audit runs all seven rounds at 390×844 and checks a long question at 390×480 before restoring the viewport. The audio audit renders synthesized cues through OfflineAudioContext, checks envelopes, clipping, mute and countdown timing, and writes WAV samples under ignored `output/audio/`. The visual fidelity pass and remaining differences are recorded in [docs/fidelity-audit.md](docs/fidelity-audit.md).

`npm run bank:build` must leave `src/bank/generated/ParkTudorQuestions.next.mjs` identical to `src/ParkTudorQuestions.mjs`; a difference means an overlay or a pack changed and the bank was not promoted. Before a promote, also run `node src/bank/tools/sanity-sweep.mjs --strict`, which fails when a student's name is served or when no roster file is present to check against.

The unit/integration suite runs against an in-memory SQLite D1 adapter, including seven-round server scoring, duplicate protection, ownership, CSRF checks, deadline expiry, pause/resume, reference validation, DST rollover, and the documentation/SEO contract. Browser validation uses installed Google Chrome (`channel: chrome`) and covers desktop/mobile, correction/rejection, seven rounds, results/review/share, reload, Chinese AI prompts, and a short mobile viewport. Install Chrome or change the browser channel for your environment. Production browser audits use practice mode to avoid contaminating daily population statistics.

Run artifacts are generated under ignored `output/`. `render_game_to_text()` exposes readable UI state; `advanceTime(ms)` is available only in local development for animation checks. Production timers use server deadlines.

## Project scope and fidelity

This is a working reconstruction of the classic seven-question experience, not the original source code. The ocean, boat, pixel buddies, UI, and sounds are independently implemented. Animation curves, sounds, art details, aliases, and changing reference data may differ. Archive/themed packs, original player distributions, and paid features are outside this release. A title or screenshot similarity is not a claim of pixel-perfect equivalence.

Contributions and bug reports are welcome through this repository. Please avoid including credentials or private player data in issues.
