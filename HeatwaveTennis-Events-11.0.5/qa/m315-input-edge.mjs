import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createServer as createHttp } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir,writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';

const root='qa-output/m3/online-final/input';
const run=process.argv[2]||'touch';
assert.match(run,/^[a-z0-9-]+$/);
const dir=root+'/'+run;
await mkdir(dir,{recursive:true});
delete process.env.STATE_DIRECTORY;
const {attachRooms}=createRequire(import.meta.url)(resolve(root,'after/room.cjs'));
const http=createHttp(),stop=attachRooms(http,'');
http.listen(0,'127.0.0.1');await once(http,'listening');
const room='ws://127.0.0.1:'+http.address().port+'/room';
process.env.TENNIS_ROOM_URL=room;
const dev=await createServer({
  server:{port:5697,host:'127.0.0.1',watch:null},cacheDir:dir+'/cache',
  define:{__ROOM_URL__:JSON.stringify(room)},logLevel:'error',
});
await dev.listen();
const browser=await chromium.launch({channel:'msedge',headless:true,args:[
  '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'
]});
const pages=[],errors=[],result={started:new Date().toISOString(),errors,clients:[]};
const pct=(values,p)=>Math.round(values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]*100)/100;
const stats=values=>({n:values.length,p50:pct(values,.5),p95:pct(values,.95),max:pct(values,1)});
try{
  for(const height of [640,800]){
    const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height},deviceScaleFactor:1});
    p.setDefaultTimeout(13000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const edge=height===640?0:135;
    const xy=(x,y)=>[x*.4,height/2+(y-800)*.4];
    const tap=async(x,y,delay=560)=>{await p.touchscreen.tap(...xy(x,y));await wait(delay)};
    const shot=async key=>p.screenshot({path:dir+'/'+height+'-'+key+'.png',scale:'css'});
    const session=await p.context().newCDPSession(p);
    const send=async(type,x=0,y=0)=>{
      const [cx,cy]=xy(450+x,1190+y);
      const points=type==='touchEnd'||type==='touchCancel'?[]:[{x:cx,y:cy,id:7,radiusX:3,radiusY:3}];
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    };
    pages.push({p,height,edge,tap,send,shot});
    await p.addInitScript(allowed=>{
      const log=window.traceTouch={capture:false,pointers:[],packets:[],frames:[]};
      for(const type of ['pointerdown','pointermove','pointerup','pointercancel']){
        addEventListener(type,e=>{
          if(log.capture)log.pointers.push({type,id:e.pointerId,x:e.clientX,y:e.clientY,
            event:e.timeStamp,at:performance.now(),input:e.pointerType,actual:e.isTrusted});
        },true);
      }
      const Socket=window.WebSocket;
      window.WebSocket=class extends Socket {
        constructor(url,...rest){
          // Permit only this process's private dev socket and the loopback match.
          if(new URL(url).host===location.host)return new Socket(url,...rest);
          if(String(url)!==allowed)throw Error('isolated room expected');
          super(url,...rest);
          this.addEventListener('message',e=>{
            const q=JSON.parse(e.data);
            if(q.frame!=null)log.frames.push({f:q.frame,score:q.score,x:q.x,ai:q.ai,phase:q.phase,t:performance.now()});
          });
        }
        send(raw){
          const q=JSON.parse(raw);
          if(log.capture&&q.op==='input')log.packets.push({seq:q.seq,x:q.move[0],z:q.move[1],at:performance.now()});
          return super.send(raw);
        }
      }
    },room);
    await p.goto(dev.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home');
    await wait(1520);
    await tap(176,1471+edge,830);
    await p.waitForFunction(()=>window.tennis?.lan?.status==='menu');
    console.log(height,'menu');
  }
  const [host,guest]=pages;
  await host.tap(229,1471+host.edge,520);
  await host.p.waitForFunction(()=>window.tennis?.lan?.code?.length===6);
  const code=await host.p.evaluate(()=>window.tennis.lan.code);
  const extra=guest.edge*.19;
  for(const digit of code){
    const j=Number(digit)===0?10:Number(digit)-1;
    await guest.tap(194+255*(j%3),927+extra/2+(119+extra)*Math.floor(j/3),130);
  }
  await guest.tap(665,1471+guest.edge,280);
  await Promise.all(pages.map(async({p})=>{
    await p.waitForFunction(()=>window.tennis?.mode==='play'&&window.tennis.net);
    await p.evaluate(()=>window.traceTouch.capture=true);
  }));
  await wait(450);
  console.log('joined');
  await Promise.all(pages.map(({p})=>p.waitForFunction(()=>window.tennis.phase==='live')));
  for(let trial=0;trial<10;trial++){
    await Promise.all(pages.map(async({send,shot},side)=>{
      const sign=(trial+side)%2?1:-1;
      await send('touchStart');
      await send('touchMove',74*sign);
      await send('touchMove',45*sign,60);
      await wait(67);
      await send('touchMove',-75*sign);
      if(trial===5)await shot('turn');
      await send('touchMove',0,0);
      await wait(37);
      await send('touchMove',73*sign);
      if(trial===7)await shot('drag');
      await send(trial%3===2?'touchCancel':'touchEnd');
      await wait(92);
    }));
  }
  await wait(360);
  await Promise.all(pages.map(async({shot})=>shot('released')));
  const traces=await Promise.all(pages.map(({p})=>p.evaluate(()=>({
    ...window.traceTouch,joy:window.tennis.joy,mode:window.tennis.mode,active:document.visibilityState,
  }))));
  for(const [side,trace] of traces.entries()){
    const {height}=pages[side];
    await writeFile(dir+'/'+height+'-trace.json',JSON.stringify(trace,null,2));
    const {pointers,packets,frames,joy,mode,active}=trace;
    const releases=pointers.filter(e=>['pointerup','pointercancel'].includes(e.type));
    const delays=[],late=[];
    for(const event of releases){
      const next=pointers.find(e=>e.at>event.at&&e.type==='pointerdown');
      const range=packets.filter(q=>q.at>=event.at&&(!next||q.at<next.at));
      if(range.length)delays.push(range[0].at-event.at);
      for(const q of range)if(q.x||q.z)late.push(q);
    }
    const a={height,active,mode,joy,pointerCount:pointers.length,frames:frames.length,
      touchOnly:pointers.every(e=>e.input==='touch'&&e.actual),packets:packets.length,
      nonzero:packets.filter(q=>q.x||q.z).length,up:releases.filter(e=>e.type==='pointerup').length,
      cancel:releases.filter(e=>e.type==='pointercancel').length,late:late.length,
      releaseDispatch:stats(delays),eventQueue:stats(releases.map(e=>e.at-e.event)),
      peak:Math.max(...packets.map(m=>packets.filter(q=>q.at>=m.at&&q.at<m.at+1000).length))};
    result.clients.push(a);
    console.log(JSON.stringify(a));
  }
  const other=new Map(traces[1].frames.map(f=>[f.f,f]));
  const both=traces[0].frames.filter(f=>other.has(f.f));
  result.mirrored=both.length;result.live=both.filter(f=>f.phase==='live').length;
  assert.ok(result.live>10);
  assert.ok(both.length>36);
  for(const f of both){
    const b=other.get(f.f);
    assert.ok(f.x===-b.ai&&f.ai===-b.x);assert.deepEqual(f.score,b.score.slice().reverse())
  }
  for(const c of result.clients){
    assert.equal(c.mode,'play');assert.equal(c.active,'visible');assert.equal(c.joy,null);
    assert.equal(c.touchOnly,true);assert.equal(c.up,7);assert.equal(c.cancel,3);
    assert.equal(c.late,0);assert.equal(c.releaseDispatch.n,10);assert.ok(c.nonzero>10);
    assert.ok(c.peak<=100);
  }
  assert.deepEqual(errors,[]);
}catch(e){
  result.failure=String(e);
  for(const {shot} of pages)await shot('failure').catch(()=>{});
  throw e;
}finally{
  result.finished=new Date().toISOString();
  await writeFile(dir+'/summary.json',JSON.stringify(result,null,2));
  await browser.close();await dev.close();stop();http.close();
}
