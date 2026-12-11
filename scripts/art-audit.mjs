// Art audit for the current campus route: paints every campus scene and each tier's drop effect on a
// bare stage, on desktop and mobile, and saves one screenshot per sample for review.
// Usage: node scripts/art-audit.mjs [base URL] [output folder]
// It replaced the ocean-era audit that sampled depth zones (surface, sunlight, twilight, abyss, hadal), which no
// longer exist. Scene names and the points per scene are read from the served modules, so a new scene is picked up.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const base = process.argv[2] || 'http://localhost:3051';
const out = process.argv[3] || 'output/art-audit';
const DEVICES = [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]];
const STAGE_PATH = '/__art-audit';
// A painted scene has many more colours than a blank or failed canvas.
const MIN_SCENE_COLOURS = 12;
const EFFECT_PROGRESS = .5;
const STAGE_HTML = `<!doctype html><html><head><link rel="stylesheet" href="/style.css"></head><body data-phase="intro"><main id="game"><canvas id="ocean"></canvas><button class="mascot" id="mascot" aria-label="Companion"><img src="/assets/panther-sit.png" alt="panther"></button><div class="crt"></div></main></body></html>`;

await mkdir(out, { recursive: true });
// The page's own version token, so the stage loads the same module URLs the game does.
const home = await (await fetch(base + '/')).text();
const version = home.match(/src="\/app\.mjs(\?v=[\w-]+)"/)?.[1] || '';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const errors = [], samples = [];

/** Builds the scene on the bare stage and reports what the served modules say there is to sample. */
async function openStage(page) {
  await page.route('**' + STAGE_PATH, route => route.fulfill({ contentType: 'text/html', body: STAGE_HTML }));
  await page.goto(base + STAGE_PATH);
  return page.evaluate(async version => {
    const [{ Ocean }, { SCENE_NAMES, SCENE_STEP }, { TIERS }] = await Promise.all(['ocean', 'panorama', 'rules'].map(name => import(`/${name}.mjs${version}`)));
    const scene = window.scene = new Ocean(document.getElementById('ocean'), document.getElementById('mascot'));
    scene.reduced = true;
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('#mascot img')].map(image => image.decode().catch(() => {})));
    return { scenes: SCENE_NAMES, step: SCENE_STEP, tiers: Object.keys(TIERS) };
  }, version);
}

/** Freezes the camera at a score and paints one frame in the given phase. */
function paint(page, { score, phase, tier = null }) {
  return page.evaluate(({ score, phase, tier, progress }) => {
    const scene = window.scene, depth = score * 10;
    scene.cameraJob = null;
    scene.cameraDepth = scene.cameraTarget = scene.depth = scene.target = depth;
    scene.time = 4;
    scene.phase = phase;
    scene.fx = tier ? { tier, progress } : null;
    document.body.dataset.phase = phase;
    if (tier) document.body.dataset.tier = tier; else delete document.body.dataset.tier;
    scene.draw();
    const canvas = document.getElementById('ocean'), { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4 * 97) colours.add(data[i] << 16 | data[i + 1] << 8 | data[i + 2]);
    return colours.size;
  }, { score, phase, tier, progress: EFFECT_PROGRESS });
}

try {
  for (const [device, viewport] of DEVICES) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', e => errors.push(e.message));
    const { scenes, step, tiers } = await openStage(page);
    assert.ok(scenes.length > 0 && tiers.length > 0);
    if(device==='mobile'){
      const top = await page.evaluate(score=>{
        const canvas=document.createElement('canvas');canvas.width=390;canvas.height=844;
        const ctx=canvas.getContext('2d');window.scene.panorama.draw(ctx,390,844,score,0);
        return [50,200,380].map(x=>[...ctx.getImageData(x,10,1,1).data].slice(0,3));
      },step*.35);
      assert.ok(top.every(([red,,blue])=>red>120&&blue>160),`the field stays across the whole phone at 30 points: ${JSON.stringify(top)}`);
      await paint(page,{score:step*.35,phase:'answering'});
      await page.screenshot({path:`${out}/mobile-score-30.png`});
    }
    await page.waitForTimeout(250);
    for (const [index, name] of scenes.entries()) {
      // Exact score boundary shows the entire new scene on desktop.
      const colours = await paint(page, { score: index * step, phase: index === 0 ? 'intro' : 'answering' });
      assert.ok(colours >= MIN_SCENE_COLOURS, `${device} scene ${index + 1} (${name}) painted only ${colours} colours`);
      await page.waitForTimeout(100);
      await page.screenshot({ path: `${out}/${device}-scene-${index + 1}.png` });
      samples.push({ device, scene: index + 1, name, colours });
    }
    if(device==='mobile'){
      // One 65-point span after entering the Commons, the phone camera reaches the lunch counter.
      const colours=await paint(page,{score:scenes.length*step,phase:'answering'});
      assert.ok(colours>=MIN_SCENE_COLOURS,`mobile Commons endpoint painted only ${colours} colours`);
      await page.screenshot({path:`${out}/mobile-commons-end.png`});
      samples.push({device,scene:scenes.length,name:'THE COMMONS END',colours});
    }
    for (const tier of tiers) {
      await paint(page, { score: 1.5 * step, phase: 'plunge', tier });
      await page.screenshot({ path: `${out}/${device}-effect-${tier}.png` });
      samples.push({ device, tier });
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.close();
  }
  assert.deepEqual(errors, []);
  await writeFile(out + '/report.json', JSON.stringify({ ok: true, samples, errors }, null, 2));
  console.log(JSON.stringify({ ok: true, samples: samples.length, errors }));
} finally {
  await browser.close();
}
