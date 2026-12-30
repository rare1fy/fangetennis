import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night6/hub/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5678,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night6/hub/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling']});
const errors=[],results=[];
try{
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}});
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const e=height===640?0:135;
 const tap=async(x,y,w=860)=>{await p.touchscreen.tap(x*.4,y*.4+(height-640)/2);await p.waitForTimeout(w)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(550)};
 const snap=async(name)=>p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 await p.goto(server.resolvedUrls.local[0]);
 await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1900);

 const init=async n=>{
  await p.evaluate(n=>{
    const g=window.tennis;
    const a=g.islands;
    a.cleared=a.cleared.map((_,i)=>Math.max(0,Math.min(10,n-i*10)));
    a.m1.introSeen=true;
    a.m1.stars.fill(0);a.m1.stars.fill(7,0,n);
    a.m1.firstPick[0]=true;
    a.m1.claimed.fill(0);
    a.boxes=[1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+240000}));
   },n);
  await p.waitForTimeout(450);
 };
 await init(13);
 await snap('late');
 if(['pass2','pass3'].includes(round)){
   await tap(565,1190+e);await snap('current');
   await back();await snap('current-back');
 }
 await tap(478,1282+e);
 await snap('road');
 await tap(456,1488+e);
 await snap('back');
 if(round==='before')await back();
 else {
  await tap(487,1282+e);
  await tap(753,439-e*.7,1250);await snap('claimed');
  assert.equal(await p.evaluate(()=>window.tennis.islands.m1.tickets),1);
  await tap(452,1475+e*.77);
  await back();await snap('claimed-back');
  await tap(638,1478+e,1160);await snap('cooldown');
  await p.evaluate(()=>{window.tennis.islands.boxes[2].readyAt=0});
  await p.waitForTimeout(1140);await snap('ready-map');
  await back();await snap('ready-home');
  await tap(627,1478+e);await tap(645,1480+e);await snap('stage');await back();await back();
 }
 await init(42);await snap('route');
 await init(90);await snap('elite');
 await init(100);await snap('end');
 if(['pass2','pass3'].includes(round)){
   await p.evaluate(()=>{window.tennis.islands.m1.claimed.fill(63,0,8)});
   await p.waitForTimeout(510);await snap('elite-reward');
   await p.evaluate(()=>{
     const a=window.tennis.islands;
     a.m1.claimed.fill(63);
     a.boxes=[
       {seq:1,items:[0,1,2],readyAt:Date.now()+6400000},
       {seq:2,items:[0,1],readyAt:Date.now()+1610000},
       {seq:3,items:[0],readyAt:Date.now()+199000},
       {seq:4,items:[0],readyAt:Date.now()+245000}
     ];
   });
   await p.waitForTimeout(510);await snap('full');
   await tap(530,1300+e);await snap('boxes');
   await tap(229,1485+e);await snap('tray-back');
   assert.deepEqual(await p.evaluate(()=>window.tennis.islands.boxes.map(b=>b.seq)),[1,2,3,4]);
   await p.evaluate(()=>window.tennis.islands.boxes[1].readyAt=0);
   await p.waitForTimeout(1250);await snap('silver-first');
   await tap(512,1295+e);await snap('silver-tray');
   const state=()=>p.evaluate(()=>{
     const a=window.tennis.islands;
     return {serials:a.boxes.map(b=>b.seq),balls:a.m1.balls,tickets:a.m1.tickets,stickers:a.m1.stickers,offers:a.offers};
   });
   const before=await state();
   await tap(602,1470+e*.8,2510);await snap('silver-drop');
   const earned=await state();
   assert.deepEqual(earned.serials,[1,3,4]);
   assert.equal(earned.balls-before.balls,12);
   assert.deepEqual(earned.stickers,[]);
   assert.deepEqual(earned.offers,before.offers);
   await tap(224,1470+e*.8,1240);await snap('silver-back');
   await back();await snap('silver-home');
   assert.deepEqual(await state(),earned);
   results.push({height,before,earned});
 }
 await p.close();
}
assert.deepEqual(errors,[]);
await writeFile(dir+'/results.json',JSON.stringify({results,errors},null,2));
}finally{await browser.close();await server.close()}
