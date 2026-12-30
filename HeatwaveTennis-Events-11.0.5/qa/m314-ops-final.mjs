// Offline, temporary Edge profiles only. Read the built page as-is; do not run a server.
import { chromium } from 'playwright';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const build=resolve('dist/index.html');
const root='qa-output/m3/night12/ops',round=process.argv[2]||'pass';
assert.match(round,/^[a-z0-9-]+$/i);
const dir=root+'/'+round;
await mkdir(dir,{recursive:true});
const meta=await stat(build);
const log={build,modified:meta.mtime.toISOString(),bytes:meta.size,started:new Date().toISOString(),runs:[],errors:[]};
const browser=await chromium.launch({channel:'msedge',headless:true});
const save=()=>writeFile(dir+'/results.json',JSON.stringify(log,null,2));
try{
for(const height of process.argv[3]?[Number(process.argv[3])]:[640,800]){
 const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height},deviceScaleFactor:1});
 const run={height,shots:{},times:{}};log.runs.push(run);
 p.on('pageerror',e=>log.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')log.errors.push(m.text())});
 const edge=height===640?0:135;
 const wait=ms=>p.waitForTimeout(ms);
 const reset=()=>p.evaluate(()=>window.qa.labels.clear());
 const tap=async(x,y,ms=640)=>{
   await reset();await p.touchscreen.tap(.4*x,height/2+.4*(y-800));await wait(ms);
 };
 const back=async()=>{await reset();await p.keyboard.press('Escape');await wait(630)};
 const interval=()=>p.evaluate(()=>Math.round(qa.times.at(-1)-qa.times.at(-2)));
 await p.context().setOffline(true);
 await p.addInitScript(()=>{
   const key='tennis.island-tour.1', clockKey='qa-tray-clock';
   const realNow=Date.now;
   const fresh=sessionStorage.getItem(clockKey)===null;
   const offset=fresh?Date.UTC(2026,11,31,15,56)-realNow():Number(sessionStorage.getItem(clockKey));
   sessionStorage.setItem(clockKey,String(offset));
   Date.now=()=>realNow()+offset;
   const now=Date.now(),day=Math.floor((now+28800000)/86400000);
   if(fresh){
     if(localStorage.getItem(key)!==null)throw Error('expected empty browser context');
     localStorage.setItem(key,JSON.stringify({
       cleared:[10,10,2],
       m1:{version:1,stars:[...Array(20).fill(1),7,3],firstPick:[true],claimed:[3,3],
         introSeen:true,chestSeq:4,balls:5,stickers:[],tickets:0},
       gear:{owned:[0]},
       boxes:[{seq:1,items:[62,4,5],readyAt:now+7200000},
         {seq:2,items:[0],readyAt:now-2000},
         {seq:3,items:[1,3],readyAt:now-1000},
         {seq:4,items:[21],readyAt:now+300000}],
       voyage:{day,count:0,remaining:4,open:false,paid:1},
     }));
   }
   // Observe text drawn on the canvas, without editing game logic or simulating a win.
   const labels=new Set(),times=[];
   const fill=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(...a){
     if(a[0])labels.add(String(a[0]));
     return fill.apply(this,a)
   };
   addEventListener('pointerdown',()=>times.push(performance.now()),true);
   window.qa={labels,times,read(){
     const s=JSON.parse(localStorage.getItem(key)),m=s.m1;
     const slots=JSON.parse(localStorage.getItem('tennis.stickers.1')||'{}').slots||Array(5).fill(-1);
     return {day:Math.floor((Date.now()+28800000)/86400000),paid:s.voyage.paid,board:s.voyage.day,used:s.offers?.used??0,
       boxes:s.boxes.map(a=>a.seq),due:s.boxes.map(a=>a.readyAt),ticket:m.tickets,balls:m.balls,owned:m.stickers,slots,
       claim:m.claimed[2]??0,labels:Array.from(labels).slice(-45)};
   }};
 });
 const snap=async(name)=>{
   const s=await p.evaluate(()=>window.qa.read());
   run.shots[name]=s;await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
   await save();
   assert.equal(s.used,0);console.log(height,name,s.balls,s.ticket,s.owned,s.boxes);return s;
 };
 const load=async(first=false)=>{
   if(first)await p.goto(pathToFileURL(build).href);else await p.reload();
   await p.waitForFunction(()=>window.qa?.labels.has('贴纸'),null,{timeout:16000});
   await wait(1400);
 };
 try{
   await load(true);
   const start=await snap('full');
   assert.deepEqual(start.owned,[]);assert.equal(start.ticket,0);assert.equal(start.paid,1);
   const cy=1495+edge*.80,sy=1495+edge*.68;
   await tap(813,504-edge*.52,1100);
   const tray=await snap('tray');
   assert.ok(tray.labels.includes('立即开启'));
   await tap(622,cy,3180);const loot=await snap('loot');
   assert.deepEqual(loot.boxes,[1,3,4]);assert.equal(loot.balls,10);
   const receive=height===640?185:625;
   await tap(receive,cy,98);await tap(receive,cy,920);run.times.loot=await interval();
   const returned=await snap('returned');
   assert.deepEqual(returned.boxes,[1,3,4]);assert.ok(returned.labels.includes('立即开启'));
   await tap(180,cy,800);
   await tap(445,1270+edge,770);await snap('prize');
   await tap(763,440-edge*.7,1080);const ticket=await snap('ticket');
   assert.equal(ticket.ticket,1);assert.equal(ticket.claim,1);assert.deepEqual(ticket.owned,[]);
   await back();await back();
   await tap(612,1190+edge,880);const empty=await snap('empty');
   assert.equal(empty.ticket,1);assert.deepEqual(empty.owned,[]);
   await tap(220,sy,770);await snap('draw');
   await tap(625,1495+edge*.72,1370);const paid=await snap('receipt');
   assert.equal(paid.ticket,0);assert.equal(paid.balls,10);assert.equal(paid.owned.length,1);
   const [id]=paid.owned;
   await tap(625,1495+edge,92);await tap(625,1495+edge,810);run.times.sticker=await interval();
   const draft=await snap('draft');assert.deepEqual(draft.slots,Array(5).fill(-1));
   await tap(306,298-edge*.55,640);await snap('entry');
   await tap(625,sy,880);const equipped=await snap('equipped');
   const verify=s=>{
     assert.deepEqual(s.slots,[id,-1,-1,-1,-1]);assert.deepEqual(s.owned,[id]);
     assert.deepEqual(s.boxes,[1,3,4]);assert.deepEqual(s.due,[start.due[0],start.due[2],start.due[3]]);
     assert.equal(s.claim,1);assert.equal(s.ticket,0);assert.equal(s.balls,10);assert.equal(s.used,0);
   };
   verify(equipped);
   await load();verify(await snap('restarted'));
   const daily=async()=>{await tap(640,1485+edge,920);await tap(380,1490+edge,810)};
   await daily();const practice=await snap('practice');verify(practice);
   assert.equal(practice.paid,1);assert.ok(practice.labels.includes('再练一场'));
   await tap(610,1485+edge*.82,1470);await snap('playing');
   await wait(1040);verify(await snap('court'));
   await wait(560);verify(await snap('salute'));
   // Simulate interruption before settlement. Move only the isolated device clock across midnight.
   await p.evaluate(()=>sessionStorage.setItem('qa-tray-clock',String(Number(sessionStorage.getItem('qa-tray-clock'))+240000)));
   await load();const reload=await snap('reopen');verify(reload);
   await daily();const tomorrow=await snap('tomorrow');verify(tomorrow);
   assert.equal(tomorrow.board,start.board+1);assert.equal(tomorrow.paid,0);
   assert.ok(tomorrow.labels.includes('开始挑战'));
   await tap(610,1485+edge*.82,2560);verify(await snap('new-game'));
   run.passed=true;console.log(height,'ok',id,run.times,returned.boxes,tomorrow.board);
 }catch(e){
   run.failed=String(e);console.log(height,String(e));
   await p.screenshot({path:dir+'/'+height+'-failure.png',scale:'css'}).catch(()=>{});
   throw e;
 }finally{await p.close();await save()}
}
}finally{log.finished=new Date().toISOString();await browser.close();await save()}
assert.deepEqual(log.errors,[]);
