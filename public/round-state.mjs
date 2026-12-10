// Pure round-state rules for the answer window. No DOM and no network, so they run under node --test.

const ANSWERING = 'answering';
const MS_PER_SECOND = 1000;

/**
 * Says whether the answer window accepts a submission right now, and why not when it does not.
 * The GO button, the Enter key and the status line all read this one answer.
 */
export function answerGate({ phase, paused = false, resuming = false, stalled = false, busy = false, now, roundStart, hasText = false }) {
  const closed = (state, countdown = 0) => ({ state, canSubmit: false, countdown });
  if (phase !== ANSWERING) return closed('inactive');
  if (paused) return closed('paused');
  if (stalled) return closed('stalled');
  if (resuming) return closed('resuming');
  if (now < roundStart) return closed('countdown', Math.max(1, Math.ceil((roundStart - now) / MS_PER_SECOND)));
  if (busy) return closed('busy');
  if (!hasText) return closed('empty');
  return { state: 'open', canSubmit: true, countdown: 0 };
}

/** The line shown above the answer box while the window is closed for a reason the player cannot see. */
export function gateNotice(gate, { queued = false } = {}) {
  if (gate.state === 'stalled') return 'Could not resume. Press Enter or reopen the menu to try again.';
  if (gate.state === 'resuming') return queued ? 'resuming your dive… your answer goes in next' : 'resuming your dive…';
  if (gate.state === 'countdown') return `the clock restarts in ${gate.countdown}`;
  return '';
}

/**
 * What Enter does right now. While the resume request is in flight the press is queued, so it is never lost
 * and never lands on whatever the browser focused when the menu closed. A stalled resume is retried.
 */
export function enterAction(gate) {
  if (gate.canSubmit) return 'submit';
  if (gate.state === 'resuming') return 'queue';
  if (gate.state === 'stalled') return 'retry';
  return 'none';
}

const HOLDS_QUEUED_ENTER = new Set(['resuming', 'countdown', 'busy']);

/** What becomes of a queued Enter: sent when the window opens, kept while the round is coming back, dropped otherwise. */
export function queuedEnter(gate) {
  if (gate.canSubmit) return 'submit';
  return HOLDS_QUEUED_ENTER.has(gate.state) ? 'keep' : 'drop';
}

/**
 * Where a key pressed outside the answer box goes while the resume is in flight: 'enter' queues a submission,
 * 'type' moves focus to the answer box so the character lands there, 'pass' leaves the key alone.
 */
export function strayKey({ state, key, modified = false, inAnswer = false }) {
  if (inAnswer || modified || state !== 'resuming' || typeof key !== 'string') return 'pass';
  if (key === 'Enter') return 'enter';
  return [...key].length === 1 ? 'type' : 'pass';
}

/** A refreshed state for the round already on screen keeps the simulated test clock; a new round resets it. */
export function keepsClock(previous, next) {
  return Boolean(previous && next) && previous.runId === next.runId && previous.round === next.round;
}

/**
 * Keeps the server's pause flag equal to what the page wants, one request at a time.
 * Any number of sync() calls while a request is in flight share that request, so one close sends one resume.
 */
export function createPauseSync({ desired, send, onSettle, onError }) {
  let actual = false, inFlight = false, failed = false, current = Promise.resolve();
  async function run() {
    // Set and cleared synchronously, so a run that needs no request never looks pending.
    inFlight = true;
    failed = false;
    let failure = null, changed = false;
    while (!failure && Boolean(desired()) !== actual) {
      const target = !actual;
      try {
        await send(target);
        actual = target;
        changed = true;
      } catch (error) {
        failure = { target, error };
      }
    }
    // Callbacks run after the flag clears, so they already see the settled state.
    inFlight = false;
    failed = Boolean(failure);
    if (failure) onError?.(failure.target, failure.error);
    else if (changed) onSettle?.(actual);
  }
  return {
    /** The server holds the pause. */
    get paused() { return actual; },
    /** A pause or resume request is in flight. */
    get pending() { return inFlight; },
    /** The round clock must not run and answers must not be sent. */
    get blocked() { return actual || inFlight; },
    /** The last request failed and nothing has been retried since. */
    get failed() { return failed; },
    sync() {
      if (!inFlight) current = run();
      return current;
    },
    /** Adopt a pause state learned elsewhere, such as a restored run. */
    reset(value = false) { actual = Boolean(value); failed = false; },
  };
}

/** Caches one layout measurement for a short time; reset() drops it when the layout is known to have changed. */
export function createRectCache({ measure, ttlMs, clock = () => performance.now() }) {
  let rect = null, measuredAt = -Infinity;
  return {
    get() {
      const stamp = clock();
      if (!rect || stamp - measuredAt > ttlMs) {
        rect = measure();
        measuredAt = stamp;
      }
      return rect;
    },
    reset() { rect = null; },
  };
}

/**
 * The HUD's round line. Once a round is scored the server already points at the next one, so between rounds
 * the line names the round whose answer is flying or whose result is on screen.
 */
export function roundLabel({ game, phase, total = 7 }) {
  if (!game) return 'START';
  if (game.completed && phase === 'done') return 'DIVE COMPLETE';
  const last = game.results?.at(-1);
  const betweenRounds = Boolean(last) && (game.completed || game.roundStart === null);
  const round = betweenRounds ? last.round : game.round;
  return `PROMPT ${Math.min(total, round + 1)} OF ${total}`;
}
