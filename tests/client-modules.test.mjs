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
