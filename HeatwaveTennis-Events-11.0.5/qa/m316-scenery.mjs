import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const run=process.argv[2] ?? 'preview';
assert.match(run,/^[a-z0-9_-]+$/i);
const base='qa-output/m3/scenery/'+run;
await mkdir(base,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5756,strictPort:true,hmr:false,watch:null},cacheDir:'qa-output/m3/scenery/cache',logLevel:'error'});
let b;
const errors=[];
try {
  await server.listen();
  b=await chromium.launch({channel:'msedge'});
  const p=await b.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const snap=async key=>{await p.waitForTimeout(520);await p.screenshot({path:base+'/'+key+'.png',scale:'device'});console.log(key)};
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(()=>window.tennis?.mode==='home');
  await p.waitForTimeout(1450);
  await p.evaluate(()=>{const g=window.tennis;g.islands.cleared[0]=5;g.islands.m1.stars.fill(7,0,5);g.islands.m1.claimed[0]=7;g.islands.m1.introSeen=true;});
  const tap=async (x,y)=>{await p.touchscreen.tap(x*.4,y*.4);await p.waitForTimeout(980)};
  const shots=async (label)=>{
    for (const [name,width,height] of [['short',360,640],['wide',728,800],['tablet',1280,720],['tall',360,800]]) {
      await p.setViewportSize({width,height});
      await snap(name+'-'+label);
    }
    await p.setViewportSize({width:360,height:640});await p.waitForTimeout(320);
  };
  const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(630)};
  await tap(84,675);await shots('shop');await back();
  await tap(285,1300);await shots('road');await back();
  await tap(612,1475);await tap(134,202);await shots('cups');
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(base+'/errors.json',JSON.stringify(errors));
  await b?.close();await server.close();
}
