// Original campus pixel art, drawn once at low resolution and scaled with nearest-neighbor sampling.
import { drawActors } from './campus-actors.mjs';
export const SCENE_STEP=70;
export const SCENE_NAMES=['FOOTBALL FIELD','FITNESS & STUDY','SCHOOL HALLWAY','CLASSROOM','SCHOOL HALLWAY','WOOD LOUNGE'];
const W=384,H=216;
const box=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
function person(c,x,y,shirt='#bb555e',skin='#dba079',s=1){c.save();c.translate(x,y);c.scale(s,s);box(c,-3,0,6,6,skin);box(c,-4,-2,8,3,'#302b34');box(c,-5,6,10,10,shirt);box(c,-7,7,2,8,skin);box(c,5,7,2,8,skin);box(c,-4,16,3,8,'#293649');box(c,1,16,3,8,'#293649');box(c,-5,24,4,2,'#17202a');box(c,1,24,4,2,'#17202a');c.restore()}
function window(c,x,y,w=30,h=40){box(c,x-2,y-2,w+4,h+4,'#e8e1c8');box(c,x,y,w,h,'#70afbf');box(c,x+2,y+2,w-4,9,'#b8dce0');box(c,x+w/2-1,y,2,h,'#f1e6c8');box(c,x,y+h/2,w,2,'#f1e6c8')}
function lamp(c,x,y){box(c,x-7,y,14,3,'#fff0b2');box(c,x-12,y+3,24,2,'#f3d99b')}
function table(c,x,y,w=38){box(c,x,y,w,5,'#82604b');box(c,x+4,y+5,3,13,'#59483f');box(c,x+w-7,y+5,3,13,'#59483f')}
function field(c){
  box(c,0,0,W,H,'#8ac7df');
  for(let i=0;i<7;i++)box(c,10+i*53,16+i%2*5,32,4,'#e6eff0');
  // A parking lot above the shorter central stand.
  box(c,60,55,245,33,'#747f80');box(c,60,55,245,3,'#d8d5c4');
  for(let i=0;i<6;i++){const x=71+i*38;box(c,x,66,27,9,['#ca5052','#f0ebd9','#506d8b'][i%3]);box(c,x+5,63,16,4,'#779aab');box(c,x+4,75,4,3,'#27313c');box(c,x+20,75,4,3,'#27313c');}
  for(let x=65;x<305;x+=38)box(c,x,81,2,5,'#eee7d2');
  // Trees occupy the left edge; a paved path leads away on the right.
  for(const [x,y] of [[8,77],[27,69],[47,83]]){box(c,x+7,y+17,5,37,'#705340');box(c,x,y+4,25,20,'#2d6948');box(c,x+4,y-3,19,15,'#398459');box(c,x+8,y-8,12,9,'#4a9362');}
  box(c,306,86,78,40,'#b8b4a5');box(c,306,86,78,4,'#dbd3bc');for(let x=314;x<384;x+=20)box(c,x,108,11,2,'#eee4c6');
  box(c,63,87,239,39,'#394455');for(let i=0;i<5;i++)box(c,63,91+i*7,239,2,'#78858a');
  for(let i=0;i<48;i++){const x=68+(i*37)%228,y=92+Math.floor(i/16)*11;box(c,x,y,3,3,['#e7c7a1','#f1d8b8','#bf846b'][i%3]);box(c,x-1,y+3,5,4,['#ece0d0','#d14856','#e9b44b'][i%3]);}
  box(c,0,126,W,90,'#3b8156');for(let i=0;i<6;i++)box(c,0,127+i*16,W,8,i%2?'#438b5c':'#3a8053');
  for(let x=22;x<W;x+=42){box(c,x,130,2,83,'#e0ecdc');box(c,x-3,170,8,2,'#e0ecdc')}
  // Each fork is taller and each support is shorter than the former posts.
  for(const x of [39,340]){box(c,x,101,4,32,'#f6d773');box(c,x-15,99,34,4,'#f6d773');box(c,x-15,56,3,45,'#f6d773');box(c,x+16,56,3,45,'#f6d773')}
  // Red-jersey team lined up on the sideline in front of the crowd.
  for(let i=0;i<10;i++){const x=88+i*21;person(c,x,132+(i%2)*2,'#c13d48',['#c68b68','#e0b18b','#855c43'][i%3],.7);box(c,x-2,141+(i%2)*2,4,2,'#f4eee2')}
  person(c,199,130,'#8e202e','#56372e',1);
}
function gym(c){box(c,0,0,W,H,'#cbd8d4');box(c,0,0,W,18,'#33424b');for(let x=20;x<W;x+=58)lamp(c,x,17);for(let x=15;x<230;x+=56)window(c,x,34,40,54);box(c,0,97,W,5,'#586e70');box(c,0,102,W,114,'#9faeb0');box(c,0,171,W,45,'#566d75');for(let x=13;x<220;x+=66){box(c,x,66,4,99,'#293943');box(c,x+42,66,4,99,'#293943');box(c,x,66,46,5,'#40545b');box(c,x+4,111,40,3,'#e1e5db');box(c,x-3,106,7,11,'#172633');box(c,x+44,106,7,11,'#172633')}box(c,239,30,145,74,'#eee0c5');for(let x=248;x<365;x+=31)window(c,x,42,24,39);box(c,239,104,145,6,'#755f4d');box(c,242,114,142,87,'#b8ab91');for(let x=246;x<375;x+=44)table(c,x,143,35);person(c,259,120,'#2c6079');person(c,338,119,'#ae584f');person(c,111,129,'#394f77')}
function hallway(c,other=false){box(c,0,0,W,H,other?'#c9c0ae':'#d2d4c9');box(c,0,0,W,20,'#44545b');for(let x=35;x<W;x+=80)lamp(c,x,16);box(c,136,20,112,106,'#b2c9c5');box(c,146,30,92,88,'#5b8590');box(c,177,61,30,57,'#a2c8c5');for(let x=4;x<124;x+=27){box(c,x,53,23,86,'#51677b');box(c,x+2,57,19,77,'#728a9e');box(c,x+17,89,2,3,'#e9c16b')}for(let x=262;x<382;x+=27){box(c,x,53,23,86,'#51677b');box(c,x+2,57,19,77,'#728a9e');box(c,x+3,89,2,3,'#e9c16b')}box(c,0,137,W,79,'#b6ab9d');for(let i=0;i<7;i++)box(c,0,137+i*i*2,W,1,'#d8c7ae');box(c,2,37,75,5,'#ac564f');box(c,306,37,75,5,'#ac564f');let shift=other?14:0;person(c,145+shift,133,'#b04452');person(c,214-shift,137,'#3c6b9b');person(c,300,158,'#5f774e');person(c,64,167,'#d8a85a');box(c,100,174,15,12,'#273e62')}
function classroom(c){box(c,0,0,W,H,'#e6dac3');box(c,0,0,W,18,'#5e584e');for(let x=55;x<W;x+=90)lamp(c,x,16);box(c,10,39,164,80,'#455f58');box(c,15,44,154,70,'#2e554d');for(let i=0;i<5;i++)box(c,25+i*24,64+i%2*10,15,2,'#d6dac1');window(c,231,35,55,77);window(c,299,35,55,77);box(c,0,126,W,5,'#7e6e5e');box(c,0,131,W,85,'#ac9181');table(c,16,137,80);person(c,42,105,'#9c4e54');person(c,113,102,'#456d86');for(let row=0;row<2;row++)for(let col=0;col<4;col++){let x=115+col*63-row*20,y=143+row*35;table(c,x,y,38);person(c,x+18,y-24,['#c25d5b','#4c7893','#857046','#8d5f85'][(row+col)%4],'#d6a07b',.68)}}
function lounge(c){box(c,0,0,W,H,'#3a2b29');for(let x=0;x<W;x+=20){box(c,x,0,18,159,x%40?'#594039':'#68483b');box(c,x+17,0,2,159,'#302527')}box(c,0,0,W,14,'#2e2222');box(c,0,150,W,66,'#6d5141');for(let y=156;y<216;y+=14)box(c,0,y,W,2,'#4b392f');box(c,35,23,78,71,'#a9794c');box(c,40,28,68,61,'#263f4a');box(c,45,33,58,51,'#b99468');box(c,55,40,38,30,'#45626b');for(let x=139;x<366;x+=59){box(c,x,22,47,96,'#372c2c');for(let y=31;y<110;y+=18){box(c,x+3,y,40,3,'#a67d55');for(let j=0;j<5;j++)box(c,x+5+j*7,y-12,5,12,['#8d514e','#d7ad70','#627d75'][j%3])}}for(const x of [16,276]){box(c,x,125,92,22,'#665159');box(c,x+5,115,82,20,'#755b63');box(c,x+7,147,7,18,'#322b30');box(c,x+79,147,7,18,'#322b30')}table(c,143,155,96);person(c,51,101,'#4b708a');person(c,325,101,'#aa594e');person(c,194,125,'#928153');person(c,241,116,'#4e7b70');box(c,0,197,W,5,'#332727')}
const painters=[field,gym,c=>hallway(c),classroom,c=>hallway(c,true),lounge];
export const sceneForScore=score=>Math.min(5,Math.max(0,Math.floor(score/SCENE_STEP)));
export class Panorama{
  constructor(){this.panels=painters.map(paint=>{const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;paint(canvas.getContext('2d'));return canvas})}
  draw(ctx,width,height,score,time=0){const position=Math.min(5,Math.max(0,score/SCENE_STEP)),base=Math.floor(position),crop=Math.min(W,Math.round(H*width/height)),sourceX=Math.round((W-crop)*(position-base));ctx.save();ctx.imageSmoothingEnabled=false;for(let i=Math.max(0,base-1);i<=Math.min(5,base+1);i++){const x=Math.round((i-position)*width);if(x<=-width||x>=width)continue;ctx.drawImage(this.panels[i],crop<W?sourceX:0,0,crop,H,x,0,width,height);ctx.save();ctx.beginPath();ctx.rect(x,0,width,height);ctx.clip();ctx.translate(x,0);ctx.scale(width/crop,height/H);ctx.translate(-sourceX,0);drawActors(ctx,i,time);ctx.restore()}ctx.restore();return {scene:base,progress:position-base}}
}
