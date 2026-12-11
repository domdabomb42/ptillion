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
    const mascot=document.getElementById('mascot'),image=mascot.querySelector('img');
    window.__runFrames=[];
    const record=()=>window.__runFrames.push({phase:document.body.dataset.phase,running:mascot.dataset.running,frame:image.dataset.frame});
    window.__runObserver=new MutationObserver(record);
    window.__runObserver.observe(image,{attributes:true,attributeFilter:['src']});
    window.__runObserver.observe(mascot,{attributes:true,attributeFilter:['data-running']});
    record();
  });
  await page.locator('#answer').fill(answer.answer);
  await page.locator('#answer').press('Enter');
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).phase==='landed',{timeout:12000});
  const frames=await page.evaluate(()=>{window.__runObserver.disconnect();return window.__runFrames});
  const running=frames.filter(entry=>entry.phase==='plunge'&&entry.running==='true');
  const alternations=running.filter((entry,index)=>index>0&&entry.frame!==running[index-1].frame).length;
  assert.ok(running.some(entry=>entry.frame==='panther-run-1.png'));
  assert.ok(running.some(entry=>entry.frame==='panther-run-2.png'));
  assert.ok(alternations>=6,`the panther only alternated ${alternations} times`);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,alternations,frames:[...new Set(running.map(entry=>entry.frame))]}));
}finally{await browser.close()}
