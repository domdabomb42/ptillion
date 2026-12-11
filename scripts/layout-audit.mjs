// Layout checks shared by the browser audits. This file is a module of helpers; the audits that run are
// browser-audit.mjs and mobile-flow-audit.mjs.
import assert from 'node:assert/strict';
import { PREVIEW_MS } from '../public/rules.mjs';

const PREVIEW_SKIP_MS = PREVIEW_MS + 100;
// Long enough for the answer dock's rise animation and any scroll the browser starts for the caret to finish.
const SETTLE_MS = 900;
const CONTROLS = ['menu-btn', 'mute-btn', 'settings-btn', 'wardrobe-btn'];

const phaseIs = (page, phase) => page.waitForFunction(wanted => JSON.parse(window.render_game_to_text()).phase === wanted, phase, { timeout: 20000 });

/**
 * On the results screen the fixed controls and the companion must stay off the scrolling sheet's content,
 * wherever the sheet is scrolled to, and the controls must still be clickable.
 */
export async function checkResultsChrome(page, label) {
  const measure = () => page.evaluate(controls => {
    const sheet = document.getElementById('results'), style = getComputedStyle(sheet), box = sheet.getBoundingClientRect();
    const px = name => parseFloat(style[name]) || 0;
    // Text and rows live inside the side padding; the vertical padding scrolls with them.
    const content = { left: box.left + px('borderLeftWidth') + px('paddingLeft'), right: box.right - px('borderRightWidth') - px('paddingRight'), top: box.top + px('borderTopWidth'), bottom: box.bottom - px('borderBottomWidth') };
    const scrollport = { left: box.left + px('borderLeftWidth'), right: box.right - px('borderRightWidth'), top: content.top, bottom: content.bottom };
    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const shown = element => { const r = element.getBoundingClientRect(), s = getComputedStyle(element); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const report = { controls: {}, mascot: null, scrollTop: sheet.scrollTop };
    for (const id of controls) {
      const element = document.getElementById(id), r = element.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      report.controls[id] = { shown: shown(element), onContent: overlaps(r, content), inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, reachable: Boolean(top && element.contains(top)) };
    }
    const mascot = document.getElementById('mascot');
    report.mascot = { shown: shown(mascot), onSheet: overlaps(mascot.getBoundingClientRect(), scrollport) };
    return report;
  }, CONTROLS);
  const check = (report, where) => {
    for (const [id, control] of Object.entries(report.controls)) {
      assert.equal(control.shown, true, `${label}, ${where}: #${id} is still offered on the results screen`);
      assert.equal(control.inView, true, `${label}, ${where}: #${id} is inside the viewport`);
      assert.equal(control.reachable, true, `${label}, ${where}: #${id} can be clicked`);
      assert.equal(control.onContent, false, `${label}, ${where}: #${id} covers results content`);
    }
    assert.ok(!report.mascot.shown || !report.mascot.onSheet, `${label}, ${where}: the companion sits on the results sheet`);
  };
  // The companion eases to its place; give it time to arrive before measuring.
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('#results').evaluate(sheet => sheet.scrollTo(0, 0));
  check(await measure(), 'top of the sheet');
  await page.locator('#results').evaluate(sheet => sheet.scrollTo(0, sheet.scrollHeight / 2));
  check(await measure(), 'middle of the sheet');
  await page.locator('#results').evaluate(sheet => sheet.scrollTo(0, sheet.scrollHeight));
  check(await measure(), 'end of the sheet');
  await page.locator('#results').evaluate(sheet => sheet.scrollTo(0, 0));
}

/**
 * Starts a practice round in a fresh touch context, taps the answer, and types immediately.
 * The dock must stay still and the root document must not scroll.
 */
export async function checkInstantTyping(browser, base, viewport, errors) {
  const label = `${viewport.width}x${viewport.height}`;
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text() + ' ' + m.location().url); });
    await page.goto(base + '/?test=1');
    await page.waitForFunction(() => window.render_game_to_text);
    await page.locator('#practice-btn').click();
    await phaseIs(page, 'preview');
    if (base.includes('localhost')) await page.evaluate(ms => window.advanceTime(ms), PREVIEW_SKIP_MS);
    await phaseIs(page, 'answering');
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'answer', `${label}: touch rounds do not autofocus`);
    await page.locator('#answer').tap();
    // No wait here: the first key lands as soon as the tap focuses the answer.
    await page.keyboard.type('ab');
    await page.waitForTimeout(SETTLE_MS);
    const stage = await page.evaluate(() => {
      const hud = document.querySelector('.hud').getBoundingClientRect(), canvas = document.getElementById('ocean').getBoundingClientRect();
      return { draft: document.getElementById('answer').value, gameScroll: document.getElementById('game').scrollTop, pageScroll: document.scrollingElement.scrollTop, hudTop: hud.top, canvasTop: canvas.top };
    });
    assert.equal(stage.draft, 'ab', `${label}: the keys typed at 0 ms reach the answer box`);
    assert.equal(stage.gameScroll, 0, `${label}: typing at 0 ms scrolled the stage by ${stage.gameScroll}px`);
    assert.equal(stage.pageScroll, 0, `${label}: typing at 0 ms scrolled the page`);
    assert.ok(stage.hudTop >= 0, `${label}: the score HUD is clipped (top ${stage.hudTop})`);
    assert.equal(stage.canvasTop, 0, `${label}: the scene is clipped`);
    return label;
  } finally {
    await context.close();
  }
}
