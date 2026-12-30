// Seed only the previous gyms, four cooling boxes and already earned reunion stamps.
// Point by point, use the game's joystick via single touch. No forced result or time changes.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const height=Number(process.argv[2]);
assert.ok([640,800].includes(height));
const series=process.argv[3]||'first';
assert.match(series,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night10/stamps/'+series+'/'+height;
const edge=height===640?0:135;
const dy=(height-640)/2;
await mkdir(dir, { recursive: true });
const server = await createServer({
  cacheDir:dir+'/cache',logLevel:'error',server: { host: '127.0.0.1', port: 5750+height/160, strictPort: false, hmr: false, watch: null },
});
const trace=[], errors=[];
let browser, p, cdp, down = false, moves = 0;
const snap = async label => {
  const state = await p.evaluate(() => {
    const g = window.tennis;
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,activity:g.activity,cleared:g.islands.cleared,voyage:g.islands.voyage,
      stars:g.islands.m1.stars.slice(20,40),owned:g.gear.owned,rank:g.rank10(),
      award:g.islandAward?.items.length??0,boxes:g.islands.boxes.map(b=>[b.seq,b.items.length,Math.max(0,Math.round((b.readyAt-Date.now())/1000))]),
      deferred:g.islands.deferredGold,claimed:g.islands.m1.claimed[1],firstPick:g.islands.m1.firstPick[0],tickets:g.islands.m1.tickets,stickers:g.islands.m1.stickers,balls:g.islands.m1.balls,offers:g.islands.offers.used,chestSkipped:g.islandSkipDrop,
      racket:g.islands.m1.wear.racket,trail:g.islands.m1.wear.trail,boat:g.islands.m1.wear.boat,skins:g.islands.m1.owned,zones:g.court?.successes, stamps:g.islands.m1.stamps, perfect:g.stat?.perfect,longest:g.stat?.longest,credits:g.tour.islandCredits};
  });
  trace.push({time:new Date().toISOString(),label,moves,...state});
  console.log(label,state.mode,state.slot+1,state.score,state.cleared,state.stars,'boxes',state.boxes.length,'moves',moves);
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
  await p.waitForFunction(slot=>window.tennis.mode==='play'&&(slot===-1 ? window.tennis.activity==='special' : window.tennis.activitySlot===slot),slot,{timeout:5500});
  const before=moves;
  const deadline=Date.now()+275000;
  let previous='',last=[0,0],shot=false;
  for(;;) {
    const g=await p.evaluate(()=>{
      const g=window.tennis,b=g.ball,z=g.court?.zone;
      const pick=z?.kind==='boost'&&b.to===1&&g.time>=z.at&&!g.court.successes;
      return {mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),score:g.score,
        chase:pick||g.phase==='live'&&b.to===0&&!b.hidden&&b.age>.10,tx:pick?z.x:b.forecast??b.tx,tz:pick?z.z:Math.abs(b.tz)};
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
    const gain=dist<.39?0:Math.min(91/dist,88);
    const axes=[Math.round(dx*gain),Math.round(dz*gain)];
    if(Math.hypot(axes[0]-last[0],axes[1]-last[1])>4){
      const [x,y]=g.joy??[450,1240];
      await dispatch('touchMove',x+axes[0],y+axes[1]);
      last=axes;
    }
    await p.waitForTimeout(21);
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
  await p.waitForTimeout(2200);
  const last=series.startsWith('final'), hero=last?5:4, slot=last?38:27;
  const bottom=1493+edge*.78;
  await p.evaluate(last=>{
    const g=window.tennis,s=g.islands,m=s.m1;
    const gyms=last?4:3;
    s.cleared.fill(10,0,gyms);
    m.introSeen=true;m.firstPick[0]=true;m.stars.fill(7,0,gyms*10);m.stamps=last?15:7;
    m.owned.push('trail-tide','boat-tide');m.wear.boat='boat-tide';
    m.chestSeq=4;
    s.boxes=[1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+290000}));
    g.selectHero(last?5:4);g.saveIsland();
  },last);
  await p.waitForTimeout(730);
  const home=await snap('home');
  assert.equal(home.hero,hero);
  await tap(813,688-edge*.52);await snap('album');
  await tap(450,bottom);await snap('stage');
  await tap(450,1480+edge);await snap('consent');
  await tap(610,1114);
  const result=await play(slot,'stamp');
  assert.equal(result.stamps,last?31:15);
  assert.deepEqual(result.stars,home.stars);
  assert.equal(result.award,0);
  await tap(121,994+edge*.2,1460);await snap(last?'preview':'fourth');
  if(last){
    await tap(635,bottom,95);await tap(635,bottom);await snap('worn');
    await tap(635,bottom);await snap('map');
  }else{
    await tap(635,bottom,95);await tap(635,bottom);await snap('locked');
    await tap(635,bottom);await snap('map');
  }
  await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');
  await p.waitForTimeout(2150);
  const restart=await snap('restart');
  assert.equal(restart.stamps,last?31:15);
  assert.equal(restart.boxes.length,4);
  assert.deepEqual(restart.stars,home.stars);
  assert.equal(restart.stickers.length,0);
  if(last)assert.equal(restart.racket,'racket-tide');
  assert.deepEqual(errors,[]);
} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
