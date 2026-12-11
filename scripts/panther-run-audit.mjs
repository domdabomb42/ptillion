// Watch a normal-duration, low-scoring plunge; fast test-mode plunges cannot show a run cycle.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';

const base=process.argv[2]||'http://localhost:3051';
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/');
  await page.waitForFunction(()=>window.render_game_to_text);
  const [started]=await Promise.all([
    page.waitForResponse(response=>response.url().includes('/api/start')),
    page.locator('#practice-btn').click(),
  ]);
  const run=await started.json();
  const question=PARK_TUDOR_QUESTIONS.find(entry=>entry.id===run.prompts[0].id);
  const answer=question.answers.find(entry=>entry.tier==='plankton');
  assert.ok(answer,'a low-scoring answer is available');
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='answering',{timeout:10000});
  await page.evaluate(()=>{
    const mascot=document.getElementById('mascot');
    window.__runFrames=[];
    const record=()=>window.__runFrames.push({phase:document.body.dataset.phase,running:mascot.dataset.running,frame:mascot.dataset.runFrame,visible:[...mascot.querySelectorAll('img')].map(image=>getComputedStyle(image).opacity),loaded:[...mascot.querySelectorAll('img')].map(image=>image.complete&&image.naturalWidth>0)});
    window.__runObserver=new MutationObserver(record);
    window.__runObserver.observe(mascot,{attributes:true,attributeFilter:['data-running','data-run-frame']});
    record();
  });
  await page.locator('#answer').fill(answer.answer);
  await page.locator('#answer').press('Enter');
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='landed',{timeout:12000});
  const frames=await page.evaluate(()=>{window.__runObserver.disconnect();return window.__runFrames});
  const running=frames.filter(entry=>entry.phase==='plunge'&&entry.running==='true');
  const alternations=running.filter((entry,index)=>index>0&&entry.frame!==running[index-1].frame).length;
  assert.ok(running.some(entry=>entry.frame==='1'&&entry.visible[1]==='1'&&entry.visible[2]==='0'));
  assert.ok(running.some(entry=>entry.frame==='2'&&entry.visible[1]==='0'&&entry.visible[2]==='1'));
  assert.ok(running.every(entry=>entry.loaded[1]&&entry.loaded[2]),'run sprites must be loaded before the plunge');
  assert.ok(alternations>=3&&alternations<=7,`a common answer alternated ${alternations} times`);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,alternations,frames:[...new Set(running.map(entry=>entry.frame))]}));
}finally{await browser.close()}
