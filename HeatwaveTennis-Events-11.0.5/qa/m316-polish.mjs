import { chromium } from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='qa-output/m3/polish16/'+(process.argv[2]||'pass1');
await mkdir(base,{recursive:true});
import {createServer} from 'vite';
const server=await createServer({plugins:[{name:'picker-samples',enforce:'pre',transform(code,id){if(id.endsWith('/src/ui/index.ts'))return code.replace('slide, present, picker, back', 'slide, present, (window.samplePicker ?? picker), back')}}],server:{host:'127.0.0.1',port:5759,hmr:false,watch:null},cacheDir:base+'/cache',logLevel:'error'});await server.listen();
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
 await p.evaluate(()=>{const g=window.tennis;g.islands.cleared[0]=5;g.islands.m1.stars.fill(7,0,5);g.islands.m1.claimed[0]=7;g.islands.m1.introSeen=true;g.circuit.xp[1]=66;g.selectHero(1);g.islands.boxes=[{items:[1],seq:1,readyAt:Date.now()+90000}];Object.assign(g.islands.voyage,{day:Math.floor((Date.now()+28800000)/86400000),count:1,remaining:3,open:true});});
 await p.waitForTimeout(680);await snap('lobby');
 await p.evaluate(()=>{window.samplePicker=0});
 await tap(270,1190+e,40);
 for(let n=1;n<6;n++){
  await p.evaluate(n=>{window.samplePicker=n/5},n);
  await p.waitForTimeout(180);await snap('step'+n);
 }
 await p.evaluate(()=>{delete window.samplePicker});await p.waitForTimeout(420);await snap('pick');
 await tap(82,414-.54*e);await snap('medal');await back();await back();
 await tap(411,1309+e,860);await snap('rewards');await back();
 await tap(627,1481+e,1300);await snap('map');
 await tap(810,80-e);await snap('noChest');
 await tap(380,1490+e,880);await snap('encounter');
 await p.evaluate(()=>window.tennis.islands.cleared.fill(10,0,5));
 await tap(149,224-e);await snap('daily');
 await tap(721,224-e);await snap('revenge');
 await back();await back();
 await p.evaluate(()=>{const g=window.tennis;g.islands.cleared.fill(10);g.islands.m1.stars.fill(7);g.islands.m1.claimed.fill(63);g.islands.m1.firstPick[0]=true;g.islands.m1.claimed[4]=0;});
 await p.waitForTimeout(860);await snap('finish');
 await tap(717,1310+e,820);await snap('ready');
 await p.close();
}));
assert.deepEqual(errors,[]);
}finally{await writeFile(base+'/errors.json',JSON.stringify(errors));await b.close();await server.close()}
