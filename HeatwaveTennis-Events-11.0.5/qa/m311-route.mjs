// Fixed winning-point fixtures. Geometry, input and saves run locally, separate from long touch runs.
import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night9/route/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5760,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night9/route/cache',logLevel:'error'});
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

 for(const [slot,hero,full,scenario] of [
    [0,0,false,'first'],[1,0,false,'one'],[2,0,true,'joined'],[4,1,true,'half'],
    [12,2,false,'normal'],[20,3,true,'ice'],[22,0,true,'nine'],[23,0,false,'ten'],
    [24,3,true,'mid'],[26,2,true,'seven'],[27,0,true,'eight'],[28,1,true,'last'],
    [29,3,true,'boss'],[35,4,true,'next'],[44,5,true,'event'],[58,5,false,'league'],
    [64,3,true,'trail'],[74,0,true,'ice-elite'],[85,2,true,'rotation'],[79,0,true,'elite'],[98,4,true,'cup'],[22,1,true,'replay']
 ]){
   await p.evaluate(({slot,hero,full,scenario})=>{
     const g=window.tennis,a=g.islands,m=a.m1;
     const n=scenario==='replay'?30:slot;
     a.cleared=a.cleared.map((_,i)=>Math.max(0,Math.min(10,n-10*i)));
     m.stars.fill(0);m.stars.fill(7,0,n);m.claimed.fill(0);
     if(scenario==='replay')m.stars[slot]=3;
     a.pending=null;a.deferredGold=0;m.introSeen=true;m.firstPick[0]=n>=10;
     a.boxes=full?[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+150000})):[];
     g.selectHero(hero);g.beginActivity('island',slot,false,full);
   },{slot,hero,full,scenario});
   await p.waitForFunction(n=>window.tennis.mode==='play'&&window.tennis.activitySlot===n,slot,{timeout:5000});
   await p.evaluate(()=>{
     const g=window.tennis;
     g.score=[g.target-1,0];g.stat.perfect=g.stat.longest=12;
     if(g.court)g.court.opportunities=g.court.successes=5;
     g.won(0);g.showResult(0);
   });
   await p.waitForTimeout(1750);
   await snap(scenario);
   const state=await p.evaluate(()=>{const g=window.tennis;return {hero:g.hero,result:g.m1Result,offers:g.islands.offers.used,boxes:g.islands.boxes.length}});
   results.push({height,scenario,...state});
   console.log(height,scenario,state.hero,state.result?.after);
   await writeFile(dir+'/result.json',JSON.stringify(results,null,2));
   assert.equal(state.offers,0);assert.equal(state.result.slot,slot);
   if(slot===24){
     await tap(615,1490+e*.76,830);await snap('consent');
     await tap(244,1110);await back();
   }else{
     await tap(151,1480+e*.76);await back();await back();
   }
   assert.equal(await p.evaluate(()=>window.tennis.mode),'home',scenario);
 }
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
