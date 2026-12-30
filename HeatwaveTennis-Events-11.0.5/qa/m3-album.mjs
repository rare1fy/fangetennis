import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/album/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5232,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/album/cache',logLevel:'error'});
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
 await snap('lobby');
 await tap(270,1190+e);await snap('roster');
 await tap(275,1240+e*.7);await snap('locked');
 assert.equal(await p.evaluate(()=>window.tennis.hero),0);
 await tap(454,225-e);await snap('missing');
 await tap(742,225-e);await snap('cups');
 await back();await back();
 await p.evaluate(()=>{const g=window.tennis;g.circuit.xp[0]=23;g.islands.cleared[0]=2;g.islands.m1.introSeen=true;g.beginActivity('island',2)});
 await p.waitForTimeout(950);
 const win=async()=>{await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,0];g.won(0);g.showResult(0)});await p.waitForTimeout(1900)};
 await win();await snap('recruit');
 await tap(781,986+e*.2);await snap('details');await tap(790,260);
 assert.equal(await p.evaluate(()=>window.tennis.m1Result?.recruit),1);
 await tap(94,984+e*.2,840);
 assert.deepEqual(await p.evaluate(()=>[window.tennis.hero,window.tennis.activitySlot]),[1,3]);
 await p.evaluate(()=>window.tennis.home());await p.waitForTimeout(800);
 await snap('return-invite');
 await tap(811,686-e*.52);await snap('stamps');
 await tap(169,225-e);await snap('member');
 await tap(456,225-e);
 await tap(450,1485+e*.78,2000);await snap('visit');
 await tap(450,1477+e*.8);await p.waitForTimeout(500);
 assert.deepEqual(await p.evaluate(()=>[window.tennis.hero,window.tennis.activitySlot,window.tennis.mode]),[1,1,'play']);
 await win();await snap('stamped');
 assert.ok(await p.evaluate(()=>window.tennis.islands.m1.owned.includes('trail-tide')));
 await tap(95,992+e*.2,1200);await snap('unlock');
 await tap(602,1492+e*.72,1100);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.wear.trail),'trail-tide');
 await back();
 await p.evaluate(()=>{const g=window.tennis;g.home();delete g.islands.m1.wear.trail;g.islands.cleared.fill(10);g.circuit.xp[1]=542;g.islands.m1.stamps=31;g.islands.m1.owned.push('boat-tide','racket-tide')});
 await p.waitForTimeout(700);
 await tap(811,686-e*.52);await snap('legend');
 await tap(789,566-e,1100);await snap('frame');
 await tap(602,1495+e*.72);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.wear.frame),'frame-legend');
 await tap(740,225-e);await snap('full');
 await p.evaluate(()=>{const s=window.tennis.islands.m1.stars;s.fill(7);s[82]=5});
 await p.waitForTimeout(380);await snap('grand');
 await tap(450,1494+e*.78,1250);await snap('missing-star');
 await tap(450,1477+e*.8,790);
 assert.deepEqual(await p.evaluate(()=>[window.tennis.activitySlot,window.tennis.mode]),[82,'play']);
 await p.evaluate(()=>{const g=window.tennis;g.home();g.islands.m1.stars[82]=7});
 await p.waitForTimeout(750);
 await tap(811,686-e*.52);await tap(740,225-e);await snap('all-stars');
 await tap(456,225-e);await snap('collected');
 for(const [i,slot] of ['trail','boat','racket'].entries()){
   await tap(208+242*i,1124+e*.27);await snap(slot);
   await tap(602,1495+e*.72);await snap(slot+'-wear');
   assert.equal(await p.evaluate(s=>window.tennis.islands.m1.wear[s],slot),slot+'-tide');
 }
 await back();await tap(640,1485+e);await snap('sea');
 await back();await back();
 // Isolated, pre-seeded boss checkpoints test the lobby shortcut and actual taps
 // through the award ceremony with four outstanding boxes. Only scores are staged.
 if(!process.argv.includes('--short')) for(const n of [50,60,70,80,90,100]){
   await p.evaluate(n=>{
     const g=window.tennis;
     g.home();g.islands.cleared=g.islands.cleared.map((_,i)=>Math.min(10,Math.max(0,n-1-i*10)));
     g.islands.boxes=Array.from({length:4},()=>({items:[0],readyAt:Date.now()+600000}));
     g.islands.m1.stars=g.islands.m1.stars.map((_,i)=>Number(i<n-1));
     g.islands.m1.introSeen=true;
   },n);
   await p.waitForTimeout(950);
   await snap('before-'+n);
   await tap(444,938+e*.81,1200);
   await snap('stage-'+n);
   await tap(450,1477+e*.8);await snap('full-'+n);
   await tap(602,1120,900);
   assert.deepEqual(await p.evaluate(()=>[window.tennis.activitySlot,window.tennis.islandSkipDrop,window.tennis.mode]),[n-1,true,'play']);
   await p.waitForTimeout(900);await win();
   assert.ok(await p.evaluate(()=>window.tennis.m1Result.boss));
   await snap('result-'+n);
   await tap(604,1490+e*.76,1800);
   await snap('cup-'+n);
   await tap(610,1492+e*.77,2100);
   await snap('sail-'+n);
   if(n===100) break;
   await tap(441,1495+e,800);
   await back();await back();await back();
 }
 await p.close();
 console.log(height,'passed');
}
assert.deepEqual(errors,[]);
} finally {await browser.close();await server.close()}
