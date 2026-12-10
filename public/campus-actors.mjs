// Pixel actors are drawn in the same 384x216 coordinates as each campus panel.
const box=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
function walker(c,x,y,phase,shirt){
  const step=Math.sin(phase),bob=Math.round(Math.abs(step));
  c.save();c.translate(Math.round(x),Math.round(y)-bob);
  box(c,-3,0,6,6,'#d6a07b');box(c,-4,-2,8,3,'#302b34');box(c,-5,6,10,10,shirt);
  box(c,-7,7+Math.round(step*2),2,8,'#d6a07b');box(c,5,7-Math.round(step*2),2,8,'#d6a07b');
  box(c,-4+Math.round(step*3),16,3,9,'#293649');box(c,1-Math.round(step*3),16,3,9,'#293649');
  box(c,-5+Math.round(step*3),24,5,2,'#17202a');box(c,1-Math.round(step*3),24,5,2,'#17202a');c.restore();
}
function speech(c,x,y,t,phase,color='#f7dbad'){
  for(let i=0;i<3;i++){const rise=(t*9+i*6+phase*4)%21;box(c,Math.round(x+5+i*4+Math.sin(t*2+i)*2),Math.round(y-rise),i===1?3:2,i===1?3:2,color)}
}
export function drawActors(c,scene,t){
  if(scene===0){
    for(let i=0;i<16;i++){const x=12+i*24,y=81+(i%3)*11,wave=Math.sin(t*5+i)*2;
      box(c,x,y-4+Math.round(wave),2,7,'#eac49c');box(c,x+2,y-5+Math.round(wave),5,3,i%2?'#f0c960':'#d44c58');
    }
    for(let i=0;i<8;i++){const x=(i*47+Math.round(t*5))%384,y=68+(i%3)*5;box(c,x,y,2,2,i%2?'#ffe79b':'#f2f0db')}
  }else if(scene===1){
    for(let i=0;i<3;i++){const x=35+i*66,lift=Math.round((1+Math.sin(t*3+i*2))*5);
      walker(c,x,126+lift,t*3+i,['#345f82','#af5b55','#4f7480'][i]);
      box(c,x-18,117+lift,36,2,'#2a3943');box(c,x-21,114+lift,4,8,'#182835');box(c,x+17,114+lift,4,8,'#182835');
    }
    for(const [x,i] of [[259,0],[338,1]])box(c,x+5,129+Math.round(Math.sin(t*4+i)*2),8,2,'#dba079');
  }else if(scene===2||scene===4){
    for(let i=0;i<8;i++){const dir=i%2?1:-1,speed=11+i%3*3,x=((i*53+dir*t*speed)%440+440)%440-28;
      walker(c,x,144+(i%3)*19,t*6+i*1.8,['#b04452','#3c6b9b','#5f774e','#d8a85a'][i%4]);
      if(i%3===0)box(c,x+7,158+(i%3)*19,7,8,'#344665');
    }
  }else if(scene===3){
    for(const [x,i] of [[42,0],[113,1]]){
      const hand=Math.round(Math.sin(t*3+i*1.5)*4);box(c,x+6,113+hand,8,2,'#d6a07b');
      speech(c,x+4,101,t,i,'#f8e4b7');
    }
    for(let i=0;i<8;i++){const x=133+(i%4)*63-Math.floor(i/4)*20,y=145+Math.floor(i/4)*35;
      box(c,x+Math.round(Math.sin(t*5+i)*2),y-4,5,2,'#d6a07b');box(c,x+7,y-3,2,2,'#f0df9d');
    }
  }else if(scene===5){
    for(const [x,y,i] of [[51,102,0],[194,126,1],[241,117,2],[325,102,3]]){
      speech(c,x+4,y,t,i,i===2?'#f6d28c':'#d2e7db');
      box(c,x-3,y+4+Math.round(Math.sin(t*3+i)*2),7,2,'#d6a07b');
    }
  }
}
