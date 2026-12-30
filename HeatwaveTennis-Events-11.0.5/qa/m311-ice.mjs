// Fixed winning-point fixtures. Geometry, input and saves run locally, separate from long touch runs.
import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night9/ice/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5763,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night9/ice/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling']});
const errors=[],results=[];
try{
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}});
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const e=height===640?0:135;
 const tap=async(x,y,w=510)=>{await p.touchscreen.tap(x*.4,y*.4+(height-640)/2);await p.waitForTimeout(w)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(550)};
 const snap=async(name)=>p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 await p.goto(server.resolvedUrls.local[0]);
 await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1900);

 await p.evaluate(async()=>{
   const {courtShot}=await import('/src/core/m2Court.ts');
   const {courtCue}=await import('/src/effects/m2Court.ts');
   const g=window.tennis;
   g.islands.cleared.fill(10,0,2);g.islands.cleared[2]=8;
   g.selectHero(3);g.beginActivity('island',28);
   const tick=g.frame.bind(g);g.frame=()=>{};
   for(let i=0;i<360&&(!g.court?.zone||g.time<g.court.zone.at);i++)tick(1/60,0,0);
   if(!g.court.zone)throw new Error('no ice');
   const zone={...g.court.zone};
   window.iceTest=(state)=>{
     const c=g.court;
     c.zone={...zone};c.successes=state==='done'?1:0;
     if(state==='owned')g.islands.m1.stars[28]=4;
     if(state!=='live')courtShot(g,0,false);
     return courtCue(g)?.label;
   };
 });
 for(const [state,label] of [['live','绕开冰面'],['first','避冰 1/2'],['done','避冰达标'],['owned','避冰成功']]){
   const actual=await p.evaluate(state=>window.iceTest(state),state);
   await p.waitForTimeout(410);
   await snap(state);console.log(height,state,actual);
   assert.equal(actual,label);
 }
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
