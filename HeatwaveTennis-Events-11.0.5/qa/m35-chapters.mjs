import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night3/chapters/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5639,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night3/chapters/cache',logLevel:'error'});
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


 // Freeze just the VS card for visual review. Scenarios use seeded progression.
 for (const [n,hero,replay] of [[3,0,false],[7,2,true],[15,1,false],[16,3,true],[28,4,true],[39,5,true],[50,1,false],[83,1,false],[100,2,false]]) {
   await p.evaluate(({n,hero,replay})=>{
     const g=window.tennis;
     clearInterval(window.hold);
     g.home();
     g.islands.m1.introSeen=true;g.islands.m1.stamps=0;
     g.islands.cleared=g.islands.cleared.map((_,i)=>replay?10:Math.min(10,Math.max(0,n-1-i*10)));
     if(n===100){g.islands.m1.stars.fill(7);g.islands.m1.stars[82]=3;g.islands.m1.stars[93]=3}
     g.hero=hero;g.islands.m1.stars[n-1]=replay?7:0;
     g.islands.boxes=[];
     g.beginActivity('island',n-1);
     window.hold=setInterval(()=>{g.delay=3.36},16);
   },{n,hero,replay});
   await p.waitForTimeout(550);
   assert.equal(await p.evaluate(()=>window.tennis.mode),'play');
   await snap('vs-'+n);
 }
 await p.evaluate(()=>{
   clearInterval(window.hold);
   const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0);
 });
 await p.waitForTimeout(1900);
 await tap(600,1490+e*.76,1300);
 await tap(600,1490+e*.77,1900);
 await snap('grand');
 await tap(170,1490+e*.77,850);
 await tap(811,686-e*.52);await tap(746,225-e);await snap('souvenir');
 await p.evaluate(()=>{const s=window.tennis.islands.m1.stars;s.fill(7);s[82]=3});
 await p.waitForTimeout(400);await snap('almost');
 await tap(450,1494+e*.78,1200);await tap(450,1477+e*.8,800);
 assert.deepEqual(await p.evaluate(()=>[window.tennis.activitySlot,window.tennis.mode]),[82,'play']);
 await p.evaluate(()=>{
   const g=window.tennis;
   g.islands.m1.claimed[8]=31;
   g.stat.perfect=g.stat.longest=12;
   if(g.court)g.court.successes=g.court.opportunities=4;
   g.score=[g.target-1,2];g.won(0);g.showResult(0);
 });
 await p.waitForTimeout(1750);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.stars.every(n=>n===7)),true);
 await snap('perfect-result');
 await tap(630,1490+e*.76,1700);
 await snap('perfect-ceremony');
 await tap(450,1490+e*.77,1050);
 await snap('perfect-receipt');
 await back();await back();await back();
 await p.evaluate(()=>window.tennis.home());
 await p.waitForTimeout(750);
 await tap(811,686-e*.52);await tap(746,225-e);await snap('golden');
 await tap(450,1494+e*.78,1200);await snap('replay');
 await tap(450,1477+e*.8,800);
 assert.deepEqual(await p.evaluate(()=>[window.tennis.activitySlot,window.tennis.mode]),[99,'play']);
 await p.close();
 console.log(height,'passed');
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
