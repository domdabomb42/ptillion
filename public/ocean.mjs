import { easeInOut } from './presentation.mjs';
import { Panorama, SCENE_NAMES, SCENE_STEP, sceneForScore } from './panorama.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

export class Ocean {
  constructor(canvas,mascot){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.mascot=mascot;
    this.panorama=new Panorama();
    this.phase='intro';
    this.depth=0;
    this.target=0;
    this.cameraDepth=0;
    this.cameraTarget=0;
    this.active=0;
    this.targetActive=0;
    this.time=0;
    this.runFrame=0;
    this.runSpeed=0;
    this.lastRunAt=0;
    this.lastRunDepth=0;
    this.particles=[];
    this.fx=null;
    this.lowPower=false;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last=0;
    this.mx=.72;
    this.my=.66;
    this.resize();
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
    requestAnimationFrame(t=>this.tick(t));
  }
  layout(){const mobile=this.w<700,rail=this.w>=1200?180:0,bottom=mobile?50:90;return{mobile,rail,bottom,height:this.h-bottom,left:rail,width:this.w-rail*2,center:this.w/2-24}}
  resize(){
    const oldWidth=this.w,oldHeight=this.h;
    this.w=this.canvas.clientWidth;
    this.h=this.canvas.clientHeight;
    this.canvas.width=Math.ceil(this.w/2);
    this.canvas.height=Math.ceil(this.h/2);
    this.ctx.setTransform(.5,0,0,.5,0,0);
    this.ctx.imageSmoothingEnabled=false;
    if(oldHeight&&(oldHeight!==this.h||oldWidth!==this.w)&&['preview','answering'].includes(this.phase)){
      this.cameraDepth=this.cameraTarget=this.roundBase||0;
      this.cameraJob=null;
    }
    this.draw();
  }
  moveCamera(to,duration=800,ease=easeInOut){
    this.cameraTarget=to;
    this.cameraJob={from:this.cameraDepth,to,start:performance.now(),duration:this.reduced?1:duration,ease};
  }
  setPhase(phase){this.phase=phase;this.targetActive=phase==='intro'||phase==='done'?0:1;if(phase==='intro')this.moveCamera(0,500)}
  setDepth(value){this.target=value;if(!['plunge','surface'].includes(this.phase)){this.depth=value;if(['landed','done'].includes(this.phase))this.moveCamera(value,this.phase==='done'?1:500)}}
  round(depth){this.target=depth;this.depth=depth;this.fx=null;this.roundBase=depth;this.runFrame=0;this.runSpeed=0;this.lastRunAt=0;this.lastRunDepth=depth;this.moveCamera(depth,500)}
  drop(oldDepth,result,progress){
    this.cameraJob=null;
    this.fx={tier:result.tier,progress,startDepth:oldDepth,resultDepth:oldDepth+result.score*10};
    const eased=result.tier==='plankton'?(1-Math.cos(Math.PI*progress))/2:easeInOut(progress);
    this.cameraDepth=mix(oldDepth,oldDepth+result.score*10,eased);
    const now=performance.now();
    if(this.lastRunAt){
      const elapsed=Math.max(.008,(now-this.lastRunAt)/1000);
      const pointsPerSecond=Math.max(0,(this.cameraDepth-this.lastRunDepth)/10/elapsed);
      this.runSpeed=mix(this.runSpeed,pointsPerSecond,.35);
    }
    this.lastRunAt=now;this.lastRunDepth=this.cameraDepth;
    this.cameraTarget=oldDepth+result.score*10;
    this.depth=this.cameraDepth;
    this.target=this.cameraTarget;
  }
  typeAt(x,y,n=2){
    if(this.reduced)return;
    for(let i=0;i<n;i++)this.particles.push({x:x+(Math.random()-.5)*8,y:y+Math.random()*10,vx:(Math.random()-.5)*8,vy:-35-Math.random()*15,life:1,color:'#d2edec'});
  }
  burst(color='#4de3ff',n=30){
    if(this.reduced)return;
    const l=this.layout();
    for(let i=0;i<(this.lowPower?n/3:n);i++)this.particles.push({x:l.center,y:l.height/2-60,vx:(Math.random()-.5)*220,vy:(Math.random()-.5)*240-40,life:1,color});
  }
  tick(now){
    const dt=Math.min(.05,(now-this.last)/1000||.016);
    if(!document.hidden&&(!this.lowPower||now-this.last>=50)){
      this.dt=dt;this.last=now;this.time+=this.reduced?0:dt;
      if(this.phase==='plunge'&&this.target>this.cameraDepth+1)
        this.runFrame+=dt*clamp(1.4+this.runSpeed/22,1.4,7);
      if(this.cameraJob){const job=this.cameraJob,t=clamp((now-job.start)/job.duration,0,1);this.cameraDepth=mix(job.from,job.to,job.ease(t));if(t===1)this.cameraJob=null}
      this.active=mix(this.active,this.targetActive,1-Math.exp(-3.6*dt));
      for(const p of this.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt;p.life-=dt*.65}
      this.particles=this.particles.filter(p=>p.life>0);
      this.draw();
    }
    requestAnimationFrame(t=>this.tick(t));
  }
  draw(){
    if(!this.ctx)return;
    const c=this.ctx,w=this.w,h=this.h,l=this.layout(),score=Math.max(0,this.cameraDepth/10);
    c.fillStyle='#111a24';c.fillRect(0,0,w,h);
    this.panorama.draw(c,w,h,score,this.time);
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#07111bcc');shade.addColorStop(.18,'#07111b22');shade.addColorStop(.65,'#07111b00');shade.addColorStop(1,'#07111be8');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    const scene=sceneForScore(score);
    c.fillStyle='#07111bdc';c.fillRect(w/2-115,Math.max(75,h*.13),230,27);
    c.fillStyle='#f8e9cb';c.textAlign='center';c.font='18px VT323';c.fillText(`${scene+1}/6  ${SCENE_NAMES[scene]}`,w/2,Math.max(94,h*.13+19));c.textAlign='left';
    for(const p of this.particles){c.globalAlpha=p.life;c.fillStyle=p.color;c.fillRect(p.x,p.y,4,4)}c.globalAlpha=1;
    const hero=document.getElementById('hero');if(hero){hero.style.top='';hero.style.opacity=['intro','done'].includes(this.phase)?'1':'0'}
    const card=document.getElementById('prompt-card');
    if(card&&['preview','answering','plunge'].includes(this.phase)){
      const dockTop=h-(l.mobile?115:125),cardHeight=card.offsetHeight||180;
      card.style.top=Math.max(90,Math.min(l.mobile?175:210,(dockTop-cardHeight)/2))+'px';
    }
    const landing=document.getElementById('landing');
    if(landing&&this.phase==='landed')landing.style.top=Math.max(115,Math.min(h*.30,h-landing.offsetHeight-125))+'px';
    // The avatar crosses the viewport over the five scene transitions.
    const pantherX=w*(.15+.7*Math.min(1,score/(SCENE_STEP*5)));
    const pantherY=this.phase==='intro'?h*.67:this.phase==='done'?h*.17:this.phase==='landed'?h*.77:h*.69;
    const follow=1-Math.exp(-3.5*(this.dt||.016));this.mx=mix(this.mx*w,pantherX,follow)/w;this.my=mix(this.my*h,pantherY,follow)/h;
    const isPanther=['panther','evil'].includes(this.mascot.dataset.buddy);
    const running=isPanther&&!this.reduced&&this.phase==='plunge'&&this.target>this.cameraDepth+1;
    this.mascot.dataset.running=String(running);
    if(isPanther){
      const frame=running?`panther-run-${1+Math.floor(this.runFrame)%2}.png`:'panther-sit.png';
      const img=this.mascot.querySelector('img');
      if(img.dataset.frame!==frame){img.dataset.frame=frame;img.src='/assets/'+frame}
    }
    const size=this.phase==='landed'&&this.fx?.tier==='krillion'?(l.mobile?130:160):(l.mobile?115:140);
    this.mascot.style.width=size+'px';this.mascot.style.height=size+'px';this.mascot.style.left=(this.mx*w-size/2)+'px';this.mascot.style.top=(this.my*h-size/2)+'px';this.mascot.style.transform='none';
  }
}
