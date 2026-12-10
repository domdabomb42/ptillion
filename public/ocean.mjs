import { easeInOut } from './presentation.mjs?v=ptillion15';
import { Panorama, SCENE_NAMES, SCENE_STEP, sceneForScore } from './panorama.mjs?v=ptillion15';

// The canvas backing store is half the CSS size; the pixel art is scaled up by the browser.
const CANVAS_SCALE = .5;
// Ambient scenery snaps to whole art pixels, so a 30 Hz repaint shows the same motion as 60 Hz.
export const AMBIENT_FRAME_MS = 1000 / 30;
export const LOW_POWER_FRAME_MS = 50;
export const REDUCED_MOTION_FRAME_MS = 500;
// requestAnimationFrame timestamps jitter around the display interval.
const FRAME_TOLERANCE_MS = 4;
const MAX_STEP_SECONDS = .05;
const DEFAULT_STEP_SECONDS = .016;
const DEFAULT_CARD_HEIGHT = 180;
const PANTHER_BUDDIES = ['panther', 'evil'];
const PANTHER_FRAMES = ['panther-sit.png', 'panther-run-1.png', 'panther-run-2.png'];
// The run cycle speeds up with the camera: frames per second at rest and at full sprint.
const RUN_FRAME_RATE_MIN = 1.4;
const RUN_FRAME_RATE_MAX = 7;
const RUN_POINTS_PER_FRAME_RATE = 22;
const RUN_SPEED_SMOOTHING = .35;
const RUN_MIN_SAMPLE_SECONDS = .008;

// Scene shading. The art is painted at full strength; only two short bands are darkened, to back the chrome
// drawn over them. Heights are CSS pixels; each stop is [position along the band, alpha of SHADE_RGB].
const SHADE_RGB = '7, 17, 27';
// Behind the scene and score pods and the round dots, from the top edge down.
const HUD_SHADE_HEIGHT = 96;
const HUD_SHADE_STOPS = [[0, .62], [.5, .34], [1, 0]];
// Behind the bottom edge, where the answer dock's own backing and the guide link sit.
const FOOT_SHADE_HEIGHT = 56;
const FOOT_SHADE_STOPS = [[0, 0], [1, .5]];
const HUD_PHASES = ['preview', 'answering', 'plunge', 'landed'];

/** The top band exists for the HUD, so it is painted only while the HUD is on screen. */
export function showsHudShade(phase) {
  return HUD_PHASES.includes(phase);
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const tenth = value => Math.round(value * 10) / 10;

/** The title belongs to the start screen; on every other screen, results included, it would sit under a panel. */
export function heroOpacity(phase) {
  return phase === 'intro' ? '1' : '0';
}

/** The scene name plate is stage chrome; the results panel prints its own scene line over the same spot. */
export function showsScenePlate(phase) {
  return phase !== 'done';
}

// The side rails that inset the stage controls on wide screens, as declared by --stage-rail in style.css.
export const STAGE_RAIL_PX = 180;
export const STAGE_RAIL_MIN_WIDTH = 1200;
// Where the companion stands, as a fraction of the stage height, by phase.
const COMPANION_HEIGHT = { intro: .67, landed: .77 };
const COMPANION_DEFAULT_HEIGHT = .69;

/**
 * Where the companion's centre belongs. During play it crosses the stage over the five scene transitions.
 * The results sheet covers the whole stage, so the companion is hidden there at every size.
 */
export function companionSpot({ phase, width, height, score, size }) {
  const y = height * (COMPANION_HEIGHT[phase] ?? COMPANION_DEFAULT_HEIGHT);
  const shown = phase !== 'done';
  return { shown, x: width * (.15 + .7 * Math.min(1, Math.max(0, score) / (SCENE_STEP * 5))), y };
}

/** Minimum time between canvas repaints. Zero means every display frame. */
export function repaintIntervalMs({ animating = false, reduced = false } = {}) {
  if (animating) return 0;
  return reduced ? REDUCED_MOTION_FRAME_MS : AMBIENT_FRAME_MS;
}

/** Decides whether this display frame needs a canvas repaint. */
export function shouldRepaint({ covered = false, animating = false, reduced = false, sinceLastPaint = Infinity } = {}) {
  if (covered) return false;
  return sinceLastPaint >= repaintIntervalMs({ animating, reduced }) - FRAME_TOLERANCE_MS;
}

// Style and attribute writes are skipped when the value is unchanged, so an idle
// stage causes no style recalculation or layout.
const styleCache = new WeakMap();
function writeStyle(element, property, value) {
  let cache = styleCache.get(element);
  if (!cache) {
    cache = {};
    styleCache.set(element, cache);
  }
  if (cache[property] === value) return;
  cache[property] = value;
  element.style[property] = value;
}
function writeData(element, key, value) {
  if (element.dataset[key] !== value) element.dataset[key] = value;
}

export class Ocean {
  constructor(canvas, mascot) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.mascot = mascot;
    this.mascotImage = mascot.querySelector('img');
    this.panorama = new Panorama();
    this.phase = 'intro';
    this.depth = 0;
    this.target = 0;
    this.cameraDepth = 0;
    this.cameraTarget = 0;
    this.active = 0;
    this.targetActive = 0;
    this.time = 0;
    this.particles = [];
    this.fx = null;
    this.runFrame = 0;
    this.runSpeed = 0;
    this.lastRunAt = 0;
    this.lastRunDepth = 0;
    this.lowPower = false;
    this.covered = false;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = 0;
    this.lastPaint = -Infinity;
    this.paintedDepth = null;
    this.mx = .72;
    this.my = .66;
    this.panelHeights = new Map();
    this.sprites = this.preloadSprites();
    this.hero = document.getElementById('hero');
    this.card = document.getElementById('prompt-card');
    this.landing = document.getElementById('landing');
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.observePanels();
    requestAnimationFrame(t => this.tick(t));
  }

  // Decoding the running frames up front avoids a hitch on the first sprint.
  preloadSprites() {
    return Object.fromEntries(PANTHER_FRAMES.map(name => {
      const image = new Image();
      image.decoding = 'async';
      image.src = '/assets/' + name;
      image.decode?.().catch(() => { /* The <img> element still loads the frame on demand. */ });
      return [name, image];
    }));
  }

  // Panel heights are measured when they change, instead of forcing layout on every frame.
  observePanels() {
    const panels = [this.card, this.landing].filter(Boolean);
    if (!panels.length) return;
    this.panelObserver = new ResizeObserver(entries => {
      for (const entry of entries) this.panelHeights.set(entry.target, entry.target.offsetHeight);
      this.placePanels();
    });
    for (const panel of panels) this.panelObserver.observe(panel);
  }

  layout() {
    const mobile = this.w < 700, rail = this.w >= 1200 ? 180 : 0, bottom = mobile ? 50 : 90;
    return { mobile, rail, bottom, height: this.h - bottom, left: rail, width: this.w - rail * 2, center: this.w / 2 - 24 };
  }

  resize() {
    const oldWidth = this.w, oldHeight = this.h;
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.ceil(this.w * CANVAS_SCALE);
    this.canvas.height = Math.ceil(this.h * CANVAS_SCALE);
    this.ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.shade = null;
    if (oldHeight && (oldHeight !== this.h || oldWidth !== this.w) && ['preview', 'answering'].includes(this.phase)) {
      this.cameraDepth = this.cameraTarget = this.roundBase || 0;
      this.cameraJob = null;
    }
    this.draw();
  }

  moveCamera(to, duration = 800, ease = easeInOut) {
    this.cameraTarget = to;
    this.cameraJob = { from: this.cameraDepth, to, start: performance.now(), duration: this.reduced ? 1 : duration, ease };
  }

  setPhase(phase) {
    this.phase = phase;
    this.targetActive = phase === 'intro' || phase === 'done' ? 0 : 1;
    if (phase === 'intro') this.moveCamera(0, 500);
  }

  // A dialog or the guide sheet hides the stage; the canvas keeps its last frame until uncovered.
  setCovered(covered) {
    this.covered = Boolean(covered);
    if (!this.covered) this.lastPaint = -Infinity;
  }

  setDepth(value) {
    this.target = value;
    if (['plunge', 'surface'].includes(this.phase)) return;
    this.depth = value;
    if (['landed', 'done'].includes(this.phase)) this.moveCamera(value, this.phase === 'done' ? 1 : 500);
  }

  round(depth) {
    this.target = depth;
    this.depth = depth;
    this.fx = null;
    this.roundBase = depth;
    this.runFrame = 0;
    this.runSpeed = 0;
    this.lastRunAt = 0;
    this.lastRunDepth = depth;
    this.moveCamera(depth, 500);
  }

  drop(oldDepth, result, progress) {
    this.cameraJob = null;
    this.fx = { tier: result.tier, progress, startDepth: oldDepth, resultDepth: oldDepth + result.score * 10 };
    const eased = result.tier === 'plankton' ? (1 - Math.cos(Math.PI * progress)) / 2 : easeInOut(progress);
    this.cameraDepth = mix(oldDepth, oldDepth + result.score * 10, eased);
    this.trackRunSpeed(performance.now());
    this.cameraTarget = oldDepth + result.score * 10;
    this.depth = this.cameraDepth;
    this.target = this.cameraTarget;
  }

  // Estimates how fast the score is climbing, in points per second, to pace the run cycle.
  trackRunSpeed(now) {
    if (this.lastRunAt) {
      const elapsed = Math.max(RUN_MIN_SAMPLE_SECONDS, (now - this.lastRunAt) / 1000);
      const pointsPerSecond = Math.max(0, (this.cameraDepth - this.lastRunDepth) / 10 / elapsed);
      this.runSpeed = mix(this.runSpeed, pointsPerSecond, RUN_SPEED_SMOOTHING);
    }
    this.lastRunAt = now;
    this.lastRunDepth = this.cameraDepth;
  }

  typeAt(x, y, n = 2) {
    if (this.reduced) return;
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: x + (Math.random() - .5) * 8, y: y + Math.random() * 10, vx: (Math.random() - .5) * 8, vy: -35 - Math.random() * 15, life: 1, color: '#d2edec' });
    }
  }

  burst(color = '#4de3ff', n = 30) {
    if (this.reduced) return;
    const l = this.layout();
    for (let i = 0; i < (this.lowPower ? n / 3 : n); i++) {
      this.particles.push({ x: l.center, y: l.height / 2 - 60, vx: (Math.random() - .5) * 220, vy: (Math.random() - .5) * 240 - 40, life: 1, color });
    }
  }

  tick(now) {
    requestAnimationFrame(t => this.tick(t));
    if (document.hidden) return;
    const elapsed = now - this.last;
    if (this.lowPower && elapsed < LOW_POWER_FRAME_MS) return;
    const dt = Math.min(MAX_STEP_SECONDS, elapsed / 1000 || DEFAULT_STEP_SECONDS);
    this.dt = dt;
    this.last = now;
    this.time += this.reduced ? 0 : dt;
    // The run cycle lives on the mascot element, which syncDom updates on every frame, so
    // canvas paint skipping never stalls it.
    if (this.phase === 'plunge' && this.target > this.cameraDepth + 1) {
      this.runFrame += dt * clamp(RUN_FRAME_RATE_MIN + this.runSpeed / RUN_POINTS_PER_FRAME_RATE, RUN_FRAME_RATE_MIN, RUN_FRAME_RATE_MAX);
    }
    this.stepCamera(now);
    this.active = mix(this.active, this.targetActive, 1 - Math.exp(-3.6 * dt));
    this.stepParticles(dt);
    this.syncDom();
    const animating = Boolean(this.cameraJob) || this.particles.length > 0 || this.cameraDepth !== this.paintedDepth;
    if (shouldRepaint({ covered: this.covered, animating, reduced: this.reduced, sinceLastPaint: now - this.lastPaint })) {
      this.lastPaint = now;
      this.paint();
    }
  }

  stepCamera(now) {
    const job = this.cameraJob;
    if (!job) return;
    const t = clamp((now - job.start) / job.duration, 0, 1);
    this.cameraDepth = mix(job.from, job.to, job.ease(t));
    if (t === 1) this.cameraJob = null;
  }

  stepParticles(dt) {
    if (!this.particles.length) return;
    this.particles = this.particles
      .map(p => ({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vy: p.vy + 90 * dt, life: p.life - dt * .65 }))
      .filter(p => p.life > 0);
  }

  /** Paints the canvas and positions the stage elements immediately, with fresh measurements. */
  draw() {
    if (!this.ctx) return;
    for (const panel of [this.card, this.landing]) {
      if (panel && !panel.hidden) this.panelHeights.set(panel, panel.offsetHeight);
    }
    this.paint();
    this.syncDom();
  }

  paintScenePlate(score) {
    const c = this.ctx, w = this.w, h = this.h, scene = sceneForScore(score);
    c.fillStyle = '#07111bdc';
    c.fillRect(w / 2 - 115, Math.max(75, h * .13), 230, 27);
    c.fillStyle = '#f8e9cb';
    c.textAlign = 'center';
    c.font = '18px VT323';
    c.fillText(`${scene + 1}/6  ${SCENE_NAMES[scene]}`, w / 2, Math.max(94, h * .13 + 19));
    c.textAlign = 'left';
  }

  paint() {
    const c = this.ctx, w = this.w, h = this.h, score = Math.max(0, this.cameraDepth / 10);
    this.paintedDepth = this.cameraDepth;
    c.fillStyle = '#111a24';
    c.fillRect(0, 0, w, h);
    this.panorama.draw(c, w, h, score, this.time);
    this.paintShade();
    if (showsScenePlate(this.phase)) this.paintScenePlate(score);
    for (const p of this.particles) {
      c.globalAlpha = p.life;
      c.fillStyle = p.color;
      c.fillRect(p.x, p.y, 4, 4);
    }
    c.globalAlpha = 1;
  }

  paintShade() {
    const c = this.ctx, w = this.w, h = this.h, shade = this.shadeGradients();
    if (showsHudShade(this.phase)) {
      c.fillStyle = shade.hud;
      c.fillRect(0, 0, w, HUD_SHADE_HEIGHT);
    }
    c.fillStyle = shade.foot;
    c.fillRect(0, h - FOOT_SHADE_HEIGHT, w, FOOT_SHADE_HEIGHT);
  }

  // Built once per canvas size; resize() clears the cache.
  shadeGradients() {
    if (this.shade) return this.shade;
    const band = (from, to, stops) => {
      const gradient = this.ctx.createLinearGradient(0, from, 0, to);
      for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(${SHADE_RGB}, ${alpha})`);
      return gradient;
    };
    this.shade = {
      hud: band(0, HUD_SHADE_HEIGHT, HUD_SHADE_STOPS),
      foot: band(this.h - FOOT_SHADE_HEIGHT, this.h, FOOT_SHADE_STOPS),
    };
    return this.shade;
  }

  syncDom() {
    if (this.hero) {
      writeStyle(this.hero, 'top', '');
      writeStyle(this.hero, 'opacity', heroOpacity(this.phase));
    }
    this.placePanels();
    this.placeMascot();
  }

  placePanels() {
    const h = this.h, mobile = this.w < 700;
    if (this.card && ['preview', 'answering', 'plunge'].includes(this.phase)) {
      const dockTop = h - (mobile ? 115 : 125), cardHeight = this.panelHeights.get(this.card) || DEFAULT_CARD_HEIGHT;
      writeStyle(this.card, 'top', Math.max(90, Math.min(mobile ? 175 : 210, (dockTop - cardHeight) / 2)) + 'px');
    }
    if (this.landing && this.phase === 'landed') {
      const landingHeight = this.panelHeights.get(this.landing) || 0;
      writeStyle(this.landing, 'top', Math.max(115, Math.min(h * .30, h - landingHeight - 125)) + 'px');
    }
  }

  placeMascot() {
    const w = this.w, h = this.h, mobile = w < 700, score = Math.max(0, this.cameraDepth / 10);
    const celebrating = this.phase === 'landed' && this.fx?.tier === 'krillion';
    const size = celebrating ? (mobile ? 130 : 160) : (mobile ? 115 : 140);
    const spot = companionSpot({ phase: this.phase, width: w, height: h, score, size });
    const pantherX = spot.x, pantherY = spot.y;
    writeData(this.mascot, 'parked', String(!spot.shown));
    // On the results screen the companion is placed at once; easing there would carry it across the sheet.
    const follow = this.phase === 'done' ? 1 : 1 - Math.exp(-3.5 * (this.dt || DEFAULT_STEP_SECONDS));
    this.mx = mix(this.mx * w, pantherX, follow) / w;
    this.my = mix(this.my * h, pantherY, follow) / h;
    const isPanther = PANTHER_BUDDIES.includes(this.mascot.dataset.buddy);
    const running = isPanther && !this.reduced && this.phase === 'plunge' && this.target > this.cameraDepth + 1;
    writeData(this.mascot, 'running', String(running));
    if (isPanther && this.mascotImage) {
      const frame = running ? `panther-run-${1 + Math.floor(this.runFrame) % 2}.png` : 'panther-sit.png';
      if (this.mascotImage.dataset.frame !== frame) {
        this.mascotImage.dataset.frame = frame;
        this.mascotImage.src = '/assets/' + frame;
      }
    }
    writeStyle(this.mascot, 'width', size + 'px');
    writeStyle(this.mascot, 'height', size + 'px');
    // Moving with `translate` keeps the follow motion on the compositor, with no layout.
    writeStyle(this.mascot, 'left', '0');
    writeStyle(this.mascot, 'top', '0');
    writeStyle(this.mascot, 'transform', 'none');
    writeStyle(this.mascot, 'translate', `${tenth(this.mx * w - size / 2)}px ${tenth(this.my * h - size / 2)}px`);
  }
}
