import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answerGate, gateNotice, createPauseSync, createRectCache, keepsClock, enterAction, queuedEnter, strayKey, roundLabel } from '../public/round-state.mjs';
import { heroOpacity, showsScenePlate, companionSpot, STAGE_RAIL_PX, STAGE_RAIL_MIN_WIDTH } from '../public/ocean.mjs';
import { iconFor } from '../public/presentation.mjs';
import { TIERS } from '../public/rules.mjs';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const open = { phase: 'answering', now: 10_000, roundStart: 9_000, hasText: true };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test('the answer window accepts a submission only when the clock is truly running', () => {
  assert.deepEqual(answerGate(open), { state: 'open', canSubmit: true, countdown: 0 });
  assert.equal(answerGate({ ...open, hasText: false }).state, 'empty');
  assert.equal(answerGate({ ...open, busy: true }).state, 'busy');
  assert.equal(answerGate({ ...open, paused: true }).state, 'paused');
  assert.equal(answerGate({ ...open, resuming: true }).state, 'resuming');
  assert.equal(answerGate({ ...open, phase: 'preview' }).state, 'inactive');
  for (const closed of [{ hasText: false }, { busy: true }, { paused: true }, { resuming: true }, { phase: 'preview' }, { phase: 'landed' }]) {
    assert.equal(answerGate({ ...open, ...closed }).canSubmit, false, JSON.stringify(closed));
  }
});

test('a restarted countdown closes the window and reopens the moment it ends', () => {
  const restarting = answerGate({ ...open, now: 7_100 });
  assert.deepEqual(restarting, { state: 'countdown', canSubmit: false, countdown: 2 });
  assert.equal(answerGate({ ...open, now: 8_999 }).countdown, 1);
  assert.equal(answerGate({ ...open, now: 8_999 }).canSubmit, false);
  assert.equal(answerGate({ ...open, now: 9_000 }).canSubmit, true);
  // Pausing outranks the countdown: the player is told about the cause they can act on.
  assert.equal(answerGate({ ...open, now: 7_100, paused: true }).state, 'paused');
});

test('every closed state a player can see has a truthful notice', () => {
  assert.match(gateNotice(answerGate({ ...open, now: 7_100 })), /2/);
  assert.ok(gateNotice(answerGate({ ...open, resuming: true })).length > 0);
  assert.equal(gateNotice(answerGate(open)), '');
  assert.equal(gateNotice(answerGate({ ...open, hasText: false })), '');
});

test('closing the guide twice sends exactly one resume', async () => {
  const sent = [];
  let covered = true;
  const pause = createPauseSync({ desired: () => covered, send: async target => { sent.push(target); } });
  await pause.sync();
  assert.deepEqual(sent, [true]);
  assert.equal(pause.paused, true);
  covered = false;
  // Escape closes the guide and the toggle event fires for the same close.
  const first = pause.sync(), second = pause.sync();
  assert.equal(pause.blocked, true, 'the round stays blocked while the resume is in flight');
  await Promise.all([first, second]);
  assert.deepEqual(sent, [true, false]);
  assert.equal(pause.blocked, false);
  await pause.sync();
  assert.deepEqual(sent, [true, false], 'nothing is sent when the server already agrees');
});

test('a menu reopened while the resume is in flight ends paused', async () => {
  const sent = [], gates = [];
  let covered = true;
  const pause = createPauseSync({ desired: () => covered, send: target => { sent.push(target); const gate = deferred(); gates.push(gate); return gate.promise; } });
  const running = pause.sync();
  covered = false;
  void pause.sync();
  gates[0].resolve();
  await settle();
  assert.deepEqual(sent, [true, false]);
  covered = true;
  void pause.sync();
  gates[1].resolve();
  await settle();
  assert.deepEqual(sent, [true, false, true]);
  assert.equal(pause.blocked, true);
  gates[2].resolve();
  await running;
  assert.equal(pause.paused, true);
  assert.equal(pause.pending, false);
});

test('a failed resume stays blocked, reports once, and can be retried', async () => {
  const errors = [], changes = [];
  let covered = true, failing = false;
  const pause = createPauseSync({
    desired: () => covered,
    send: async () => { if (failing) throw new Error('offline'); },
    onSettle: value => { assert.equal(pause.pending, false, 'callbacks see the settled state'); changes.push(value); },
    onError: target => errors.push(target),
  });
  await pause.sync();
  covered = false; failing = true;
  await pause.sync();
  assert.deepEqual(errors, [false]);
  assert.equal(pause.blocked, true, 'the server still holds the pause, so answers stay closed');
  assert.equal(pause.failed, true);
  const stalled = answerGate({ ...open, resuming: true, stalled: pause.failed });
  assert.equal(stalled.canSubmit, false);
  assert.match(gateNotice(stalled), /Could not resume/);
  failing = false;
  await pause.sync();
  assert.equal(pause.blocked, false);
  assert.equal(pause.failed, false);
  assert.deepEqual(changes, [true, false]);
});

test('the simulated clock survives a state refresh inside one round only', () => {
  const round = { runId: 'a', round: 2 };
  assert.equal(keepsClock(round, { runId: 'a', round: 2 }), true);
  assert.equal(keepsClock(round, { runId: 'a', round: 3 }), false);
  assert.equal(keepsClock(round, { runId: 'b', round: 2 }), false);
  assert.equal(keepsClock(null, round), false);
});

test('the answer box rectangle is cached briefly and can be dropped at once', () => {
  let stamp = 0, measured = 0;
  const cache = createRectCache({ measure: () => ({ id: ++measured }), ttlMs: 400, clock: () => stamp });
  assert.equal(cache.get().id, 1);
  stamp = 399;
  assert.equal(cache.get().id, 1);
  cache.reset();
  assert.equal(cache.get().id, 2, 'a reset forces a fresh measurement inside the time limit');
  stamp = 900;
  assert.equal(cache.get().id, 3);
});

test('the app drops the cached answer box when the answering phase starts', () => {
  const app = source('public/app.mjs');
  const setPhase = app.slice(app.indexOf('function setPhase('), app.indexOf('function applySettings('));
  assert.match(setPhase, /value==='answering'\)answerRect\.reset\(\)/);
  assert.ok(!app.includes('getBoundingClientRect();\n    answerRectAt'), 'the hand-rolled cache is gone');
});

test('the app pauses and resumes through one synchroniser', () => {
  const app = source('public/app.mjs');
  assert.ok(app.includes('createPauseSync('));
  assert.equal(app.split("api('pause'").length - 1, 1, 'the synchroniser is the only caller of the pause endpoint');
  assert.ok(!/function resumeGame|function pauseGame/.test(app));
});

test('the title is shown on the start screen only', () => {
  assert.equal(heroOpacity('intro'), '1');
  for (const phase of ['preview', 'answering', 'plunge', 'landed', 'done']) assert.equal(heroOpacity(phase), '0', phase);
  const css = source('public/style.css');
  assert.ok(css.includes('body:not([data-phase="intro"]) .hero-word>span{animation-play-state:paused}'), 'hidden letters stop animating');
  // The canvas scene plate sits where the results panel prints its own scene line.
  assert.equal(showsScenePlate('done'), false);
  for (const phase of ['intro', 'preview', 'answering', 'plunge', 'landed']) assert.equal(showsScenePlate(phase), true, phase);
});

test('tier icons carry enough pixels for the landing icon on a 3x phone', () => {
  const css = source('public/style.css');
  const cssPx = Math.max(...[...css.matchAll(/\.land-icon\{[^}]*?width:(\d+)px/g)].map(match => Number(match[1])));
  assert.equal(cssPx, 88);
  const needed = cssPx * 3;
  for (const tier of [...Object.keys(TIERS), 'miss']) {
    const png = readFileSync(new URL('../public/assets/' + iconFor(tier), import.meta.url));
    const longest = Math.max(png.readUInt32BE(16), png.readUInt32BE(20));
    assert.ok(longest >= needed, `${iconFor(tier)} is ${longest}px on its longest side; ${needed} needed`);
  }
  assert.match(source('scripts/build.mjs'), /TIER_ICON_BOX=264\b/);
});

test('the mobile flow audit confirms a "did you mean" preview before waiting for the landing', () => {
  const audit = source('scripts/mobile-flow-audit.mjs');
  assert.ok(audit.includes('correction'), 'the audit reads the pending correction');
  assert.ok(!audit.includes("'Bass'"), 'answers from the retired sample bank are gone');
});

test('Enter pressed while the resume is in flight is queued, and a stalled resume is retried', () => {
  assert.equal(enterAction(answerGate(open)), 'submit');
  assert.equal(enterAction(answerGate({ ...open, resuming: true })), 'queue');
  assert.equal(enterAction(answerGate({ ...open, resuming: true, hasText: false })), 'queue', 'the text is judged when the round is back');
  assert.equal(enterAction(answerGate({ ...open, resuming: true, stalled: true })), 'retry');
  for (const closed of [{ paused: true }, { hasText: false }, { busy: true }, { now: 7_100 }, { phase: 'preview' }, { phase: 'landed' }]) {
    assert.equal(enterAction(answerGate({ ...open, ...closed })), 'none', JSON.stringify(closed));
  }
});

test('a queued Enter is sent once the round is back and never while it is closed', () => {
  assert.equal(queuedEnter(answerGate({ ...open, resuming: true })), 'keep');
  assert.equal(queuedEnter(answerGate(open)), 'submit');
  // A resume that hands back a restarted countdown holds the answer until the clock runs again.
  assert.equal(queuedEnter(answerGate({ ...open, now: 7_100 })), 'keep');
  assert.equal(queuedEnter(answerGate({ ...open, now: 9_000 })), 'submit');
  assert.equal(queuedEnter(answerGate({ ...open, busy: true })), 'keep');
  for (const gone of [{ resuming: true, stalled: true }, { paused: true }, { hasText: false }, { phase: 'preview' }, { phase: 'landed' }]) {
    assert.equal(queuedEnter(answerGate({ ...open, ...gone })), 'drop', JSON.stringify(gone));
  }
});

test('a queued Enter survives a slow resume and is dropped by a failed one', async () => {
  for (const fails of [false, true]) {
    const gate = deferred();
    let covered = true, first = true;
    const pause = createPauseSync({ desired: () => covered, send: () => { if (first) { first = false; return Promise.resolve(); } return gate.promise; } });
    await pause.sync();
    covered = false;
    const resume = pause.sync();
    const live = () => answerGate({ ...open, paused: pause.blocked && covered, resuming: pause.blocked && !covered, stalled: pause.failed && pause.paused && !covered });
    assert.equal(enterAction(live()), 'queue');
    assert.equal(queuedEnter(live()), 'keep');
    if (fails) gate.reject(new Error('offline')); else gate.resolve();
    await resume;
    assert.equal(queuedEnter(live()), fails ? 'drop' : 'submit');
    assert.equal(enterAction(live()), fails ? 'retry' : 'submit');
  }
});

test('the status line says a queued answer is waiting, and how to recover a stalled resume', () => {
  const resuming = answerGate({ ...open, resuming: true });
  assert.notEqual(gateNotice(resuming, { queued: true }), gateNotice(resuming));
  assert.match(gateNotice(resuming, { queued: true }), /answer/);
  assert.equal(gateNotice(answerGate(open), { queued: true }), '');
  assert.match(gateNotice(answerGate({ ...open, resuming: true, stalled: true })), /Enter/);
});

test('keys pressed outside the answer box while the round comes back go to the answer box', () => {
  const resuming = { state: 'resuming', inAnswer: false, modified: false };
  assert.equal(strayKey({ ...resuming, key: 'Enter' }), 'enter');
  for (const key of ['g', 'G', ' ', '7', 'é']) assert.equal(strayKey({ ...resuming, key }), 'type', key);
  for (const key of ['Tab', 'Escape', 'Shift', 'ArrowLeft', 'F5']) assert.equal(strayKey({ ...resuming, key }), 'pass', key);
  assert.equal(strayKey({ ...resuming, key: 'r', modified: true }), 'pass', 'shortcuts are left alone');
  assert.equal(strayKey({ ...resuming, key: 'Enter', inAnswer: true }), 'pass', 'the answer box handles its own keys');
  for (const state of ['open', 'paused', 'stalled', 'countdown', 'inactive', 'empty', 'busy']) {
    assert.equal(strayKey({ ...resuming, state, key: 'Enter' }), 'pass', state);
    assert.equal(strayKey({ ...resuming, state, key: 'g' }), 'pass', state);
  }
});

test('the app returns focus to the answer box when the stage is uncovered, before the resume lands', () => {
  const app = source('public/app.mjs');
  const cover = app.slice(app.indexOf('function syncStageCover('), app.indexOf('const wait='));
  assert.ok(cover.indexOf('focusAnswer()') > -1, 'closing a dialog or the guide focuses the answer box');
  assert.ok(cover.indexOf('focusAnswer()') < cover.indexOf('pauseSync.sync()'), 'focus moves before the resume request is sent');
  assert.match(app, /addEventListener\('keydown',[^\n]*strayKey\([^\n]*,true\)/, 'stray keys are caught in the capture phase, ahead of the menu button');
});

test('both browser audits fail on console errors and exercise a slow resume', () => {
  const mobile = source('scripts/mobile-flow-audit.mjs'), desktop = source('scripts/browser-audit.mjs');
  for (const audit of [mobile, desktop]) {
    assert.match(audit, /\.on\('pageerror'/);
    assert.match(audit, /\.on\('console'/);
  }
  assert.match(desktop, /SLOW_PAUSE_MS\s*=\s*400\b/);
  assert.match(desktop, /route\([^\n]*api\/pause/);
});

// Owner decision 2026-12-10: the campus scene should show, evenly dimmed, behind the results.
// The floor keeps the backing dark enough for the chart and text to stay readable.
test('the results panel backing dims the scene enough to keep the dive chart readable', () => {
  const css = source('public/style.css');
  const MIN_BACKING_ALPHA = 0.8;
  const rules = [...css.matchAll(/(?:^|[}\s])\.results\{[^}]*?background:([^;}]+)/g)].map(match => match[1]);
  assert.ok(rules.length > 0);
  // The last rule wins the cascade; every stop of its gradient must hold the floor.
  const stops = [...rules.at(-1).matchAll(/#[0-9a-f]{6}([0-9a-f]{2})?/gi)];
  assert.ok(stops.length > 0);
  for (const [colour, alpha] of stops) {
    assert.ok(colour.toLowerCase().startsWith('#050a14'), `${colour} keeps the panel's ink colour`);
    assert.ok((alpha ? parseInt(alpha, 16) / 255 : 1) >= MIN_BACKING_ALPHA, `${colour} is too see-through`);
  }
  assert.ok(stops.some(([, alpha]) => alpha && parseInt(alpha, 16) < 255), 'a trace of the scene still shows, as before');
});

test('the dive chart axis labels meet WCAG AA against the results panel', () => {
  const css = source('public/style.css');
  const AA_NORMAL_TEXT = 4.5, INK = [0x05, 0x0a, 0x14];
  const rule = [...css.matchAll(/\.chart-grid>span\{[^}]*?[;{]color:([^;}]+)/g)].at(-1)[1];
  const hex = rule.startsWith('var(') ? css.match(new RegExp(rule.slice(4, -1) + ':(#[0-9a-f]{6,8})', 'i'))[1] : rule;
  assert.match(hex, /^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
  const alpha = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;
  const shown = [1, 3, 5].map((at, i) => parseInt(hex.slice(at, at + 2), 16) * alpha + INK[i] * (1 - alpha));
  const luminance = rgb => rgb.map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const ratio = (luminance(shown) + .05) / (luminance(INK) + .05);
  assert.ok(ratio >= AA_NORMAL_TEXT, `axis labels are ${ratio.toFixed(2)}:1`);
});

test('the HUD names the round whose prompt or result is on screen', () => {
  const result = round => ({ round, score: 30 });
  const played = count => Array.from({ length: count }, (_, i) => result(i));
  assert.equal(roundLabel({ game: null, phase: 'intro' }), 'START');
  assert.equal(roundLabel({ game: { round: 0, roundStart: 5_000, completed: false, results: [] }, phase: 'preview' }), 'PROMPT 1 OF 7');
  assert.equal(roundLabel({ game: { round: 4, roundStart: 5_000, completed: false, results: played(4) }, phase: 'answering' }), 'PROMPT 5 OF 7');
  // Once round 5 is scored the server already points at round 6; the answer flying and its result still belong to round 5.
  const scored = { round: 5, roundStart: null, completed: false, results: played(5) };
  assert.equal(roundLabel({ game: scored, phase: 'answering' }), 'PROMPT 5 OF 7');
  assert.equal(roundLabel({ game: scored, phase: 'plunge' }), 'PROMPT 5 OF 7');
  assert.equal(roundLabel({ game: scored, phase: 'landed' }), 'PROMPT 5 OF 7');
  assert.equal(roundLabel({ game: { ...scored, round: 5, roundStart: 9_000 }, phase: 'preview' }), 'PROMPT 6 OF 7');
  // The last result keeps its own number until the results sheet replaces it.
  const finished = { round: 7, roundStart: null, completed: true, results: played(7) };
  assert.equal(roundLabel({ game: finished, phase: 'plunge' }), 'PROMPT 7 OF 7');
  assert.equal(roundLabel({ game: finished, phase: 'landed' }), 'PROMPT 7 OF 7');
  assert.equal(roundLabel({ game: finished, phase: 'done' }), 'DIVE COMPLETE');
  // A timed-out round is scored as a miss and is still that round's result.
  assert.equal(roundLabel({ game: { round: 1, roundStart: null, completed: false, results: [{ round: 0, score: 0 }] }, phase: 'landed' }), 'PROMPT 1 OF 7');
  assert.equal(roundLabel({ game: { round: 0, roundStart: null, completed: false, results: [] }, phase: 'preview' }), 'PROMPT 1 OF 7');
  const app = source('public/app.mjs');
  assert.ok(app.includes("setText($('round-label'),roundLabel({game,phase"), 'the HUD label is written from roundLabel');
});

test('the results sheet covers the whole stage, so the companion is hidden there at every size', () => {
  const css = source('public/style.css');
  // The rail still insets the stage controls during play; the script reads the same numbers.
  assert.ok(css.includes(`@media(min-width:${STAGE_RAIL_MIN_WIDTH}px){:root{--stage-rail:${STAGE_RAIL_PX}px}}`));
  const chrome = css.slice(css.lastIndexOf('/* Results screen chrome.'));
  assert.match(chrome, /(?:^|[}\s])\.results\{inset:0;/, 'no strip of the scene is left beside or below the sheet');
  assert.match(chrome, /\.mascot\[data-parked="true"\]\{display:none\}/);
  for (const [width, height] of [[1288, 682], [1440, 900], [1920, 1080], [390, 844], [375, 667], [768, 1024]]) {
    for (const size of [115, 140]) assert.equal(companionSpot({ phase: 'done', width, height, score: 250, size }).shown, false, `${width}x${height}`);
  }
  // During play nothing changes: the companion crosses the stage with the score and is always shown.
  for (const phase of ['intro', 'preview', 'answering', 'plunge', 'landed']) {
    for (const width of [375, 390, 1440]) {
      const start = companionSpot({ phase, width, height: 800, score: 0, size: 115 }), end = companionSpot({ phase, width, height: 800, score: 9_999, size: 115 });
      assert.equal(start.shown, true, phase);
      assert.ok(Math.abs(start.x - width * .15) < 1e-6 && Math.abs(end.x - width * .85) < 1e-6, phase);
    }
  }
  assert.equal(companionSpot({ phase: 'intro', width: 390, height: 800, score: 0, size: 115 }).y, 800 * .67);
  assert.equal(companionSpot({ phase: 'landed', width: 390, height: 800, score: 0, size: 115 }).y, 800 * .77);
  assert.equal(companionSpot({ phase: 'answering', width: 390, height: 800, score: 0, size: 115 }).y, 800 * .69);
});

test('the stage follows the visual viewport without fighting native focus scrolling', () => {
  const css = source('public/style.css');
  const stage = [...css.matchAll(/(?:^|[}\s])#game\{([^}]*)\}/g)].map(match => match[1]).join(';');
  assert.match(stage, /overflow:hidden;overflow:clip/, 'hidden stays as the fallback for browsers without clip');
  assert.match(stage, /top:var\(--visual-top\);left:var\(--visual-left\);width:var\(--vw\);height:var\(--vh\)/);
  const app = source('public/app.mjs');
  assert.doesNotMatch(app, /pinStage|scrollTo\(0,0\)/);
  assert.match(app, /visualViewport\?\.addEventListener\('resize',viewport\)/);
  assert.match(app, /visualViewport\?\.addEventListener\('scroll',viewport\)/);
  assert.match(app, /if\(!touchDevice&&phase==='answering'/);
  for (const call of app.match(/\$\('answer'\)\.focus\([^)]*\)/g)) assert.equal(call, "$('answer').focus({preventScroll:true})");
});

test('the results screen keeps its controls in a bar above the scrolling sheet, phones included', () => {
  const css = source('public/style.css');
  const phone = css.slice(css.lastIndexOf('/* Results screen chrome.'));
  assert.ok(phone.length > 0 && css.includes('/* Results screen chrome.'));
  const bar = Number(phone.match(/--results-bar:(\d+)px/)[1]);
  assert.match(phone, /@media\(max-width:699px\)\{/);
  assert.match(phone, /\.results\{[^}]*border-top:var\(--results-bar\) solid #050a14/, 'the bar is outside the scrolling area');
  const top = Number(phone.match(/body\[data-phase="done"\] \.utility\{[^}]*top:(\d+)px/)[1]);
  const CONTROL_HEIGHT = 30;
  assert.ok(top + CONTROL_HEIGHT <= bar, 'the controls fit inside the bar');
  assert.match(phone, /body\[data-phase="done"\] \.utility\{[^}]*flex-direction:row/);
  assert.doesNotMatch(phone, /(mute-btn|settings-btn|wardrobe-btn|menu-btn)[^{}]*\{[^}]*display:none/, 'no control is hidden to make room');
});
