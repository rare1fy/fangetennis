// Live Edge, untouched match clocks and point scoring. Isolated progress needed to expose the arena.
const stopAt = process.argv[4] ? Date.parse(process.argv[4]) : Date.now() + 900000;
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const height=Number(process.argv[2]);
assert.ok([640,800].includes(height));
const series=process.argv[3]||'first';
assert.match(series,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night8/arena/'+series+'/'+height;
const edge=height===640?0:135;
const dy=(height-640)/2;
await mkdir(dir, { recursive: true });
const server = await createServer({
  cacheDir:dir+'/cache',logLevel:'error',server: { host: '127.0.0.1', port: 5685, strictPort: true, hmr: false, watch: null },
});
const trace=[], errors=[];
let browser, p, cdp, down = false, moves = 0;
const snap = async label => {
  const state = await p.evaluate(() => {
    const g = window.tennis;
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,activity:g.activity,arena:g.islands.arena,balls:g.islands.m1.balls,offers:g.islands.offers.used,perfect:g.stat?.perfect,coach:g.coachHint,combo:g.stat?.longest};
  });
  trace.push({time:new Date().toISOString(),label,moves,...state});
  console.log(label,state.mode,state.slot+1,state.score,state.arena.phase,state.arena.stage,'moves',moves);
  await p.screenshot({path:dir+'/'+label+'.png',scale:'css'});
  await writeFile(dir+'/touches.json',JSON.stringify({trace,errors},null,2));
  assert.equal(state.offers,0);
  return state;
};
const tap = async (x,y,ms=680) => {
  await p.touchscreen.tap(x*.4,y*.4+dy);
  await p.waitForTimeout(ms);
};
const dispatch = async (type,x,y) => {
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x*.4,y:y*.4+dy,id:1}]});
  down=type!=='touchEnd';
  if(type==='touchMove')moves++;
};
async function play(slot,label) {
  await p.waitForFunction(stage=>window.tennis.mode==='play'&&window.tennis.activity==='arena'&&window.tennis.islands.arena.stage===stage,slot,{timeout:5500});
  const before=moves;
  const deadline=Math.min(Date.now()+270000,stopAt);
  let previous='',last=[0,0],shot=false;
  for(;;) {
    const g=await p.evaluate(()=>{
      const g=window.tennis,b=g.ball;
      return {mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),score:g.score,
        chase:g.phase==='live'&&b.to===0&&!b.hidden&&!b.warn&&!b.split&&b.age>(g.islands.arena.stage===5?.425:.12),tx:b.forecast??b.tx,tz:Math.abs(b.tz)};
    });
    if(g.mode==='end')break;
    assert.equal(g.mode,'play');
    if(Date.now()>deadline)throw Error('Match timeout '+label);
    if(previous!==g.score.join('-')){
      previous=g.score.join('-');
      console.log('point',label,previous,'drag',moves-before);
    }
    if(g.phase==='point'||g.phase==='ready') {
      if(down)await dispatch('touchEnd');
      if(!shot&&g.phase==='point'){
        shot=true;
        await p.screenshot({path:dir+'/'+label+'-point.png',scale:'css'});
      }
      await p.waitForTimeout(48);
      continue;
    }
    if(!down){
      last=[0,0];
      await dispatch('touchStart',450,1240);
    }
    const dx=(g.chase?g.tx:0)-g.x,dz=(g.chase?g.tz:7.55)-g.z;
    const dist=Math.hypot(dx,dz);
    const gain=dist<.39?0:Math.min((slot===5?78:91)/dist,88);
    const axes=[Math.round(dx*gain),Math.round(dz*gain)];
    if(Math.hypot(axes[0]-last[0],axes[1]-last[1])>4){
      const [x,y]=g.joy??[450,1240];
      await dispatch('touchMove',x+axes[0],y+axes[1]);
      last=axes;
    }
    await p.waitForTimeout(slot===5?80:35);
  }
  if(down)await dispatch('touchEnd');
  assert.ok(moves>before);
  await p.waitForTimeout(1700);
  return snap(label+'-result');
}

try {
  await server.listen();
  browser=await chromium.launch({channel:'msedge',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  cdp=await p.context().newCDPSession(p);
  p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto(server.resolvedUrls.local[0]);

  await p.waitForFunction(()=>window.tennis?.mode==='home');
  await p.waitForTimeout(1450);
  await p.evaluate(()=>{
    const g=window.tennis;
    g.islands.cleared.fill(10,0,6);
    g.islands.m1.introSeen=true;
    g.selectHero(0);
    g.saveIsland();
  });
  await tap(636,1480+edge);
  await tap(380,1490+edge);
  await tap(791,74-edge);
  const footer=1480+edge*.83;
  await snap('entry');
  await tap(450,footer,220);
  for(let run=1;run<=3;run++){
    for(let i=0;i<6;i++){
      const label='round-'+run+'-bout-'+(i+1);
      const s=await play(i,label);
      assert.equal(s.hero,0);
      await tap(450,1486+edge*.72,710);
      const f=await snap(label+'-return');
      if(f.arena.phase==='pick'){
        await tap(380,[550,820,1100][(i+run)%3]);
        await tap(450,footer);
        await snap(label+'-ready');
        if(Date.now()+25000>stopAt)break;
        await tap(450,footer,190);
      }else break;
    }
    const a=await p.evaluate(()=>window.tennis.islands.arena);
    if(a.stage===5 || a.phase!=='loss'||run===3||Date.now()+360000>stopAt)break;
    await tap(189,footer);
    await tap(189,footer,210);
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
