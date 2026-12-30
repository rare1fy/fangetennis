// Fixed winning-point fixtures. Geometry, input and saves run locally, separate from long touch runs.
import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night9/chain/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5765,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night9/chain/cache',logLevel:'error'});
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

 for (const full of [false,true]) for (const hit of [false,true]) {
   const scene=(full?'full':'free')+(hit?'-won':'-again');
   await p.evaluate(({full})=>{
     const g=window.tennis;
     if(g.mode!=='home')g.home();
     const a=g.islands,m=a.m1;
     a.cleared.fill(0);a.cleared.fill(10,0,3);
     m.introSeen=true;m.firstPick[0]=true;m.stars.fill(0);m.stars.fill(7,0,30);
     m.stars[24]=3;m.stars[28]=3;
     a.pending=null;a.deferredGold=4;m.chestSeq=4;
     a.boxes=full?[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+180000})):[];
     g.selectHero(3);
   },{full});
   await p.waitForTimeout(440);
   await p.evaluate(full=>window.tennis.beginActivity('island',24,false,full),full);
   await p.waitForTimeout(640);
   await p.evaluate(hit=>{
     const g=window.tennis;
     g.score=[g.target-1,0];g.stat.perfect=g.stat.longest=12;
     g.court.opportunities=4;g.court.successes=hit?1:0;
     g.won(0);g.showResult(0);
   },hit);
   await p.waitForTimeout(1780);await snap(scene);
   await tap(635,1490+e*.76,810);await snap(scene+'-next');
   const next=await p.evaluate(()=>{
     const g=window.tennis;
     return {mode:g.mode,oldSlot:g.activitySlot,stars:g.islands.m1.stars.slice(20,30),boxes:g.islands.boxes.length,offers:g.islands.offers.used,held:g.islands.deferredGold};
   });
   console.log(height,scene,next.mode,next.oldSlot+1);
   if (round!=='before'){
     assert.equal(next.mode,'home');
     assert.equal(next.stars[4],hit?7:3);
     assert.equal(next.stars[8],3);
     assert.equal(next.boxes,full?4:1);
     assert.equal(next.offers,0);assert.equal(next.held,4);
     await tap(440,1482+e);
     if(full){
       await snap(scene+'-consent');await tap(611,1113);
     }
     const playing=await p.evaluate(()=>[window.tennis.mode,window.tennis.activitySlot]);
     assert.deepEqual(playing,['play',hit?28:24]);
     next.replay=playing;
   }
   results.push({height,scene,...next});
   await writeFile(dir+'/result.json',JSON.stringify(results,null,2));
 }
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
