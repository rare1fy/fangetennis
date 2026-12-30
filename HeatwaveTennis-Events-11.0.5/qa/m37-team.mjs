import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const round=process.argv[2]||'review';
assert.match(round,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night5/team/'+round;
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5667,host:'127.0.0.1',hmr:false,watch:null},cacheDir:'qa-output/m3/night5/team/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling']});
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
 for (const [hero,n] of [[1,3],[2,10],[3,20],[4,30],[5,40]]){
   await p.evaluate(({hero,n})=>{
    const g=window.tennis;
    g.home();g.islands.cleared=g.islands.cleared.map((_,j)=>Math.max(0,Math.min(10,n-1-j*10)));
    g.islands.m1.stars.fill(7,0,n-1);g.islands.m1.stars[n-1]=0;
    if (n>=10) g.islands.m1.stars[n-10]=1;
    g.islands.m1.introSeen=true;g.hero=hero-1;
    g.islands.boxes=hero%2===0?[1,2,3,4].map(seq=>({seq,items:[2],readyAt:Date.now()+240000})):[];
    g.beginActivity('island',n-1,false,hero%2===0);
   },{hero,n});
   await p.waitForTimeout(520);
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,0];g.won(0);g.showResult(0)});
   await p.waitForTimeout(1920);
   await snap('hero-'+hero);
   assert.equal(await p.evaluate(()=>window.tennis.m1Result?.recruit),hero);
   if(hero===1){await tap(784,980+e*.2);await snap('detail');await back()}
   await tap(96,995+e*.2,920);
   assert.equal(await p.evaluate(()=>window.tennis.hero),hero);
   assert.equal(await p.evaluate(()=>window.tennis.islands.m1.stickers.length),0);
   await snap('switch-'+hero);
   if(hero>1){
     await tap(hero===2?173:606,1490+e*.77,1800);
     await snap('sail-'+hero);
     assert.equal(await p.evaluate(()=>window.tennis.hero),hero);
     await tap(450,1478+e,920);
     await snap('next-'+hero);
     await back();await back();
   }
 }
 await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1650);
 const hero=await p.evaluate(()=>window.tennis.hero);
 await snap('restart');
 console.log('restart',height,hero);
 if(round!=='before')assert.equal(hero,5);
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
