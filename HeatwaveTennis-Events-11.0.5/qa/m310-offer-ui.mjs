import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night8/offers',dir=root+'/'+round;
const baseline=round.startsWith('before');
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5692,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error'});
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
 const tap=async(x,y,w=495)=>{await p.touchscreen.tap(width/2+(x-450)*scale,height/2+(y-800)*scale);await wait(w)};
 const back=async()=>{await p.keyboard.press('Escape');await wait(620)};
 const status=()=>p.evaluate(()=>{
   const g=window.tennis,s=g.islands,ad=window.rewards;
   return {mode:g.mode,act:g.activity,hero:g.hero,used:s.offers.used,loan:s.offers.loan,owned:g.gear.owned,
     first:s.offers.part,trial:s.offers.trial,slots:g.gear.slots[0],busy:ad.sponsor.busy,message:ad.sponsor.message,
     label:ad.offerLabel(g,'trial'),model:window.bat.activeRacket(g,0),stats:g.islandGear?.stats,three:g.islandGear?.three,
     two:g.islandGear?.two,stickers:s.m1.stickers?.length,videoShown:window.videoShown};
 });
 const snap=async name=>{
   log.shots[name]=await status();
   await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 };
 const load=async reload=>{
   if(reload)await p.reload();else await p.goto(server.resolvedUrls.local[0]);
   await p.waitForFunction(()=>window.tennis?.mode==='home');await wait(1200);
   await p.evaluate(async()=>{
     window.rewards=await import('/src/platform/rewarded.ts');
     window.bat=await import('/src/present/rackets/index.ts');
     const g=window.tennis,s=g.islands;
     s.m1.introSeen=true;window.videoShown=0;
     if(!g.gear.owned.includes(7))g.gear.owned.push(7,8);
     g.saveIsland();
   });
 };
 const open=async()=>{await tap(450,647,750);await tap(518,1010+edge*.25,700)};
 const tier=i=>tap(141+174*i,922+edge*.2);
 const item=()=>tap(450,1055+edge*.2);
 const claim=(t=420)=>tap(706,1390+edge*.49,t);
 await load(false);await open();await tier(2);await snap('same-set');await item();await snap('free');
 assert.equal((await status()).label,'免费试用');
 if(round==='zero') {
   await back();await snap('declined');await back();
   const go=()=>tap(640,1485+edge,620);
   await go();await go();await snap('stage');
   await tap(463,1484+edge*.76,1850);
   if((await status()).mode==='play'){
     await wait(1750);await snap('playing');
     await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
     await wait(1500);await snap('won');await load(true);await snap('restored');
   }
   await p.close();continue;
 }
 await claim();await snap('claimed');
 assert.equal((await status()).loan?.id,66);
 await wait(2200);await snap('using');
 await tier(0);await snap('part');await claim();await snap('part-claimed');
 assert.ok((await status()).owned.includes(6));assert.equal((await status()).used,2);
 await back();await snap('player');await back();
 const go=()=>tap(640,1485+edge,670);
 await go();await go();await snap('stage');
 await p.evaluate(()=>window.tennis.beginActivity('island',0));await wait(3500);await snap('playing');
 if(!baseline)assert.equal((await status()).model,66);
 await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
 await wait(750);
 await load(true);await open();await snap('restored');
 assert.equal((await status()).loan.left,2);
 await tap(425,251-edge*.62);await snap('permanent');
 if(round==='pass2') {
   await tap(682,610-edge*.23,720);await snap('permanent-set');await back();
 }
 await tap(424,1392+edge*.49);await snap('return-loan');
 await p.evaluate(()=>{localStorage.clear()}); // isolated Playwright context only
 await load(true);
 await p.evaluate(()=>{
   const ad=window.rewards,g=window.tennis;
   ad.sponsor.init(g.store,undefined,()=>ad.playVideo({
     load:async()=>{},show:async()=>{window.videoShown++},
     onClose:f=>window.closeMock=f,offClose:()=>window.closeMock=null,
     onError:f=>window.failMock=f,offError:()=>window.failMock=null,
   }));
 });
 await open();await tier(2);await item();await snap('video');
 assert.equal((await status()).label,'看视频试用');
 await claim(126);await claim(100);await back();await snap('busy');
 assert.equal((await status()).videoShown,1);
 await p.evaluate(()=>window.closeMock({isEnded:false}));await wait(350);await snap('cancel');
 assert.equal((await status()).used,0);
 await wait(2200);await claim();await p.evaluate(()=>window.failMock());await wait(350);await snap('error');
 assert.equal((await status()).used,0);
 await wait(2200);await snap('retry');await claim();await p.evaluate(()=>window.closeMock({isEnded:true}));await wait(350);
 await snap('paid');assert.equal((await status()).used,1);assert.equal((await status()).loan?.id,66);
 await wait(2150);await snap('borrowed');
 await back();await snap('video-back');
 console.log(height,log.shots.playing.model,log.shots.paid.used,log.shots.paid.videoShown);
 await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close();
}
assert.deepEqual(errors,[]);
if(round==='zero')for(const log of results){
  assert.equal(log.shots.playing?.mode,'play');
  assert.equal(log.shots.playing.model,0);
  assert.equal(log.shots.restored.used,0);
  assert.equal(log.shots.restored.loan,null);
  assert.equal(log.shots.restored.videoShown,0);
}
