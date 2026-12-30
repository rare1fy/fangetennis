import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night7/brief/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5748,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night7/brief/cache',logLevel:'error'});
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

 for(const [slot,scenario] of [[4,'first'],[9,'recruit'],[12,'boost'],[13,'crowd'],[16,'retry'],[19,'boss'],[15,'stamp'],[37,'replay'],[69,'elite'],[99,'final'],[1,'legacy']]){
   await p.evaluate(({slot,scenario})=>{
     const g=window.tennis,s=g.islands,m=s.m1;
     const n=scenario==='replay'?100:scenario==='stamp'?slot+10:slot;
     s.cleared=s.cleared.map((_,i)=>Math.max(0,Math.min(10,n-10*i)));
     m.introSeen=true;m.firstPick[0]=n>=10;
     m.stars.fill(0);m.stars.fill(7,0,n);
     if(scenario==='replay')m.stars[slot]=3;
     s.losses.fill(0);s.losses[slot]=scenario==='retry'?5:0;
     s.boxes=[1,2,3,4].map(seq=>({seq,items:seq===1?[2,5]:[seq],readyAt:scenario==='crowd'?0:Date.now()+180000}));
     s.pending=scenario==='legacy'?{items:[2]}:null;
     g.hero=scenario==='stamp'?3:0;
   },{slot,scenario});
   await p.waitForTimeout(170);
   if(scenario==='stamp'){
     await tap(803,688-e*.52);
     await snap('stamps');
     await tap(443,1482+e);
   }else{
     await tap(640,1480+e);
     await tap(640,1480+e);
   }
   await snap(scenario+'-stage');
   await tap(460,1477+e,1020);await snap(scenario);
   if(scenario==='boost'||scenario==='elite'){
     await tap(606,1115);
     await p.waitForFunction(slot=>window.tennis.mode==='play'&&window.tennis.activitySlot===slot,slot,{timeout:3500});
     await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,0];g.stat.perfect=9;g.court.opportunities=5;g.court.successes=0;g.won(0);g.showResult(0)});
     await p.waitForTimeout(1730);await snap(scenario+'-win');
     await tap(151,1480+e*.76);
   }else await back();
   await back();await back();
   if(scenario==='stamp')await back();
   if(scenario==='legacy')continue;
   assert.equal(await p.evaluate(()=>window.tennis.mode),'home',scenario);
 }
 await p.close();
 console.log(height,'ok');
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
