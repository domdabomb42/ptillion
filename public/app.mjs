import { TIERS, BANDS, ROUND_MS, ROUNDS, SCENE_STEP, SCENE_TOTAL, bandFor, shareText, etDate } from './rules.mjs?v=ptillion24';
import { Ocean } from './ocean.mjs?v=ptillion24';
import { Sound } from './sound.mjs?v=ptillion24';
import { DROP_MS, easeInOut, easeOut, iconUrl, tierImage, diveChart, distributionChart } from './presentation.mjs?v=ptillion24';
import { answerGate, gateNotice, createPauseSync, createRectCache, keepsClock, enterAction, queuedEnter, strayKey, roundLabel } from './round-state.mjs?v=ptillion24';

const $=id=>document.getElementById(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const runtime=JSON.parse($('runtime-config').textContent);
const testMode=runtime.local&&new URLSearchParams(location.search).has('test');
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{/* Private browsing can limit storage. */}};
const settings={lowPower:false,colorblind:false,corrections:true,clearRejected:false,shareLink:true,buddy:'panther',...read('ok:settings',{})};
const scene=new Ocean($('ocean'),$('mascot')),sound=new Sound();
let today=null,game=null,phase='intro',busy=false,clockOffset=0,autoSent=false,correction=null,lastTick=-1,review=null,currentScore=0,clockAtServer=0,gateShown='',statusStash=null,enterQueued=false,visualScore=0,scoreAnimation=null,promptExitTimer=null;
const now=()=>Date.now()+clockOffset+clockAtServer;
// DOM writes are skipped when nothing changed, so the 80 ms clock tick stays free of style and layout work.
function setText(element,value){
  const text=String(value);
  if(element.textContent!==text)element.textContent=text;
}
function setVar(element,name,value){
  const text=String(value);
  if(element.style.getPropertyValue(name)!==text)element.style.setProperty(name,text);
}
// Timer variables live on the elements that use them; changing them on :root restyled the whole page.
const timeScope=$('answer-dock'),urgencyScope=document.querySelector('.danger-glow');
// The typing sparkle needs the answer box position; it is measured at most this often.
const ANSWER_RECT_TTL_MS=400;
const answerRect=createRectCache({measure:()=>$('answer').getBoundingClientRect(),ttlMs:ANSWER_RECT_TTL_MS});
const answerBox=()=>answerRect.get();
const stageCovered=()=>Boolean(document.querySelector('dialog[open]'))||$('guide').open;
const inRound=()=>Boolean(game)&&['preview','answering'].includes(phase);
// The round clock is paused on the server while a dialog or the guide covers a live round. Every open, close,
// Escape and toggle event funnels into pauseSync.sync(), which sends one request per real change.
const pauseSync=createPauseSync({
  desired:()=>stageCovered()&&inRound(),
  send:async target=>{const rid=game.runId,state=await api('pause',{runId:rid,paused:target});if(game.runId===rid)setGame(state);},
  onSettle:()=>{tick();focusAnswer();},
  // A failed resume drops any queued Enter in tick(); the typed draft and the focus stay, and the status line says how to retry.
  onError:()=>tick(),
});
const currentGate=()=>answerGate({phase,paused:pauseSync.blocked&&stageCovered(),resuming:pauseSync.blocked&&!stageCovered(),stalled:pauseSync.failed&&pauseSync.paused&&!stageCovered(),busy,now:now(),roundStart:game?.roundStart??0,hasText:Boolean($('answer').value.trim())});
// The answer box takes focus the moment the stage is uncovered, without waiting for the resume request,
// so keys typed in that window land in the box instead of on the menu button the browser refocused.
const touchDevice=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0;
function focusAnswer(){if(!touchDevice&&phase==='answering'&&!stageCovered()&&document.activeElement!==$('answer'))$('answer').focus({preventScroll:true});}
// Enter is read through the gate: sent when the window is open, queued while the resume is in flight, a retry when it stalled.
function pressEnter(){
  const action=enterAction(currentGate());
  if(action==='submit'){void submit(false);return;}
  if(action==='none')return;
  if(action==='retry')void pauseSync.sync();
  enterQueued=true;tick();
}
// A queued Enter is sent once the round is back; a failed resume, a reopened menu or an emptied box drops it.
function flushEnter(gate){
  if(!enterQueued)return;
  const step=queuedEnter(gate);
  if(step==='keep')return;
  enterQueued=false;
  if(step==='submit')void submit(false);else syncGate();
}
// A run handed over by the server may still hold a pause from an earlier page; this releases it unless a dialog is open.
async function adoptPause(){pauseSync.reset(Boolean(game.pausedAt));await pauseSync.sync();}
// A closed-window notice borrows the status line and hands back whatever it replaced, such as a pending correction.
function showGateNotice(notice){
  if(notice===gateShown)return;
  const status=$('answer-status');
  if(!gateShown)statusStash={className:status.className,html:status.innerHTML};
  if(notice){status.className='answer-status';status.textContent=notice;}
  else if(status.textContent===gateShown&&statusStash){status.className=statusStash.className;status.innerHTML=statusStash.html;}
  gateShown=notice;
}
// The GO button and the status line always state why the answer window is open or closed.
function syncGate(){
  const gate=currentGate();
  $('submit-btn').disabled=!gate.canSubmit;
  showGateNotice(gateNotice(gate,{queued:enterQueued}));
  return gate;
}
// While a dialog or the guide covers the stage, the canvas and stage animations are frozen.
function syncStageCover(){
  const covered=stageCovered();
  scene.setCovered(covered);
  document.body.classList.toggle('stage-covered',covered);
  focusAnswer();
  void pauseSync.sync();
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,testMode?Math.min(ms,40):ms));
const analyticsAllowed=location.hostname===new URL(runtime.origin).hostname&&location.hostname!=='localhost'&&!navigator.webdriver&&!runtime.local;
function track(name,props={}){if(!analyticsAllowed)return;window.plausible?.(name,{props});window.gtag?.('event',name.toLowerCase().replace(/[^a-z0-9_]/g,'_'),props);window.clarity?.('event',name);}
function loadScript(src){const s=document.createElement('script');s.async=true;s.src=src;document.head.append(s);}
if(analyticsAllowed){
  window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)};window.plausible.init=function(o){window.plausible.o=o||{}};window.plausible.init();loadScript(runtime.plausible);
  if(runtime.ga4){window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config',runtime.ga4,{anonymize_ip:true});loadScript('https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(runtime.ga4));}
  if(runtime.clarity){window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)};loadScript('https://www.clarity.ms/tag/'+encodeURIComponent(runtime.clarity));}
}
async function api(path,data){
  const response=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),signal:AbortSignal.timeout(15000)});
  const body=await response.json();if(!response.ok)throw new Error(body.error||'The signal is lost. Please retry.');return body;
}
function setPhase(value){const card=$('prompt-card'),exiting=value==='plunge'&&!card.hidden;clearTimeout(promptExitTimer);card.classList.toggle('leaving',exiting);if(exiting)promptExitTimer=setTimeout(()=>{if(phase==='plunge')card.hidden=true;},testMode?40:650);phase=value;if(value==='answering')answerRect.reset();else document.body.classList.remove('timer-hot');document.body.dataset.phase=value;scene.setPhase(value);$('hero').hidden=false;$('intro').hidden=value!=='intro';card.hidden=!exiting&&!['preview','answering'].includes(value);$('answer-dock').hidden=value!=='answering';$('preview-label').hidden=value!=='preview';$('landing').hidden=value!=='landed';$('next-wrap').hidden=value!=='landed';$('results').hidden=value!=='done';$('falling-answer').hidden=value!=='plunge';$('tier-ladder').hidden=value!=='plunge';}
function applySettings(){scene.lowPower=settings.lowPower;document.body.classList.toggle('low-power',settings.lowPower);document.body.classList.toggle('colorblind',settings.colorblind);document.querySelectorAll('[data-setting]').forEach(input=>input.checked=!!settings[input.dataset.setting]);sound.mute(!!settings.muted);$('mute-btn').setAttribute('aria-pressed',String(!!settings.muted));$('mute-btn').setAttribute('aria-label',settings.muted?'Turn sound on':'Turn sound off');$('mute-btn').innerHTML=`<svg viewBox="0 0 20 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 6h3l4-4v12l-4-4H2z"/>${settings.muted?'<path d="m12 5 5 6m0-6-5 6" stroke="currentColor" stroke-width="2"/>':'<path d="M11 6h2v4h-2zm4-3h2v10h-2z"/>'}</svg>`;$('mascot').dataset.buddy=settings.buddy;const buddy=buddyOptions.find(b=>b.id===settings.buddy)||buddyOptions[0];settings.buddy=buddy.id;$('mascot').querySelector('img').src=buddy.src;$('mascot').querySelector('img').alt=buddy.name;$('mascot').querySelector('img').dataset.frame='';syncBuddyGold();}
const buddyOptions=[{id:'panther',name:'Park Tudor Panther',streak:0,src:'/assets/panther-sit.png'},{id:'schooler',name:'Schooler',streak:5,src:'/assets/schooler.svg'},{id:'rare',name:'Rare Squid',streak:14,src:'/assets/rare.svg'},{id:'deepcut',name:'Deep Cut Angler',streak:30,src:'/assets/deepcut.svg'},{id:'evil',name:'Shadow Panther',streak:45,src:'/assets/panther-sit.png'}];
applySettings();
function updateHud(){const results=game?.results||[];currentScore=results.reduce((s,r)=>s+r.score,0);$('score').textContent=Math.round(visualScore);$('depth').textContent=(scene.currentSceneIndex()+1)+'/'+SCENE_TOTAL;setText($('round-label'),roundLabel({game,phase,total:ROUNDS}));document.querySelectorAll('#round-dots i').forEach((dot,i)=>{const r=results.find(r=>r.round===i);dot.className=r?'done':i===(game?.round??-1)?'active':'';dot.style.setProperty('--dot-color',r?'#ffd166':'#26364b')});}
function saveRun(){if(!game)return;write('ok:run',{runId:game.runId,date:game.date,mode:game.mode});}
function setGame(value){if(!keepsClock(game,value))clockOffset=0;game=value;clockAtServer=typeof game.serverNow==='number'?game.serverNow-Date.now():0;visualScore=game.results.reduce((sum,r)=>sum+r.score,0);saveRun();updateHud();}
async function begin(practice=false){if(busy)return;busy=true;$('start-btn').disabled=true;$('boot-error').hidden=true;await sound.init();try{const response=await api('start',{practice});setGame(response);await adoptPause();sound.event('begin');scene.targetActive=1;review=null;if(game.completed){await showResults();return;}if(game.roundStart===null&&game.results.length){const last=game.results.at(-1);showLanding({...last,promptText:game.prompts[last.round]?.text});}else showRound();track('Dive Started',{mode:game.mode,day:game.dayNumber});}catch(e){setPhase('intro');$('boot-error').textContent=e.message;$('boot-error').hidden=false;}finally{busy=false;$('start-btn').disabled=false;}}
function showRound(){setPhase('preview');syncBuddyGold();correction=null;autoSent=false;lastTick=-1;gateShown='';statusStash=null;$('answer-status').textContent='';$('answer-status').className='answer-status';const p=game.prompts[game.round];$('prompt-number').textContent=`PROMPT ${game.round+1} OF 7`;$('prompt-text').textContent=p.text;$('answer').value=read('ok:draft:'+game.runId+':'+game.round,'');$('answer').disabled=true;$('submit-btn').disabled=true;scene.setDepth(currentScore*10);scene.roundBase=currentScore*10;scene.roundIndex=game.round;scene.round(currentScore*10);tick();}
async function submit(timeout=false){if(!game||busy||!inRound()||pauseSync.blocked)return;if(!timeout&&!syncGate().canSubmit)return;const raw=$('answer').value.trim();busy=true;syncGate();try{const response=await api('answer',{runId:game.runId,round:game.round,answer:raw,timeout,confirm:correction===raw,previewCorrection:settings.corrections});if(response.rejected){$('answer-status').className='answer-status';$('answer-status').textContent=response.message;sound.event('reject');$('answer').classList.remove('shake');void $('answer').offsetWidth;$('answer').classList.add('shake');if(settings.clearRejected)$('answer').value='';correction=null;}else if(response.correction){correction=response.correction;$('answer-status').className='answer-status correction';$('answer-status').innerHTML=`“${escape(raw)}” → corrects to “${escape(correction)}”<small>submit again to confirm · or edit</small>`;$('answer').value=correction;write('ok:draft:'+game.runId+':'+game.round,correction);}else if(response.alreadyScored){setGame(response.state);if(game.completed)await showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound();}else{const oldScore=currentScore;setGame(response.state);sound.event('submit');{const rect=answerBox();for(let i=0;i<12;i++)scene.typeAt(rect.left+Math.random()*rect.width,rect.top+Math.random()*rect.height,1);}track('Answer Scored',{mode:game.mode,round:response.result.round+1,tier:response.result.tier||'miss'});await plunge(response.result,oldScore);}}catch(e){$('answer-status').textContent=e.message;$('answer-status').className='answer-status';}finally{busy=false;if(phase==='answering'){syncGate();focusAnswer();}}}
function animateScore(from,to,gold=false){
  if(scoreAnimation)cancelAnimationFrame(scoreAnimation);
  const started=performance.now(),duration=testMode?60:gold?1100:700;
  const frame=t=>{const p=Math.min(1,(t-started)/duration),e=1-(1-p)**4;visualScore=from+(to-from)*e;scene.depth=visualScore*10;setText($('score'),Math.round(visualScore));if(p<1)scoreAnimation=requestAnimationFrame(frame);else{visualScore=to;if(gold){$('score').classList.add('slam');setTimeout(()=>$('score').classList.remove('slam'),520);}}};
  scoreAnimation=requestAnimationFrame(frame);
}
async function plunge(result,oldScore){
  setPhase('plunge');document.body.dataset.tier=result.tier||'miss';visualScore=oldScore;updateHud();scene.roundIndex=game.round;
  const fall=$('falling-answer'),ladder=$('tier-ladder');fall.textContent=result.answer?`“${result.answer.toUpperCase()}”`:'';fall.style.color=TIERS[result.tier]?.color||'#7d93b8';fall.style.setProperty('--chip-color',TIERS[result.tier]?.color||'#7d93b8');fall.style.left='0';fall.style.top='0';fall.style.translate=`${(.15*scene.w).toFixed(1)}px ${(scene.layout().height*.59).toFixed(1)}px`;
  ladder.innerHTML=result.tier?Object.entries(TIERS).map(([id,t])=>`<div class="tier-line" data-tier="${id}" data-score="${t.score}" style="--line-color:${t.color}"><span>${tierImage(id)}${t.name.toUpperCase()} · ${t.score}</span></div>`).join(''):'';
  const duration=testMode?80:DROP_MS[result.tier||'miss'],began=performance.now();let lastPassed=-1;
  if(result.tier)sound.event('sink');else{sound.event('miss');$('game').classList.add('shake');setTimeout(()=>$('game').classList.remove('shake'),500);}
  await new Promise(resolve=>{const frame=t=>{const p=Math.min(1,(t-began)/duration),e=easeInOut(p);scene.drop(oldScore*10,result,p);const sway=result.tier==='plankton'?36*Math.sin(p*7)*(1-.25*p):result.tier==='tooclever'?7*Math.sin(p*42):Math.sin(p*(result.tier==='krillion'?24:16))*(1-p)*(result.tier==='krillion'?26:14);fall.style.translate=`${((.15+.7*e)*scene.w+sway).toFixed(1)}px ${(scene.layout().height*.59).toFixed(1)}px`;fall.style.rotate=(sway*(result.tier==='plankton'?.55:.4))+'deg';
    const travelled=90+(result.score*10-90)*e;Array.from(ladder.children).forEach((line,i)=>{if(travelled>=Number(line.dataset.score)*10-4&&!line.classList.contains('active')){line.classList.add('active');if(i>lastPassed){sound.event('tier');lastPassed=i;}}});
    if(p<1)requestAnimationFrame(frame);else{scene.cameraDepth=scene.cameraTarget;resolve();}};requestAnimationFrame(frame);});
  showLanding(result,oldScore);
}
function showLanding(result,oldScore=currentScore-result.score){
  setPhase('landed');const tier=TIERS[result.tier];document.body.dataset.tier=result.tier||'miss';document.documentElement.style.setProperty('--tier',tier?.color||'#7d93b8');
  const icon=$('land-icon');icon.hidden=false;icon.src=iconUrl(result.tier);icon.style.visibility='visible';
  $('land-tier').textContent=tier?.name.toUpperCase()||'Spent Too Much Time at University';$('land-answer').textContent=result.answer?`“${result.answer}”`:'—';$('land-points').innerHTML=`<b>+${result.score} PTS</b>`;
  $('land-quip').textContent=result.quip||tier?.blurb||(result.rawAnswer?'never made it onto the reef.':'the clock beat you to it.');$('next-btn').textContent=game.completed?'SEE RESULTS →':"NEXT QUESTION →";
  if(tier)sound.event(result.tier);scene.target=currentScore*10;scene.roundIndex=game.round;
  if(!scene.fx)scene.fx={tier:result.tier,progress:1};
  scene.moveCamera(currentScore*10,testMode?1:500);
  const gold=result.tier==='krillion';visualScore=oldScore;
  if(gold){$('mascot').classList.remove('celebrate');void $('mascot').offsetWidth;$('mascot').classList.add('celebrate');setTimeout(()=>$('mascot').classList.remove('celebrate'),testMode?30:1250);scene.goldLandAt=performance.now();setTimeout(()=>{if(phase!=='landed'||game.results.at(-1)?.round!==result.round)return;syncBuddyGold();scene.burst('#ffd166',42);animateScore(oldScore,currentScore,true);},testMode?20:1000);}else animateScore(oldScore,currentScore);
  if(['rare','tooclever'].includes(result.tier)){$('game').classList.add('shake');setTimeout(()=>$('game').classList.remove('shake'),500);}
  if(result.score>=60){scene.burst(tier.color,result.score===100?36:22);document.querySelector('.flash').style.background=tier.color;document.querySelector('.flash').classList.remove('on');void document.querySelector('.flash').offsetWidth;document.querySelector('.flash').classList.add('on');}
  if(!gold)syncBuddyGold();updateHud();
}
async function next(){if(busy)return;busy=true;try{if(game.completed){sound.event('surface');const duration=Math.min(9000,Math.max(2500,(currentScore*10+30)*3));scene.moveCamera(currentScore*10,testMode?1:duration,easeOut);await showResults();return;}sound.event('begin');const data=await api('next',{runId:game.runId});setGame(data);showRound();}catch(e){$('land-quip').textContent=e.message;}finally{busy=false;}}
function syncBuddyGold(){const gold=game?.results.some(r=>r.tier==='krillion');$('mascot').classList.remove('gold');}
function historyStats(){const history=read('ok:history',{}),daily=Object.values(history).filter(r=>r.mode==='daily').sort((a,b)=>a.date.localeCompare(b.date));let bestStreak=0,streak=0,last=null;for(const r of daily){streak=last&&Date.parse(r.date)-Date.parse(last)===86400000?streak+1:1;bestStreak=Math.max(bestStreak,streak);last=r.date;}const diff=last?(Date.parse(etDate())-Date.parse(last))/86400000:Infinity;const current=diff<=1?streak:0;return{history,daily,played:daily.length,current,bestStreak,best:Math.max(0,...daily.map(r=>r.score)),average:daily.length?Math.round(daily.reduce((s,r)=>s+r.score,0)/daily.length):0};}
function storeHistory(){const history=read('ok:history',{}),key=game.mode==='daily'?game.date:game.runId;history[key]={date:game.date,dayNumber:game.dayNumber,mode:game.mode,score:currentScore,results:game.results};write('ok:history',history);}
function chart(results){return diveChart(results,escape);}
async function showResults(){setPhase('done');visualScore=currentScore;syncBuddyGold();scene.setDepth(currentScore*10);review=null;storeHistory();const band=bandFor(currentScore),stats=historyStats();document.documentElement.style.setProperty('--tier',TIERS[band.tier].color);$('results').innerHTML=`<header class="result-header"><span class="result-brand">PTILLION</span><span>${game.mode==='practice'?'Practice · ':''}Dive #${game.dayNumber} complete</span></header><div class="result-score"><strong>${currentScore}</strong><span>SCENE ${Math.min(SCENE_TOTAL,Math.floor(currentScore/SCENE_STEP)+1)}/${SCENE_TOTAL}</span></div><div class="distribution" id="distribution"><p>Checking campus scores…</p></div><p class="rule">DIVE LOG · FARTHER = RARER</p>${chart(game.results)}<p class="rule">THE BEARING</p><ul class="band-list">${BANDS.map(b=>`<li class="${b===band?'current':''}">${tierImage(b.tier)}<span class="band-range" style="color:${TIERS[b.tier].color}">${b.min}${b.min===450?'+':'–'+b.max}</span><span>${b.name}. ${b.text}</span></li>`).join('')}</ul><div class="share-actions"><button class="quiet" id="copy-result">Copy result</button>${navigator.share?'<button class="quiet" id="native-share">Share…</button>':''}</div><div class="actions"><button class="quiet" data-action="practice">KEEP DIVING ∞</button><button class="quiet" data-action="logbook">LOGBOOK ⟲</button><button class="quiet" data-action="guide">GUIDE & DOCS →</button></div><p class="rule">THE CATCH · TAP A ROUND FOR EVERY ANSWER</p><ul class="answer-review">${game.results.map((r,i)=>`<li><button class="review-toggle" aria-expanded="false" data-review="${i}" style="--dot-color:${TIERS[r.tier]?.color||'#43556b'}"><span class="review-number">${i+1}</span><i class="review-dot">${tierImage(r.tier)}</i><span class="review-question">${escape(game.prompts[i].text)}<small>${escape(r.answer||'—')}</small></span><span class="review-points">${r.score}</span><span class="review-sign">+</span></button><div class="review-expanded" hidden></div></li>`).join('')}</ul><p class="rule">LOGBOOK</p><p class="logbook-line">streak ${stats.current} · played ${stats.played} · avg ${stats.average} · best ${stats.best}</p><p class="reset-countdown" id="reset-countdown"></p><form class="suggestion" id="suggestion-form"><label for="suggestion">got an idea for a question? tell us what to ask</label><div><input id="suggestion" placeholder="name a type of cloud…" maxlength="1000"><button class="quiet" type="submit">submit</button></div><p class="muted" id="suggestion-status"></p></form><div><p class="muted">how was that dive? 1 = meh · 5 = great</p><div class="rating" role="group" aria-label="Rate your dive">${[1,2,3,4,5].map(n=>`<button data-rating="${n}" aria-pressed="false" aria-label="${n} out of 5">${n}</button>`).join('')}</div><p class="muted" id="rating-status"></p></div><footer class="original-footer result-footer"><p>one in a PTillion. Open source. Around campus.</p><nav><a href="https://github.com/domdabomb42/ptillion" target="_blank" rel="noopener noreferrer">GitHub ↗</a><a href="https://github.com/domdabomb42/ptillion/issues" target="_blank" rel="noopener noreferrer">Report a bug</a><a href="/privacy">Privacy</a><a href="/about">About</a><button class="text-button" data-action="guide">AI & Agent Docs</button></nav><p class="independent">Independent trivia game.</p></footer>`;$('results').scrollTop=0;$('results').classList.remove('scrolled');updateHud();if(!read('ok:completed-event:'+game.runId,false)){track('Dive Completed',{mode:game.mode,score:currentScore,day:game.dayNumber});if(analyticsAllowed)write('ok:completed-event:'+game.runId,true);}try{review=await api('review?run='+encodeURIComponent(game.runId));const d=$('distribution');if(phase!=='done')return;if(review.betterThan===null||game.mode!=='daily'){d.innerHTML=distributionChart([],currentScore,0)+`<p>${game.mode==='practice'?'Practice dive · your daily score stays unchanged.':'YOUR SCORE · MORE DAILY DIVES NEEDED FOR COMPARISON'}</p>`;}else{d.innerHTML=distributionChart(review.dist,currentScore,review.population)+`<p>BETTER THAN ${review.betterThan}% OF ${review.population} OTHER PTILLION DIVERS</p>`;}}catch{$('distribution').innerHTML='<p>Comparison temporarily unavailable. Your score is saved.</p>';}}
function resultText(){let text=shareText(game.dayNumber,game.results,location.origin);if(!settings.shareLink)text=text.replace('\n'+location.origin,'');if(game.mode==='practice')text=text.replace('PTillion #','PTillion practice #');return text;}
async function copyResult(button){try{await navigator.clipboard.writeText(resultText());button.textContent='Copied ✓';track('Result Copied',{score:currentScore});setTimeout(()=>button.textContent='Copy result',2200);}catch{button.textContent='Select and copy below';const box=document.createElement('textarea');box.value=resultText();box.readOnly=true;box.style.width='100%';button.parentElement.after(box);box.select();}}
async function expandReview(button){const i=Number(button.dataset.review),box=button.nextElementSibling,open=button.getAttribute('aria-expanded')==='true';button.setAttribute('aria-expanded',String(!open));button.querySelector('.review-sign').textContent=open?'+':'−';box.hidden=open;if(open)return;if(!review){box.innerHTML='<p class="muted">Loading accepted answers…</p>';try{review=await api('review?run='+encodeURIComponent(game.runId));}catch{box.innerHTML='<p class="muted">Could not load answers. Close and try again.</p>';return;}}const answers=review.prompts[i].answers,own=game.results[i].answer;box.innerHTML=`${answers.length>30?'<input class="search-answers" aria-label="Search accepted answers" placeholder="search '+answers.length+' answers…">':''}<ul class="review-list">${answers.map(a=>`<li data-answer="${escape(a.answer.toLowerCase())}" style="color:${TIERS[a.tier].color}"><span>${escape(a.answer)}${a.answer===own?'<b class="you">YOU</b>':''}${a.quip?'<small>'+escape(a.quip)+'</small>':''}</span><span>+${a.score}</span></li>`).join('')}</ul>`;}
function openLogbook(){const s=historyStats();$('logbook-content').innerHTML=`<div class="stats-grid"><div><strong>${s.current}</strong><span>Current streak</span></div><div><strong>${s.bestStreak}</strong><span>Best streak</span></div><div><strong>${s.played}</strong><span>Daily dives</span></div><div><strong>${s.best}</strong><span>Best daily score</span></div></div><ul class="history-list">${Object.values(s.history).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(r=>`<li><span>${escape(r.date)} <small>${r.mode}</small></span><span>${r.score} pts · scene ${Math.min(SCENE_TOTAL,Math.floor(r.score/SCENE_STEP)+1)}/${SCENE_TOTAL}</span></li>`).join('')||'<li>Your next dive starts your logbook.</li>'}</ul>`;openDialog('logbook-dialog');}
function openWardrobe(){const best=historyStats().bestStreak;$('buddy-list').innerHTML=buddyOptions.map(b=>`<button data-buddy="${b.id}" aria-pressed="${settings.buddy===b.id}" ${best<b.streak?'disabled':''}><img src="${b.src}" alt=""><span>${b.name}</span><small>${best>=b.streak?'Earned':b.streak+'-day streak'}</small></button>`).join('');openDialog('wardrobe-dialog');}
function openDialog(id){document.querySelectorAll('dialog[open]').forEach(d=>d.close());$(id).showModal();syncStageCover();}
function openGuide(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('guide').open=true;syncStageCover();track('Guide Opened');}
function closeGuide(){$('guide').open=false;syncStageCover();}
function doAction(action){document.querySelectorAll('dialog[open]').forEach(d=>d.close());if(action==='daily'){if(game?.mode==='daily'){if(game.completed)void showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound();}else void begin(false);}if(action==='practice')void begin(true);if(action==='guide')openGuide();if(action==='settings')openDialog('settings-dialog');if(action==='logbook')openLogbook();}
function tick(){if(inRound())flushEnter(syncGate());else enterQueued=false;if(inRound()&&!pauseSync.blocked){const remaining=game.roundStart+ROUND_MS-now();if(now()<game.roundStart){const count=Math.max(1,Math.ceil((game.roundStart-now())/1000));setText($('preview-label'),`getting ready · the clock starts in ${count}`);setText($('timer-number'),count);setVar(timeScope,'--time',1);document.body.classList.remove('timer-hot');setVar(urgencyScope,'--urgency',0);}else{if(phase==='preview'){setPhase('answering');$('answer').disabled=false;$('preview-label').textContent='';focusAnswer();syncGate();}const seconds=Math.max(0,Math.ceil(remaining/1000));document.body.classList.toggle('timer-hot',remaining<=3050);setText($('timer-number'),seconds);setVar(timeScope,'--time',Math.max(0,remaining/ROUND_MS));setVar(urgencyScope,'--urgency',seconds<=3&&!scene.reduced?(1-seconds/4)*(.35+Math.sin(Date.now()*.012)*.2):0);if(seconds>0&&seconds<=3&&seconds!==lastTick){sound.event('tick');lastTick=seconds;}if(remaining<=0&&!autoSent&&!busy){autoSent=true;void submit(true);}}}else setVar(urgencyScope,'--urgency',0);if($('reset-countdown')&&game){const d=Math.max(0,(game.resetsAt-Date.now())/1000),h=Math.floor(d/3600),m=Math.floor(d%3600/60),s=Math.floor(d%60);setText($('reset-countdown'),`next dive in ${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`);}if(game)setText($('depth'),(scene.currentSceneIndex()+1)+'/'+SCENE_TOTAL);}
$('start-btn').addEventListener('click',()=>begin(false));$('practice-btn').addEventListener('click',()=>begin(true));$('menu-btn').addEventListener('click',()=>openDialog('menu-dialog'));$('settings-btn').addEventListener('click',()=>openDialog('settings-dialog'));$('wardrobe-btn').addEventListener('click',openWardrobe);$('logbook-btn').addEventListener('click',openLogbook);$('guide-btn').addEventListener('click',openGuide);$('guide-link').addEventListener('click',openGuide);$('close-guide').addEventListener('click',closeGuide);$('guide').addEventListener('toggle',syncStageCover);$('next-btn').addEventListener('click',next);
$('mute-btn').addEventListener('click',async()=>{await sound.init();settings.muted=!settings.muted;write('ok:settings',settings);applySettings();});$('mascot').addEventListener('click',async()=>{await sound.init();sound.event('blub');$('mascot').classList.remove('poked');void $('mascot').offsetWidth;$('mascot').classList.add('poked');setTimeout(()=>$('mascot').classList.remove('poked'),1000)});
$('answer-form').addEventListener('submit',e=>{e.preventDefault();void submit(false)});$('answer').addEventListener('input',()=>{const r=answerBox();scene.typeAt(r.left+14+Math.min(11*$('answer').value.length,r.width-28),r.top+5);write('ok:draft:'+game.runId+':'+game.round,$('answer').value);enterQueued=false;if(correction!==$('answer').value){correction=null;$('answer-status').textContent='';gateShown='';statusStash=null;}tick()});
// Enter is handled here because a disabled GO button stops the browser's own form submission while the round is resuming.
$('answer').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing)return;e.preventDefault();pressEnter();});
// While the resume is in flight, a key that lands outside the answer box is brought back to it before any button can act on it.
document.addEventListener('keydown',e=>{const route=strayKey({state:currentGate().state,key:e.key,modified:e.ctrlKey||e.metaKey||e.altKey,inAnswer:document.activeElement===$('answer')});if(route==='pass')return;$('answer').focus({preventScroll:true});if(route==='enter'){e.preventDefault();pressEnter();}},true);
document.addEventListener('click',e=>{const close=e.target.closest('[data-close]');if(close)close.closest('dialog').close();const action=e.target.closest('[data-action]');if(action)doAction(action.dataset.action);const r=e.target.closest('[data-review]');if(r)void expandReview(r);const copy=e.target.closest('#copy-result');if(copy)void copyResult(copy);if(e.target.closest('#native-share'))navigator.share?.({text:resultText()}).catch(()=>{});const buddy=e.target.closest('[data-buddy]');if(buddy){settings.buddy=buddy.dataset.buddy;write('ok:settings',settings);applySettings();openWardrobe()}const rating=e.target.closest('[data-rating]');if(rating){api('feedback',{kind:'rating',text:rating.dataset.rating}).then(()=>{document.querySelectorAll('[data-rating]').forEach(b=>b.setAttribute('aria-pressed',String(b===rating)));$('rating-status').textContent='Thanks for the feedback.'}).catch(err=>$('rating-status').textContent=err.message)}});
document.addEventListener('change',e=>{if(e.target.matches('[data-setting]')){settings[e.target.dataset.setting]=e.target.checked;write('ok:settings',settings);applySettings()}});
document.addEventListener('input',e=>{if(e.target.matches('.search-answers')){const text=e.target.value.toLowerCase();e.target.nextElementSibling.querySelectorAll('li').forEach(li=>li.hidden=!li.dataset.answer.includes(text));}});
document.addEventListener('submit',e=>{if(e.target.id==='suggestion-form'){e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;api('feedback',{kind:'suggestion',text:$('suggestion').value}).then(()=>{$('suggestion-status').textContent='Thanks — noted.';$('suggestion').value=''}).catch(err=>$('suggestion-status').textContent=err.message).finally(()=>button.disabled=false)}});
document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',syncStageCover);d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})});
$('export-history').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(read('ok:history',{}),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ptillion-history.json';a.click();URL.revokeObjectURL(url)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('guide').open)closeGuide();if(e.key.toLowerCase()==='f'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)&&!e.ctrlKey&&!e.metaKey){if(document.fullscreenElement)document.exitFullscreen?.();else $('game').requestFullscreen?.().catch(()=>{})}});
// Let the browser reveal a tapped caret naturally. Only the question and overlays scroll internally.
// The results sheet invites scrolling until the reader has started to.
const RESULTS_SCROLLED_PX=16;
$('results').addEventListener('scroll',()=>$('results').classList.toggle('scrolled',$('results').scrollTop>RESULTS_SCROLLED_PX),{passive:true});
function viewport(){
  const visual=window.visualViewport;
  const height=visual?.height||innerHeight, width=visual?.width||innerWidth;
  const root=document.documentElement;
  setVar(root,'--vh',height+'px');
  setVar(root,'--vw',width+'px');
  setVar(root,'--visual-top',(visual?.offsetTop||0)+'px');
  setVar(root,'--visual-left',(visual?.offsetLeft||0)+'px');
  root.classList.toggle('touch-device',touchDevice);
  root.classList.toggle('compact-viewport',touchDevice&&height<520);
  answerRect.reset();
}
viewport();window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport);window.addEventListener('resize',viewport);
window.render_game_to_text=()=>JSON.stringify({phase,prompt:game?.prompts[game.round]?.text||null,round:game?.round??0,totalRounds:7,score:Math.round(visualScore),targetScore:currentScore,depth:Math.round(scene.depth),targetDepth:scene.target,cameraDepth:Math.round(scene.cameraDepth),effect:scene.fx?.tier||null,seconds:game?Math.max(0,Math.ceil((game.roundStart+ROUND_MS-now())/1000)):null,results:game?.results.map(r=>({answer:r.answer,tier:r.tier,score:r.score}))||[],draft:$('answer').value,correction,mode:game?.mode||'daily',paused:pauseSync.blocked,gate:currentGate().state,queued:enterQueued,sound:{supported:!!(window.AudioContext||window.webkitAudioContext),state:sound.ac?.state||'not-started',muted:sound.muted},coordinates:`origin at top-left, x rightward, y downward; one scene per ${SCENE_STEP} points`,lowPower:settings.lowPower});
window.advanceTime=async ms=>{if(!runtime.local)return;clockOffset+=Math.max(0,ms);scene.time+=ms/1000;scene.depth=scene.target;scene.active=scene.targetActive;scene.cameraDepth=scene.cameraTarget;scene.cameraJob=null;scene.draw();tick();await new Promise(r=>setTimeout(r,0));};
setInterval(tick,80);
(async()=>{try{today=await api('today');$('day-number').textContent='DIVE #'+today.dayNumber;$('sample-note').hidden=!today.sample;const saved=read('ok:run',null);if(saved?.date===today.date&&saved?.runId){try{const restored=await api('state?run='+encodeURIComponent(saved.runId));if(restored.mode==='daily'&&restored.questionSet!==today.questionSet){write('ok:run',null)}else{setGame(restored);await adoptPause();if(pauseSync.paused){pauseSync.reset(false);throw new Error('The saved dive could not resume.');}if(game.completed)await showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound()}}catch{write('ok:run',null)}}}catch(e){$('boot-error').textContent=e.message;$('boot-error').hidden=false;}})();
