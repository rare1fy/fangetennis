import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night6/events',dir=root+'/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5688,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[],results=[];
try {
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const edge=height===640?0:135;
 const tap=async(x,y,w=710)=>{await p.touchscreen.tap(.4*x,.4*y+(height-640)/2);await p.waitForTimeout(w)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(610)};
 const route={};
 const snap=async name=>{
   await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
   route[name]=await status();
 };
 const status=()=>p.evaluate(()=>{const g=window.tennis,s=g.islands;return {mode:g.mode,activity:g.activity,slot:g.activitySlot,balls:s.m1.balls,boxes:s.boxes.length,paid:s.voyage.paid,used:s.offers.used}});
 await p.goto(server.resolvedUrls.local[0]);
 await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1350);
 await p.evaluate(()=>{
   const g=window.tennis,s=g.islands;
   s.cleared[0]=10;s.cleared[1]=9;
   s.m1.introSeen=true;s.m1.stars.fill(5,0,19);s.m1.chestSeq=4;s.m1.balls=0;
   s.boxes=[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+300000}));
   s.voyage={day:Math.floor((Date.now()+28800000)/86400000),paid:0,count:3,remaining:0,open:false};
   g.saveIsland();
   g.beginActivity('island',19,false,true);g.score=[g.target-1,1];g.won(0);g.home();
   if(g.islands.cleared[1]!==10)throw Error('boss did not unlock daily')
 });
 await tap(640,1485+edge);await snap('map');
 await tap(640,1485+edge);await snap('stage');
 if(round==='before'){await back();await tap(380,1490+edge)}
 else await tap(804,86-edge);
 await snap('daily');
 if(round!=='before'){
   await back();await snap('back-stage');
   await tap(804,86-edge);
 }
 await tap(450,1485+edge*.82,900);
 assert.equal((await status()).activity,'special');
 if(round==='pass2'||round==='latest'){
   await p.evaluate(()=>{const g=window.tennis;g.score=[1,g.target-1];g.won(1);g.showResult(1)});
   await p.waitForTimeout(1800);await snap('loss');
   assert.equal((await status()).balls,0);
   await tap(616,1494+edge*.72,920);
   assert.equal((await status()).mode,'play');
 }
 await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
 await p.waitForTimeout(1780);await snap('won');
 await tap(190,1495+edge*.72);await snap('return');
 await tap(380,1490+edge);await snap('paid');
 if(round!=='before'){
   await tap(450,1485+edge*.82,900);
   assert.equal((await status()).activity,'special');
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
   await p.waitForTimeout(1780);await snap('practice');
   assert.equal((await status()).balls,5);
   await back();await snap('practice-return');
   if(round==='pass2'||round==='latest'){
     await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1350);
     await tap(640,1485+edge);await snap('restart');
     assert.equal((await status()).balls,5);
     assert.equal((await status()).paid,1);
   }
   await tap(640,1485+edge);await snap('paid-stage');
   await p.evaluate(()=>{
     const g=window.tennis;
     const now=Date.now;
     Date.now=()=>now()+86400000;
     for(let i=0;i<5 && !g.islands.voyage.open;i++){
       g.beginActivity('island',20,false,true);
       g.score=[0,g.target-1];g.won(1);g.home();
     }
   });
   await p.waitForTimeout(700);await snap('nextday');
   await tap(804,86-edge);await snap('surprise');
   await tap(164,225-edge);await snap('nextdaily');
   await tap(445,225-edge);await tap(555,1485+edge*.82,900);
   assert.equal((await status()).activity,'encounter');
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
   await p.waitForTimeout(1780);await snap('surprise-win');
   await tap(605,1495+edge*.72);await snap('surprise-return');
   assert.equal((await status()).balls,8);assert.equal((await status()).boxes,4);
   assert.equal((await status()).used,0);
 }
 const ended=await status();
 console.log(height,ended);results.push({height,ended,route});
 await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close()
}
assert.deepEqual(errors,[]);
