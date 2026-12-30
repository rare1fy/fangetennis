import { chromium } from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='qa-output/m3/hall/'+(process.argv[2]||'pass1');
await mkdir(base,{recursive:true});
import {createServer} from 'vite';
const server=await createServer({server:{host:'127.0.0.1',port:5758,hmr:false,watch:null},cacheDir:base+'/cache',logLevel:'error'});await server.listen();
const b=await chromium.launch({channel:'msedge',args:['--disable-renderer-backgrounding','--disable-background-timer-throttling']});
const errors=[];
try{
await Promise.all([640,800].map(async h=>{
 const p=await b.newPage({viewport:{width:360,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 p.on('pageerror',err=>errors.push(err.message));
 const e=h===640?0:135;
 const tap=async(x,y,wait=550)=>{await p.touchscreen.tap(.4*x,.4*y+(h-640)/2);await p.waitForTimeout(wait)};
 const snap=async k=>{await p.screenshot({path:base+'/'+h+'-'+k+'.png'});console.log(h,k)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(600)};
 await p.goto(server.resolvedUrls.local[0]);
 await p.waitForFunction(()=>window.tennis?.mode==='home');
 await p.waitForTimeout(1800);
 await p.evaluate(()=>{const g=window.tennis;g.islands.cleared[0]=3;g.islands.m1.stars.fill(7,0,3);g.islands.m1.claimed[0]=1;g.islands.m1.introSeen=true;g.circuit.xp[1]=24;g.selectHero(1);});
 await p.waitForTimeout(650);await snap('lobby');
 await tap(300,1190+e,900);await snap('pick');
 await tap(91,420-.54*e);await snap('album');
 await back();await back();await snap('returned');
 await tap(85,500-e*.52);await snap('trail');
 for(const key of ['trail2','trail3']){await tap(751,925+.49*e);await snap(key)}
 await tap(344,810+.49*e);await tap(751,925+.49*e);await snap('balls');
 await tap(534,810+.49*e);await snap('rackets');
 await tap(165,1237+.49*e);await snap('tide');await back();
 await tap(620,1475+e,1350);await snap('map');
 await tap(635,1475+e);await snap('level');
 await p.evaluate(()=>{const g=window.tennis;g.beginActivity('island',3)});
 await p.waitForFunction(()=>window.tennis?.mode==='play'&&window.tennis.delay<=2.7);
 await p.evaluate(()=>{window.tennis.energy=[2.5,2.5]});
 await p.waitForTimeout(140);await snap('intro');
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.seenRules),0);
 await tap(450,1010);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.seenRules),4096);
 await p.evaluate(()=>window.tennis.home());
 await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1850);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.seenRules),0);
 await tap(450,1010);
 assert.equal(await p.evaluate(()=>window.tennis.islands.m1.seenRules),4096);
 await p.evaluate(()=>window.tennis.beginActivity('island',3));
 await p.waitForFunction(()=>window.tennis?.mode==='play'&&window.tennis.delay<=2.7);
 await snap('replay');
 await p.evaluate(()=>{const g=window.tennis;g.home();g.islands.cleared.fill(10);g.islands.m1.introSeen=true;g.selectHero(0)});await p.waitForTimeout(1450);await snap('finish');
 await tap(300,1190+e,920);
 for (const hero of [0,2,3,4,5]){await tap(160+hero*116,1230+.7*e,610);await snap('hero'+hero)}
 await p.close();
}));
assert.deepEqual(errors,[]);
}finally{await writeFile(base+'/errors.json',JSON.stringify(errors));await b.close();await server.close()}
