// Real-time fresh profile. Playwright only reads match telemetry and drives
// native browser touch events. No fixtures, internal actions, timer changes,
// synthesized scores, replayed saves, seeded RNG or input shortcuts.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const height=Number(process.argv[2]);
assert.ok([640,800].includes(height));
const series=process.argv[3]||'first';
assert.match(series,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night5/debut/'+series+'/'+height;
const edge=height===640?0:135;
const dy=(height-640)/2;
await mkdir(dir, { recursive: true });
const server = await createServer({
  cacheDir:dir+'/cache',logLevel:'error',server: { host: '127.0.0.1', port: 5550+height/160, strictPort: true, hmr: false, watch: null },
});
const trace=[], errors=[];
let browser, p, cdp, down = false, moves = 0;
const snap = async label => {
  const state = await p.evaluate(() => {
    const g = window.tennis;
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,cleared:g.islands.cleared[0],
      stars:g.islands.m1.stars.slice(0,10),owned:g.gear.owned,rank:g.rank10(),
      award:g.islandAward?.items.length??0,boxes:g.islands.boxes.map(b=>[b.seq,b.items.length,Math.max(0,Math.round((b.readyAt-Date.now())/1000))]),
      deferred:g.islands.deferredGold,claimed:g.islands.m1.claimed[0],firstPick:g.islands.m1.firstPick[0],tickets:g.islands.m1.tickets,stickers:g.islands.m1.stickers,balls:g.islands.m1.balls,offers:g.islands.offers.used,chestSkipped:g.islandSkipDrop,
      perfect:g.stat?.perfect,longest:g.stat?.longest,credits:g.tour.islandCredits};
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
  await p.waitForFunction(slot=>window.tennis.mode==='play'&&window.tennis.activitySlot===slot,slot,{timeout:5500});
  const before=moves;
  const deadline=Date.now()+210000;
  let previous='',last=[0,0],shot=false;
  for(;;) {
    const g=await p.evaluate(()=>{
      const g=window.tennis,b=g.ball;
      return {mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),score:g.score,
        chase:g.phase==='live'&&b.to===0&&!b.hidden&&b.age>.10,tx:b.forecast??b.tx,tz:Math.abs(b.tz)};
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
  const fresh=await snap('00-home');
  assert.equal(fresh.cleared,0);
  assert.equal(fresh.boxes.length,0);
  await tap(634,1475+edge);
  for(let i=1;i<=4;i++){
    await snap('intro-'+i);await tap(450,1480+edge*.78);
  }
  await snap('stage1');
  await tap(450,1480+edge);
  for(let slot=0;slot<10;slot++){
    const label='lv'+(slot+1);
    let n=0, result;
    do{
      result=await play(slot,label+'-'+(++n));
      assert.ok(n<8);
      if(result.score[0]<result.score[1]){
        await tap(634,1490+edge*.76);
        if(result.boxes.length===4){
          await tap(450,1480+edge);await snap(label+'-retry');await tap(607,1114);
        }
      }
    }while(result.score[0]<result.score[1]);
    assert.equal(result.cleared,slot+1);
    const swap=slot===2&&height===640||slot===9&&height===800;
    if(swap)await tap(121,994+edge*.2,1160);
    else await tap(634,1490+edge*.76,1040);
    if(slot>=3&&slot<9){
      const confirm=await snap(label+'-consent');
      assert.equal(confirm.mode,'home');assert.equal(confirm.boxes.length,4);
      await tap(606,1115);
    }
    if(swap)assert.equal(await p.evaluate(()=>window.tennis.hero),slot===2?1:2);
  }
  await p.waitForTimeout(800);
  const won=await snap('boss');assert.equal(won.deferred&1,1);
  await tap(602,1495+edge*.77,1160);await snap('choice');
  await tap(456,1167+edge*.61);await tap(635,1468+edge*.77,1260);
  const gift=await snap('gift');assert.ok(gift.firstPick);
  await tap(440,1467+edge*.77,1310);await snap('boss-again');
  await tap(561,1495+edge*.77,1680);
  if(won.stars.every(x=>x===7)){
    await snap('master');await tap(599,1495+edge*.77,1680);
  }
  await snap('sail');
  await tap(611,1495+edge*.77,1340);await snap('next');
  await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1600);
  const restart=await snap('restart');
  if(series!=='first')assert.equal(restart.hero,won.hero);
  assert.equal(restart.cleared,10);assert.deepEqual(restart.boxes.map(b=>b[0]),won.boxes.map(b=>b[0]));
  assert.ok(restart.firstPick);assert.equal(restart.deferred&1,1);assert.deepEqual(restart.stars,won.stars);
  await tap(632,1475+edge,1400);await snap('resume');
  await tap(647,1487+edge,970);await snap('stage11');
  assert.deepEqual(errors,[]);
} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
