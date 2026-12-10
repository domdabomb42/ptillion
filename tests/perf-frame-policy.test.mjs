import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AMBIENT_FRAME_MS, LOW_POWER_FRAME_MS, REDUCED_MOTION_FRAME_MS, repaintIntervalMs, shouldRepaint } from '../public/ocean.mjs';

const source = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const DISPLAY_FRAME_MS = 1000 / 60;

test('camera moves and particles repaint on every display frame', () => {
  assert.equal(repaintIntervalMs({ animating: true }), 0);
  assert.equal(repaintIntervalMs({ animating: true, reduced: true }), 0);
  assert.equal(shouldRepaint({ animating: true, sinceLastPaint: DISPLAY_FRAME_MS }), true);
  assert.equal(shouldRepaint({ animating: true, sinceLastPaint: 0 }), true);
});

test('ambient scenery repaints at half the display rate', () => {
  assert.equal(repaintIntervalMs(), AMBIENT_FRAME_MS);
  assert.equal(shouldRepaint({ sinceLastPaint: DISPLAY_FRAME_MS }), false);
  assert.equal(shouldRepaint({ sinceLastPaint: DISPLAY_FRAME_MS * 2 }), true);
  // A slightly early frame still counts, so jitter never drops the scene to 20 Hz.
  assert.equal(shouldRepaint({ sinceLastPaint: DISPLAY_FRAME_MS * 2 - 2 }), true);
  let paints = 0, lastPaint = -Infinity;
  for (let frame = 0; frame < 60; frame++) {
    const now = frame * DISPLAY_FRAME_MS;
    if (shouldRepaint({ sinceLastPaint: now - lastPaint })) { paints++; lastPaint = now; }
  }
  assert.equal(paints, 30);
});

test('a covered stage never repaints, whatever else is happening', () => {
  assert.equal(shouldRepaint({ covered: true, animating: true, sinceLastPaint: 10_000 }), false);
  assert.equal(shouldRepaint({ covered: true, sinceLastPaint: Infinity }), false);
  assert.equal(shouldRepaint({ covered: false, sinceLastPaint: Infinity }), true);
});

test('reduced motion idles far below the ambient rate', () => {
  assert.equal(repaintIntervalMs({ reduced: true }), REDUCED_MOTION_FRAME_MS);
  assert.ok(REDUCED_MOTION_FRAME_MS > AMBIENT_FRAME_MS * 4);
  assert.equal(shouldRepaint({ reduced: true, sinceLastPaint: AMBIENT_FRAME_MS * 2 }), false);
  assert.equal(shouldRepaint({ reduced: true, sinceLastPaint: REDUCED_MOTION_FRAME_MS }), true);
});

test('low-power mode keeps its 20 Hz cap above the ambient interval', () => {
  assert.equal(LOW_POWER_FRAME_MS, 50);
  assert.equal(shouldRepaint({ sinceLastPaint: LOW_POWER_FRAME_MS }), true);
});

test('the frame loop does no forced layout and no per-frame glow', () => {
  const ocean = source('ocean.mjs');
  const tick = ocean.slice(ocean.indexOf('  tick(now)'), ocean.indexOf('  /** Paints the canvas'));
  assert.ok(tick.length > 0);
  assert.ok(!/offsetHeight|offsetWidth|getBoundingClientRect|getElementById/.test(tick));
  const syncDom = ocean.slice(ocean.indexOf('  syncDom()'));
  assert.ok(!/offsetHeight|offsetWidth|getBoundingClientRect|getElementById|\.style\./.test(syncDom));
  const actors = source('campus-actors.mjs');
  const drawActors = actors.slice(actors.indexOf('export function drawActors'));
  assert.ok(!/shadowBlur|measureText/.test(drawActors));
});

test('timer updates stay off the document root', () => {
  const app = source('app.mjs');
  assert.ok(!/documentElement\.style\.setProperty\('--(time|urgency)'/.test(app));
  assert.ok(app.includes("setVar(timeScope,'--time'"));
  assert.ok(app.includes("setVar(urgencyScope,'--urgency'"));
  assert.ok(app.includes('scene.setCovered(covered)'));
});

test('hooks used by the audit scripts are still exposed', () => {
  const app = source('app.mjs');
  assert.ok(app.includes('window.render_game_to_text='));
  assert.ok(app.includes('window.advanceTime='));
});
