import { mkdir, writeFile, copyFile, readFile, access } from 'node:fs/promises';
import sharp from 'sharp';
import { fish, squid, angler } from './pixel-art.mjs';
import { siClaude, siPerplexity, siGooglegemini } from 'simple-icons';
import { documents } from '../src/docs.mjs';
import { SITE } from '../src/config.mjs';
import { homePage } from '../src/html.mjs';

await mkdir('public/assets',{recursive:true});
const pantherImage='Pixel-Art Park Tudor Panther Logo.png';
await copyFile(pantherImage,'public/assets/panther.png');
// Preserve the supplied transparent sprite art exactly; align all three poses to one baseline.
const pantherSheet='public/assets/KrillionPanthers.png';
// Maximum deflate effort keeps every pixel and more than halves the bytes the mascot frames cost to download.
const LOSSLESS_SPRITE_PNG={compressionLevel:9,adaptiveFiltering:true,palette:false};
for(const [name,region,left,top] of [
  ['panther-sit.png',{left:36,top:242,width:320,height:314},96,0],
  ['panther-run-1.png',{left:360,top:296,width:484,height:220},14,94],
  ['panther-run-2.png',{left:850,top:290,width:450,height:220},31,94],
]){
  const sprite=await sharp(pantherSheet).extract(region).png().toBuffer();
  await sharp({create:{width:512,height:320,channels:4,background:'#00000000'}})
    .composite([{input:sprite,left,top}]).png(LOSSLESS_SPRITE_PNG).toFile(`public/assets/${name}`);
}
// Tier icons arrive from the artists at up to 1024px yet never render above 88 CSS px (.land-icon), so the served
// copies are three times that, which is one image pixel per device pixel on a 3x phone. Full-size originals live
// outside public/ in assets-src/tier-icons and are never served.
// These are detailed illustrations whose blocks do not land on a 264px grid: nearest-neighbour shreds the lettering
// and rings, while Lanczos reproduces the smooth downscale browsers already applied to the full-size files.
const TIER_ICON_SOURCE='assets-src/tier-icons',TIER_ICON_BOX=264,PALETTE_MAX_ERROR=8;
const TIER_ICONS=['University.png','BrebuefBraveLevel.png','TooPanther.png','Panther1.png','PanthRare.png','PantherPull.png','OneInPtillion.png'];
const TRUECOLOUR_ICON_PNG={compressionLevel:9,adaptiveFiltering:true,palette:false,effort:10};
const INDEXED_ICON_PNG={compressionLevel:9,palette:true,colours:256,quality:100,dither:0,effort:10};
// Largest per-channel difference as composited on screen, so colour hidden under zero alpha does not count.
const visibleError=async(a,b)=>{
  const[x,y]=await Promise.all([a,b].map(buffer=>sharp(buffer).ensureAlpha().raw().toBuffer()));
  let worst=0;
  for(let i=0;i<x.length;i+=4){
    const ax=x[i+3]/255,ay=y[i+3]/255;
    worst=Math.max(worst,Math.abs(x[i+3]-y[i+3]),Math.abs(x[i]*ax-y[i]*ay),Math.abs(x[i+1]*ax-y[i+1]*ay),Math.abs(x[i+2]*ax-y[i+2]*ay));
  }
  return worst;
};
await mkdir(TIER_ICON_SOURCE,{recursive:true});
for(const name of TIER_ICONS){
  const served=`public/assets/${name}`,original=`${TIER_ICON_SOURCE}/${name}`;
  const dropped=await sharp(served).metadata().catch(()=>null);
  // A served file larger than the box is new full-size art dropped straight into public/: adopt it as the original.
  if(dropped&&Math.max(dropped.width,dropped.height)>TIER_ICON_BOX)await copyFile(served,original);
  else if(!await access(original).then(()=>true,()=>false)){
    if(!dropped)throw new Error(`Tier icon ${name} has neither an original in ${TIER_ICON_SOURCE} nor a served copy`);
    console.warn(`Tier icon ${name}: no original in ${TIER_ICON_SOURCE}; leaving the served copy as it is.`);
    continue;
  }
  const truecolour=await sharp(original).resize(TIER_ICON_BOX,TIER_ICON_BOX,{fit:'inside',kernel:'lanczos3',withoutEnlargement:true}).png(TRUECOLOUR_ICON_PNG).toBuffer();
  const indexed=await sharp(truecolour).png(INDEXED_ICON_PNG).toBuffer();
  // Keep the 256-colour version only when it is smaller and no visible channel moves by more than PALETTE_MAX_ERROR.
  await writeFile(served,indexed.length<truecolour.length&&await visibleError(truecolour,indexed)<=PALETTE_MAX_ERROR?indexed:truecolour);
}
for(const[name,svg]of Object.entries({'schooler':fish(),'tooclever':fish(true),'rare':squid(),'deepcut':angler()}))await writeFile('public/assets/'+name+'.svg',svg);
await copyFile('node_modules/@fontsource/vt323/files/vt323-latin-400-normal.woff2','public/assets/vt323-latin-400-normal.woff2');
await copyFile('node_modules/@fontsource/vt323/LICENSE','public/assets/VT323-LICENSE.txt');
for(const[name,icon]of [['claude',siClaude],['perplexity',siPerplexity],['gemini',siGooglegemini]])await writeFile(`public/assets/${name}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img"><title>${icon.title}</title><path fill="currentColor" d="${icon.path}"/></svg>`);
for(const name of ['chatgpt','grok']){const text=await readFile(`public/assets/${name}.svg`,'utf8');if(!text.includes('<svg')||/<script|\bonload\s*=|\bonerror\s*=/.test(text))throw new Error('Invalid local icon: '+name);}
for(const[size,name]of [[32,'favicon.png'],[180,'apple-touch-icon.png'],[256,'icon.png']]){
  const bg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size/6}" fill="#ffffff"/></svg>`);
  await sharp(bg).composite([{input:await sharp(pantherImage).resize(Math.floor(size*.8),Math.floor(size*.8),{fit:'contain',kernel:'nearest',background:'#00000000'}).png().toBuffer(),gravity:'centre'}]).png().toFile('public/assets/'+name);
}
const og=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#93d5e6"/><stop offset="1" stop-color="#dbf0f1"/></linearGradient><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#1d5580"/><stop offset="1" stop-color="#050a14"/></linearGradient></defs><rect width="1200" height="630" fill="#050a14"/><path fill="url(#sky)" d="M0 0h1200v330H0z"/><path fill="url(#sea)" d="M0 320q150-12 300 0t300 0t300 0t300 0v310H0z"/><g fill="#fff" opacity=".75"><path d="M90 76h30V58h70V42h70v18h35v20h40v24H90zM860 60h40V42h80V26h50v18h40v24h50v22H860z"/></g><text x="598" y="213" text-anchor="middle" font-family="monospace" font-size="82" font-weight="bold" letter-spacing="4" fill="#ff5d8f">PTILLION</text><text x="605" y="206" text-anchor="middle" font-family="monospace" font-size="82" font-weight="bold" letter-spacing="4" fill="#4de3ff">PTILLION</text><text x="601" y="210" text-anchor="middle" font-family="monospace" font-size="82" font-weight="bold" letter-spacing="4" fill="#e8f1ff">PTILLION</text><text x="600" y="275" text-anchor="middle" font-family="monospace" font-size="23" letter-spacing="7" fill="#258ca8">THE OPEN-SOURCE DAILY DIVE</text><text x="600" y="427" text-anchor="middle" font-family="monospace" font-size="25" fill="#d5e7f4">7 prompts · 25 seconds · think rare, dive deeper</text><rect x="300" y="480" width="600" height="67" fill="#101d33" stroke="#4de3ff" stroke-width="3"/><text x="600" y="524" text-anchor="middle" font-family="monospace" font-size="27" letter-spacing="5" fill="#e8f1ff">▼ BEGIN DESCENT ▼</text><text x="600" y="595" text-anchor="middle" font-family="monospace" font-size="17" letter-spacing="3" fill="#7d93b8">openPTillion.com · free to play · MIT source code</text></svg>`;
await sharp(Buffer.from(og)).png().toFile('public/assets/og.png');
// Build snapshots document drift; HTTP routes use the same renderers and configuration.
await mkdir('docs/generated',{recursive:true});
for(const[path,body]of Object.entries(documents()))await writeFile('docs/generated/'+path.slice(1),body);
const text=homePage().replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]+>/g,' '),words=text.match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*/g)||[],count=words.filter(w=>w.toLowerCase()==='ptillion').length;
await writeFile('docs/build-report.json',JSON.stringify({name:SITE.name,words:words.length,ptillion:count,density:count/words.length*100,documents:Object.keys(documents()),languages:SITE.languages},null,2)+'\n');
console.log(`Built original pixel assets, font and five local AI icons. Homepage: ${words.length} words; PTillion ${count} (${(100*count/words.length).toFixed(2)}%). Four documents synchronized.`);
if(words.length<=1500||count/words.length<=.03)throw new Error('Homepage word count or keyword density below requested threshold');
