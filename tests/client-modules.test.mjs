import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homePage } from '../src/html.mjs';
import { TIERS, SCENE_STEP } from '../public/rules.mjs';
import { iconFor, tierImage } from '../public/presentation.mjs';

const publicDir = new URL('../public/', import.meta.url);
const modules = readdirSync(publicDir).filter(name => name.endsWith('.mjs'));
const IMPORT = /from '\.\/([\w-]+\.mjs)(\?v=[\w-]+)?'/g;

test('every client module is imported under one URL, so the browser loads one copy', () => {
  const entry = homePage().match(/src="\/app\.mjs(\?v=[\w-]+)"/);
  assert.ok(entry, 'the page loads app.mjs with a version');
  const version = entry[1];
  let imports = 0;
  for (const name of modules) {
    const source = readFileSync(new URL(name, publicDir), 'utf8');
    for (const [, target, query] of source.matchAll(IMPORT)) {
      imports += 1;
      assert.ok(modules.includes(target), `${name} imports ${target}, which does not exist`);
      assert.equal(query, version, `${name} imports ${target} with ${query || 'no version'}`);
    }
  }
  assert.ok(imports > 0);
  assert.ok(homePage().includes(`/style.css${version}`));
});

test('every tier logo resolves to a file in public/assets', () => {
  for (const tier of [...Object.keys(TIERS), undefined, 'miss']) {
    const file = iconFor(tier);
    assert.ok(existsSync(new URL('assets/' + file, publicDir)), `${tier}: ${file}`);
    assert.ok(tierImage(tier).includes(`/assets/${file}`));
  }
  const landing = homePage().match(/id="land-icon"[^>]*src="\/assets\/([^"?]+)(\?v=[\w-]+)?"/);
  assert.ok(landing && existsSync(new URL('assets/' + landing[1], publicDir)));
});

test('tier icon URLs carry the shared version token, so a cached older icon is not reused', async () => {
  const version = homePage().match(/src="\/app\.mjs(\?v=[\w-]+)"/)[1];
  const landing = homePage().match(/id="land-icon"[^>]*src="\/assets\/([^"?]+)(\?v=[\w-]+)?"/);
  assert.equal(landing[2], version, 'the landing icon in the page markup is versioned');
  // In the browser the module is loaded under the versioned URL; its icons take the token from that URL.
  const versioned = await import('../public/presentation.mjs' + version);
  for (const tier of [...Object.keys(TIERS), undefined, 'miss']) {
    const file = versioned.iconFor(tier);
    assert.equal(versioned.iconUrl(tier), `/assets/${file}${version}`, String(tier));
    assert.ok(versioned.tierImage(tier).includes(`src="/assets/${file}${version}"`), String(tier));
  }
  const other = await import('../public/presentation.mjs?v=another-token');
  assert.equal(other.iconUrl('rare'), `/assets/${other.iconFor('rare')}?v=another-token`, 'the token is read, never hard-coded');
  const app = readFileSync(new URL('app.mjs', publicDir), 'utf8');
  assert.ok(!app.includes("'/assets/'+iconFor("), 'the landing icon is set through iconUrl');
  assert.ok(app.includes('iconUrl(result.tier)'));
});

test('the panther run cycle is paced by run speed', () => {
  const ocean = readFileSync(new URL('ocean.mjs', publicDir), 'utf8');
  assert.ok(ocean.includes('Math.floor(this.runFrame) % 2'));
  assert.ok(!ocean.includes('this.time * 7'));
});

test('the copy states the points per scene that the game uses', () => {
  const page = homePage();
  const stated = [...page.matchAll(/(\d+) points (?:advances|moves)/g)].map(match => Number(match[1]));
  assert.equal(stated.length, 2, 'the prompt card hint and How To Play both state the step');
  for (const points of stated) assert.equal(points, SCENE_STEP);
  assert.ok(page.includes(`→ ${SCENE_STEP} points advances one scene →`));
  assert.ok(page.includes(`every ${SCENE_STEP} points moves you to the next campus scene.`));
  // The template and the state description read the constant; a literal would drift the next time the step changes.
  const template = readFileSync(new URL('../src/html.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(template, /\d+ points (?:advances|moves)/);
  const app = readFileSync(new URL('app.mjs', publicDir), 'utf8');
  assert.doesNotMatch(app, /one scene per \d+ points/);
  assert.ok(app.includes('one scene per ${SCENE_STEP} points'));
});

test('the dive log describes every round in its label and sets no hover tooltip', async () => {
  const { diveChart } = await import('../public/presentation.mjs');
  const html = diveChart([{ answer: 'A & B', tier: 'rare', score: 60 }, { answer: null, tier: null, score: 0 }], text => text.replace('&', '&amp;'));
  assert.ok(!html.includes('title='), 'a title attribute pops up as a native tooltip');
  assert.match(html, /role="img" aria-label="Dive log\. Round 1: A &amp; B, 60 points\. Round 2: miss, 0 points\."/);
});

test('scene shading is limited to a short band at the top and bottom, and the top band follows the HUD', async () => {
  const { showsHudShade } = await import('../public/ocean.mjs');
  for (const phase of ['preview', 'answering', 'plunge', 'landed']) assert.equal(showsHudShade(phase), true, phase);
  for (const phase of ['intro', 'done']) assert.equal(showsHudShade(phase), false, phase);
  const ocean = readFileSync(new URL('ocean.mjs', publicDir), 'utf8');
  const height = name => Number(ocean.match(new RegExp(`const ${name} = (\\d+);`))[1]);
  assert.ok(height('HUD_SHADE_HEIGHT') <= 120 && height('FOOT_SHADE_HEIGHT') <= 80, 'the bands stay short');
  assert.ok(!/fillRect\(0, 0, w, h\);\s*if \(showsScenePlate/.test(ocean), 'no full-canvas veil is painted over the scene');
  assert.ok(!/#07111b[0-9a-f]{2}'\);\s*shade/.test(ocean));
});
