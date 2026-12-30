import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const run=process.argv[2] ?? 'preview';
assert.match(run,/^[a-z0-9_-]+$/i);
const base='qa-output/m3/sea/'+run;
await mkdir(base,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5753,strictPort:true,hmr:false,watch:null},cacheDir:'qa-output/m3/sea/cache',logLevel:'error'});
let b;
const errors=[];
try {
  await server.listen();
  b=await chromium.launch({channel:'msedge'});
  const p=await b.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  const snap=async key=>{await p.waitForTimeout(650);await p.screenshot({path:base+'/'+key+'.png',scale:'device'});console.log(key)};
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(()=>window.tennis?.mode==='home');
  await p.waitForTimeout(1450);
  await p.evaluate(()=>{const g=window.tennis;g.islands.cleared[0]=5;g.islands.m1.stars.fill(7,0,5);g.islands.m1.claimed[0]=7;g.islands.m1.introSeen=true;});
  await p.touchscreen.tap(244,588);await p.waitForTimeout(1100);
  await snap('640-map');
  await p.setViewportSize({width:738,height:800});await snap('wide-map');
  await p.setViewportSize({width:360,height:800});await snap('800-map');
  await p.touchscreen.tap(252,722);await p.waitForTimeout(1000);await snap('800-level');
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(base+'/errors.json',JSON.stringify(errors));
  await b?.close();await server.close();
}
