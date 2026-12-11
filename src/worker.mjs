import { SITE } from './config.mjs';
import { documents } from './docs.mjs';
import { homePage, infoPage } from './html.mjs';
import { DEMO } from './demo.mjs';
import { parkTudorPuzzle, parkTudorPracticePuzzle, PRACTICE_SET } from './park-tudor.mjs';
import { TIERS, normalize, etDate, resetAt, ROUND_MS, PREVIEW_MS } from '../public/rules.mjs';
import { grade } from './grading/index.mjs';
import { inferType } from './grading/types.mjs';

const cache = new Map();
const json = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
const fail = (message, status = 400) => json({ error: message }, status);
const playerId = request => request.headers.get('Cookie')?.match(/(?:^|;\s*)ok_player=([a-f0-9-]{36})/)?.[1];
function headers(response, additional = {}) {
  const h = new Headers(response.headers);
  for (const [k, v] of Object.entries({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'X-Frame-Options': 'SAMEORIGIN', ...additional })) h.set(k, v);
  return new Response(response.body, { status: response.status, headers: h });
}
export function validateReference(today, reveal, date) {
  if (today?.date !== date || reveal?.date !== date || today.prompts?.length !== 7 || reveal.prompts?.length !== 7) throw new Error('Reference puzzle date or round count mismatch');
  return { date, dayNumber: today.dayNumber, source: 'Reference snapshot from the source game', prompts: today.prompts.map(p => {
    const source = reveal.prompts.find(r => r.id === p.id && r.text === p.text);
    if (!source?.answers?.length) throw new Error('Missing reference answer set');
    return { id: p.id, text: p.text, answers: source.answers.filter(a => typeof a.answer === 'string' && TIERS[a.tier]).map(a => ({ answer: a.answer, tier: a.tier, ...(a.quip ? { quip: a.quip } : {}), ...(Array.isArray(a.aliases) ? { aliases: a.aliases.filter(x => typeof x === 'string') } : {}) })) };
  }) };
}
export async function syncPuzzle(env, date = etDate()) {
  const [t, r] = await Promise.all([
    fetch('https://krillion.io/api/today', { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'PTillion/1.0 (+https://github.com/domdabomb42/ptillion)' } }),
    fetch(`https://krillion.io/api/reveal?date=${date}`, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'PTillion/1.0 (+https://github.com/domdabomb42/ptillion)' } }),
  ]);
  if (!t.ok || !r.ok) throw new Error('Reference service unavailable');
  const puzzle = validateReference(await t.json(), await r.json(), date);
  await env.DB.prepare('INSERT INTO puzzles(date,day_number,source,content) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET day_number=excluded.day_number, source=excluded.source, content=excluded.content, updated_at=CURRENT_TIMESTAMP').bind(date, puzzle.dayNumber, puzzle.source, JSON.stringify(puzzle)).run();
  if (env.BUCKET) await env.BUCKET.put(`puzzles/${date}.json`, JSON.stringify(puzzle), { httpMetadata: { contentType: 'application/json' } });
  cache.set(date, puzzle);
  return puzzle;
}
async function puzzleFor(env, date) {
  if (cache.has(date)) return cache.get(date);
  const row = await env.DB.prepare('SELECT content FROM puzzles WHERE date=?').bind(date).first();
  if (row) { const p = JSON.parse(row.content); cache.set(date, p); return p; }
  if (env.REFERENCE_SYNC === 'true' && date === etDate()) {
    try { return await syncPuzzle(env, date); } catch (e) { console.warn('Puzzle synchronization failed:', e.message); }
  }
  return { ...DEMO, date, dayNumber: Math.floor((Date.parse(date) - Date.parse('2026-07-16')) / 86400000) + 1, sample: true };
}
/** Keeps the fallback puzzle a practice run was started on. Idempotent, so it rides in the start batch. */
const sampleInsert = (env, puzzle) => env.DB.prepare('INSERT OR IGNORE INTO puzzles(date,day_number,source,content) VALUES(?,?,?,?)').bind(puzzle.date, puzzle.dayNumber, puzzle.source, JSON.stringify(puzzle));
function promptDTO(puzzle) {
  return { date: puzzle.date, dayNumber: puzzle.dayNumber, sample: !!puzzle.sample, source: puzzle.source, questionSet: puzzle.source === 'ParkTudorQuestions' ? 'park_tudor' : puzzle.source === 'ParkTudorPractice' ? PRACTICE_SET : 'normal', resetsAt: resetAt(puzzle.date), prompts: puzzle.prompts.map(({ id, text }) => ({ id, text })) };
}
const ANSWER_COLUMNS = 'a.round,a.raw_answer AS rawAnswer,a.answer,a.tier,a.score';
function stateFrom(run, results, puzzle) {
  return { ...promptDTO(puzzle), questionSet: run.question_set, runId: run.id, mode: run.mode, round: run.next_round, roundStart: run.round_start, pausedAt: run.paused_at || null, serverNow: Date.now(), completed: !!run.completed, results, score: results.reduce((s, r) => s + r.score, 0) };
}
async function state(env, run, loadedPuzzle) {
  const results = (await env.DB.prepare(`SELECT ${ANSWER_COLUMNS} FROM answers a WHERE a.run_id=? ORDER BY a.round`).bind(run.id).all()).results;
  return stateFrom(run, results, loadedPuzzle ?? await puzzleForRun(env, run));
}
// A 'normal' run plays the reference puzzle: practice runs from before the Park Tudor practice set, and PRACTICE_QUESTIONS=reference.
const puzzleForRun = (env, run) => run.question_set === 'park_tudor' ? parkTudorPuzzle(run.date)
  : run.question_set === PRACTICE_SET ? parkTudorPracticePuzzle(run.date, run.id) : puzzleFor(env, run.date);
const RUN_ID = /^[a-f0-9-]{36}$/;
const validRunId = id => typeof id === 'string' && RUN_ID.test(id);
async function ownRun(env, id, player) {
  // Every run belongs to a player, so a caller with no player id owns none and needs no lookup.
  if (!player || !validRunId(id)) return null;
  return env.DB.prepare('SELECT * FROM runs WHERE id=? AND player=?').bind(id, player || '').first();
}

// ---- Rate limits ----
// Two kinds of bucket per minute, both in rate_limits.
//
// The player bucket is keyed on the player cookie plus the address, and exists
// only once the request carries a player id. A first visit has no cookie, and
// a whole school makes its first visit from one address in the same minute:
// those requests are counted against the address alone, never against one
// bucket shared by everyone who has no id yet.
//
// The cookie is the caller's to change, so the two endpoints that create or
// grade work also count against the address alone. A request the player
// bucket refuses is not charged to the address, so one client that keeps its
// cookie cannot spend the school's allowance.
const MINUTE_MS = 60000;
const PLAYER_LIMIT = 100;
/**
 * Requests per minute from one address. A whole school can sit behind one
 * address: about 1,000 students, each sending one start and at most six or so
 * answers a minute, with headroom for everyone opening the game at once.
 */
const ADDRESS_LIMITS = Object.freeze({ '/api/start': 1200, '/api/answer': 6000 });
/** Requests per minute from one address, with no player cookie, to every other endpoint put together. */
const OTHER_ADDRESS_LIMIT = 1200;
/** Endpoints that act on a run or a player's record. Without a player id there is nothing for them to act on. */
const PLAYER_ENDPOINTS = Object.freeze({
  '/api/answer': () => fail('Dive not found.', 404),
  '/api/pause': () => fail('Dive not found.', 404),
  '/api/next': () => fail('Dive not found.', 404),
  '/api/feedback': () => fail('Play a dive first.', 403),
});
const SWEEP_AFTER_MINUTES = 5;
const TOO_MANY_REQUESTS = 'Too many requests. Take a breath and try again.';
const MAX_BODY_LENGTH = 8000;
const BATCHED_ENDPOINTS = new Set(['/api/start', '/api/pause', '/api/next']);
/** The last minute in which this isolate swept expired limiter rows. */
let sweptWindow = -1;

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/** The unit an address is limited by: an IPv4 address, or an IPv6 /64, since one device can use any address in its /64. */
function network(ip) {
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map(group => group.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/**
 * The buckets a request is counted in, the player's own first.
 * With a player id: the player bucket, plus the address bucket on the endpoints that have one.
 * With none: the address bucket alone, at the endpoint's own limit or the shared one for the rest.
 * Requests whose address is unknown (local development) are treated as one address.
 */
async function bucketsFor(request, player, path, window) {
  const ip = request.headers.get('CF-Connecting-IP');
  const limited = Object.hasOwn(ADDRESS_LIMITS, path);
  const address = async () => ({
    key: await sha256(`address|${limited ? path : 'other'}|${ip ? network(ip) : 'unknown'}|${window}`),
    max: limited ? ADDRESS_LIMITS[path] : OTHER_ADDRESS_LIMIT,
  });
  if (!player) return [await address()];
  const own = { key: await sha256(`${player}|${ip || 'local'}|${window}`), max: PLAYER_LIMIT };
  return ip && limited ? [own, await address()] : [own];
}

/**
 * One statement that counts the request. The first bucket is always counted.
 * A later bucket is counted only while the first is within its limit, so a
 * request the player limit refuses never reaches the address count. The rows
 * are chosen before any is written, so the first bucket is compared as it
 * stood before this request: at its limit already means this request is over.
 */
function countStatement(env, buckets, window) {
  const [first, ...rest] = buckets;
  const rows = buckets.map((_, i) => `SELECT ? AS key,? AS window,${i} AS position`).join(' UNION ALL ');
  const firstWithinLimit = 'NOT EXISTS(SELECT 1 FROM rate_limits WHERE key=? AND window=? AND count>=?)';
  const sql = `INSERT INTO rate_limits(key,window,count) SELECT b.key,b.window,1 FROM (${rows}) b WHERE ${rest.length ? `b.position=0 OR ${firstWithinLimit}` : 'true'} ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING key,count`;
  return env.DB.prepare(sql).bind(...buckets.flatMap(b => [b.key, window]), ...(rest.length ? [first.key, window, first.max] : []));
}

/**
 * The statements that count this request, a SQL guard that is true while the
 * request is within its limits, and a check of the counts once they are back.
 */
async function rateLimiter(env, request, player, path) {
  const window = Math.floor(Date.now() / MINUTE_MS);
  const buckets = await bucketsFor(request, player, path, window);
  const statements = [countStatement(env, buckets, window)];
  if (sweptWindow !== window) {
    sweptWindow = window;
    statements.push(env.DB.prepare('DELETE FROM rate_limits WHERE window<?').bind(window - SWEEP_AFTER_MINUTES));
  }
  return {
    statements,
    guard: { sql: `NOT EXISTS(SELECT 1 FROM rate_limits WHERE window=? AND (${buckets.map(() => '(key=? AND count>?)').join(' OR ')}))`, args: [window, ...buckets.flatMap(b => [b.key, b.max])] },
    // A bucket with no count back was skipped because the player bucket is over its limit.
    allows: counts => buckets.every(b => counts.find(row => row.key === b.key)?.count <= b.max),
  };
}
/** Stands in for a limiter whose request has already been counted and allowed. */
const ALREADY_COUNTED = Object.freeze({ statements: [], guard: { sql: '1=1', args: [] }, allows: () => true });

/** Counts the request in its own round trip. For endpoints that do not batch. */
async function withinLimit(limiter) {
  const [count, sweep] = limiter.statements;
  const { results } = await count.all();
  if (sweep) await sweep.run();
  return limiter.allows(results);
}

async function readBody(request) {
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_LENGTH) return { error: fail('Request is too large.', 413) };
    const data = JSON.parse(raw);
    return data && typeof data === 'object' && !Array.isArray(data) ? { data } : { error: fail('Invalid request.') };
  } catch { return { error: fail('Invalid request.') }; }
}

// ---- Endpoints that count, change and read back in one round trip ----
const OWN_RUN = 'r.id=? AND r.player=?';
const TODAYS_DAILY = "r.player=? AND r.date=? AND r.mode='daily' AND r.question_set=?";
/** The run picked out by `where`, then its answers. Always the last two statements of a batch. */
const runReads = (env, where, args) => [
  env.DB.prepare(`SELECT r.* FROM runs r WHERE ${where}`).bind(...args),
  env.DB.prepare(`SELECT ${ANSWER_COLUMNS} FROM answers a JOIN runs r ON r.id=a.run_id WHERE ${where} ORDER BY a.round`).bind(...args),
];
/** One transaction: count the request, apply `changes` (each carries the limiter's guard), read the run back. */
async function limitedBatch(env, limiter, changes, reads) {
  const out = await env.DB.batch([...limiter.statements, ...changes, ...reads]);
  const [run, answers] = out.slice(-2);
  return { allowed: limiter.allows(out[0].results ?? []), run: run.results[0] ?? null, results: answers.results };
}

async function startRun(env, limiter, data, player, date, url) {
  const id = player || crypto.randomUUID(), daily = data.practice !== true;
  // Practice plays Park Tudor questions unless the deployment opts back into the reference puzzle.
  const reference = !daily && env.PRACTICE_QUESTIONS === 'reference';
  const mode = daily ? 'daily' : 'practice', questionSet = daily ? 'park_tudor' : reference ? 'normal' : PRACTICE_SET;
  let counted = limiter;
  if (reference && !cache.has(date)) {
    // Finding the puzzle can reach the database or the reference service, so the limit is settled first.
    if (!await withinLimit(limiter)) return fail(TOO_MANY_REQUESTS, 429);
    counted = ALREADY_COUNTED;
  }
  const rid = crypto.randomUUID(), now = Date.now();
  const puzzle = daily ? parkTudorPuzzle(date) : reference ? await puzzleFor(env, date) : parkTudorPracticePuzzle(date, rid);
  const where = daily ? TODAYS_DAILY : OWN_RUN, whereArgs = daily ? [id, date, questionSet] : [rid, id];
  // A daily run is created only when the player has none today, so a repeat start resumes it.
  const vacant = daily ? ` AND NOT EXISTS(SELECT 1 FROM runs r WHERE ${where})` : '';
  const create = env.DB.prepare(`INSERT OR IGNORE INTO runs(id,player,date,mode,round_start,created_at,question_set) SELECT ?,?,?,?,?,?,? WHERE ${counted.guard.sql}${vacant}`)
    .bind(rid, id, date, mode, now + PREVIEW_MS, now, questionSet, ...counted.guard.args, ...(daily ? whereArgs : []));
  const changes = puzzle.sample ? [sampleInsert(env, puzzle), create] : [create];
  const { allowed, run, results } = await limitedBatch(env, counted, changes, runReads(env, where, whereArgs));
  if (!allowed) return fail(TOO_MANY_REQUESTS, 429);
  return json(stateFrom(run, results, puzzle), 200, { 'Set-Cookie': `ok_player=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${url.protocol === 'https:' ? '; Secure' : ''}` });
}

/** Applies `change(id, owner)` to the caller's run. Returns { run, results } or { response } when it cannot. */
async function changeRun(env, limiter, data, player, change) {
  const id = data.runId, owner = player || '';
  const missing = () => fail('Dive not found.', 404);
  if (!validRunId(id)) return { response: await withinLimit(limiter) ? missing() : fail(TOO_MANY_REQUESTS, 429) };
  const { allowed, run, results } = await limitedBatch(env, limiter, change(id, owner), runReads(env, OWN_RUN, [id, owner]));
  if (!allowed) return { response: fail(TOO_MANY_REQUESTS, 429) };
  return run ? { run, results } : { response: missing() };
}

async function pauseRun(env, limiter, data, player) {
  const now = Date.now(), { guard } = limiter;
  const { response, run, results } = await changeRun(env, limiter, data, player, (id, owner) => {
    // Only a live, unexpired round can be paused; resuming moves the round's start forward by the time spent paused.
    if (data.paused === true) return [env.DB.prepare(`UPDATE runs SET paused_at=? WHERE id=? AND player=? AND paused_at IS NULL AND completed=0 AND round_start IS NOT NULL AND ?<=round_start+? AND ${guard.sql}`).bind(now, id, owner, now, ROUND_MS, ...guard.args)];
    if (data.paused === false) return [env.DB.prepare(`UPDATE runs SET round_start=round_start+?-paused_at,paused_at=NULL WHERE id=? AND player=? AND paused_at IS NOT NULL AND ${guard.sql}`).bind(now, id, owner, ...guard.args)];
    return [];
  });
  return response ?? json(stateFrom(run, results, await puzzleForRun(env, run)));
}

async function nextRound(env, limiter, data, player) {
  const { guard } = limiter;
  const { response, run, results } = await changeRun(env, limiter, data, player, (id, owner) => [
    env.DB.prepare(`UPDATE runs SET round_start=? WHERE id=? AND player=? AND round_start IS NULL AND completed=0 AND paused_at IS NULL AND ${guard.sql}`).bind(Date.now() + PREVIEW_MS, id, owner, ...guard.args),
  ]);
  if (response) return response;
  if (run.paused_at) return fail('Close the menu to resume your dive.', 409);
  return json(stateFrom(run, results, await puzzleForRun(env, run)));
}
const MAX_ANSWER_LENGTH = 256;
const LAST_ROUND = 6;
/** Network allowance for the client's own end-of-timer submission. */
const TIMEOUT_GRACE_MS = 1500;
const SCORING_OUTCOMES = new Set(['accept', 'correct']);
const NAME_TYPES = new Set(['person', 'donor']);

/** Replies per round that may reveal something before the round is scored: previews and requests for more. */
const PROBE_LIMIT = 5;
const PROBE_PREFIX = 'probe:';
/** An abandoned round's counter is swept this long after its run began. A scored round clears its own. */
const PROBE_RETENTION_MINUTES = 2 * 24 * 60;
const probeKey = run => `${PROBE_PREFIX}${run.id}:${run.next_round}`;
const rejection = raw => ({ rejected: true, message: `“${raw}”: no echo. try again` });
const revealsAnswer = reply => reply.needMore === true || 'correction' in reply;

/**
 * The caller's run plus how many revealing replies its current round has had.
 * Reading the count here means a spent allowance costs no further database
 * work, so a capped reply cannot be told from a plain rejection by its timing.
 */
async function runWithProbes(env, id, player) {
  if (!player || !validRunId(id)) return null;
  return env.DB.prepare(`SELECT r.*,COALESCE((SELECT SUM(p.count) FROM rate_limits p WHERE p.key='${PROBE_PREFIX}'||r.id||':'||r.next_round),0) AS probes FROM runs r WHERE r.id=? AND r.player=?`).bind(id, player || '').first();
}

/** Takes one revealing reply from the round's allowance. False when none is left. */
async function spendProbe(env, run) {
  if (run.probes >= PROBE_LIMIT) return false;
  const window = Math.floor(run.created_at / MINUTE_MS) + PROBE_RETENTION_MINUTES;
  const spent = await env.DB.prepare('INSERT INTO rate_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING count').bind(probeKey(run), window).first();
  return spent.count <= PROBE_LIMIT;
}

/** What to add when an answer needs more detail. True for one match or several. Never names an answer. */
function needMoreMessage(raw, graded, prompt) {
  const quoted = `“${raw}”`;
  if (graded.reason === 'first-name-only') return `${quoted} is not enough to pick an answer. add a last name`;
  if (graded.reason === 'level-missing') return `${quoted} fits more than one class. add the level`;
  if (NAME_TYPES.has(inferType(prompt))) return `${quoted} fits more than one answer. add a first name`;
  return `${quoted} fits more than one answer. be more specific`;
}

/**
 * The reply to a live submission that does not score yet: a rejection, a
 * request for more, or a "did you mean" preview. Null when it should score.
 * A match typed differently from the listed answer is previewed first, so
 * the player sees what they are about to lock in.
 */
function liveReply(raw, graded, prompt, data) {
  if (graded.outcome === 'more') return { rejected: true, needMore: true, message: needMoreMessage(raw, graded, prompt) };
  if (!SCORING_OUTCOMES.has(graded.outcome)) return rejection(raw);
  const typedAsListed = normalize(raw) === normalize(graded.answer);
  const needsPreview = graded.outcome === 'correct' || !typedAsListed;
  if (needsPreview && data.confirm !== true && data.previewCorrection !== false) return { correction: graded.answer, original: raw };
  return null;
}

/**
 * Writes the round's answer and advances the run in one transaction. The
 * guards make a duplicate or late-arriving request a no-op. Returns the run
 * as it now stands, re-reading it only when this request did not win.
 */
async function recordAnswer(env, run, result, player) {
  const { round } = result;
  const completed = round === LAST_ROUND ? 1 : 0;
  const [inserted, advanced] = await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO answers(run_id,round,raw_answer,answer,tier,score,created_at) SELECT id,?,?,?,?,?,? FROM runs WHERE id=? AND next_round=? AND round_start IS NOT NULL AND completed=0').bind(round, result.rawAnswer, result.answer, result.tier, result.score, Date.now(), run.id, round),
    env.DB.prepare('UPDATE runs SET next_round=?,round_start=NULL,completed=? WHERE id=? AND next_round=? AND EXISTS(SELECT 1 FROM answers WHERE run_id=? AND round=?)').bind(round + 1, completed, run.id, round, run.id, round),
    env.DB.prepare('DELETE FROM rate_limits WHERE key=?').bind(probeKey(run)),
  ]);
  const won = inserted?.meta?.changes === 1 && advanced?.meta?.changes === 1;
  return won ? { ...run, next_round: round + 1, round_start: null, completed } : ownRun(env, run.id, player);
}

async function answerRound(env, data, player) {
  const run = await runWithProbes(env, data.runId, player);
  if (!run) return fail('Dive not found.', 404);
  if (run.paused_at) return fail('Close the menu to resume your dive.', 409);
  if (run.completed || run.round_start === null || data.round !== run.next_round) {
    return json({ state: await state(env, run), alreadyScored: true });
  }
  const now = Date.now();
  if (now < run.round_start && env.LOCAL_DEVELOPMENT !== 'true') return fail('The answer window has not opened yet.', 409);

  const puzzle = await puzzleForRun(env, run);
  const prompt = puzzle.prompts[run.next_round];
  const raw = typeof data.answer === 'string' ? data.answer.trim().slice(0, MAX_ANSWER_LENGTH) : '';
  const timedOut = data.timeout === true;
  const late = now > run.round_start + ROUND_MS;
  // A small network grace period applies only to the client's timed submission.
  // A late manual request cannot revive an expired answer window.
  const timely = !late || (timedOut && now <= run.round_start + ROUND_MS + TIMEOUT_GRACE_MS);
  const graded = raw && timely ? grade(raw, prompt) : null;
  if (graded && !late && !data.timeout) {
    const reply = liveReply(raw, graded, prompt, data);
    if (reply) return json(revealsAnswer(reply) && !await spendProbe(env, run) ? rejection(raw) : reply);
  }

  // On a timeout there is no chance to confirm or add detail: a confident
  // match scores, anything that would have needed more scores nothing.
  const match = graded && SCORING_OUTCOMES.has(graded.outcome) ? graded : null;
  const result = { round: run.next_round, rawAnswer: raw || null, answer: match?.answer || null, tier: match?.tier || null, score: match ? TIERS[match.tier].score : 0, quip: match?.quip || null, promptText: prompt.text };
  const fresh = await state(env, await recordAnswer(env, run, result, player), puzzle);
  const accepted = fresh.results.find(r => r.round === result.round);
  return json({ result: { ...result, ...accepted }, state: fresh });
}
async function api(request, env, url) {
  const date = etDate(), path = url.pathname, player = playerId(request);
  if (request.method === 'GET' && path === '/api/today') return json(promptDTO(parkTudorPuzzle(date)));
  if (request.method === 'GET' && path === '/api/health') return json({ ok: true, name: SITE.name, database: !!(await env.DB.prepare('SELECT 1 AS ok').first()), storage: !!env.BUCKET });
  if (request.method === 'GET' && path === '/api/state') {
    const run = await ownRun(env, url.searchParams.get('run'), player);
    return run ? json(await state(env, run)) : fail('Dive not found on this browser.', 404);
  }
  if (request.method === 'GET' && path === '/api/review') {
    const run = await ownRun(env, url.searchParams.get('run'), player);
    if (!run?.completed) return fail('Finish your dive before opening the answer sheet.', 403);
    const puzzle = await puzzleForRun(env, run);
    const population = (await env.DB.prepare("SELECT r.id,SUM(a.score) AS score FROM runs r JOIN answers a ON a.run_id=r.id WHERE r.date=? AND r.mode='daily' AND r.question_set=? AND r.completed=1 GROUP BY r.id").bind(run.date, run.question_set).all()).results;
    const own = await state(env, run);
    const others = population.filter(p => p.id !== run.id);
    const dist = Array.from({ length: 71 }, () => 0);
    others.forEach(p => dist[Math.min(70, Math.floor(p.score / 10))]++);
    return json({ prompts: puzzle.prompts.map(p => ({ ...p, answers: p.answers.map(a => ({ ...a, score: TIERS[a.tier].score })).sort((a,b) => b.score - a.score || a.answer.localeCompare(b.answer)) })), population: others.length, betterThan: others.length >= 5 ? Math.round(others.filter(p => p.score < own.score).length / others.length * 100) : null, dist });
  }
  if (request.method !== 'POST') return fail('Unknown endpoint.', 404);
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return fail('Cross-origin requests are not accepted.', 403);
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY_LENGTH) return fail('Request is too large.', 413);
  const body = await readBody(request);
  // No player id, no run and no record: answered here, with no database work and nothing counted.
  if (!player && Object.hasOwn(PLAYER_ENDPOINTS, path)) return body.error ?? PLAYER_ENDPOINTS[path]();
  const limiter = await rateLimiter(env, request, player, path);
  // Three endpoints count the request inside their own batch. Everything else, and any unreadable body, is counted here.
  if (body.error || !BATCHED_ENDPOINTS.has(path)) {
    if (!await withinLimit(limiter)) return fail(TOO_MANY_REQUESTS, 429);
    if (body.error) return body.error;
  }
  const { data } = body;
  if (path === '/api/start') return startRun(env, limiter, data, player, date, url);
  if (path === '/api/pause') return pauseRun(env, limiter, data, player);
  if (path === '/api/next') return nextRound(env, limiter, data, player);
  if (path === '/api/answer') return answerRound(env, data, player);
  if (path === '/api/feedback') {
    if (!player) return fail('Play a dive first.',403);
    const text = String(data.text || '').trim().slice(0,1000), kind = data.kind === 'suggestion' ? 'suggestion' : 'rating';
    if (!text) return fail('Please enter a message.');
    const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE player=? AND date=?').bind(player,date).first();
    if (existing.n >= 3) return fail('Thanks — enough feedback for today.',429);
    await env.DB.prepare('INSERT INTO feedback(player,date,kind,text,created_at) VALUES(?,?,?,?,?)').bind(player,date,kind,text,Date.now()).run();
    return json({ ok:true });
  }
  if (path === '/api/admin/sync') {
    if (!env.ADMIN_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.ADMIN_TOKEN}`) return fail('Not found.',404);
    const p = await syncPuzzle(env,date); return json({ date:p.date, rounds:p.prompts.length });
  }
  return fail('Unknown endpoint.',404);
}
export default {
  async fetch(request,env,ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return headers(await api(request,env,url));
      if (!['GET','HEAD'].includes(request.method)) return headers(fail('Method not allowed.',405));
      const docs = documents();
      if (docs[url.pathname]) return headers(new Response(request.method==='HEAD'?null:docs[url.pathname],{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-cache'}}));
      if (url.pathname === '/') return headers(new Response(request.method==='HEAD'?null:homePage(url.searchParams.get('lang') === 'zh' ? 'zh':'en',env),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}}));
      if (['/privacy','/about'].includes(url.pathname)) return headers(new Response(request.method==='HEAD'?null:infoPage(url.pathname),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300'}}));
      if (url.pathname === '/robots.txt') return headers(new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SITE.origin}/sitemap.xml\n`,{headers:{'Content-Type':'text/plain; charset=utf-8'}}));
      if (url.pathname === '/sitemap.xml') return headers(new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/about','/privacy'].map(p=>`<url><loc>${SITE.origin}${p}</loc></url>`).join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}}));
      if (url.pathname === '/BingSiteAuth.xml' && env.BING_VERIFY) return headers(new Response(`<?xml version="1.0"?><users><user>${env.BING_VERIFY.replace(/[^a-zA-Z0-9]/g,'')}</user></users>`,{headers:{'Content-Type':'application/xml'}}));
      // R2 is private: expose only deliberately public, versioned assets.
      if (url.pathname.startsWith('/media/')) {
        const key=url.pathname.slice(7);
        if (!/^assets\/[a-zA-Z0-9/_.-]+$/.test(key)||key.includes('..')) return fail('Not found.',404);
        const object=await env.BUCKET?.get(key);
        if(!object)return fail('Not found.',404);
        const h=new Headers({'Cache-Control':'public, max-age=86400'});object.writeHttpMetadata(h);h.set('ETag',object.httpEtag);
        return headers(new Response(request.method==='HEAD'?null:object.body,{headers:h}));
      }
      const asset = await env.ASSETS.fetch(request);
      return headers(asset, asset.ok ? { 'Cache-Control': url.pathname.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'public, max-age=300' } : {});
    } catch (e) { console.error('Request failed:',e.message); return headers(fail('The signal is temporarily lost. Please retry.',503)); }
  },
  async scheduled(event,env,ctx) { ctx.waitUntil(syncPuzzle(env).catch(e=>console.error('Scheduled reference sync failed:',e.message))); },
};
