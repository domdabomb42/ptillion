// Server hardening before launch: the answer-oracle cap, the IP rate limit,
// database round trips per endpoint and the cache policy for static files.
// The worker runs against SQLite through the same adapter Vercel uses, so
// statement and batch result shapes are the production ones.

import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import worker from '../src/worker.mjs';
import { databaseFromClient } from '../src/vercel-db.mjs';
import { DEMO } from '../src/demo.mjs';
import { TIERS } from '../public/rules.mjs';
import { grade } from '../src/grading/index.mjs';
import { homePage } from '../src/html.mjs';
import { parkTudorPuzzle } from '../src/park-tudor.mjs';
import { clientAddress, withClientAddress } from '../api/_client-ip.js';

const MIGRATIONS = ['0001_initial.sql', '0002_pause.sql', '0003_question_set.sql', '0004_daily_question_sets.sql'];
const PROBE_LIMIT = 5;
const PLAYER_LIMIT = 100;
const START_IP_LIMIT = 1200;
const ANSWER_IP_LIMIT = 6000;
const ORIGIN = 'http://localhost:3051';

/** A libSQL-shaped client over in-memory SQLite that records every round trip. */
function countingClient() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of MIGRATIONS) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  const trips = [];
  const execute = ({ sql, args = [] }) => {
    const statement = sqlite.prepare(sql);
    if (statement.columns().length) return { rows: statement.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(statement.run(...args).changes) };
  };
  return {
    sqlite,
    trips,
    async execute(statement) { trips.push([statement.sql]); return execute(statement); },
    async batch(statements) {
      trips.push(statements.map(s => s.sql));
      sqlite.exec('BEGIN');
      try { const out = statements.map(execute); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    },
  };
}

function service() {
  const client = countingClient();
  const env = { DB: databaseFromClient(client), BUCKET: null, LOCAL_DEVELOPMENT: 'true', REFERENCE_SYNC: 'false',
    // These checks drive the answer machinery with the fixed reference puzzle; Park Tudor practice has its own test.
    PRACTICE_QUESTIONS: 'reference', ASSETS: { fetch: async () => new Response('asset', { status: 200 }) } };
  let cookie = '';
  async function call(path, data, headers = {}) {
    const init = data === undefined
      ? { headers: { Cookie: cookie, ...headers } }
      : { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers } };
    const response = await worker.fetch(new Request(ORIGIN + path, init), env, {});
    const set = response.headers.get('Set-Cookie');
    if (set && !('Cookie' in headers)) cookie = set.split(';')[0];
    return { status: response.status, body: await response.json(), headers: response.headers };
  }
  /** Round trips made by one call, ignoring the once-a-minute sweep of old limiter rows. */
  async function tripsOf(run) {
    const before = client.trips.length;
    const reply = await run();
    const trips = client.trips.slice(before).filter(sqls => !sqls.every(sql => /^DELETE FROM rate_limits WHERE window/.test(sql)));
    return { reply, trips };
  }
  const sql = (text, ...args) => client.sqlite.prepare(text).all(...args);
  return { env, call, tripsOf, sql, client, close: () => client.sqlite.close() };
}

const practiceRun = async s => (await s.call('/api/start', { practice: true })).body.runId;
const submit = (s, runId, answer, extra = {}) => s.call('/api/answer', { runId, round: 0, answer, ...extra });
const noEcho = raw => ({ rejected: true, message: `“${raw}”: no echo. try again` });
const forged = () => ({ Cookie: `ok_player=${randomUUID()}` });

/** A misspelling of some listed answer that the engine would preview, found by dropping or doubling one letter. */
function typoFor(prompt) {
  for (const { answer } of prompt.answers) {
    for (let i = 1; i < answer.length - 1; i++) {
      for (const typo of [answer.slice(0, i) + answer.slice(i + 1), answer.slice(0, i) + answer[i] + answer.slice(i)]) {
        const graded = grade(typo, prompt);
        if (graded.outcome === 'correct' && graded.answer === answer) return { typo, answer };
      }
    }
  }
  throw new Error('no previewable typo in this prompt');
}

// ---- 1. Answer oracle ----

test('oracle: a round gives five previews, then a previewable guess reads as a plain rejection', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < PROBE_LIMIT; i++) {
    assert.deepEqual((await submit(s, runId, 'Gnochi')).body, { correction: 'Gnocchi', original: 'Gnochi' });
  }
  assert.deepEqual((await submit(s, runId, 'Gnochi')).body, noEcho('Gnochi'));
  const { typo } = typoFor(DEMO.prompts[0]);
  assert.deepEqual((await submit(s, runId, typo)).body, noEcho(typo));
  assert.equal(grade('potatoes', DEMO.prompts[0]).outcome, 'more');
  assert.deepEqual((await submit(s, runId, 'potatoes')).body, noEcho('potatoes'));
  assert.deepEqual((await submit(s, runId, 'zzzzzzzzzz')).body, noEcho('zzzzzzzzzz'));
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM answers')[0].n, 0);
  s.close();
});

test('oracle: "more" replies and previews draw on the same allowance', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < 3; i++) assert.equal((await submit(s, runId, 'potatoes')).body.needMore, true);
  for (let i = 0; i < 2; i++) assert.equal((await submit(s, runId, 'Gnochi')).body.correction, 'Gnocchi');
  assert.deepEqual((await submit(s, runId, 'potatoes')).body, noEcho('potatoes'));
  assert.deepEqual((await submit(s, runId, 'Gnochi')).body, noEcho('Gnochi'));
  s.close();
});

test('oracle: plain rejections are free, and a spent allowance still lets the round be scored', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < 20; i++) assert.deepEqual((await submit(s, runId, 'zzzzzzzzzz')).body, noEcho('zzzzzzzzzz'));
  assert.equal((await submit(s, runId, 'Gnochi')).body.correction, 'Gnocchi');
  for (let i = 0; i < PROBE_LIMIT; i++) await submit(s, runId, 'Gnochi');
  assert.deepEqual((await submit(s, runId, 'Gnochi')).body, noEcho('Gnochi'));
  const scored = await submit(s, runId, 'Gnocchi');
  assert.equal(scored.body.result.answer, 'Gnocchi');
  assert.equal(scored.body.state.round, 1);
  s.close();
});

test('oracle: a confirmed correction sent after the allowance is spent still scores', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < PROBE_LIMIT; i++) await submit(s, runId, 'Gnochi');
  const confirmed = await submit(s, runId, 'Gnochi', { confirm: true });
  assert.equal(confirmed.body.result.answer, 'Gnocchi');
  s.close();
});

test('oracle: the allowance is per round and per run', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < PROBE_LIMIT + 1; i++) await submit(s, runId, 'Gnochi');
  assert.deepEqual((await submit(s, runId, 'Gnochi')).body, noEcho('Gnochi'));

  const otherRun = await practiceRun(s);
  assert.equal((await submit(s, otherRun, 'Gnochi')).body.correction, 'Gnocchi');

  await submit(s, runId, 'Gnocchi');
  assert.equal((await s.call('/api/next', { runId })).body.round, 1);
  const { typo, answer } = typoFor(DEMO.prompts[1]);
  const nextRound = (guess, extra = {}) => s.call('/api/answer', { runId, round: 1, answer: guess, ...extra });
  for (let i = 0; i < PROBE_LIMIT; i++) assert.deepEqual((await nextRound(typo)).body, { correction: answer, original: typo });
  assert.deepEqual((await nextRound(typo)).body, noEcho(typo));
  s.close();
});

test('oracle: concurrent guesses cannot exceed the allowance', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const replies = await Promise.all(Array.from({ length: 12 }, () => submit(s, runId, 'Gnochi')));
  assert.equal(replies.filter(r => r.body.correction === 'Gnocchi').length, PROBE_LIMIT);
  for (const { body } of replies.filter(r => !r.body.correction)) assert.deepEqual(body, noEcho('Gnochi'));
  s.close();
});

test('oracle: past the allowance a previewable guess costs the same database work as a plain rejection', async () => {
  const s = service();
  const runId = await practiceRun(s);
  for (let i = 0; i < PROBE_LIMIT; i++) await submit(s, runId, 'Gnochi');
  const writes = () => s.sql('SELECT COALESCE(SUM(count),0) AS n FROM rate_limits WHERE key LIKE ?', 'probe:%')[0].n;
  const before = writes();
  const capped = await s.tripsOf(() => submit(s, runId, 'Gnochi'));
  const plain = await s.tripsOf(() => submit(s, runId, 'zzzzzzzzzz'));
  assert.deepEqual(capped.reply.body, noEcho('Gnochi'));
  assert.deepEqual(capped.trips, plain.trips);
  assert.equal(capped.trips.length, 2);
  assert.equal(writes(), before);
  s.close();
});

test('oracle: the counter needs no schema change and is cleared when the round is scored', async () => {
  const s = service();
  const tables = () => s.sql("SELECT name FROM sqlite_master WHERE type IN ('table','index','view') ORDER BY name").map(r => r.name);
  const schema = tables();
  const runId = await practiceRun(s);
  await submit(s, runId, 'Gnochi');
  assert.equal(s.sql('SELECT count FROM rate_limits WHERE key=?', `probe:${runId}:0`)[0].count, 1);
  await submit(s, runId, 'Gnocchi');
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM rate_limits WHERE key LIKE ?', 'probe:%')[0].n, 0);
  assert.deepEqual(tables(), schema);
  s.close();
});

// ---- 2. Rate limit ----

test('rate limit: a new cookie does not buy a new bucket on /api/start', async () => {
  const s = service();
  const here = { 'CF-Connecting-IP': '203.0.113.7' };
  assert.equal((await s.call('/api/start', {}, { ...forged(), ...here })).status, 200);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT - 1);
  assert.equal((await s.call('/api/start', {}, { ...forged(), ...here })).status, 200);
  const blocked = await s.call('/api/start', {}, { ...forged(), ...here });
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, { error: 'Too many requests. Take a breath and try again.' });
  assert.equal(blocked.headers.get('Set-Cookie'), null);
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM runs')[0].n, 2);
  assert.equal((await s.call('/api/start', {}, { ...forged(), 'CF-Connecting-IP': '203.0.113.8' })).status, 200);
  s.close();
});

test('rate limit: a new cookie does not buy a new bucket on /api/answer', async () => {
  const s = service();
  const here = { 'CF-Connecting-IP': '198.51.100.20' };
  const runId = (await s.call('/api/start', { practice: true }, here)).body.runId;
  assert.deepEqual((await submit(s, runId, 'zzzzzzzzzz', {})).body, noEcho('zzzzzzzzzz'));
  const stranger = () => s.call('/api/answer', { runId, round: 0, answer: 'Gnocchi' }, { ...forged(), ...here });
  assert.equal((await stranger()).status, 404);
  s.sql('UPDATE rate_limits SET count=?', ANSWER_IP_LIMIT - 1);
  assert.equal((await stranger()).status, 404);
  assert.equal((await stranger()).status, 429);
  assert.equal((await s.call('/api/answer', { runId, round: 0, answer: 'Gnocchi' }, { ...forged(), 'CF-Connecting-IP': '198.51.100.21' })).status, 404);
  s.close();
});

test('rate limit: the per-player bucket still applies, and the two endpoints have separate address buckets', async () => {
  const s = service();
  const here = { 'CF-Connecting-IP': '192.0.2.44' };
  const runId = (await s.call('/api/start', { practice: true }, here)).body.runId;
  assert.equal((await s.call('/api/next', { runId }, here)).status, 200);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT);
  // The player bucket (limit 100) is now far over, so this player is blocked everywhere.
  assert.equal((await s.call('/api/next', { runId }, here)).status, 429);
  assert.equal((await s.call('/api/answer', { runId, round: 0, answer: 'Gnocchi' }, here)).status, 429);
  // Another player at the same address has spent none of the /api/answer bucket.
  assert.equal((await s.call('/api/answer', { runId, round: 0, answer: 'Gnocchi' }, { ...forged(), ...here })).status, 404);
  assert.equal((await s.call('/api/start', {}, { ...forged(), ...here })).status, 429);
  s.close();
});

test('rate limit: the player bucket blocks at one hundred requests a minute', async () => {
  const s = service();
  const runId = await practiceRun(s);
  assert.equal((await s.call('/api/next', { runId })).status, 200);
  s.sql('UPDATE rate_limits SET count=?', PLAYER_LIMIT - 1);
  assert.equal((await s.call('/api/next', { runId })).status, 200);
  assert.equal((await s.call('/api/next', { runId })).status, 429);
  assert.equal((await s.call('/api/pause', { runId, paused: true })).status, 429);
  assert.equal((await s.call('/api/start', {})).status, 429);
  s.close();
});

test('rate limit: only /api/start and /api/answer count against the address', async () => {
  const s = service();
  const here = { 'CF-Connecting-IP': '192.0.2.9' };
  const rows = () => s.sql('SELECT COUNT(*) AS n, SUM(count) AS total FROM rate_limits WHERE key NOT LIKE ?', 'probe:%')[0];
  // The first start has no cookie yet, so it has no player bucket: only the address on /api/start.
  // (It used to be counted in a second bucket shared by every cookieless caller at the address,
  // which held a whole school to one player's limit. See server-launch-load.test.mjs.)
  await s.call('/api/start', { practice: true }, here);
  assert.deepEqual({ ...rows() }, { n: 1, total: 1 });
  // With the cookie: the player's own bucket appears, the address bucket is reused.
  const runId = (await s.call('/api/start', { practice: true }, here)).body.runId;
  assert.deepEqual({ ...rows() }, { n: 2, total: 3 });
  await s.call('/api/pause', { runId, paused: true }, here);
  await s.call('/api/pause', { runId, paused: false }, here);
  await s.call('/api/next', { runId }, here);
  assert.deepEqual({ ...rows() }, { n: 2, total: 6 });
  await s.call('/api/answer', { runId, round: 0, answer: 'zzzzzzzzzz' }, here);
  assert.deepEqual({ ...rows() }, { n: 3, total: 8 });
  s.close();
});

test('rate limit: a request with no known address is counted per player only', async () => {
  const s = service();
  await s.call('/api/start', { practice: true });
  assert.deepEqual({ ...s.sql('SELECT COUNT(*) AS n, SUM(count) AS total FROM rate_limits')[0] }, { n: 1, total: 1 });
  s.close();
});

test('rate limit: IPv6 addresses in one /64 share a bucket', async () => {
  const s = service();
  const from = ip => ({ ...forged(), 'CF-Connecting-IP': ip });
  assert.equal((await s.call('/api/start', {}, from('2001:db8:12:34::1'))).status, 200);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT);
  assert.equal((await s.call('/api/start', {}, from('2001:0db8:0012:0034:aaaa:bbbb:cccc:dddd'))).status, 429);
  assert.equal((await s.call('/api/start', {}, from('2001:db8:12:35::1'))).status, 200);
  s.close();
});

test('rate limit: a limited request changes nothing', async () => {
  const s = service();
  const runId = await practiceRun(s);
  await submit(s, runId, 'Gnocchi');
  s.sql('UPDATE rate_limits SET count=?', PLAYER_LIMIT);
  const snapshot = () => JSON.stringify(s.sql('SELECT * FROM runs ORDER BY id'));
  const before = snapshot();
  assert.equal((await s.call('/api/next', { runId })).status, 429);
  assert.equal((await s.call('/api/pause', { runId, paused: true })).status, 429);
  assert.equal((await s.call('/api/start', { practice: true })).status, 429);
  assert.equal((await s.call('/api/start', {})).status, 429);
  assert.equal(snapshot(), before);
  s.close();
});

test('Vercel adapter: the address comes from x-forwarded-for (first hop) or x-real-ip, never from the caller', () => {
  const h = entries => new Headers(entries);
  assert.equal(clientAddress(h({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1, 10.0.0.2' })), '203.0.113.5');
  assert.equal(clientAddress(h({ 'x-forwarded-for': ' 203.0.113.5 ' })), '203.0.113.5');
  assert.equal(clientAddress(h({ 'x-real-ip': '203.0.113.6' })), '203.0.113.6');
  assert.equal(clientAddress(h({ 'x-forwarded-for': '', 'x-real-ip': '203.0.113.6' })), '203.0.113.6');
  assert.equal(clientAddress(h({})), null);

  const spoofed = new Request('https://example.test/api/start', { method: 'POST', body: '{}', headers: { 'CF-Connecting-IP': '1.1.1.1', 'x-forwarded-for': '203.0.113.5, 10.0.0.1', Cookie: 'a=b' } });
  const forwarded = withClientAddress(spoofed, new URL('https://example.test/api/start'));
  assert.equal(forwarded.headers.get('CF-Connecting-IP'), '203.0.113.5');
  assert.equal(forwarded.headers.get('Cookie'), 'a=b');
  assert.equal(forwarded.method, 'POST');

  const unknown = withClientAddress(new Request('https://example.test/', { headers: { 'CF-Connecting-IP': '1.1.1.1' } }), new URL('https://example.test/about'));
  assert.equal(unknown.headers.get('CF-Connecting-IP'), null);
  assert.equal(new URL(unknown.url).pathname, '/about');
});

// ---- 3. Wording ----

test('more: the first-name hint is true whether one answer or several share the name', async () => {
  const s = service();
  const daily = (await s.call('/api/start', {})).body;
  const prompt = parkTudorPuzzle(daily.date).prompts[0];
  const firsts = prompt.answers.map(a => a.answer.split(' ')[0]);
  const hinted = [...new Set(firsts)].filter(name => { const g = grade(name, prompt); return g.outcome === 'more' && g.reason === 'first-name-only'; });
  const shared = hinted.find(name => firsts.filter(f => f === name).length > 1);
  const unique = hinted.find(name => firsts.filter(f => f === name).length === 1);
  for (const name of [shared, unique].filter(Boolean)) {
    const { body } = await submit(s, daily.runId, name);
    assert.deepEqual(body, { rejected: true, needMore: true, message: `“${name}” is not enough to pick an answer. add a last name` });
    assert.doesNotMatch(body.message, /more than one|sorry/i);
  }
  assert.ok(shared || unique, 'the faculty prompt has a first name that needs a surname');
  s.close();
});

// ---- 4. Round trips ----

test('latency: /api/start, /api/next and /api/pause each make one database round trip', async () => {
  const s = service();
  const started = await s.tripsOf(() => s.call('/api/start', {}));
  assert.equal(started.reply.status, 200);
  assert.equal(started.trips.length, 1);
  const runId = started.reply.body.runId;

  const resumedStart = await s.tripsOf(() => s.call('/api/start', {}));
  assert.equal(resumedStart.reply.body.runId, runId);
  assert.equal(resumedStart.trips.length, 1);
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM runs')[0].n, 1);

  const paused = await s.tripsOf(() => s.call('/api/pause', { runId, paused: true }));
  assert.ok(paused.reply.body.pausedAt);
  assert.equal(paused.trips.length, 1);
  const resumed = await s.tripsOf(() => s.call('/api/pause', { runId, paused: false }));
  assert.equal(resumed.reply.body.pausedAt, null);
  assert.equal(resumed.trips.length, 1);

  const first = parkTudorPuzzle(started.reply.body.date).prompts[0].answers[0];
  const scored = await s.call('/api/answer', { runId, round: 0, answer: first.answer, confirm: true });
  assert.equal(scored.body.result.answer, first.answer);
  const next = await s.tripsOf(() => s.call('/api/next', { runId }));
  assert.equal(next.reply.body.round, 1);
  assert.ok(next.reply.body.roundStart > Date.now());
  assert.equal(next.reply.body.results.length, 1);
  assert.equal(next.trips.length, 1);
  s.close();
});

test('latency: a practice start makes one round trip once the puzzle is cached', async () => {
  const s = service();
  await practiceRun(s);
  await practiceRun(s);
  const warm = await s.tripsOf(() => s.call('/api/start', { practice: true }));
  assert.equal(warm.reply.body.mode, 'practice');
  assert.deepEqual(warm.reply.body.results, []);
  assert.equal(warm.trips.length, 1);
  s.close();
});

test('latency: batched endpoints keep their responses', async () => {
  const s = service();
  const { body: game, headers } = await s.call('/api/start', {});
  assert.match(headers.get('Set-Cookie'), /^ok_player=[a-f0-9-]{36}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000$/);
  assert.deepEqual(Object.keys(game).sort(), ['completed', 'date', 'dayNumber', 'mode', 'pausedAt', 'prompts', 'questionSet', 'resetsAt', 'results', 'round', 'roundStart', 'runId', 'sample', 'score', 'serverNow', 'source'].sort());
  assert.equal(game.round, 0);
  assert.equal(game.completed, false);
  assert.deepEqual(game.results, []);

  const missing = { error: 'Dive not found.' };
  for (const runId of [randomUUID(), 'nope', 7, ['x'], null, undefined]) {
    assert.deepEqual((await s.call('/api/next', { runId })).body, missing);
    assert.deepEqual((await s.call('/api/pause', { runId, paused: true })).body, missing);
  }
  const stranger = await s.call('/api/next', { runId: game.runId }, forged());
  assert.equal(stranger.status, 404);
  assert.equal((await s.call('/api/pause', { runId: game.runId, paused: true }, forged())).status, 404);
  assert.equal((await s.call('/api/state?run=' + game.runId)).body.pausedAt, null);

  // Next during a live round leaves the clock alone.
  assert.equal((await s.call('/api/next', { runId: game.runId })).body.roundStart, game.roundStart);
  // Next while paused is refused and does not open a round.
  await s.call('/api/pause', { runId: game.runId, paused: true });
  const refused = await s.call('/api/next', { runId: game.runId });
  assert.equal(refused.status, 409);
  assert.deepEqual(refused.body, { error: 'Close the menu to resume your dive.' });
  // A second pause keeps the first timestamp; other values of `paused` change nothing.
  const pausedAt = (await s.call('/api/pause', { runId: game.runId, paused: true })).body.pausedAt;
  assert.equal((await s.call('/api/pause', { runId: game.runId, paused: 'yes' })).body.pausedAt, pausedAt);
  const resumed = (await s.call('/api/pause', { runId: game.runId, paused: false })).body;
  assert.equal(resumed.pausedAt, null);
  assert.ok(resumed.roundStart >= game.roundStart);
  assert.equal((await s.call('/api/pause', { runId: game.runId, paused: false })).body.roundStart, resumed.roundStart);

  // Between rounds there is nothing to pause, and an invalid body is still a 400.
  const first = parkTudorPuzzle(game.date).prompts[0].answers[0];
  await s.call('/api/answer', { runId: game.runId, round: 0, answer: first.answer, confirm: true });
  assert.equal((await s.call('/api/pause', { runId: game.runId, paused: true })).body.pausedAt, null);
  const invalid = await worker.fetch(new Request(ORIGIN + '/api/next', { method: 'POST', body: '{' }), s.env, {});
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'Invalid request.' });
  s.close();
});

test('latency: /api/answer round trips are unchanged, plus one for a reply that spends the allowance', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const preview = await s.tripsOf(() => submit(s, runId, 'Gnochi'));
  assert.equal(preview.reply.body.correction, 'Gnocchi');
  assert.equal(preview.trips.length, 3);
  const rejected = await s.tripsOf(() => submit(s, runId, 'zzzzzzzzzz'));
  assert.equal(rejected.trips.length, 2);
  const accepted = await s.tripsOf(() => submit(s, runId, 'Gnocchi'));
  assert.equal(accepted.reply.body.result.score, TIERS[accepted.reply.body.result.tier].score);
  assert.equal(accepted.trips.length, 4);
  s.close();
});

// ---- 5. Static caching ----

test('caching: the page is revalidated on every load and names every script and style by version', async () => {
  const s = service();
  const page = await worker.fetch(new Request(ORIGIN + '/'), s.env, {});
  assert.equal(page.headers.get('Cache-Control'), 'no-cache');
  const html = homePage();
  assert.match(html, /<script type="module" src="\/app\.mjs\?v=[\w-]+">/);
  assert.match(html, /<link rel="stylesheet" href="\/style\.css\?v=[\w-]+">/);
  const asset = await worker.fetch(new Request(ORIGIN + '/app.mjs?v=x'), s.env, {});
  assert.equal(asset.headers.get('Cache-Control'), 'public, max-age=300');
  const api = await worker.fetch(new Request(ORIGIN + '/api/today'), s.env, {});
  assert.equal(api.headers.get('Cache-Control'), 'no-store');
  s.close();
});
