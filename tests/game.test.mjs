import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker, { validateReference } from '../src/worker.mjs';
import { DEMO } from '../src/demo.mjs';
import { SITE } from '../src/config.mjs';
import { documents, aiLinks } from '../src/docs.mjs';
import { etDate, resetAt, normalize, shareText, TIERS } from '../public/rules.mjs';
import { grade, matchAnswer } from '../src/grading/index.mjs';
import { homePage } from '../src/html.mjs';
import { parkTudorPuzzle, PARK_CATEGORIES } from '../src/park-tudor.mjs';
import { PARK_TUDOR_QUESTIONS } from '../src/ParkTudorQuestions.mjs';
import { SCENE_NAMES, sceneAtScreenX, sceneForScore } from '../public/panorama.mjs';

/** Statements whose rows a batch hands back, as D1 and libSQL do. */
const READS=/^\s*SELECT\b|\bRETURNING\b/i;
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
        sql,
        async first(){return s.get(...args)||null},
        async all(){return {results:s.all(...args)}},
        async run(){const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
      };
    },
    async first(){return db.prepare(sql).get()||null},
  });
  return{prepare,async batch(statements){db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(READS.test(s.sql)?{success:true,results:(await s.all()).results,meta:{changes:0}}:await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close()};
}
function service(){const env={DB:database(),BUCKET:{put:async()=>{},get:async()=>null},LOCAL_DEVELOPMENT:'true',REFERENCE_SYNC:'false',PRACTICE_QUESTIONS:'reference',ASSETS:{fetch:async()=>new Response('not found',{status:404})}};let cookie='';return{env,async call(path,data,extra={}){const r=await worker.fetch(new Request('http://localhost:3051'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json','Cookie':cookie,...extra}}),...(data===undefined?{headers:{Cookie:cookie,...extra}}:{})}),env,{});if(r.headers.get('Set-Cookie'))cookie=r.headers.get('Set-Cookie').split(';')[0];return{status:r.status,body:await r.json()}},cookie:()=>cookie};}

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
test('Park Tudor daily chooses seven questions with scheduled categories and keeps practice separate',async()=>{
  assert.equal(PARK_TUDOR_QUESTIONS.length,163);
  assert.equal(PARK_TUDOR_QUESTIONS.reduce((n,q)=>n+q.answers.length,0),3837);
  const s=service();const today=(await s.call('/api/today')).body;
  const puzzle=parkTudorPuzzle(today.date);
  assert.equal(puzzle.prompts.length,7);for(const category of PARK_CATEGORIES.filter(c=>c!=='History & Legacy'))assert.ok(puzzle.prompts.some(p=>p.category===category));
  assert.deepEqual(today.prompts.map(p=>p.text),puzzle.prompts.map(p=>p.text));
  assert.deepEqual(parkTudorPuzzle(today.date).prompts.map(p=>p.id),puzzle.prompts.map(p=>p.id));
  const daily=(await s.call('/api/start',{})).body;
  assert.deepEqual(daily.prompts.map(p=>p.text),today.prompts.map(p=>p.text));
  const first=puzzle.prompts[0].answers[0];
  const firstName=first.answer.split(' ')[0];
  assert.equal((await s.call('/api/answer',{runId:daily.runId,round:0,answer:firstName})).body.rejected,true);
  const scored=await s.call('/api/answer',{runId:daily.runId,round:0,answer:first.answer,confirm:true});
  assert.equal(scored.body.result.answer,first.answer);
  const reference=(await s.call('/api/start',{practice:true})).body;
  assert.equal(reference.prompts[0].text,DEMO.prompts[0].text,'PRACTICE_QUESTIONS=reference keeps the reference puzzle');
  assert.notEqual(daily.runId,reference.runId);
  // By default practice plays Park Tudor questions, seven scheduled categories, none of them today's daily questions.
  delete s.env.PRACTICE_QUESTIONS;
  const bank=new Map(PARK_TUDOR_QUESTIONS.map(q=>[q.id,q])),todayIds=new Set(puzzle.prompts.map(p=>p.id));
  const practices=[];
  for(let i=0;i<12;i++)practices.push((await s.call('/api/start',{practice:true})).body);
  for(const practice of practices){
    assert.equal(practice.mode,'practice');assert.equal(practice.questionSet,'park_practice');
    assert.deepEqual(practice.prompts.map(p=>bank.get(p.id)?.category),puzzle.prompts.map(p=>p.category));
    assert.ok(practice.prompts.every(p=>!todayIds.has(p.id)),'practice leaves out the daily questions');
    const again=(await s.call('/api/state?run='+practice.runId)).body;
    assert.deepEqual(again.prompts.map(p=>p.id),practice.prompts.map(p=>p.id),'a run keeps its questions');
  }
  assert.ok(new Set(practices.map(p=>p.prompts.map(q=>q.id).join())).size>1,'different practice runs get different questions');
  const run=practices[0],answer=bank.get(run.prompts[0].id).answers[0].answer;
  const scoredPractice=await s.call('/api/answer',{runId:run.runId,round:0,answer,confirm:true});
  assert.equal(scoredPractice.body.result.answer,answer);
  s.env.DB.close();
});
test('campus route advances at each 65-point boundary and stops at the Commons',()=>{
  assert.deepEqual(SCENE_NAMES,['FOOTBALL FIELD','WELLNESS CENTER','SCHOOL HALLWAY','SCHOOL CLASSROOM','SCHOOL HALLWAY','WOOD ROOM','AYRES AUDITORIUM','THE COMMONS']);
  assert.equal(sceneForScore(0),0);
  assert.equal(sceneForScore(64),0);
  assert.equal(sceneForScore(65),1);
  assert.equal(sceneForScore(129),1);
  assert.equal(sceneForScore(130),2);
  assert.equal(sceneForScore(195),3);
  assert.equal(sceneForScore(260),4);
  assert.equal(sceneForScore(325),5);
  assert.equal(sceneForScore(390),6);
  assert.equal(sceneForScore(455),7);
  assert.equal(sceneForScore(700),7);
  assert.match(shareText(1,[{score:85,tier:'deepcut'}]),/85\/700 · scene 2\/8/);
});
test('scene label follows the panther across desktop and phone views',()=>{
  assert.equal(sceneForScore(55),0);
  assert.equal(sceneAtScreenX(55,1440,1000,1440*.24),1);
  assert.equal(sceneAtScreenX(55,390,844,390*.25),0);
  assert.equal(sceneAtScreenX(64,390,844,390*.25),1);
  assert.equal(sceneAtScreenX(520,390,844,390*.7),7);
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

// ---- /api/answer: grading outcomes mapped onto the response protocol ----

const GNOCCHI = DEMO.prompts[0].answers.find(a => a.answer === 'Gnocchi');
const practiceRun = async s => (await s.call('/api/start', { practice: true })).body.runId;
const submit = (s, runId, answer, extra = {}) => s.call('/api/answer', { runId, round: 0, answer, ...extra });
const answerRows = (s, runId) => s.env.DB.prepare('SELECT COUNT(*) AS n, SUM(score) AS score FROM answers WHERE run_id=?').bind(runId).first();

test('accept: the listed answer scores at once with no confirmation step', async () => {
  const s = service();
  const runId = await practiceRun(s);
  assert.equal(grade('Gnocchi', DEMO.prompts[0]).outcome, 'accept');
  const { body } = await submit(s, runId, 'Gnocchi');
  assert.equal(body.correction, undefined);
  assert.equal(body.result.answer, 'Gnocchi');
  assert.equal(body.result.score, TIERS[GNOCCHI.tier].score);
  assert.equal(body.state.round, 1);
  s.env.DB.close();
});

test('correct: a typo is previewed, then scores when re-sent with confirm', async () => {
  const s = service();
  const runId = await practiceRun(s);
  assert.equal(grade('Gnochi', DEMO.prompts[0]).outcome, 'correct');
  const preview = await submit(s, runId, 'Gnochi');
  assert.deepEqual(preview.body, { correction: 'Gnocchi', original: 'Gnochi' });
  assert.equal((await answerRows(s, runId)).n, 0);
  const confirmed = await submit(s, runId, 'Gnochi', { confirm: true });
  assert.equal(confirmed.body.result.answer, 'Gnocchi');
  assert.equal(confirmed.body.result.rawAnswer, 'Gnochi');
  assert.equal(confirmed.body.result.score, TIERS[GNOCCHI.tier].score);
  s.env.DB.close();
});

test('correct: the client flow of re-sending the corrected text scores it', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const { correction } = (await submit(s, runId, 'Gnochi')).body;
  const confirmed = await submit(s, runId, correction, { confirm: true });
  assert.equal(confirmed.body.result.answer, 'Gnocchi');
  const skipped = service();
  const otherRun = await practiceRun(skipped);
  const direct = await submit(skipped, otherRun, 'Gnochi', { previewCorrection: false });
  assert.equal(direct.body.result.answer, 'Gnocchi');
  s.env.DB.close();
  skipped.env.DB.close();
});

test('more: asks for detail, scores nothing and never reveals an answer', async () => {
  const s = service();
  const daily = (await s.call('/api/start', {})).body;
  const prompt = parkTudorPuzzle(daily.date).prompts[0];
  const firstNames = [...new Set(prompt.answers.map(a => a.answer.split(' ')[0]))];
  const vague = firstNames.find(name => grade(name, prompt).outcome === 'more');
  assert.ok(vague, 'the faculty prompt has a first name that needs a surname');
  const { status, body } = await submit(s, daily.runId, vague);
  assert.equal(status, 200);
  assert.equal(body.rejected, true);
  assert.equal(body.needMore, true);
  assert.equal(body.message, `“${vague}” is not enough to pick an answer. add a last name`);
  for (const { answer } of prompt.answers) assert.ok(!body.message.includes(answer), answer);
  assert.equal(body.candidates, undefined);
  assert.equal((await answerRows(s, daily.runId)).n, 0);
  assert.equal((await s.call('/api/state?run=' + daily.runId)).body.round, 0);
  s.env.DB.close();
});

test('more: other reasons get their own hint', async () => {
  const s = service();
  const runId = await practiceRun(s);
  assert.equal(grade('potatoes', DEMO.prompts[0]).outcome, 'more');
  const { body } = await submit(s, runId, 'potatoes');
  assert.equal(body.needMore, true);
  assert.equal(body.message, '“potatoes” fits more than one answer. be more specific');
  s.env.DB.close();
});

test('reject: nothing plausible keeps the existing rejected response', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const { body } = await submit(s, runId, 'zzzzzzzzzz');
  assert.deepEqual(body, { rejected: true, message: '“zzzzzzzzzz”: no echo. try again' });
  assert.equal((await answerRows(s, runId)).n, 0);
  s.env.DB.close();
});

test('timeout: a confident typo scores without confirmation, a vague answer scores zero', async () => {
  const typo = service();
  const typoRun = await practiceRun(typo);
  const scored = await submit(typo, typoRun, 'Gnochi', { timeout: true });
  assert.equal(scored.body.result.answer, 'Gnocchi');
  assert.equal(scored.body.result.score, TIERS[GNOCCHI.tier].score);
  assert.equal(scored.body.state.round, 1);

  const vague = service();
  const vagueRun = await practiceRun(vague);
  const zero = await submit(vague, vagueRun, 'potatoes', { timeout: true });
  assert.equal(zero.body.rejected, undefined);
  assert.equal(zero.body.result.answer, null);
  assert.equal(zero.body.result.score, 0);
  assert.equal(zero.body.result.rawAnswer, 'potatoes');
  assert.equal(zero.body.state.round, 1);
  typo.env.DB.close();
  vague.env.DB.close();
});

test('timeout grace: a timed submission just past the window scores, a manual one does not', async () => {
  const windowAgo = ms => Date.now() - 25000 - ms;
  const graced = service();
  const gracedRun = await practiceRun(graced);
  graced.env.LOCAL_DEVELOPMENT = 'false';
  await graced.env.DB.prepare('UPDATE runs SET round_start=? WHERE id=?').bind(windowAgo(500), gracedRun).run();
  const inGrace = await submit(graced, gracedRun, 'Gnocchi', { timeout: true });
  assert.equal(inGrace.body.result.score, TIERS[GNOCCHI.tier].score);

  const manual = service();
  const manualRun = await practiceRun(manual);
  manual.env.LOCAL_DEVELOPMENT = 'false';
  await manual.env.DB.prepare('UPDATE runs SET round_start=? WHERE id=?').bind(windowAgo(500), manualRun).run();
  const tooLate = await submit(manual, manualRun, 'Gnocchi');
  assert.equal(tooLate.body.result.score, 0);
  assert.equal(tooLate.body.result.answer, null);
  graced.env.DB.close();
  manual.env.DB.close();
});

test('duplicate and concurrent submissions score a round exactly once', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const replies = await Promise.all([1, 2, 3, 4].map(() => submit(s, runId, 'Gnocchi')));
  for (const { status, body } of replies) {
    assert.equal(status, 200);
    assert.equal(body.state.results.length, 1);
    assert.equal(body.state.score, TIERS[GNOCCHI.tier].score);
    assert.equal(body.state.round, 1);
  }
  const different = await submit(s, runId, 'Aligot');
  assert.equal(different.body.alreadyScored, true);
  assert.equal(different.body.state.score, TIERS[GNOCCHI.tier].score);
  assert.deepEqual({ ...(await answerRows(s, runId)) }, { n: 1, score: TIERS[GNOCCHI.tier].score });

  const racing = service();
  const racingRun = await practiceRun(racing);
  const [first, second] = await Promise.all([submit(racing, racingRun, 'Gnocchi'), submit(racing, racingRun, 'Aligot')]);
  assert.equal(first.body.state.results.length, 1);
  assert.deepEqual(second.body.state.results, first.body.state.results);
  assert.equal((await answerRows(racing, racingRun)).n, 1);
  s.env.DB.close();
  racing.env.DB.close();
});

/** Counts database round trips, split into rate-limiter statements and the rest. */
function countRoundTrips(env) {
  const counts = { limiter: 0, other: 0 };
  const { DB } = env;
  // A limiter statement writes rate_limits. The run read also looks at it (the round's probe count) and is not one.
  const tally = sql => { counts[/^\s*(INSERT INTO|DELETE FROM) rate_limits\b/.test(sql) ? 'limiter' : 'other']++; };
  const counted = (sql, statement) => ({
    first: (...args) => { tally(sql); return statement.first(...args); },
    all: (...args) => { tally(sql); return statement.all(...args); },
    run: (...args) => statement.run(...args),
  });
  env.DB = {
    ...DB,
    prepare(sql) {
      const prepared = DB.prepare(sql);
      return { ...counted(sql, prepared), bind: (...args) => ({ sql, ...counted(sql, prepared.bind(...args)) }) };
    },
    batch(statements) { counts.other++; return DB.batch(statements); },
  };
  return { counts, restore: () => { env.DB = DB; } };
}

test('an accepted answer reads the run once and the answers once', async () => {
  const s = service();
  const runId = await practiceRun(s);
  const { counts, restore } = countRoundTrips(s.env);
  const { body } = await submit(s, runId, 'Gnocchi');
  restore();
  assert.equal(body.result.answer, 'Gnocchi');
  // SELECT run, one batch (insert answer + advance run), SELECT answers.
  assert.equal(counts.other, 3);
  assert.ok(counts.limiter >= 1);

  await s.call('/api/next', { runId });
  const rejected = countRoundTrips(s.env);
  const reply = await s.call('/api/answer', { runId, round: 1, answer: 'zzzzzzzzzz' });
  rejected.restore();
  assert.equal(reply.body.rejected, true);
  assert.equal(rejected.counts.other, 1);
  s.env.DB.close();
});

test('the rate limiter still counts every POST and blocks past the limit', async () => {
  const s = service();
  const runId = await practiceRun(s);
  assert.equal((await s.env.DB.prepare('SELECT SUM(count) AS n FROM rate_limits').first()).n, 1);
  await submit(s, runId, 'zzzzzzzzzz');
  assert.equal((await s.env.DB.prepare('SELECT SUM(count) AS n FROM rate_limits').first()).n, 2);
  await s.env.DB.prepare('UPDATE rate_limits SET count=?').bind(100).run();
  const blocked = await submit(s, runId, 'Gnocchi');
  assert.equal(blocked.status, 429);
  assert.equal((await answerRows(s, runId)).n, 0);
  s.env.DB.close();
});
