import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night7/events',dir=root+'/'+round;
const baseline=round.startsWith('before');
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5691,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-timer-throttling']});
const errors=[],results=[];
try {
for(const [width,height] of [[320,568],[320,730]]){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const log={width,height,shots:{}};
 results.push(log);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const scale=Math.min(width/900,height/1600),edge=height===568?0:135;
 const wait=ms=>p.waitForTimeout(ms);
 const tap=async(x,y,w=610)=>{await p.touchscreen.tap(width/2+(x-450)*scale,height/2+(y-800)*scale);await wait(w)};
 const back=async()=>{await p.keyboard.press('Escape');await wait(480)};
 const status=()=>p.evaluate(()=>{const g=window.tennis,s=g.islands;return {mode:g.mode,act:g.activity,slot:g.activitySlot,balls:s.m1.balls,boxes:s.boxes.length,paid:s.voyage.paid,day:s.voyage.day,used:s.offers.used,milestone:g.milestone}});
 const snap=async name=>{
   log.shots[name]=await status();
   await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 };
 const load=async reload=>{
   if(reload)await p.reload();else await p.goto(server.resolvedUrls.local[0]);
   await p.waitForFunction(()=>window.tennis?.mode==='home');await wait(1280);
 };
 await p.addInitScript(()=>{
   window.clock=Date.UTC(2026,11,31,15,59,57); Date.now=()=>window.clock;
   window.tapTimes=[];
   window.addEventListener('pointerdown',()=>window.tapTimes.push(performance.now()),true);
 });
 const interval=()=>p.evaluate(()=>Math.round(window.tapTimes.at(-1)-window.tapTimes.at(-2)));
 await load(false);
 await p.evaluate(()=>{
   const g=window.tennis,s=g.islands;
   s.cleared[0]=s.cleared[1]=10;
   s.m1.introSeen=true;s.m1.stars.fill(5,0,20);s.m1.chestSeq=4;s.m1.balls=0;
   s.boxes=[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+300000}));
   s.voyage={day:Math.floor((Date.now()+28800000)/86400000),paid:0,count:3,remaining:0,open:false};
   g.saveIsland();
 });
 const go=()=>tap(640,1485+edge);
 const map=(ms)=>tap(380,1490+edge,ms);
 const badge=(ms)=>tap(804,85-edge,ms);
 await go();await go();await snap('stage');
 await badge();await back(); // preload and return to the stage
 await badge(110);await badge();await snap('stage-double');log.stageIntervalMs=await interval();
 await back();await back();await snap('map');
 await map(110);await map();await snap('map-double');log.mapIntervalMs=await interval();
 if(!baseline)assert.equal((await status()).mode,'home');
 if(!baseline && round!=='pass1'){
   await tap(445,225-edge);await snap('last-encounter');
   await tap(160,225-edge);await snap('reopened-daily');
   const session=await p.context().newCDPSession(p);
   const point={x:width/2,y:height/2+(1480+edge*.82-800)*scale};
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
   await wait(66);
   await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
   await session.detach();await wait(340);
   log.cancelled=await status();assert.equal(log.cancelled.mode,'home');
 }
 if((await status()).mode==='home')await tap(610,1480+edge*.82,780);
 const win=async()=>{
   assert.equal((await status()).act,'special');
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
   await wait(1810);
 };
 await win();await snap('day1-win');
 assert.equal((await status()).balls,5);
 await tap(610,1494+edge*.72,750);
 assert.equal((await status()).mode,'play');
 await p.evaluate(()=>{window.tennis.pauseGame();window.clock+=6000});
 await wait(700);await snap('paused');
 await p.evaluate(()=>window.tennis.play(false));
 await win();await snap('practice-midnight');
 assert.equal((await status()).balls,5);assert.equal((await status()).paid,0);
 await tap(449,1490+edge*.72);await map();await snap('day2-offer');
 await tap(604,1485+edge*.82,780);await win();await snap('day2-win');
 assert.equal((await status()).balls,10);
 if(!baseline && round!=='pass1'){
   await p.evaluate(()=>window.clock+=86400000);
   await wait(1100);await snap('held-result');
   assert.equal((await status()).balls,10);
   assert.equal((await status()).paid,1);
 }
 await load(true); // reload at the previous day's clock
 await go();await map();await snap('rollback');
 assert.equal((await status()).balls,10);assert.equal((await status()).paid,1);
 await tap(443,225-edge);await snap('encounter');
 await p.evaluate(()=>window.clock+=6000);
 await tap(166,225-edge);await snap('restored');
 if(!baseline){
   assert.ok(!log.shots['practice-midnight'].milestone.includes('今日首胜奖励已领'));
   assert.equal(log.shots['restored'].used,0);assert.equal(log.shots['restored'].boxes,4);
 }
 await p.close();
 console.log(height,log.shots['map-double'].mode,log.shots['practice-midnight'].milestone);
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close()
}
assert.deepEqual(errors,[]);
