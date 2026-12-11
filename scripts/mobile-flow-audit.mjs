// Mobile acceptance run: seven practice rounds at 390×844, with a long question checked at 390×480.
// Before the run, the answer box is tapped and typed at 390×844 and 375×667; the stage must not scroll.
// Usage: node scripts/mobile-flow-audit.mjs [base URL] [output folder]
// Answers are looked up from the selected Park Tudor questions after the practice run starts.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { grade } from '../src/grading/index.mjs';
import { TIERS, ROUNDS, PREVIEW_MS } from '../public/rules.mjs';
import { checkInstantTyping, checkResultsChrome } from './layout-audit.mjs';

const base = process.argv[2] || 'http://localhost:3051';
const out = process.argv[3] || 'output/mobile-flow';
const local = base.includes('localhost');
const VIEWPORT = { width: 390, height: 844 };
const SHORT_VIEWPORT = { width: 390, height: 480 };
// Phone sizes where a first key at 0 ms used to scroll the stage and clip the scene and score HUD.
const INSTANT_TYPING_VIEWPORTS = [VIEWPORT, { width: 375, height: 667 }];
const LONG_QUESTION_ROUND = 2;
// One round is answered through a menu close whose resume request is held back, as a hosted database would.
const SLOW_RESUME_ROUND = 4;
const SLOW_PAUSE_MS = 400;
const TYPE_DELAY_MS = 10;
const PREVIEW_SKIP_MS = PREVIEW_MS + 100;
const MAX_CONFIRMATIONS = 2;
// Which listed answer to give in each round, by position in the bank: a spread from common to rarest.
const ANSWER_INDEX = [0, 3, 5, 5, 4, 2, 1];

let plannedCorrection = false;
/** Choose a real correctable typo once, then use listed answers and aliases. */
function planRound(prompt, round) {
  if (!plannedCorrection) for (const answer of prompt.answers) {
    const word = /[A-Za-z]{5,}/.exec(answer.answer)?.[0];
    if (!word) continue;
    const variants = [word.slice(0, -1), word.slice(0, -2) + word.at(-1) + word.at(-2)];
    for (const variant of variants) {
      const typed = answer.answer.replace(word, variant);
      const result = grade(typed, prompt);
      if (result.outcome === 'correct' && result.answer === answer.answer) {
        plannedCorrection = true;
        return { prompt: prompt.text, typed, answer: answer.answer, score: TIERS[answer.tier].score };
      }
    }
  }
  const listed = prompt.answers[Math.min(ANSWER_INDEX[round], prompt.answers.length - 1)];
  return { prompt: prompt.text, typed: listed.aliases?.[0] || listed.answer, answer: listed.answer, score: TIERS[listed.tier].score };
}
const bank = new Map(PARK_TUDOR_QUESTIONS.map(question => [question.id, question]));

const gameState = page => page.evaluate(() => JSON.parse(window.render_game_to_text()));
const waitForPhase = (page, phase, timeout = 20000) => page.waitForFunction(wanted => JSON.parse(window.render_game_to_text()).phase === wanted, phase, { timeout });

/** Presses Enter and returns the server's reply to that one submission. */
async function sendAnswer(page) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/answer'), { timeout: 5000 }),
    page.locator('#answer').press('Enter'),
  ]);
  return response.json();
}

/**
 * Opens the menu, taps its close button while the resume is slow, and types the answer before the resume lands.
 * Returns a check to run after Enter: the answer went out once, after the one resume.
 */
async function typeDuringSlowResume(page, text) {
  const log = [];
  const onRequest = r => { if (r.url().includes('/api/pause')) log.push('pause:' + r.postDataJSON().paused); if (r.url().includes('/api/answer')) log.push('answer'); };
  const onResponse = r => { if (r.url().includes('/api/pause')) log.push('pause-landed'); };
  const slow = async route => { await new Promise(resolve => setTimeout(resolve, SLOW_PAUSE_MS)); await route.continue(); };
  await page.locator('#answer').fill('');
  await Promise.all([page.waitForResponse(r => r.url().includes('/api/pause')), page.locator('#menu-btn').tap()]);
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).gate === 'paused');
  page.on('request', onRequest);
  page.on('response', onResponse);
  await page.route('**/api/pause', slow);
  await page.getByRole('button', { name: 'Close menu', exact: true }).tap();
  await page.locator('#answer').tap();
  await page.keyboard.type(text, { delay: TYPE_DELAY_MS });
  const state = await gameState(page);
  assert.equal(state.gate, 'resuming', 'the resume is still in flight while the answer is typed');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'answer', 'the answer box has focus before the resume lands');
  assert.equal(state.draft, text, 'every key typed during the resume is kept');
  return async () => {
    page.off('request', onRequest);
    page.off('response', onResponse);
    await page.unroute('**/api/pause', slow);
    assert.deepEqual(log.slice(0, 3), ['pause:false', 'pause-landed', 'answer'], 'one resume, then the queued answer');
    assert.ok(!log.includes('pause:true'), 'Enter did not reopen the menu');
    assert.equal(await page.locator('#menu-dialog').evaluate(d => d.open), false, 'the menu stays closed');
  };
}

/** Types an answer and submits it, confirming any "did you mean" preview the server asks for. */
async function answerRound(page, round, { slowResume = false } = {}) {
  let afterFirstSend = slowResume ? await typeDuringSlowResume(page, round.typed) : null;
  if (!slowResume) await page.locator('#answer').fill(round.typed);
  let confirmations = 0;
  for (;;) {
    const reply = await sendAnswer(page);
    if (afterFirstSend) { await afterFirstSend(); afterFirstSend = null; }
    assert.ok(!reply.rejected, `"${round.typed}" was rejected for "${round.prompt}": ${reply.message}`);
    if (!reply.correction) return { reply, confirmations };
    confirmations += 1;
    assert.ok(confirmations <= MAX_CONFIRMATIONS, `"${round.typed}" kept asking for confirmation`);
    assert.equal(reply.correction, round.answer, 'the preview names the listed answer');
    await page.waitForFunction(wanted => JSON.parse(window.render_game_to_text()).correction === wanted, reply.correction);
    assert.equal(await page.locator('#answer').inputValue(), reply.correction, 'the answer box shows what will be locked in');
    assert.ok(await page.locator('#answer-status.correction').isVisible(), 'the confirmation prompt is visible');
    await page.waitForFunction(() => !document.getElementById('submit-btn').disabled);
  }
}

async function checkLongQuestion(page) {
  const before = await gameState(page);
  await page.setViewportSize(SHORT_VIEWPORT);
  await page.waitForTimeout(550);
  const card = await page.locator('#prompt-card').boundingBox(), hud = await page.locator('.hud').boundingBox(), dock = await page.locator('#answer-form').boundingBox();
  assert.ok(card.y >= hud.y + hud.height + 10, 'long question is below the HUD');
  assert.ok(card.y + card.height < dock.y - 10, 'long question is above input');
  await page.locator('#prompt-card').evaluate(e => e.scrollTo(0, e.scrollHeight));
  await page.screenshot({ path: out + '/long-question-short-viewport.png' });
  await page.setViewportSize(VIEWPORT);
  await page.waitForTimeout(400);
  const after = await gameState(page);
  assert.ok(before.cameraDepth > 0, 'earlier rounds moved the campus camera');
  assert.ok(Math.abs(after.cameraDepth - before.cameraDepth) < 2, 'keyboard-sized resizes preserve campus camera progress');
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const context = await browser.newContext({ viewport: VIEWPORT, isMobile: true, hasTouch: true });
const page = await context.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text() + ' ' + m.location().url); });
try {
  const instantTyping = [];
  for (const viewport of INSTANT_TYPING_VIEWPORTS) instantTyping.push(await checkInstantTyping(browser, base, viewport, errors));
  await page.goto(base + '/?test=1');
  await page.waitForFunction(() => window.render_game_to_text);
  const [started] = await Promise.all([page.waitForResponse(response => response.url().includes('/api/start')), page.locator('#practice-btn').click()]);
  const run = await started.json();
  const plan = run.prompts.map(({ id }, i) => planRound(bank.get(id), i));
  assert.ok(plannedCorrection, 'the selected practice questions include a correctable typo');
  const expectedScore = plan.reduce((sum, round) => sum + round.score, 0);
  assert.equal(plan.length, ROUNDS, 'the Park Tudor practice bank covers every round');
  let confirmed = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await waitForPhase(page, 'preview');
    if (local) await page.evaluate(ms => window.advanceTime(ms), PREVIEW_SKIP_MS);
    await waitForPhase(page, 'answering');
    assert.equal((await gameState(page)).prompt, plan[i].prompt, `round ${i + 1} serves the selected Park Tudor prompt`);
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: out + `/round-${i + 1}.png` });
    if (i === LONG_QUESTION_ROUND) await checkLongQuestion(page);
    const { reply, confirmations } = await answerRound(page, plan[i], { slowResume: i === SLOW_RESUME_ROUND });
    confirmed += confirmations;
    assert.equal(reply.result.answer, plan[i].answer);
    assert.equal(reply.result.score, plan[i].score);
    await waitForPhase(page, 'landed');
    assert.equal(await page.locator('#round-label').textContent(), `PROMPT ${i + 1} OF ${ROUNDS}`, `the HUD names round ${i + 1} while its result is on screen`);
    await page.locator('#next-btn').click();
  }
  await waitForPhase(page, 'done');
  await page.waitForFunction(() => !document.getElementById('distribution').textContent.includes('Checking'));
  await page.waitForTimeout(800);
  const state = await gameState(page);
  assert.equal(state.results.length, ROUNDS);
  assert.equal(state.score, expectedScore);
  assert.ok(confirmed > 0, 'at least one round went through a "did you mean" confirmation');
  const brand = await page.locator('.result-brand').boundingBox(), menu = await page.locator('#menu-btn').boundingBox();
  assert.ok(brand.x >= menu.x + menu.width + 6 || brand.y >= menu.y + menu.height + 6, 'results brand clears menu');
  assert.equal(await page.locator('#hero').evaluate(e => getComputedStyle(e).opacity), '0', 'the title is hidden behind the results');
  await checkResultsChrome(page, '390×844');
  assert.deepEqual(errors, []);
  await page.screenshot({ path: out + '/results.png' });
  await page.locator('#results').evaluate(sheet => sheet.scrollTo(0, sheet.scrollHeight * .55));
  await page.screenshot({ path: out + '/results-scrolled.png' });
  const report = { ok: true, viewport: '390×844', shortViewport: '390×480', rounds: ROUNDS, score: state.score, expectedScore, confirmations: confirmed, instantTyping, answers: plan.map(r => r.typed), errors };
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ok: true, rounds: ROUNDS, score: state.score, confirmations: confirmed, longQuestionShortViewport: 'pass', instantTyping, resultsChrome: 'pass', errors }));
} finally {
  await browser.close();
}
