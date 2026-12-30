import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night4/tour/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5654,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night4/tour/cache',logLevel:'error'});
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


 const info=()=>p.evaluate(()=>{const g=window.tennis;return [g.mode,g.activitySlot,g.islands.m1.stars[82],g.islands.boxes.length,g.islands.m1.balls]});
 await p.evaluate(()=>{
   const g=window.tennis,m=g.islands.m1;m.introSeen=true;
   g.islands.cleared.fill(10);
   m.stars.fill(7);m.stars[82]=5;m.stars[87]=5;
   m.claimed.fill(63);m.claimed[8]=31;m.firstPick[0]=true;
 });
 await p.waitForTimeout(1000);
 await snap('lobby');
 await tap(438,940+e*.81,1000);await snap('album');
 await tap(445,1496+e*.78,1200);await snap('stage');
 await tap(445,1475+e*.85,840);
 assert.deepEqual((await info()).slice(0,2),['play',82]);
 await p.evaluate(()=>window.tennis.home());
 await p.waitForTimeout(980);
 await tap(630,1475+e,1100);await snap('map');
 await tap(640,1484+e,900);await tap(450,1473+e*.82,900);
 assert.deepEqual((await info()).slice(0,2),['play',82]);
 await p.evaluate(()=>{const g=window.tennis;g.home();g.islands.m1.claimed.fill(0)});
 await p.waitForTimeout(880);
 await tap(438,940+e*.81,980);await snap('prizes');
 await tap(603,1200+e*.49);await snap('prize-pick');
 await tap(450,1490+e*.78,1070);await snap('prize-road');
 const balance=(await info())[4];
 await tap(761,775-e*.14,1170);await snap('prize-receipt');
 assert.equal((await info())[4],balance+30);
 await tap(450,1465+e*.77,840);
 await tap(451,1475+e,840);await snap('prize-return');
 await tap(451,1490+e*.78,830);
 await back();await snap('prize-back');
 assert.equal((await info())[4],balance+30);
 await back();
 for(const [name,slot,full,perfect] of [['chain',82,false,true],['retry',82,false,false],['full',82,true,true],['rematch',99,false,true],['final',99,false,true]]){
  await p.evaluate(({slot,full,name})=>{
   const g=window.tennis;g.home();
   const m=g.islands.m1;
   m.introSeen=true;if(!m.owned.includes('trail-surf'))m.owned.push('trail-surf');m.stamps=31;m.firstPick[0]=true;m.stars.fill(7);m.claimed.fill(63);
   if(name!=='rematch'&&name!=='final'){m.stars[82]=5;m.stars[87]=5;m.claimed[8]=31}
   g.islands.cleared.fill(10);
   if(name==='final'){g.islands.cleared[9]=9;m.stars[99]=0;m.claimed[9]=31}
   g.islands.boxes=full?[1,2,3,4].map(seq=>({seq,items:[2],readyAt:Date.now()+180000})):[];
   g.beginActivity('island',slot,false,full);
  },{slot,full,name});
  await p.waitForTimeout(720);
  assert.equal((await info())[0],'play');
  await p.evaluate(perfect=>{
    const g=window.tennis;g.stat.perfect=g.stat.longest=perfect?16:0;
    if(g.court)g.court.successes=g.court.opportunities=4;
    g.score=[g.target-1,2];g.won(0);g.showResult(0);
  },perfect);
  await p.waitForTimeout(1870);
  const settled=await info();
  await snap(name+'-result');
  await tap(623,1495+e*.76,1300);
  if(name==='final'){
    await tap(621,1490+e*.77,1490);await snap('master');
    await tap(621,1490+e*.77,1490);await snap('final-cup');
    await tap(621,1490+e*.77,1180);
  }
  await snap(name+'-next');
  const next=await info();
  console.log(height,name,settled,next);
  if(!round.startsWith('before')){
   assert.equal(settled[2],name==='retry'?5:7);
   assert.equal(next[4]-settled[4],name==='final'?60:0);
   assert.equal(next[0],'home');
   assert.equal(next[3],settled[3]);
   if(name==='rematch'||name==='final'){
    await tap(437,1494+e*.78,1060);await snap(name+'-again');
   }
   await tap(443,1470+e*.8,830);
   if(full){
    await snap('full-confirm');
    assert.equal((await info())[0],'home');
    await tap(604,1114,700);
   }
   assert.deepEqual((await info()).slice(0,2),['play',name==='retry'?82:slot===82?87:99]);
   if(full)assert.equal((await info())[3],4);
  }
 }
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
