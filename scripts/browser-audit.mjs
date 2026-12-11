import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { checkResultsChrome } from './layout-audit.mjs';

const base=process.argv[2]||'http://localhost:3051';
const output=process.argv[3]||'output/playwright/audit';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
const errors=[],report=[];
// A hosted database answers /api/pause in a few hundred milliseconds; the resume is held back this long to expose that window.
const SLOW_PAUSE_MS=400,ENTER_AFTER_MS=150,TYPE_DELAY_MS=10;
const DESKTOP_VIEWPORT={width:1440,height:1000},LAPTOP_VIEWPORT={width:1440,height:900};
const view=page=>page.evaluate(()=>({...JSON.parse(window.render_game_to_text()),focus:document.activeElement?.id||'',menuOpen:document.getElementById('menu-dialog').open,guideOpen:document.getElementById('guide').open}));
/**
 * Closes the menu or guide while the resume request is slow, then types and presses Enter before it lands.
 * The keys must reach the answer box, the menu must stay closed, and the one answer must go out after the resume.
 */
async function slowResume(page,{label,draft='',open,close,typed='',strayFocus=false}){
  const expected=draft+typed,log=[];
  const onRequest=r=>{if(r.url().includes('/api/pause'))log.push('pause:'+r.postDataJSON().paused);if(r.url().includes('/api/answer'))log.push('answer:'+r.postDataJSON().answer)};
  const onResponse=r=>{if(r.url().includes('/api/pause'))log.push('pause-landed')};
  const slow=async route=>{await new Promise(resolve=>setTimeout(resolve,SLOW_PAUSE_MS));await route.continue()};
  await page.locator('#answer').fill(draft);
  await Promise.all([page.waitForResponse(r=>r.url().includes('/api/pause')),open()]);
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).gate==='paused');
  page.on('request',onRequest);page.on('response',onResponse);await page.route('**/api/pause',slow);
  try{
    await close();
    if(strayFocus)await page.evaluate(()=>document.getElementById('menu-btn').focus());
    if(typed)await page.keyboard.type(typed,{delay:TYPE_DELAY_MS});else await page.waitForTimeout(ENTER_AFTER_MS);
    const typing=await view(page);
    assert.equal(typing.gate,'resuming',label+': the resume is still in flight');
    assert.equal(typing.focus,'answer',label+': the answer box has focus before the resume lands');
    assert.equal(typing.draft,expected,label+': every key typed during the resume is kept');
    await page.keyboard.press('Enter');
    const queued=await view(page);
    assert.equal(queued.menuOpen,false,label+': Enter does not reopen the menu');
    assert.equal(queued.guideOpen,false,label+': Enter does not reopen the guide');
    assert.equal(queued.focus,'answer',label+': focus stays in the answer box');
    assert.equal(queued.draft,expected,label+': the draft is untouched by Enter');
    assert.deepEqual(log,['pause:false'],label+': nothing but the one resume has been sent yet');
    await page.waitForRequest(r=>r.url().includes('/api/answer'),{timeout:SLOW_PAUSE_MS+1500});
    assert.deepEqual(log,['pause:false','pause-landed','answer:'+expected],label+': one resume, then the queued answer, and no second pause');
  }finally{page.off('request',onRequest);page.off('response',onResponse);await page.unroute('**/api/pause',slow);}
}
try{
  const context=await browser.newContext({viewport:DESKTOP_VIEWPORT,permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text()+' '+m.location().url)});page.on('response',r=>{if(r.status()>=500)console.log('HTTP failure',r.status(),r.url())});
  await page.goto(base+'/?test=1');await page.waitForFunction(()=>window.render_game_to_text);await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(400);
  await page.screenshot({path:output+'/desktop-home.png'});
  assert.equal(await page.locator('#guide').getAttribute('open'),null);
  await page.locator('#guide-link').click();assert.ok(await page.locator('.guide-sheet').isVisible());
  const links=await page.locator('.ai-links a').evaluateAll(as=>as.map(a=>({href:a.href,target:a.target,rel:a.rel})));assert.equal(links.length,5);assert.equal(new Set(links.map(a=>new URL(a.href).searchParams.get('q'))).size,1);assert.ok(links.every(a=>a.target==='_blank'&&a.rel.includes('nofollow')));
  // Intercept external destinations; no AI question is actually submitted.
  await context.route(/https:\/\/(chatgpt\.com|claude\.ai|www\.perplexity\.ai|www\.google\.com|grok\.com)\//,r=>r.fulfill({status:200,contentType:'text/plain',body:'External AI request intercepted for audit'}));
  const popupPromise=page.waitForEvent('popup');await page.locator('.ai-links a').first().click();const popup=await popupPromise;await popup.waitForLoadState();assert.equal(new URL(popup.url()).hostname,'chatgpt.com');await popup.close();
  await page.screenshot({path:output+'/desktop-guide.png'});await page.locator('#close-guide').click();
  const local=base.includes('localhost');
  await page.locator('#practice-btn').click({force:true});await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='preview');
  if(local)await page.evaluate(()=>window.advanceTime(3100));else await page.waitForTimeout(3200);
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='answering');
  await page.waitForTimeout(450);await page.screenshot({path:output+'/desktop-answer.png'});
  await page.locator('#answer').fill('zzzzzzzzzz');await page.locator('#answer').press('Enter');await page.waitForFunction(()=>document.getElementById('answer-status').textContent.includes('no echo'));
  await page.locator('#answer').fill('mashed');await page.locator('#answer').press('Enter');await page.waitForFunction(()=>document.getElementById('answer-status').textContent.includes('corrects to'));assert.equal(await page.locator('#answer').inputValue(),'Mashed potatoes');
  await page.locator('#answer').press('Enter');await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='landed',{timeout:15000});
  await page.waitForTimeout(1000);await page.screenshot({path:output+'/desktop-landing.png'});
  const answers=['Mara','Bob Pettit','Yttrium','Ghost station','France','Great Lakes Avengers'];
  for(let i=0;i<answers.length;i++){
    await page.locator('#next-btn').click();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='preview');
    if(local)await page.evaluate(()=>window.advanceTime(3100));else await page.waitForTimeout(3200);
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='answering');
    if(i===0){
      // Pausing mid-round: each open sends one pause, each close one resume, and Enter works as soon as the round is back.
      const pauses=[],watch=r=>{if(r.url().includes('/api/pause'))pauses.push(r.postDataJSON().paused)};page.on('request',watch);
      await page.locator('#menu-btn').click();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).paused);await page.waitForTimeout(120);
      assert.equal(await page.locator('#submit-btn').isDisabled(),true,'GO is disabled while the menu holds the pause');
      await page.getByRole('button',{name:'Close menu',exact:true}).click();await page.waitForFunction(()=>!JSON.parse(window.render_game_to_text()).paused);
      await page.locator('#menu-btn').click();await page.locator('#menu-dialog [data-action="guide"]').click();assert.ok(await page.locator('.guide-sheet').isVisible());
      await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).paused);await page.waitForTimeout(120);
      await page.keyboard.press('Escape');await page.waitForFunction(()=>!JSON.parse(window.render_game_to_text()).paused);await page.waitForTimeout(250);
      page.off('request',watch);assert.deepEqual(pauses,[true,false,true,false],'one pause per open and one resume per close');
      assert.equal(await page.evaluate(()=>document.activeElement?.id),'answer','the answer box has focus again after resuming');
      await page.locator('#answer').fill(answers[i]);
      const resumed=JSON.parse(await page.evaluate(()=>window.render_game_to_text()));assert.equal(resumed.gate,'open','the answer window is open straight after resuming');
      assert.equal(await page.locator('#submit-btn').isDisabled(),false,'GO is enabled straight after resuming');
      await Promise.all([page.waitForRequest(r=>r.url().includes('/api/answer'),{timeout:1500}),page.locator('#answer').press('Enter')]);
    }else if(i===1){
      await slowResume(page,{label:'Escape on the menu',draft:answers[i],open:()=>page.locator('#menu-btn').click(),close:()=>page.keyboard.press('Escape')});
    }else if(i===2){
      await slowResume(page,{label:'menu close button',typed:answers[i],open:()=>page.locator('#menu-btn').click(),close:()=>page.getByRole('button',{name:'Close menu',exact:true}).click()});
    }else if(i===3){
      // The guide is opened from the menu, so the browser leaves focus on the menu button when it closes.
      await slowResume(page,{label:'Escape on the guide',typed:answers[i],strayFocus:true,open:async()=>{await page.locator('#menu-btn').click();await page.locator('#menu-dialog [data-action="guide"]').click()},close:()=>page.keyboard.press('Escape')});
    }else if(i===4){
      await slowResume(page,{label:'guide close button',typed:answers[i],open:async()=>{await page.locator('#menu-btn').click();await page.locator('#menu-dialog [data-action="guide"]').click()},close:()=>page.locator('#close-guide').click()});
    }else if(i===5&&local){await page.locator('#answer').fill('');await page.evaluate(()=>window.advanceTime(26000));}else{await page.locator('#answer').fill(answers[i]);await page.locator('#answer').press('Enter');}
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='landed',{timeout:20000});
    assert.equal(await page.locator('#round-label').textContent(),`PROMPT ${i+2} OF 7`,'the HUD names the round whose result is on screen');
  }
  await page.locator('#next-btn').click();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='done',{timeout:20000});await page.waitForFunction(()=>!document.getElementById('distribution').textContent.includes('Checking'));
  await page.waitForTimeout(400);assert.equal(await page.locator('#hero').evaluate(e=>getComputedStyle(e).opacity),'0','the title is hidden behind the results panel');
  const state=await page.evaluate(()=>JSON.parse(window.render_game_to_text()));assert.equal(state.results.length,7);assert.ok(state.score>=300);assert.equal(state.results[6].score,local?0:100);assert.equal(state.sound.state,'running');
  await checkResultsChrome(page,'1440×1000');await page.screenshot({path:output+'/desktop-results.png'});
  // The same screen on a common laptop height, where the companion used to land on a review row.
  await page.setViewportSize(LAPTOP_VIEWPORT);await checkResultsChrome(page,'1440×900');await page.screenshot({path:output+'/desktop-results-900.png'});
  await page.locator('#results').evaluate(sheet=>sheet.scrollTo(0,sheet.scrollHeight*.55));await page.screenshot({path:output+'/desktop-results-900-scrolled.png'});await page.locator('#results').evaluate(sheet=>sheet.scrollTo(0,0));await page.setViewportSize(DESKTOP_VIEWPORT);
  await page.locator('[data-review="3"]').click();assert.ok(await page.locator('.review-expanded').nth(3).isVisible());
  await page.locator('#copy-result').click();assert.ok((await page.evaluate(()=>navigator.clipboard.readText())).includes('PTillion'));
  await page.reload();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='done');await page.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text());return Math.abs(s.cameraDepth-s.score*10)<2});assert.equal(JSON.parse(await page.evaluate(()=>window.render_game_to_text())).score,state.score);report.push({desktop:'pass',game:state});
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,colorScheme:'light'});const mp=await mobile.newPage();mp.on('pageerror',e=>errors.push(e.message));mp.on('console',m=>{if(m.type()==='error')errors.push(m.text()+' '+m.location().url)});
  await mp.goto(base+'/?test=1&lang=zh');await mp.waitForFunction(()=>window.render_game_to_text);await mp.evaluate(()=>document.fonts.ready);await mp.waitForFunction(()=>/DIVE #/.test(document.getElementById('day-number').textContent));await mp.screenshot({path:output+'/mobile-home.png'});
  assert.equal(await mp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await mp.locator('#guide-link').click();const chinese=await mp.locator('.ai-links a').evaluateAll(as=>as.map(a=>new URL(a.href).searchParams.get('q')));assert.ok(chinese.every(q=>q.includes('用中文回答')));await mp.screenshot({path:output+'/mobile-guide.png'});await mp.locator('#close-guide').click();
  await mp.locator('#practice-btn').click({force:true});await mp.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='preview');if(local)await mp.evaluate(()=>window.advanceTime(3100));else await mp.waitForTimeout(3200);await mp.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='answering');await mp.waitForTimeout(700);await mp.screenshot({path:output+'/mobile-answer.png'});
  await mp.setViewportSize({width:390,height:480});await mp.waitForTimeout(450);await mp.screenshot({path:output+'/mobile-keyboard-height.png'});const dock=await mp.locator('#answer-form').boundingBox();assert.ok(dock.y+dock.height<=480);assert.ok(dock.y>=0);const prompt=await mp.locator('#prompt-card').boundingBox();const hud=await mp.locator('.hud').boundingBox();assert.ok(prompt.y>=hud.y+hud.height+15,'short viewport keeps prompt below the HUD');assert.ok(prompt.y+prompt.height<=dock.y-10,'short viewport keeps prompt above input');
  report.push({mobile:'pass',chinesePrompts:'pass',keyboardHeight:'pass'});
  await writeFile(output+'/report.json',JSON.stringify({report,errors},null,2));assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,output,checks:report.map(r=>Object.keys(r)),errors}));
}finally{await browser.close();}
