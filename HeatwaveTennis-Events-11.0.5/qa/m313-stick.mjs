// Reproduce a real two-player cut-in at a fixed point in its hold. Use the same
// drawStick closure as the game, with just its captured inputs supplied by QA.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const label=process.argv[2]||'before';
assert.match(label,/^[a-z0-9-]+$/);
const file='qa-output/m3/night11/stick',dir=file+'/'+label;
await mkdir(dir,{recursive:true});
const source=await readFile('src/effects/index.ts','utf8');
const section=source.slice(source.indexOf('function drawStick('),source.indexOf('function line(',source.indexOf('function drawStick(')));
assert.ok(section.includes('function oval('));
const browser=await chromium.launch({channel:'msedge'});
const metrics=[];
try{
 const p=await browser.newPage({viewport:{width:360,height:800}});
 const origin='http://127.0.0.1:5174';
 await p.route('**/qa-stick.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'}));
 await p.route('**/qa-stick.js',r=>r.fulfill({contentType:'text/javascript',body:'export function render(g,game,dx,dz,stickBaseOpacity){'+section+'\n drawStick(dx,dz); }'}));
 await p.goto(origin+'/qa-stick.html');
 const cases=await p.evaluate(async()=>{
   const {render}=await import('/qa-stick.js');
   const {ultimateCard,stickBaseOpacity}=await import('/src/effects/presentation.ts');
   const {screenFrame}=await import('/src/ui/backdrop.ts');
   const vinylHeads=new Image();
   vinylHeads.src='/src/assets/vinylHeads.png';await vinylHeads.decode();
   const out=[];
   for (const height of [640,800]) for (const [type,who,y,dx,dz] of [
     ['other',1,1275,1,0],['own',0,1275,-1,0],['offset',1,1470,.6,-.8],['angled',1,1275,.8,-.6]
   ]){
     const c=document.createElement('canvas');
     c.width=720;c.height=2*height;
     const g=c.getContext('2d',{willReadFrequently:true});
     const view=screenFrame(360,height,0,0);
     const game={phase:'live',motionOK:true,focus:{id:height===640?3:0,who,elapsed:.38,banner:1.12,ult:true},ball:{cutIn:true},joy:[450,y],stickRadius:94};
     g.fillStyle='#197681';g.fillRect(0,0,c.width,c.height);
     g.scale(.8,.8);g.translate(-view.left,-view.top);
     ultimateCard(game,g,{vinylHeads},view);
     const ref=g.getImageData(0,0,c.width,c.height).data;
     const base=g.getTransform().toString();
     render(g,game,dx,dz,stickBaseOpacity);
     if(g.globalAlpha!==1||g.getTransform().toString()!==base)throw Error('context leak');
     const data=g.getImageData(0,0,c.width,c.height).data;
     const mid=Math.round(.8*(y-view.top));
     let n=0,sum=0,nonwhite=0,knob=0;
     for(let py=0;py<c.height;py++)for(let px=0;px<c.width;px++){
       const at=(py*c.width+px)*4;
       const r2=(px-360)**2+(py-mid)**2;
       if(r2<67*67&&Math.min(...ref.subarray(at,at+3))>249){
         n++;sum+=data[at];if(data[at]<210)nonwhite++;
       }
       if((px-360-.8*94*dx)**2+(py-mid-.8*94*dz)**2<18**2&&data[at+2]>220)knob++;
     }
     out.push({height,type,n,mean:n?+(sum/n).toFixed(2):null,nonwhite,knob,src:c.toDataURL()});
   }
   return out;
 });
 for(const {src,...row} of cases){
   const filename=row.height+'-'+row.type+'.png';
   const image=Buffer.from(src.split(',')[1],'base64');
   await writeFile(dir+'/'+filename,image);metrics.push(row);
   if(label!=='before'){
     if(row.type==='other')assert.ok(row.n>120&&row.mean>220);
     if(row.type==='own'||row.type==='offset')assert.ok(image.equals(await readFile(file+'/before/'+filename)));
   }
   assert.ok(row.knob>900);
 }
 await writeFile(dir+'/metrics.json',JSON.stringify(metrics,null,2));
 console.table(metrics);
}finally{await browser.close()}
