// Test the existing delivery, without rebuilding, patching or restarting it.
// node qa/online-render.mjs gpuA --seconds=70 --art=28
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {setTimeout as pause} from 'node:timers/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {instrument} from './online-render-hooks.mjs';
const flag=k=>process.argv.includes('--'+k);
const number=(k,d)=>Number(process.argv.find(v=>v.startsWith('--'+k+'='))?.split('=')[1]??d);
const label=process.argv[2];
assert.match(label,/^[a-zA-Z0-9_-]+$/);
const root=resolve('qa-output/m3/online-final/render'), dir=resolve(root,label);
const software=flag('software'),light=flag('light'),reverse=flag('reverse');
const seconds=number('seconds',65),art=number('art',20);
const hero=number('hero',3),short=flag('short');
await mkdir(dir,{recursive:true});
const save=(name,obj)=>writeFile(resolve(dir,name+'.json'),JSON.stringify(obj,null,name.startsWith('frames')||name.startsWith('packets')?0:2));
const hash=b=>createHash('sha256').update(b).digest('hex');
const binary=flag('release')?resolve('dist-server'):resolve(root,flag('idle')?'idle':'base');
const manifest={};
for(const name of ['tennis.cjs','index.html.gz','assets.pack']){
  const bytes=await readFile(resolve(binary,name));
  manifest[name]={length:bytes.length,digest:hash(bytes)};
}
const clientDigest=hash(gunzipSync(await readFile(resolve(binary,'index.html.gz'))));
const report={label,software,light,reverse,seconds,art,short,manifest,clientDigest,clients:[],errors:[]};
await save('report',report);
if(flag('inspect')){console.log(manifest);process.exit(0);}
const unused=createServer();
await new Promise((ok,no)=>unused.listen(0,'127.0.0.1',ok).once('error',no));
const port=unused.address().port;
await new Promise(ok=>unused.close(ok));
const url='http://127.0.0.1:'+port+'/';
const child=spawn(process.execPath,[resolve(binary,'tennis.cjs')],{
  cwd:dir,windowsHide:true,stdio:['ignore','pipe','pipe'],
  env:{...process.env,PORT:String(port),TENNIS_LOOPBACK:'1',PUBLIC_URL:'',WEB_DIR:binary,STATE_DIRECTORY:resolve(dir,'state')}
});
child.stderr.on('data',chunk=>console.log('local test',chunk.toString().slice(0,230)));
const browsers=[],pages=[],done=[];
function error(e){if(report.errors.length<10)report.errors.push(String(e).slice(0,230));}
async function client(i){
  const h=i?800:640;
  const browser=await chromium.launch({channel:'msedge',headless:flag('headless'),
    args:[...(software?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--ignore-gpu-blocklist','--enable-gpu']),
      '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion','--window-size=500,940','--window-position='+(i*525+20)+',40']
  });
  browsers.push(browser);
  const p=await browser.newPage({viewport:{width:360,height:h},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  pages[i]=p;
  const data=report.clients[i]={h,index:i,browser:browser.version(),requestedHero:i!==(reverse?1:0)?hero:0};
  p.on('pageerror',error);
  if(flag('warnings'))p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,250))});
  p.on('console',m=>{if(m.type()==='error')error(m.text())});
  await p.exposeBinding('saveTrialFrame',async(_source,shot)=>{
    const f=h+'-'+shot.id+'.png';
    console.log('capture',f,shot.frame,shot.banner??'',shot.special??'');
    const promise=p.screenshot({path:resolve(dir,f),timeout:5000}).catch(error);
    done.push(promise);
    await promise;
  });
  await p.addInitScript(instrument,{index:i,hero:data.requestedHero,light,short});
  const cdp=await p.context().newCDPSession(p);
  const {windowId}=await cdp.send('Browser.getWindowForTarget');
  await cdp.send('Browser.setWindowBounds',{windowId,bounds:{left:i*525+20,top:40,width:500,height:940}});
  data.bounds=(await cdp.send('Browser.getWindowBounds',{windowId})).bounds;
  const until=s=>p.waitForFunction(s=>Array.from(window.trial.seen).some(t=>t.includes(s)),s,{timeout:20000,polling:100});
  const tap=(x,y)=>p.touchscreen.tap(x*.4,y*.4+(h-640)*.5);
  async function visit(target) {
    const response=await p.goto(target,{timeout:45000,waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    assert.equal(hash(await response.body()),clientDigest,'client bundle mismatch');
    await until(i?'加入房间':'联机对战');
    await pause(1200);
    data.metadata=await p.evaluate(()=>({gl:window.trial.gl,visible:document.visibilityState,size:[innerWidth,innerHeight],dpr:devicePixelRatio}));
    console.log('ready',h,data.metadata);
    assert.equal(data.metadata.visible,'visible');
    assert.equal(/SwiftShader|llvmpipe|Basic Render/i.test(data.metadata.gl.renderer),software);
  }
  return {i,h,p,data,visit,tap,until};
}
async function show(c,kind){
  await c.p.screenshot({path:resolve(dir,c.h+'-'+kind+'.png'),timeout:5000});
}
try{
  await Promise.race([
    new Promise((ok,no)=>{child.stdout.on('data',x=>{if(String(x).includes('http://127.0.0.1:'))ok()});child.once('error',no);child.once('exit',code=>no(Error('server quit '+code)))}),
    pause(8000,undefined,{ref:false}).then(()=>{throw Error('server startup timeout')})
  ]);
  const [a,b]=await Promise.all([client(0),client(1)]);
  await a.visit(url);
  await a.tap(184,1474);
  await a.until('创建房间');
  await pause(550);
  await a.tap(230,1480);
  await a.p.waitForFunction(()=>window.trial.codes.length>0,null,{timeout:13000,polling:90});
  const code=await a.p.evaluate(()=>window.trial.codes.at(-1));
  assert.match(code,/^[0-9]{6}$/);
  await b.visit(url+'?join='+code);
  if(flag('still'))await Promise.all([show(a,'host'),show(b,'invite')]);
  await b.tap(660,1615);
  await Promise.all(pages.map(p=>p.waitForFunction(()=>window.trial.entered>0,null,{timeout:22000,polling:90})));
  console.log('both live',new Date().toISOString());
  await pause(Math.round(1000*seconds));
  const end=await Promise.all(pages.map(p=>p.evaluate(()=>{
    const q=window.trial;
    q.measure=false;
    const f=q.frames,s=q.latest;
    return {coldLinks:q.coldLinks,idle:q.idle,menus:q.menus,n:f.length,first:q.first,entered:q.entered,pointers:q.pointers,moved:q.moved,inputs:q.inputs,missed:q.missedPointer,
      current:[s.phase,s.hero,s.rival,s.turns,s.score],firstTags:Array.from(new Set(f.map(x=>x.banner).filter(Boolean))),
      serverFrames:q.serverFrames,gl:q.gl,hidden:f.filter(x=>x.visible!=='visible').length};
  })));
  console.log('sampled',end.map(o=>[o.n,o.idle.length,o.idle.reduce((s,x)=>s+x.reflect,0),o.firstTags]));
  for(const [i,data] of end.entries())report.clients[i].stats=data;
  await save('report',report);
  await Promise.all(pages.map(p=>p.evaluate(()=>{window.trial.art=true;})));
  await Promise.all([show(a,'match'),show(b,'match')]);
  const limit=Date.now()+art*1000;
  while(Date.now()<limit){
    const complete=await Promise.all(pages.map(p=>p.evaluate(()=>{
      const q=window.trial;return q.latest?.done||(q.requested.has('own')&&q.requested.has('other')&&q.requested.has('skill'));
    })));
    if(complete.every(Boolean))break;
    await pause(350);
  }
  const trials=await Promise.all(pages.map(p=>p.evaluate(()=>{
    const q=window.trial;
    q.art=false;return {shots:q.shots,frames:q.frames,samples:q.samples};
  })));
  await Promise.all(done);
  for(const [i,t] of trials.entries()){
    const h=report.clients[i].h;
    report.clients[i].shots=t.shots;
    await save('frames'+h,t.frames);
    await save('packets'+h,t.samples);
  }
  const byFrame=new Map(trials[1].samples.map(r=>[r[0],r]));
  let common=0,mismatch=0;
  for(const r of trials[0].samples){
    const q=byFrame.get(r[0]);
    if(r[1]!=='live'||!q)continue;
    common++;
    if(q[2]!==r[3]||q[3]!==r[2]||q[4]!==r[4].split('-').reverse().join('-')||q[6]!==1-r[6]||q[9]!==-r[9]||q[10]!==-r[10])mismatch++;
  }
  report.shared={common,mismatch};
  console.log(report.shared);
  assert(common>0&&mismatch===0);
  for(const c of report.clients){
    assert.equal(c.stats.current[1],c.requestedHero,'guest or host fixture not applied');
    assert(c.stats.n>0&&c.stats.pointers>0&&c.stats.moved>0);
    assert.equal(c.stats.hidden,0);
  }
  assert.deepEqual(report.errors,[]);
  report.success=true;
}catch(err){
  error(err);
  for(const [i,page] of pages.entries()){
    if(!page)continue;
    try{
      const state=await page.evaluate(()=>({seen:[...window.trial.seen].slice(-22),msg:window.trial.message,live:window.trial.entered,n:window.trial.frames.length,moved:window.trial.moved}));
      console.error(state);
      await page.screenshot({path:resolve(dir,'failure-'+i+'.png'),timeout:2500});
    }catch{}
  }
  throw err;
}finally{
  await save('report',report);
  await Promise.all(browsers.map(b=>b.close().catch(()=>{})));
  if(child.exitCode===null)child.kill();
}
