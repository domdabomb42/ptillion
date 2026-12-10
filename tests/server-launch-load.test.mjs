// Launch day: a whole school opens the game from one address in the same few
// minutes. A first visit carries no player cookie, so nothing here may count
// those visits in one shared per-player bucket.

import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import worker from '../src/worker.mjs';
import { databaseFromClient } from '../src/vercel-db.mjs';
import { withClientAddress } from '../api/_client-ip.js';

const MIGRATIONS = ['0001_initial.sql', '0002_pause.sql', '0003_question_set.sql', '0004_daily_question_sets.sql'];
const PLAYER_LIMIT = 100;
const START_IP_LIMIT = 1200;
const ANSWER_IP_LIMIT = 6000;
const ORIGIN = 'http://localhost:3051';
const SCHOOL = { 'CF-Connecting-IP': '203.0.113.50' };
const TOO_MANY = { error: 'Too many requests. Take a breath and try again.' };

function service() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of MIGRATIONS) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  let trips = 0;
  const execute = ({ sql, args = [] }) => {
    const statement = sqlite.prepare(sql);
    if (statement.columns().length) return { rows: statement.all(...args), rowsAffected: 0 };
    return { rows: [], rowsAffected: Number(statement.run(...args).changes) };
  };
  const client = {
    async execute(statement) { trips++; return execute(statement); },
    async batch(statements) {
      trips++;
      sqlite.exec('BEGIN');
      try { const out = statements.map(execute); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
    },
  };
  const env = { DB: databaseFromClient(client), BUCKET: null, LOCAL_DEVELOPMENT: 'true', REFERENCE_SYNC: 'false', ASSETS: { fetch: async () => new Response('asset', { status: 200 }) } };
  /** One request. `cookie` is sent only when given: a first visit has none. */
  async function call(path, data, { cookie, ...headers } = {}) {
    const all = { ...headers, ...(cookie ? { Cookie: cookie } : {}) };
    const init = data === undefined ? { headers: all } : { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', ...all } };
    const response = await worker.fetch(new Request(ORIGIN + path, init), env, {});
    const text = await response.text();
    let body = text;
    try { body = JSON.parse(text); } catch { /* a page, not JSON */ }
    return { status: response.status, body, cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? null };
  }
  const sql = (text, ...args) => sqlite.prepare(text).all(...args);
  /** Limiter rows other than the per-round probe counters. */
  const limiterRows = () => sql("SELECT count FROM rate_limits WHERE key NOT LIKE 'probe:%' ORDER BY count DESC").map(row => row.count);
  return { env, call, sql, limiterRows, trips: () => trips, close: () => sqlite.close() };
}

const player = () => `ok_player=${randomUUID()}`;

/**
 * Runs `body` with the clock held still, so every request lands in one
 * limiter window however long the test takes. Limits are per minute.
 */
async function inOneWindow(body) {
  const realNow = Date.now;
  const frozen = realNow();
  Date.now = () => frozen;
  try { return await body(); } finally { Date.now = realNow; }
}

test('launch: 300 first-visit starts from one address in one window all succeed', () => inOneWindow(async () => {
  const s = service();
  const cookies = new Set();
  for (let i = 0; i < 300; i++) {
    const reply = await s.call('/api/start', {}, SCHOOL);
    assert.equal(reply.status, 200, `first-visit start ${i + 1} was refused`);
    cookies.add(reply.cookie);
  }
  assert.equal(cookies.size, 300);
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM runs')[0].n, 300);
  // One bucket: the address on /api/start. No bucket is shared by players who have no id yet.
  assert.deepEqual(s.limiterRows(), [300]);
  s.close();
}));

test('launch: 300 first-visit practice starts from one address all succeed', () => inOneWindow(async () => {
  const s = service();
  for (let i = 0; i < 300; i++) assert.equal((await s.call('/api/start', { practice: true }, SCHOOL)).status, 200);
  assert.deepEqual(s.limiterRows(), [300]);
  s.close();
}));

test('launch: 1,000 students load the page and start from one address in one minute', () => inOneWindow(async () => {
  const s = service();
  for (let i = 0; i < 1000; i++) {
    const before = s.trips();
    assert.equal((await s.call('/', undefined, SCHOOL)).status, 200);
    assert.equal((await s.call('/api/today', undefined, SCHOOL)).status, 200);
    assert.equal(s.trips(), before, 'the page load reached the database');
    const started = await s.call('/api/start', {}, SCHOOL);
    assert.equal(started.status, 200, `student ${i + 1} could not start`);
    assert.equal(s.trips(), before + 1);
  }
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM runs')[0].n, 1000);
  s.close();
}));

test('launch: first-visit starts are still capped by the address limit', () => inOneWindow(async () => {
  const s = service();
  assert.equal((await s.call('/api/start', {}, SCHOOL)).status, 200);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT - 1);
  assert.equal((await s.call('/api/start', {}, SCHOOL)).status, 200);
  const blocked = await s.call('/api/start', {}, SCHOOL);
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, TOO_MANY);
  assert.equal(blocked.cookie, null);
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM runs')[0].n, 2);
  // Another address is unaffected.
  assert.equal((await s.call('/api/start', {}, { 'CF-Connecting-IP': '203.0.113.51' })).status, 200);
  s.close();
}));

test('launch: one player still stops at one hundred requests a minute', () => inOneWindow(async () => {
  const s = service();
  const cookie = (await s.call('/api/start', {}, SCHOOL)).cookie;
  for (let i = 0; i < PLAYER_LIMIT; i++) {
    assert.equal((await s.call('/api/start', {}, { ...SCHOOL, cookie })).status, 200, `request ${i + 1} of the player's hundred`);
  }
  const blocked = await s.call('/api/start', {}, { ...SCHOOL, cookie });
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, TOO_MANY);
  // The same player is blocked on every limited endpoint, from the same address.
  const runId = s.sql('SELECT id FROM runs WHERE player=?', cookie.split('=')[1])[0].id;
  assert.equal((await s.call('/api/next', { runId }, { ...SCHOOL, cookie })).status, 429);
  assert.equal((await s.call('/api/pause', { runId, paused: true }, { ...SCHOOL, cookie })).status, 429);
  assert.equal((await s.call('/api/answer', { runId, round: 0, answer: 'x' }, { ...SCHOOL, cookie })).status, 429);
  // Everyone else at the school carries on.
  assert.equal((await s.call('/api/start', {}, SCHOOL)).status, 200);
  assert.equal((await s.call('/api/start', {}, { ...SCHOOL, cookie: player() })).status, 200);
  s.close();
}));

test('launch: requests refused by the player limit are not charged to the school address', () => inOneWindow(async () => {
  const s = service();
  const cookie = player();
  for (let i = 0; i < PLAYER_LIMIT; i++) assert.equal((await s.call('/api/start', {}, { ...SCHOOL, cookie })).status, 200);
  // Two buckets, both at exactly one hundred: the request that reaches the player's limit is allowed and counted.
  assert.deepEqual(s.limiterRows(), [PLAYER_LIMIT, PLAYER_LIMIT]);
  for (let i = 0; i < 2000; i++) assert.equal((await s.call('/api/start', {}, { ...SCHOOL, cookie })).status, 429);
  // The player's own bucket kept counting; the address bucket did not move.
  assert.deepEqual(s.limiterRows(), [PLAYER_LIMIT + 2000, PLAYER_LIMIT]);
  // 2,100 requests from one abusive client, and a classmate's first visit is still served.
  assert.equal((await s.call('/api/start', {}, SCHOOL)).status, 200);
  s.close();
}));

test('launch: answers refused by the player limit are not charged to the school address', () => inOneWindow(async () => {
  const s = service();
  const started = await s.call('/api/start', { practice: true }, SCHOOL);
  const cookie = started.cookie, runId = started.body.runId;
  const answer = () => s.call('/api/answer', { runId, round: 0, answer: 'zzzzzzzzzz' }, { ...SCHOOL, cookie });
  for (let i = 0; i < PLAYER_LIMIT; i++) assert.equal((await answer()).status, 200);
  for (let i = 0; i < 500; i++) assert.equal((await answer()).status, 429);
  // Address buckets: one start, one hundred answers. The 500 refusals are in the player's bucket only.
  assert.deepEqual(s.limiterRows(), [PLAYER_LIMIT + 500, PLAYER_LIMIT, 1]);
  s.close();
}));

test('launch: a request with no player cookie cannot touch a run, costs no database work and spends no limit', () => inOneWindow(async () => {
  const s = service();
  const started = await s.call('/api/start', { practice: true }, SCHOOL);
  const runId = started.body.runId;
  const before = s.trips(), rows = s.limiterRows();
  for (let i = 0; i < 50; i++) {
    assert.deepEqual(await s.call('/api/answer', { runId, round: 0, answer: 'Gnocchi' }, SCHOOL), { status: 404, body: { error: 'Dive not found.' }, cookie: null });
    assert.deepEqual(await s.call('/api/next', { runId }, SCHOOL), { status: 404, body: { error: 'Dive not found.' }, cookie: null });
    assert.deepEqual(await s.call('/api/pause', { runId, paused: true }, SCHOOL), { status: 404, body: { error: 'Dive not found.' }, cookie: null });
    assert.equal((await s.call('/api/feedback', { text: 'hello' }, SCHOOL)).status, 403);
    assert.equal((await s.call('/api/state?run=' + runId, undefined, SCHOOL)).status, 404);
    assert.equal((await s.call('/api/review?run=' + runId, undefined, SCHOOL)).status, 403);
  }
  assert.equal(s.trips(), before);
  assert.deepEqual(s.limiterRows(), rows);
  assert.equal(s.sql('SELECT COUNT(*) AS n FROM answers')[0].n, 0);
  // An unreadable body is still reported as one.
  const invalid = await worker.fetch(new Request(ORIGIN + '/api/answer', { method: 'POST', body: '{', headers: SCHOOL }), s.env, {});
  assert.equal(invalid.status, 400);
  // The owner, with the cookie, is served.
  assert.equal((await s.call('/api/state?run=' + runId, undefined, { ...SCHOOL, cookie: started.cookie })).status, 200);
  assert.equal((await s.call('/api/answer', { runId, round: 0, answer: 'zzzzzzzzzz' }, { ...SCHOOL, cookie: started.cookie })).status, 200);
  s.close();
}));

test('launch: cookieless requests to other POST endpoints share an address bucket, not the player limit', () => inOneWindow(async () => {
  const s = service();
  for (let i = 0; i < 300; i++) assert.equal((await s.call('/api/admin/sync', {}, SCHOOL)).status, 404);
  for (let i = 0; i < 300; i++) assert.equal((await s.call('/api/no-such-endpoint-' + i, {}, SCHOOL)).status, 404);
  // One row however many paths are tried, so made-up paths cannot fill the table.
  assert.deepEqual(s.limiterRows(), [600]);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT);
  assert.equal((await s.call('/api/admin/sync', {}, SCHOOL)).status, 429);
  s.close();
}));

test('launch: first visits with no known address are not held to the player limit either', () => inOneWindow(async () => {
  const s = service();
  for (let i = 0; i < 300; i++) assert.equal((await s.call('/api/start', {})).status, 200, `start ${i + 1}`);
  assert.deepEqual(s.limiterRows(), [300]);
  s.sql('UPDATE rate_limits SET count=?', START_IP_LIMIT);
  assert.equal((await s.call('/api/start', {})).status, 429);
  s.close();
}));

test('launch: 300 first visits through the Vercel adapter from one forwarded address all succeed', () => inOneWindow(async () => {
  const s = service();
  for (let i = 0; i < 300; i++) {
    const request = new Request('https://ptillion.test/api/start', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77', 'CF-Connecting-IP': `10.0.0.${i % 250}` } });
    const response = await worker.fetch(withClientAddress(request, new URL(request.url)), s.env, {});
    assert.equal(response.status, 200, `start ${i + 1}`);
  }
  // One address bucket: the forwarded address, never the header the caller sent.
  assert.deepEqual(s.limiterRows(), [300]);
  s.close();
}));

test('launch: the answer address limit holds for players with cookies', () => inOneWindow(async () => {
  const s = service();
  const answer = () => s.call('/api/answer', { runId: randomUUID(), round: 0, answer: 'x' }, { ...SCHOOL, cookie: player() });
  assert.equal((await answer()).status, 404);
  s.sql('UPDATE rate_limits SET count=? WHERE count=1', ANSWER_IP_LIMIT - 1);
  assert.equal((await answer()).status, 404);
  assert.equal((await answer()).status, 429);
  s.close();
}));
