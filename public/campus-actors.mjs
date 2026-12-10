// Pixel actors are drawn in the same 384x216 coordinates as each campus panel.
const box=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
const HAIR='#302b34',SKIN='#d6a07b';
function hair(c,longHair){if(longHair){box(c,-5,-2,10,15,HAIR);box(c,-5,6,2,8,HAIR);box(c,3,6,2,8,HAIR)}}
function walker(c,x,y,phase,shirt,longHair=false){
  const step=Math.sin(phase),bob=Math.round(Math.abs(step));
  c.save();c.translate(Math.round(x),Math.round(y)-bob);
  hair(c,longHair);box(c,-3,0,6,6,SKIN);box(c,-4,-2,8,3,HAIR);box(c,-5,6,10,10,shirt);
  box(c,-7,7+Math.round(step*2),2,8,'#d6a07b');box(c,5,7-Math.round(step*2),2,8,'#d6a07b');
  box(c,-4+Math.round(step*3),16,3,9,'#293649');box(c,1-Math.round(step*3),16,3,9,'#293649');
  box(c,-5+Math.round(step*3),24,5,2,'#17202a');box(c,1-Math.round(step*3),24,5,2,'#17202a');c.restore();
}
function standing(c,x,y,shirt,skin=SKIN,{longHair=false,gesture='rest',time=0,phase=0,scale=1,lift=0,talking=false}={}){
  c.save();c.translate(Math.round(x),Math.round(y));c.scale(scale,scale);
  hair(c,longHair);box(c,-3,0,6,6,skin);box(c,-4,-2,8,3,HAIR);
  box(c,-5,6,10,10,shirt);box(c,-4,16,3,8,'#293649');box(c,1,16,3,8,'#293649');
  box(c,-5,24,4,2,'#17202a');box(c,1,24,4,2,'#17202a');
  if(gesture==='lift'){
    box(c,-7,-8+lift,2,16-lift,skin);box(c,5,-8+lift,2,16-lift,skin);
  }else{
    box(c,-7,7,2,8,skin);
    const raised=gesture==='raise'||gesture==='teach'&&Math.sin(time*1.5+phase)>0;
    if(raised){box(c,5,7,3,3,skin);box(c,7,5,3,3,skin);box(c,9,2,2,4,skin)}
    else if(gesture==='write'||gesture==='teach'||gesture==='greet'){
      const elbow=gesture==='write'?(Math.sin(time*1.6+phase)>0?9:10):9;
      box(c,5,7,3,3,skin);box(c,7,elbow,3,3,skin);box(c,9,elbow+1,3,2,skin);
    }else box(c,5,7,2,8,skin);
  }
  if(talking)box(c,2,4,Math.sin(time*1.8+phase)>0?2:1,1,'#624946');
  c.restore();
}
function soundWaves(c,x,y,t,phase,color='#f7dbad'){
  const pulse=((t+phase*.22)%1.6+1.6)%1.6/1.6;
  const count=Math.min(3,1+Math.floor(pulse*4));
  c.save();c.globalAlpha=pulse<.75?.9:.9*(1-(pulse-.75)/.25);
  box(c,x+5,y+2,1,1,color);box(c,x+6,y+3,1,3,color);box(c,x+5,y+6,1,1,color);
  if(count>=2){
    box(c,x+9,y,1,2,color);box(c,x+10,y+2,1,1,color);
    box(c,x+11,y+3,1,3,color);box(c,x+10,y+6,1,1,color);box(c,x+9,y+7,1,2,color);
  }
  if(count>=3){
    box(c,x+14,y-2,1,2,color);box(c,x+15,y,1,1,color);box(c,x+16,y+1,1,2,color);
    box(c,x+17,y+3,1,3,color);box(c,x+16,y+6,1,2,color);box(c,x+15,y+8,1,1,color);box(c,x+14,y+9,1,2,color);
  }
  c.restore();
}
function nameplate(c,name,x,y,color='#ffecae'){
  c.save();c.font='bold 9px VT323, monospace';c.textAlign='center';
  const width=Math.ceil(c.measureText(name).width)+8;
  box(c,Math.round(x-width/2),y-9,width,11,'#091522de');
  c.shadowColor=color;c.shadowBlur=6;c.fillStyle=color;c.fillText(name,x,y-1);
  c.restore();
}
export function drawActors(c,scene,t){
  if(scene===0){
    for(let i=0;i<12;i++){const x=72+i*19,y=93+(i%3)*9,wave=Math.round(Math.sin(t*2+i));
      box(c,x,y-4+wave,2,7,'#eac49c');box(c,x+2,y-5+wave,5,3,i%2?'#f0c960':'#d44c58');
    }
    for(let i=0;i<8;i++){const x=70+(i*29+Math.round(t*5))%225,y=83+(i%3)*5;box(c,x,y,2,2,i%2?'#ffe79b':'#f2f0db')}
    nameplate(c,'Mr. Summerville',199,125,'#ffe78f');
  }else if(scene===1){
    for(let i=0;i<3;i++){const x=35+i*66,lift=Math.round((1+Math.sin(t*1.8+i*2))*1.5);
      standing(c,x,126,['#345f82','#af5b55','#4f7480'][i],SKIN,{gesture:'lift',lift,longHair:i===1});
      box(c,x-18,117+lift,36,2,'#2a3943');box(c,x-21,114+lift,4,8,'#182835');box(c,x+17,114+lift,4,8,'#182835');
    }
    standing(c,210,127,'#284b59','#be8d6b',{gesture:'greet',time:t});
    nameplate(c,'Coach Clarke',210,121,'#b6f5e7');
  }else if(scene===2||scene===4){
    for(let i=0;i<8;i++){const dir=i%2?1:-1,speed=11+i%3*3,x=((i*53+dir*t*speed)%440+440)%440-28;
      walker(c,x,144+(i%3)*19,t*6+i*1.8,['#b04452','#3c6b9b','#5f774e','#d8a85a'][i%4],i%3===0||i===5);
    }
    if(scene===2){
      standing(c,91,143,'#674d79','#d0a17d',{longHair:true,gesture:'greet',time:t});nameplate(c,'Ms. Brown',91,137,'#ffe5ab');
      standing(c,278,142,'#3f6874','#bd8466',{gesture:'greet',time:t});nameplate(c,'Mr. McSparrin',278,136,'#ffe5ab');
    }else{
      standing(c,91,143,'#4a5c81','#c28e70',{gesture:'greet',time:t});nameplate(c,'Dr. Johnson',91,137,'#ffe5ab');
      standing(c,278,142,'#785a6b','#d4a184',{longHair:true,gesture:'greet',time:t});nameplate(c,'Mrs. Freehauf',278,136,'#ffe5ab');
    }
  }else if(scene===3){
    for(const [x,y,i,shirt] of [[42,105,0,'#9c4e54'],[113,102,1,'#456d86']]){
      standing(c,x,y,shirt,SKIN,{gesture:'teach',time:t,phase:i,talking:true});
      soundWaves(c,x,y,t,i,'#91624d');
    }
    for(let i=0;i<8;i++){
      const row=Math.floor(i/4),col=i%4,x=108+col*67-row*18+16,y=144+row*34-24;
      standing(c,x,y,['#b44c51','#476b86','#857046','#8d5f85'][(row+col)%4],SKIN,
        {scale:.68,longHair:i%2===0,gesture:i===2||i===6?'raise':'write',time:t,phase:i});
    }
    nameplate(c,'Dr. McGrath',42,94,'#f8e4b7');
    nameplate(c,'Mr. PetenGOAT',113,91,'#f8e4b7');
  }else if(scene===5){
    for(const [x,y,i,shirt,longHair] of [[51,101,0,'#4b708a',true],[194,125,1,'#928153',false],[241,116,2,'#4e7b70',true],[325,101,3,'#aa594e',true]]){
      standing(c,x,y,shirt,SKIN,{longHair,gesture:'greet',time:t,phase:i,talking:true});
      soundWaves(c,x,y,t,i,i===2?'#f6d28c':'#d2e7db');
    }
    nameplate(c,'Mrs. Webster',241,108,'#ffe4a8');
  }
}
