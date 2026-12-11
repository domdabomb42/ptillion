// Original campus pixel art, drawn once at low resolution and scaled with nearest-neighbor sampling.
import { drawActors } from './campus-actors.mjs?v=ptillion24';
import { SCENE_STEP, SCENE_TOTAL } from './rules.mjs?v=ptillion24';
export { SCENE_STEP };
export const SCENE_NAMES=['FOOTBALL FIELD','WELLNESS CENTER','SCHOOL HALLWAY','SCHOOL CLASSROOM','SCHOOL HALLWAY','WOOD ROOM','AYRES AUDITORIUM','THE COMMONS'];
const W=384,H=216;
const box=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
function person(c,x,y,shirt='#bb555e',skin='#dba079',s=1,longHair=false){c.save();c.translate(x,y);c.scale(s,s);if(longHair){box(c,-5,-2,10,15,'#302b34');box(c,-5,6,2,8,'#302b34');box(c,3,6,2,8,'#302b34')}box(c,-3,0,6,6,skin);box(c,-4,-2,8,3,'#302b34');box(c,-5,6,10,10,shirt);box(c,-7,7,2,8,skin);box(c,5,7,2,8,skin);box(c,-4,16,3,8,'#293649');box(c,1,16,3,8,'#293649');box(c,-5,24,4,2,'#17202a');box(c,1,24,4,2,'#17202a');c.restore()}
function window(c,x,y,w=30,h=40){box(c,x-2,y-2,w+4,h+4,'#e8e1c8');box(c,x,y,w,h,'#70afbf');box(c,x+2,y+2,w-4,9,'#b8dce0');box(c,x+w/2-1,y,2,h,'#f1e6c8');box(c,x,y+h/2,w,2,'#f1e6c8')}
function lamp(c,x,y){box(c,x-7,y,14,3,'#fff0b2');box(c,x-12,y+3,24,2,'#f3d99b')}
function table(c,x,y,w=38){box(c,x,y,w,5,'#82604b');box(c,x+4,y+5,3,13,'#59483f');box(c,x+w-7,y+5,3,13,'#59483f')}
function field(c){
  box(c,0,0,W,H,'#9ec4d4');
  for(let i=0;i<7;i++)box(c,8+i*56,16+i%3*5,36,3,'#e5e8e4');
  // The photo has a narrow parking area visible behind the bleachers, not a
  // broad row of cars suspended above them.
  box(c,0,82,308,27,'#65734f');box(c,0,91,308,13,'#58605b');
  for(const [x,color] of [[1,'#d9dedc'],[21,'#343c45'],[43,'#c7d0cd'],[268,'#303b43'],[286,'#d5d7cc']]){
    box(c,x,94,20,6,color);box(c,x+4,91,11,4,color);box(c,x+5,92,9,2,'#7f9ba7');
    box(c,x+3,100,4,2,'#222930');box(c,x+15,100,4,2,'#222930');
  }
  // Bare trees and their branches rise behind the left end of the stands.
  for(const [x,top] of [[14,54],[42,47],[58,70]]){
    box(c,x,top+24,4,62-top,'#4d4e49');box(c,x-11,top+19,25,3,'#4d4e49');
    box(c,x-7,top+9,2,15,'#4d4e49');box(c,x+9,top+7,2,17,'#4d4e49');
    box(c,x-18,top+11,13,2,'#59605a');box(c,x+9,top+3,15,2,'#59605a');
  }
  // White press box, dark window band and word-mark panels above silver seats.
  box(c,134,59,104,36,'#dce2de');box(c,134,57,104,3,'#f2f1e6');
  for(let x=139;x<235;x+=19){box(c,x,64,17,17,'#b6d0ce');box(c,x+2,66,13,13,'#637a7e');box(c,x+8,65,2,15,'#e3e8e2')}
  box(c,134,82,104,9,'#27323b');for(let x=138;x<236;x+=18){box(c,x,84,14,2,x%3?'#e7d8ca':'#a23e47');box(c,x+3,87,8,1,'#e6e0d4')}
  box(c,131,91,110,4,'#f0efe9');box(c,158,51,55,2,'#363f41');
  for(let x=161;x<212;x+=18){box(c,x,48,13,3,'#30373d');box(c,x+3,46,7,2,'#5d6467')}
  // The school building sits to the right, beyond a narrow path.
  box(c,305,68,79,57,'#d9ded9');box(c,305,65,79,5,'#566267');
  for(let x=311;x<384;x+=18){box(c,x,72,14,34,'#eceee7');box(c,x+3,78,8,18,'#789394');box(c,x+12,72,2,34,'#9caaa9')}
  box(c,305,109,79,9,'#bfc5bd');box(c,305,118,79,8,'#a99f8c');
  box(c,62,95,241,31,'#465054');
  for(let y=97;y<126;y+=5){box(c,62,y,241,3,'#bdc4c4');box(c,62,y+3,241,1,'#e0e2dd')}
  for(let x=66;x<303;x+=46){box(c,x,95,2,30,'#d5dedc');box(c,x+2,97,1,26,'#738081')}
  box(c,62,124,241,3,'#333e43');
  for(let i=0;i<48;i++){const x=68+(i*37)%228,y=100+Math.floor(i/16)*8;box(c,x,y,3,3,['#e7c7a1','#f1d8b8','#bf846b'][i%3]);box(c,x-1,y+3,5,3,['#ece0d0','#d14856','#e9b44b'][i%3]);}
  box(c,0,126,W,90,'#3b8156');for(let i=0;i<6;i++)box(c,0,127+i*16,W,8,i%2?'#438b5c':'#3a8053');
  for(let x=22;x<W;x+=42){box(c,x,130,2,83,'#e0ecdc');box(c,x-3,170,8,2,'#e0ecdc')}
  // Each fork is taller and each support is shorter than the former posts.
  for(const x of [39,340]){box(c,x,101,4,32,'#f6d773');box(c,x-15,99,34,4,'#f6d773');box(c,x-15,56,3,45,'#f6d773');box(c,x+16,56,3,45,'#f6d773')}
  // Red-jersey team lined up on the sideline in front of the crowd.
  for(let i=0;i<10;i++){const x=88+i*21;person(c,x,132+(i%2)*2,'#c13d48',['#c68b68','#e0b18b','#855c43'][i%3],.7);box(c,x-2,141+(i%2)*2,4,2,'#f4eee2')}
  person(c,199,130,'#8e202e','#56372e',1);
}
function gym(c){
  // The left half follows the photographed weight room: dark open ceiling,
  // window wall, red racks, colored plates, and a black marked lifting floor.
  box(c,0,0,225,H,'#a8c6be');box(c,0,0,225,38,'#1d2429');
  for(let x=0;x<225;x+=42){box(c,x,7,2,31,'#536064');box(c,x+7,20,34,2,'#657174')}
  for(let x=16;x<225;x+=75){box(c,x,28,51,4,'#e6eadf');box(c,x+5,31,42,2,'#f8f6df')}
  for(let x=3;x<221;x+=53){box(c,x,43,49,70,'#b7d4cf');box(c,x+4,47,41,61,'#789c95');box(c,x+19,47,3,62,'#dce3d6');box(c,x+3,75,44,3,'#e4e5db')}
  box(c,0,113,225,103,'#292d33');box(c,0,122,225,2,'#a8a9a4');
  for(let x=12;x<221;x+=67){
    box(c,x,57,4,101,'#b52d38');box(c,x+43,57,4,101,'#b52d38');
    box(c,x,57,47,4,'#e3e0d5');box(c,x+5,93,37,3,'#7a8586');
    box(c,x+4,78,5,11,'#c8454c');box(c,x+38,78,5,11,'#c8454c');
    box(c,x-3,117,53,2,'#d7d7ca');box(c,x+20,60,2,43,'#444c4c');
    for(const [offset,color] of [[-8,'#1766a0'],[-14,'#22916b'],[47,'#1766a0'],[53,'#22916b']]){
      box(c,x+offset,88,6,26,color);box(c,x+offset+1,90,4,22,'#31525b');
    }
  }
  for(let x=12;x<219;x+=54){box(c,x,167,35,3,'#dddcd0');box(c,x+8,174,27,2,'#dddcd0')}
  box(c,83,185,58,14,'#a92939');box(c,94,188,35,4,'#e4d6cf');
  // Small school-spirit banner tucked into the ceiling of the weight room.
  box(c,164,6,53,19,'#9d2937');box(c,166,8,49,15,'#b53644');
  const bannerGlyphs={
    '#':['01010','11111','01010','11111','01010'],
    W:['10001','10001','10101','10101','01010'],
    A:['01110','10001','11111','10001','10001'],
    T:['11111','00100','00100','00100','00100']
  };
  for(const [index,letter] of [...'#WAT'].entries())for(let row=0;row<5;row++)for(let col=0;col<5;col++){
    if(bannerGlyphs[letter][row][col]==='1')box(c,168+index*12+col*2,11+row*2,2,2,'#f4e9dc');
  }

  // Straight-on wellness center: broad ascending steps, glass and study bar.
  box(c,225,0,159,H,'#d7d5cb');box(c,225,0,159,33,'#a8764a');
  for(let x=229;x<384;x+=10)box(c,x,0,2,34,'#795332');
  for(let x=244;x<384;x+=55){box(c,x,19,35,3,'#f9f2d8');box(c,x+7,23,21,2,'#fff8e8')}
  box(c,225,33,159,68,'#ece9de');
  for(let x=302;x<384;x+=21){box(c,x,60,20,40,'#798f8d');box(c,x+2,63,16,35,'#b7d3cd');box(c,x+9,62,2,38,'#e4e4d8')}
  for(let x=305;x<384;x+=20){box(c,x,42,11,15,'#966d46');box(c,x+2,44,7,10,'#d2bc8e')}
  box(c,225,101,159,115,'#999b9a');for(let y=128;y<216;y+=19)box(c,225,y,159,2,'#bcbcb4');
  // Wide treads rise from the foreground to the far landing.
  for(let i=0;i<6;i++){
    const y=181-i*15,x=228+i*7,w=70-i*6;
    box(c,x,y,w,14,'#b59b72');box(c,x,y,w,3,'#e6d3ad');box(c,x,y+11,w,3,'#826b54');
  }
  box(c,224,91,46,4,'#e9e5da');box(c,226,92,3,86,'#555e5c');
  for(let i=0;i<4;i++)box(c,237+i*11,95+i*21,3,33,'#59615f');
  box(c,300,112,84,8,'#9a663d');box(c,300,120,84,12,'#a84347');
  for(let x=307;x<383;x+=26){box(c,x,135,17,18,'#b84044');box(c,x+3,153,2,19,'#383a3a');box(c,x+13,153,2,19,'#383a3a')}
  box(c,302,177,79,4,'#896e58');box(c,305,181,3,20,'#5b4c41');box(c,371,181,3,20,'#5b4c41');
  person(c,259,120,'#2c6079','#dba079',1,true);person(c,338,119,'#ae584f','#dba079',1,true);
}
function ceiling(c){
  box(c,0,0,W,38,'#e9e8de');box(c,0,30,W,3,'#a6a9a3');
  for(let x=0;x<W;x+=49)box(c,x,0,1,31,'#c2c6bd');
  for(let x=20;x<W;x+=108){box(c,x,10,37,12,'#fff9dd');box(c,x+3,12,31,8,'#fffef1')}
}
function carpet(c,top=138){
  box(c,0,top,W,H-top,'#666765');box(c,0,top,W,5,'#3a4140');
  for(let y=top+7;y<H;y+=8)for(let x=(y%16)*2;x<W;x+=18)box(c,x,y,8,1,'#797a74');
}
function locker(c,x,y,w=21,h=31){
  box(c,x,y,w,h,'#075e54');box(c,x+2,y+2,w-4,h-4,'#087567');box(c,x+w-2,y,2,h,'#03453f');
  box(c,x+4,y+5,w-8,2,'#479b87');box(c,x+5,y+8,w-10,1,'#064e47');
  box(c,x+4,y+h-8,w-8,1,'#54a28f');box(c,x+4,y+h-5,w-8,1,'#075348');
  box(c,x+w-6,y+13,3,5,'#d2d8c4');box(c,x+w-6,y+14,2,2,'#525b59');
}
function classroomDoor(c,x){
  box(c,x-2,35,70,102,'#d6d5c9');box(c,x,39,66,98,'#6e4b3b');
  box(c,x+4,42,58,92,'#684536');box(c,x+24,66,17,39,'#b8ccc5');
  box(c,x+27,69,11,33,'#647c7e');box(c,x+49,108,5,3,'#d1c6ad');
}
function lockerHallway(c){
  ceiling(c);box(c,0,34,W,106,'#e5e3d9');box(c,0,53,W,4,'#b6b7aa');
  // Locker bays frame two wood classroom doors.
  for(const [start,end] of [[0,120],[292,384]])for(let x=start;x<end;x+=22)for(let row=0;row<2;row++)locker(c,x,70+row*32,21,31);
  box(c,119,62,5,76,'#deddd3');box(c,288,62,5,76,'#deddd3');
  box(c,0,64,120,3,'#b99a6b');box(c,292,64,92,3,'#b99a6b');
  classroomDoor(c,133);classroomDoor(c,213);
  carpet(c,138);
  // Wood bench and black baseboard from the second hallway photo.
  box(c,5,139,68,5,'#aa7642');box(c,6,143,65,2,'#d9aa65');
  box(c,10,145,4,13,'#463e38');box(c,65,145,4,13,'#463e38');
  box(c,0,135,W,3,'#202c2b');
}
function trophy(c,x,y){
  box(c,x-2,y+12,10,2,'#b89a57');box(c,x+1,y+4,4,9,'#ddb961');
  box(c,x,y+1,6,5,'#e7d28a');box(c,x+2,y-2,2,3,'#e7d28a');
  box(c,x-1,y+14,8,3,'#55483e');
}
function trophyHallway(c){
  ceiling(c);box(c,0,34,W,104,'#e9e6dd');
  // A glass trophy case on the left, green lockers on the right.
  box(c,7,39,156,94,'#cad1cb');box(c,12,44,146,84,'#3e4644');
  box(c,14,46,142,80,'#5e645d');for(let y of [72,99])box(c,14,y,142,2,'#bac7ba');
  for(let x=21;x<149;x+=23){trophy(c,x,53+(x%3)*2);trophy(c,x+3,80+(x%4))}
  for(let x=25;x<145;x+=34)box(c,x,105,25,12,'#705746');
  box(c,7,39,156,4,'#dce3dc');box(c,7,39,4,94,'#dce3dc');box(c,159,39,4,94,'#dce3dc');
  box(c,83,43,2,85,'#c1d1cc');box(c,9,126,152,5,'#b7c1b8');
  box(c,176,61,208,4,'#b99a6b');
  for(let x=177;x<384;x+=22)for(let row=0;row<2;row++)locker(c,x,70+row*32,21,31);
  box(c,171,61,5,76,'#dce2d9');
  box(c,169,68,12,14,'#263039');box(c,171,70,8,10,'#d6c7af');
  carpet(c,138);box(c,0,135,W,3,'#303633');
}
function classroom(c){
  ceiling(c);box(c,0,34,W,98,'#e8e6df');
  // Whiteboard, projector and large right-side windows from the classroom photo.
  box(c,9,45,167,76,'#b8bcb6');box(c,13,49,159,68,'#e7ebe4');
  for(let i=0;i<5;i++){box(c,20+i*25,62+i%2*10,17,1,'#899e98');box(c,28+i*21,80+i%3*5,10,1,'#abb5ad')}
  box(c,91,35,14,8,'#8d938c');box(c,97,43,2,7,'#747b75');
  for(let x=258;x<382;x+=41){window(c,x,47,38,72);box(c,x+1,64,36,2,'#ddd8ca');box(c,x+1,85,36,2,'#ddd8ca')}
  box(c,182,56,45,59,'#aaa99f');box(c,186,59,37,51,'#554d40');
  carpet(c,132);box(c,0,128,W,4,'#646963');
  // Narrow wood desks and red chairs, with room for animated writing hands.
  for(let row=0;row<2;row++)for(let col=0;col<4;col++){
    const x=108+col*67-row*18,y=144+row*34;
    box(c,x-3,y+4,21,23,'#943d47');box(c,x-1,y+6,17,18,'#b94d56');
    box(c,x,y,32,5,'#98724f');box(c,x+2,y+1,28,2,'#bf9369');
    box(c,x+4,y+5,2,20,'#343a38');box(c,x+26,y+5,2,20,'#343a38');
  }
}
function lounge(c){
  // Wood ceiling, exposed beams and warm lighting from the common room photos.
  box(c,0,0,W,H,'#c8b59b');box(c,0,0,W,48,'#9a673d');
  for(let x=0;x<W;x+=13){box(c,x,0,1,48,'#644633');box(c,x+2,0,1,48,'#bb8958')}
  for(let x=12;x<W;x+=95){box(c,x,0,8,50,'#55382b');box(c,x+20,22,35,3,'#f8db9b');box(c,x+28,25,20,2,'#ffedbc')}
  box(c,0,48,W,84,'#d8c7aa');box(c,0,97,W,39,'#906743');
  for(let x=4;x<W;x+=16){box(c,x,98,1,38,'#684931');box(c,x+4,99,1,35,'#ad8052')}
  // Portrait wall and glazed entrance, then a bank of wood cabinets.
  box(c,4,56,37,78,'#3e514d');for(let x=9;x<40;x+=13)box(c,x,61,2,69,'#b6c8b7');
  for(let y=61;y<94;y+=15)for(let x=59;x<173;x+=17){box(c,x,y,13,12,'#503f35');box(c,x+2,y+2,9,8,'#cfb99a');box(c,x+4,y+3,5,5,'#5f5650')}
  for(let x=217;x<382;x+=36){box(c,x,82,34,53,'#9d7048');box(c,x+3,85,28,45,'#ad8053');box(c,x+27,108,2,3,'#d8c49f')}
  carpet(c,136);
  // Deep gray couches and a conversation table keep the room informal.
  for(const x of [29,257]){box(c,x,122,99,27,'#4d5355');box(c,x+5,114,89,15,'#62696b');box(c,x+8,128,39,14,'#72797a');box(c,x+52,128,39,14,'#72797a');box(c,x+8,149,5,10,'#383c3b');box(c,x+86,149,5,10,'#383c3b')}
  box(c,140,155,105,6,'#956d48');box(c,145,161,5,23,'#554639');box(c,236,161,5,23,'#554639');
}
function auditorium(c){
  // Straight-on view of the photographed blue-lit stage and stone side walls.
  box(c,0,0,W,H,'#171922');
  for(const x of [0,326]){
    box(c,x,17,58,128,'#5b5651');
    for(let y=20;y<143;y+=13)for(let j=0;j<3;j++)box(c,x+j*19+(y%2)*5,y,15,2,'#79716a');
  }
  box(c,56,15,272,123,'#171824');box(c,60,20,264,113,'#101823');
  for(let x=78;x<307;x+=14){box(c,x,31,8,95,x%28?'#172b38':'#1d3544');box(c,x+7,32,2,93,'#294251')}
  for(const x of [61,307]){
    box(c,x,16,17,116,'#9b1f35');box(c,x+3,20,4,105,'#ce3950');box(c,x+11,20,3,105,'#611727');
  }
  box(c,56,10,272,10,'#15131a');box(c,75,18,232,3,'#614f50');
  for(const x of [98,151,203,256]){
    box(c,x,14,12,7,'#3e4650');box(c,x+3,20,6,3,'#f6e8a7');
    for(let y=27;y<111;y+=11){const spread=Math.floor((y-20)/4);box(c,x-spread/2,y,spread+7,7,'#b4dfff1c')}
    box(c,x-10,106,32,9,'#9ed8ff20');
  }
  box(c,75,119,231,14,'#324d78');box(c,75,125,231,8,'#49689a');
  box(c,66,132,251,10,'#303a43');box(c,69,132,245,3,'#a2a4a1');
  box(c,0,143,W,73,'#161820');box(c,0,143,W,9,'#484348');
  // Red upholstered rows widen slightly toward the viewer, leaving a dark middle aisle.
  for(let row=0;row<3;row++){
    const y=158+row*19,inset=[24,14,4][row],seatWidth=[16,18,20][row],seatHeight=[14,16,18][row];
    const count=[7,8,8][row],sideWidth=W/2-14-inset;
    for(let side=0;side<2;side++)for(let seat=0;seat<count;seat++){
      const left=inset+Math.round(seat*(sideWidth-seatWidth)/(count-1));
      const x=side===0?left:W-left-seatWidth;
      box(c,x,y,seatWidth,seatHeight,'#631c2d');box(c,x+2,y+2,seatWidth-4,seatHeight-6,'#922a3c');
      box(c,x+4,y+4,seatWidth-8,seatHeight-10,'#b43b4b');box(c,x+1,y+seatHeight-3,seatWidth-2,3,'#3b1724');
      if((seat+row*2+side*3)%4===0){
        // Only the backs of the audience are visible as they watch the stage.
        const shirt=['#64758a','#8b665b','#726b8c'][row],hairColor=(seat+side)%3===0?'#3c3030':'#292937';
        box(c,x+3,y+5,seatWidth-6,seatHeight-8,shirt);
        box(c,x+Math.floor(seatWidth/2)-3,y-5,6,8,'#c79372');
        box(c,x+Math.floor(seatWidth/2)-4,y-7,8,4,hairColor);
        if((seat+side)%3===0){box(c,x+Math.floor(seatWidth/2)-4,y-3,2,7,hairColor);box(c,x+Math.floor(seatWidth/2)+2,y-3,2,7,hairColor)}
      }
    }
  }
  box(c,182,157,24,59,'#22212a');
}
function commons(c){
  // Exposed wood trusses, tall glazing and round dining tables from the photo.
  box(c,0,0,W,H,'#d6c8ad');box(c,0,0,W,52,'#815b3b');
  for(let x=0;x<W;x+=64){
    box(c,x,0,7,52,'#533b2b');box(c,x+7,8,58,5,'#ab7d4c');
    for(let j=0;j<4;j++)box(c,x+11+j*11,14+j*8,34-j*6,3,'#51372a');
  }
  for(let x=19;x<384;x+=70){box(c,x,34,2,17,'#303137');box(c,x-8,48,18,3,'#f0e3b6')}
  box(c,0,52,W,64,'#b9ad95');box(c,0,83,W,10,'#50483e');
  for(let x=3;x<270;x+=44){box(c,x,55,37,30,'#c4c3ac');box(c,x+3,58,31,23,'#657d79');box(c,x+16,58,2,25,'#e4d5b3')}
  box(c,0,92,W,124,'#a87545');for(let y=96;y<216;y+=14)box(c,0,y,W,2,'#bc8c55');
  for(let x=10;x<384;x+=47)box(c,x,94,2,122,'#875f3f');
  // The right-side serving line has a lit food display and a small SAGE DINING banner.
  box(c,208,43,104,23,'#642f30');box(c,211,46,98,17,'#f2dfb5');
  const glyphs={S:['111','100','111','001','111'],A:['010','101','111','101','101'],G:['111','100','101','101','111'],E:['111','100','110','100','111'],D:['110','101','101','101','110'],I:['111','010','010','010','111'],N:['101','111','111','111','101'],space:['000','000','000','000','000']};
  for(const [i,char] of [...'SAGE DINING'].entries())for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyphs[char===' '?'space':char][row][col]==='1')box(c,215+i*8+col*2,50+row*2,2,2,'#673e30');
  box(c,213,88,103,48,'#6c6257');box(c,215,91,101,8,'#d9c3a0');
  box(c,215,100,101,24,'#a8c2bd88');box(c,215,123,101,11,'#754b37');
  for(let x=222;x<309;x+=21){box(c,x,103,17,7,'#d5d5c1');box(c,x+2,104,13,4,['#ab6339','#708149','#b08c48','#8e503c'][Math.floor(x/21)%4]);box(c,x+5,113,9,3,'#e8d4ac')}
  box(c,214,135,102,12,'#895c3e');
  // Each pale table is circular in the low-resolution view; red chairs frame it.
  for(const [x,y] of [[48,121],[145,114],[77,174],[184,170],[272,178]]){
    box(c,x-22,y-7,44,15,'#eee8dc');box(c,x-28,y-3,56,8,'#f6f0e5');
    box(c,x-17,y+8,34,3,'#a8a7a0');box(c,x-2,y+11,4,12,'#665244');
    for(const dx of [-27,22]){box(c,x+dx,y+10,7,13,'#a73543');box(c,x+dx+1,y+12,5,9,'#c74852')}
    box(c,x-5,y-2,8,2,'#a24d45');box(c,x+7,y+1,4,3,'#d3a357');
  }
}
const painters=[field,gym,lockerHallway,classroom,trophyHallway,lounge,auditorium,commons];
export const sceneForScore=score=>Math.min(SCENE_TOTAL-1,Math.max(0,Math.floor(score/SCENE_STEP)));
const scenePosition=score=>Math.min(SCENE_TOTAL-1,Math.max(0,score/SCENE_STEP));
const finalProgress=score=>Math.max(0,Math.min(1,(score-(SCENE_TOTAL-1)*SCENE_STEP)/SCENE_STEP));
const mobileSourceX=(score,crop)=>Math.min(W*SCENE_TOTAL-crop,Math.round(scenePosition(score)*W+(scenePosition(score)===SCENE_TOTAL-1?finalProgress(score)*Math.min(W-crop,212):0)));
export function sceneAtScreenX(score,width,height,screenX){
  if(width<=0||height<=0)return sceneForScore(score);
  const fraction=Math.max(0,Math.min(1,screenX/width));
  if(width<700){
    const crop=Math.min(W,Math.round(H*width/height));
    return Math.min(SCENE_TOTAL-1,Math.floor((mobileSourceX(score,crop)+fraction*crop)/W));
  }
  return Math.min(SCENE_TOTAL-1,Math.floor(scenePosition(score)+fraction));
}
export class Panorama{
  constructor(){
    this.panels=painters.map(paint=>{const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;paint(canvas.getContext('2d'));return canvas});
    this.strip=document.createElement('canvas');this.strip.width=W*this.panels.length;this.strip.height=H;
    const stripContext=this.strip.getContext('2d');
    this.panels.forEach((panel,index)=>stripContext.drawImage(panel,index*W,0));
  }
  draw(ctx,width,height,score,time=0){
    const position=scenePosition(score),base=Math.floor(position);
    const crop=Math.min(W,Math.round(H*width/height));
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(width<700){
      // Keep one camera scale while the narrow phone window travels across the
      // original art. Scaling every panel to a full phone width exposed the next
      // room halfway across the screen even early in the current scene.
      const sourceX=mobileSourceX(score,crop);
      ctx.drawImage(this.strip,sourceX,0,crop,H,0,0,width,height);
      ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
      for(let index=Math.floor(sourceX/W);index<=Math.min(this.panels.length-1,Math.floor((sourceX+crop)/W));index++){
        ctx.save();ctx.scale(width/crop,height/H);ctx.translate(index*W-sourceX,0);
        drawActors(ctx,index,time);ctx.restore();
      }
    }else{
      const sourceX=Math.round((W-crop)*(position===SCENE_TOTAL-1?finalProgress(score):position-base));
      for(let i=Math.max(0,base-1);i<=Math.min(SCENE_TOTAL-1,base+1);i++){
        const x=Math.round((i-position)*width);if(x<=-width||x>=width)continue;
        ctx.drawImage(this.panels[i],crop<W?sourceX:0,0,crop,H,x,0,width,height);
        ctx.save();ctx.beginPath();ctx.rect(x,0,width,height);ctx.clip();
        ctx.translate(x,0);ctx.scale(width/crop,height/H);ctx.translate(-sourceX,0);
        drawActors(ctx,i,time);ctx.restore();
      }
    }
    ctx.restore();return {scene:base,progress:position-base};
  }
}
