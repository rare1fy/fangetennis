import { chromium } from 'playwright';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const base='qa-output/m3/rewards17';
await mkdir(base,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5784,hmr:false,watch:null},cacheDir:base+'/cache',logLevel:'error'});
await server.listen();
const b=await chromium.launch({channel:'msedge',args:['--disable-renderer-backgrounding','--disable-background-timer-throttling']});
const errors=[];
try{
for(const h of [640,800]){
 const p=await b.newPage({viewport:{width:360,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 p.on('pageerror',err=>errors.push(err.message));
 const e=h===640?0:135;
 const tap=async(x,y,wait=550)=>{await p.touchscreen.tap(.4*x,.4*y+(h-640)/2);await p.waitForTimeout(wait)};
 const snap=async k=>{await p.screenshot({path:base+'/'+h+'-'+k+'.png'});console.log(h,k)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(640)};
 await p.goto(server.resolvedUrls.local[0]);
 await p.waitForFunction(()=>window.tennis?.mode==='home');
 await p.waitForTimeout(1600);
 await p.evaluate(()=>{const g=window.tennis;g.islands.cleared[0]=10;g.islands.m1.stars.fill(7,0,10);g.islands.m1.claimed[0]=63;g.islands.m1.introSeen=true;g.islands.m1.balls=120;Object.assign(g.islands.voyage,{day:Math.floor((Date.now()+28800000)/86400000),count:3,remaining:0,open:true});});
 await tap(84,680,860);await snap('shop');
 await tap(750,1300+e*.48);await snap('new');
 await tap(552,1495+e,620);await snap('serve');
 await tap(455,1010+e*.19,680);await snap('hit');
 const read=()=>p.evaluate(()=>window.tennis.islands.offers);
 assert.equal((await read()).serves,1);
 await tap(455,1010+e*.19,550);await tap(455,1010+e*.19,580);
 await tap(600,1240+e*.45,630);await snap('done');
 assert.equal((await read()).serves,2);
 assert.equal((await read()).gift,1);
 await back();
 await tap(804,524,720);await snap('empty');
 await tap(560,1490+e*.8);await snap('supply');
 assert.equal((await read()).supply,1);
 await back();
 await tap(627,1481+e,1450);await tap(380,1490+e,880);await snap('event');
 await p.close();
}
assert.deepEqual(errors,[]);
}finally{await b.close();await server.close()}
