// Simulated visual viewport events verify layout math. Real iOS/Android keyboard checks remain necessary.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const base = process.argv[2] || 'http://localhost:3051';
const cases = [
  { height: 350, width: 390, top: 350, left: 0, event: 'resize' },
  { height: 250, width: 374, top: 420, left: 8, event: 'scroll' },
  { height: 300, width: 390, top: 380, left: 0, event: 'resize' },
  { height: 844, width: 390, top: 0, left: 0, event: 'scroll' },
  { height: 280, width: 700, top: 190, left: 20, event: 'resize' },
  { height: 350, width: 390, top: 350, left: 0, event: 'resize' },
];

async function run(engine, name) {
  let browser;
  try { browser = await engine.launch({ headless: true, ...(name === 'Chromium' ? { channel: 'chrome' } : {}) }); }
  catch (error) {
    if (name === 'WebKit' && /Executable doesn't exist|browserType.launch/.test(error.message)) {
      console.log('WebKit unavailable: browser binary not installed'); return;
    }
    throw error;
  }
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => {
      const visual = new EventTarget();
      Object.assign(visual, { width: 390, height: 844, offsetTop: 0, offsetLeft: 0 });
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: visual });
      window.__testVisual = visual;
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base + '/?test=1');
    await page.waitForFunction(() => window.render_game_to_text);
    await page.getByRole('button', { name: /PRACTICE/i }).click();
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'preview');
    await page.evaluate(() => window.advanceTime(2600));
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'answering');
    assert.equal(await page.evaluate(() => document.activeElement?.id), '', `${name}: touch rounds do not autofocus`);
    for (const item of cases) {
      const result = await page.evaluate(({ height, width, top, left, event }) => {
        Object.assign(window.__testVisual, { height, width, offsetTop: top, offsetLeft: left });
        window.__testVisual.dispatchEvent(new Event(event));
        const rect = selector => {
          const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
          return { x, y, width, height };
        };
        return { game: rect('#game'), card: rect('#prompt-card'), input: rect('#answer'), go: rect('#submit-btn'), timer: rect('.timer'), dock: rect('#answer-form'), compact: document.documentElement.classList.contains('compact-viewport'), rootScroll: [document.documentElement.scrollTop, document.body.scrollTop], camera: JSON.parse(window.render_game_to_text()).cameraDepth };
      }, item);
      const bottom = item.top + item.height, right = item.left + item.width;
      assert.ok(Math.abs(result.game.y - item.top) < 1 && Math.abs(result.game.x - item.left) < 1, `${name}: visual offset`);
      assert.ok(Math.abs(result.game.height - item.height) < 1 && Math.abs(result.game.width - item.width) < 1, `${name}: visual dimensions`);
      for (const [label, box] of [['input', result.input], ['GO', result.go], ['timer', result.timer]]) {
        assert.ok(box.y >= item.top && box.y + box.height <= bottom, `${name}: ${label} above keyboard at ${item.height}px`);
        assert.ok(box.x >= item.left && box.x + box.width <= right, `${name}: ${label} inside viewport width`);
      }
      assert.ok(result.card.y + result.card.height <= result.dock.y - 4, `${name}: question stays above answer dock at ${item.height}px`);
      assert.equal(result.compact, item.height < 520, `${name}: compact layout follows visual height`);
      assert.deepEqual(result.rootScroll, [0, 0], `${name}: root stays still`);
    }
    await page.locator('#answer').tap();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'answer', `${name}: tap focuses input`);
    await page.locator('#answer').fill('test');
    assert.equal(await page.locator('#answer').inputValue(), 'test');
    assert.deepEqual(errors, [], `${name}: no page errors`);
    await context.close();
    console.log(`${name}: simulated viewport resize/scroll, 250-350px keyboard heights, offsets, dismissal and reopening passed`);
  } finally { await browser.close(); }
}

await run(chromium, 'Chromium');
await run(webkit, 'WebKit');
