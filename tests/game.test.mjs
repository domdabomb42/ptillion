import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker, { validateReference } from '../src/worker.mjs';
import { DEMO } from '../src/demo.mjs';
import { SITE } from '../src/config.mjs';
import { documents, aiLinks } from '../src/docs.mjs';
import { etDate, resetAt, normalize, matchAnswer, shareText, TIERS } from '../public/rules.mjs';
import { homePage } from '../src/html.mjs';
import { parkTudorPuzzle, PARK_CATEGORIES } from '../src/park-tudor.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { SCENE_NAMES, sceneForScore } from '../public/panorama.mjs';

function database(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0002_pause.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0003_question_set.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0004_daily_question_sets.sql',import.meta.url),'utf8'));
  const prepare=sql=>({
    bind(...args){
      const s=db.prepare(sql);
      return {
        async first(){return s.get(...args)||null},
        async all(){return {results:s.all(...args)}},
        async run(){const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
      };
    },
    async first(){return db.prepare(sql).get()||null},
  });
  return{prepare,async batch(statements){db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close()};
}
function service(){const env={DB:database(),BUCKET:{put:async()=>{},get:async()=>null},LOCAL_DEVELOPMENT:'true',REFERENCE_SYNC:'false',ASSETS:{fetch:async()=>new Response('not found',{status:404})}};let cookie='';return{env,async call(path,data,extra={}){const r=await worker.fetch(new Request('http://localhost:3051'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json','Cookie':cookie,...extra}}),...(data===undefined?{headers:{Cookie:cookie,...extra}}:{})}),env,{});if(r.headers.get('Set-Cookie'))cookie=r.headers.get('Set-Cookie').split(';')[0];return{status:r.status,body:await r.json()}},cookie:()=>cookie};}

test('New York reset follows DST rather than device midnight',()=>{
  assert.equal(etDate(Date.parse('2026-10-17T03:59:59Z')),'2026-10-16');
  assert.equal(etDate(Date.parse('2026-10-17T04:00:00Z')),'2026-10-17');
  assert.equal(new Date(resetAt('2026-10-17')).toISOString(),'2026-10-18T04:00:00.000Z');
  assert.equal(new Date(resetAt('2026-12-17')).toISOString(),'2026-12-18T05:00:00.000Z');
});
test('answer matching normalizes accents, uses known aliases and avoids short fuzzy guesses',()=>{
  assert.equal(normalize('São Tomé & Príncipe'),'saotomeandprincipe');
  assert.equal(matchAnswer('mashed',DEMO.prompts[0].answers).answer,'Mashed potatoes');
  assert.equal(matchAnswer('Yttrum',DEMO.prompts[3].answers).correction,true);
  assert.equal(matchAnswer('xyz',DEMO.prompts[3].answers),null);
  assert.equal(matchAnswer('zzzzzzzzzz',DEMO.prompts[0].answers),null);
});
test('reference import validates date, question identity and tier whitelist',()=>{
  const date='2026-10-17';const today={date,dayNumber:94,prompts:DEMO.prompts.map(({id,text})=>({id,text}))},reveal={date,prompts:structuredClone(DEMO.prompts)};
  assert.equal(validateReference(today,reveal,date).prompts.length,7);
  assert.throws(()=>validateReference(today,{...reveal,date:'2026-10-18'},date));
  reveal.prompts[0].text='Different question';assert.throws(()=>validateReference(today,reveal,date));
});
test('Park Tudor daily chooses one question per category and keeps normal practice separate',async()=>{
  assert.equal(PARK_TUDOR_QUESTIONS.length,79);
  assert.equal(PARK_TUDOR_QUESTIONS.reduce((n,q)=>n+q.answers.length,0),2137);
  const s=service();const today=(await s.call('/api/today')).body;
  const puzzle=parkTudorPuzzle(today.date);
  assert.deepEqual(puzzle.prompts.map(p=>p.category),PARK_CATEGORIES);
  assert.deepEqual(today.prompts.map(p=>p.text),puzzle.prompts.map(p=>p.text));
  assert.deepEqual(parkTudorPuzzle(today.date).prompts.map(p=>p.id),puzzle.prompts.map(p=>p.id));
  const daily=(await s.call('/api/start',{})).body;
  assert.deepEqual(daily.prompts.map(p=>p.text),today.prompts.map(p=>p.text));
  const first=puzzle.prompts[0].answers[0];
  const firstName=first.answer.split(' ')[0];
  assert.equal((await s.call('/api/answer',{runId:daily.runId,round:0,answer:firstName})).body.rejected,true);
  const scored=await s.call('/api/answer',{runId:daily.runId,round:0,answer:first.answer,confirm:true});
  assert.equal(scored.body.result.answer,first.answer);
  const practice=(await s.call('/api/start',{practice:true})).body;
  assert.equal(practice.prompts[0].text,DEMO.prompts[0].text);
  assert.notEqual(daily.runId,practice.runId);
  s.env.DB.close();
});
test('campus route advances at each 85-point boundary and stops at the lounge',()=>{
  assert.equal(SCENE_NAMES.length,6);
  assert.equal(sceneForScore(0),0);
  assert.equal(sceneForScore(84),0);
  assert.equal(sceneForScore(85),1);
  assert.equal(sceneForScore(169),1);
  assert.equal(sceneForScore(170),2);
  assert.equal(sceneForScore(255),3);
  assert.equal(sceneForScore(340),4);
  assert.equal(sceneForScore(425),5);
  assert.equal(sceneForScore(700),5);
  assert.match(shareText(1,[{score:85,tier:'deepcut'}]),/85\/700 · scene 2\/6/);
});
test('Park Tudor names require a surname and classes reject ambiguous subjects',()=>{
  const faculty=[{answer:'Sarah Bigler',tier:'plankton'},{answer:'Sarah Freehauf',tier:'rare'}];
  assert.equal(matchAnswer('Sarah',faculty,'Faculty & Staff'),null);
  assert.equal(matchAnswer('Bigler',faculty,'Faculty & Staff').answer,'Sarah Bigler');
  assert.equal(matchAnswer('Sarah Bigler',faculty,'Faculty & Staff').correction,false);
  const classes=[{answer:'English I',tier:'plankton'},{answer:'English II',tier:'rare'}];
  assert.equal(matchAnswer('English',classes,'Academics'),null);
  assert.equal(matchAnswer('Englsh I',classes,'Academics').answer,'English I');
  assert.equal(matchAnswer('English I',classes,'Academics').correction,false);
});
test('a normal daily run from earlier today does not block the Park Tudor daily',async()=>{
  const s=service();
  const old=(await s.call('/api/start',{})).body;
  await s.env.DB.prepare("UPDATE runs SET question_set='normal' WHERE id=?").bind(old.runId).run();
  const fresh=(await s.call('/api/start',{})).body;
  assert.notEqual(fresh.runId,old.runId);
  assert.equal(fresh.questionSet,'park_tudor');
  assert.equal((await s.call('/api/state?run='+old.runId)).body.questionSet,'normal');
  assert.equal((await s.call('/api/start',{})).body.runId,fresh.runId);
  s.env.DB.close();
});
test('seven rounds are scored on server; retries cannot duplicate points; other browsers cannot read the run',async()=>{
  const s=service();let{body:game}=await s.call('/api/start',{practice:true});const id=game.runId;
  const correction=await s.call('/api/answer',{runId:id,round:0,answer:'mashed'});assert.equal(correction.body.correction,'Mashed potatoes');
  const rejected=await s.call('/api/answer',{runId:id,round:0,answer:'zzzzzzzzzz'});assert.equal(rejected.body.rejected,true);
  for(let i=0;i<7;i++){
    const answer=DEMO.prompts[i].answers.find(a=>a.tier==='krillion').answer;
    const result=await s.call('/api/answer',{runId:id,round:i,answer,confirm:true,score:99999});assert.equal(result.status,200);assert.equal(result.body.result.score,TIERS.krillion.score);game=result.body.state;
    const duplicate=await s.call('/api/answer',{runId:id,round:i,answer});assert.equal(duplicate.body.alreadyScored,true);assert.equal(duplicate.body.state.results.length,i+1);
    if(i<6){const n=await s.call('/api/next',{runId:id});assert.equal(n.body.round,i+1);}
  }
  assert.equal(game.score,700);assert.equal(game.completed,true);
  const same=await s.call('/api/start',{practice:true});assert.notEqual(same.body.runId,id);
  const review=await s.call('/api/review?run='+id);assert.equal(review.status,200);assert.equal(review.body.betterThan,null);assert.equal(review.body.population,0);
  const other=service();const missing=await other.call('/api/state?run='+id);assert.equal(missing.status,404);
  const csrf=await s.call('/api/start',{}, {Origin:'https://evil.example'});assert.equal(csrf.status,403);
  s.env.DB.close();other.env.DB.close();
});
test('review stays locked, pause is server-side and practice is separate',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{});
  assert.equal((await s.call('/api/review?run='+g.runId)).status,403);
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.ok(paused.body.pausedAt);
  const resumed=await s.call('/api/pause',{runId:g.runId,paused:false});assert.equal(resumed.body.pausedAt,null);assert.ok(resumed.body.roundStart>=g.roundStart);
  const practice=await s.call('/api/start',{practice:true});assert.notEqual(practice.body.runId,g.runId);assert.equal(practice.body.mode,'practice');
  s.env.DB.close();
});
test('expired server windows cannot score late answers or be revived by pausing',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{practice:true});
  s.env.LOCAL_DEVELOPMENT='false';
  await s.env.DB.prepare('UPDATE runs SET round_start=? WHERE id=?').bind(Date.now()-30000,g.runId).run();
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.equal(paused.body.pausedAt,null);
  const late=await s.call('/api/answer',{runId:g.runId,round:0,answer:'Pommes soufflées',confirm:true,timeout:true});
  assert.equal(late.body.result.score,0);assert.equal(late.body.state.round,1);s.env.DB.close();
});
test('four docs share product facts, full composes all three, config mutations propagate without private keys',()=>{
  const a=documents();assert.equal(Object.keys(a).length,4);
  for(const key of ['/llms.txt','/pricing.md','/models.md'])assert.ok(a['/llms-full.txt'].includes(a[key]));
  const changed=structuredClone(SITE);changed.price.amount=7;changed.price.label='Test pricing';changed.features.push('Isolated capability test');changed.secret='DO_NOT_LEAK';
  const b=documents(changed);assert.ok(b['/pricing.md'].includes('7 USD'));assert.ok(b['/models.md'].includes('Isolated capability test'));assert.ok(b['/llms-full.txt'].includes('Test pricing'));assert.ok(!JSON.stringify(b).includes('DO_NOT_LEAK'));
});
test('five AI destinations share one localized prompt, canonical docs and native link safety',()=>{
  for(const lang of SITE.languages){const links=aiLinks(lang);assert.equal(links.length,5);const q=links.map(a=>new URL(a.href).searchParams.get('q'));assert.equal(new Set(q).size,1);assert.ok(q[0].includes(SITE.origin+'/llms-full.txt'));assert.ok(q[0].includes(lang==='zh'?'用中文回答':'answer in English'));assert.equal(new URL(links.find(a=>a.name==='Google AI Mode').href).searchParams.get('udm'),'50');const html=homePage(lang);assert.ok(html.includes('noopener noreferrer nofollow'));assert.ok(html.includes('original-footer'));assert.ok(html.includes('AI &amp; Agent Docs'));}
});
test('SSR SEO exposes an expandable guide, correct canonical and no crawler-specific cloaking',()=>{
  const html=homePage();assert.ok(html.includes('<h1 aria-label="PTillion Game'));assert.ok(html.includes('<details id="guide"'));assert.ok(html.includes('http://localhost:3051/assets/og.png'));
  const text=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]+>/g,' '),words=text.match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*/g),density=words.filter(w=>w.toLowerCase()==='ptillion').length/words.length;
  assert.ok(words.length>1500);assert.ok(density>.03);assert.ok(!html.includes('googlebot'));
});
test('public docs GET and HEAD are readable UTF-8 and not SPA HTML',async()=>{
  const s=service();for(const path of Object.keys(documents()))for(const method of ['GET','HEAD']){const r=await worker.fetch(new Request('http://localhost:3051'+path,{method}),s.env,{});assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/text\/plain; charset=utf-8/);const body=await r.text();if(method==='HEAD')assert.equal(body,'');else{assert.ok(body.startsWith('# PTillion'));assert.ok(!body.includes('<!doctype html>'));}}s.env.DB.close();
});
