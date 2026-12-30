import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/returns/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5634,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/returns/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[];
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

 const preseed=async()=>p.evaluate(()=>{
   const g=window.tennis;
   g.islands.cleared[0]=10;g.islands.cleared[1]=2;
   g.islands.m1.stars.fill(7,0,6);
   g.islands.m1.stars[6]=3;
   g.islands.m1.introSeen=true;
   g.hero=2;g.islands.m1.stamps=1;g.islands.boxes=[{items:[0]}];
 });
 await preseed();await p.waitForTimeout(770);await snap('invite');
 await tap(815,682-e*.52);await snap('card');
 await tap(455,1495+e*.78,1100);await snap('stage');
 await tap(459,1477+e*.8,1040);
 const score=async(side,perfect)=>{
   await p.evaluate(({side,perfect})=>{
     const g=window.tennis;
     g.stat.perfect=perfect;g.stat.longest=4;g.score=[1,1];g.score[side]=g.target-1;
     g.won(side);g.showResult(side);
   },{side,perfect});await p.waitForTimeout(2000);
 };
 const state=()=>p.evaluate(()=>{const g=window.tennis;return [g.mode,g.hero,g.activitySlot,g.islands.m1.stamps]});
 assert.deepEqual(await state(),['play',2,6,1]);
 await score(0,0);await snap('close');
 assert.deepEqual(await state(),['end',2,6,1]);
 await tap(606,1495+e*.76,1450);
 assert.deepEqual(await state(),['play',2,6,1]);
 await score(1,3);await snap('lost');
 assert.deepEqual(await state(),['end',2,6,1]);
 await tap(606,1495+e*.76,1200);
 assert.deepEqual(await state(),['play',2,6,1]);
 await score(0,3);await snap('won');
 assert.deepEqual(await state(),['end',2,6,3]);
 await tap(600,1499+e*.76,1400);await snap('main');
 await tap(456,1479+e*.80,1200);
 assert.deepEqual(await state(),['play',2,12,3]);
 await score(0,1);await snap('four');
 await tap(607,1495+e*.76,1200);await snap('consent');
 assert.equal((await state())[0],'home');
 const tray=()=>p.evaluate(()=>JSON.stringify(window.tennis.islands.boxes));
 const before=await tray();
 await tap(443,842);await snap('open-slot');
 await back();await p.waitForTimeout(590);await snap('back-to-stage');
 assert.equal(await tray(),before);
 await tap(461,1477+e*.8);
 await tap(605,1112,1000);
 assert.deepEqual(await state(),['play',2,13,3]);
 assert.equal(await p.evaluate(()=>window.tennis.islandSkipDrop),true);
 await p.close();
 console.log(height,'passed');
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
