// Seed all earlier gyms, then drive one gym and the first daily with real joystick/tap events.
// Use a fourth argument of 3 for Ice or 4 for Wind. No score, RNG, clock or opponent overrides.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const height=Number(process.argv[2]);
assert.ok([640,800].includes(height));
const series=process.argv[3]||'first';
assert.match(series,/^[a-z0-9-]+$/);
const gym=Number(process.argv[4]||2);
assert.ok([2,3,4].includes(gym));
const end=10*gym, start=end-10, recruit=gym+1, mask=1<<(gym-1);
const hero=gym===2 ? (height===640?1:2) : gym===3 ? (height===640?3:0) : (height===640?4:2);
const dir='qa-output/m3/'+(gym===2?'night7/second/':gym===3?'night9/third/':'night11/fourth/')+series+'/'+height;
const edge=height===640?0:135;
const dy=(height-640)/2;
await mkdir(dir, { recursive: true });
const server = await createServer({
  cacheDir:dir+'/cache',logLevel:'error',server: { host: '127.0.0.1', port: 5650+height/160, strictPort: true, hmr: false, watch: null },
});
const trace=[], errors=[];
let browser, p, cdp, down = false, moves = 0;
const snap = async label => {
  const state = await p.evaluate(({gym,start,end}) => {
    const g = window.tennis;
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,activity:g.activity,cleared:g.islands.cleared[gym-1],voyage:g.islands.voyage,
      stars:g.islands.m1.stars.slice(start,end),boat:g.islands.m1.wear.boat,wear:g.islands.m1.wear,stamps:g.islands.m1.stamps,opportunities:g.court?.opportunities,successes:g.court?.successes,owned:g.gear.owned,rank:g.rank10(),
      award:g.islandAward?.items.length??0,boxes:g.islands.boxes.map(b=>[b.seq,b.items.length,Math.max(0,Math.round((b.readyAt-Date.now())/1000))]),
      deferred:g.islands.deferredGold,claimed:g.islands.m1.claimed[gym-1],firstPick:g.islands.m1.firstPick[0],tickets:g.islands.m1.tickets,stickers:g.islands.m1.stickers,balls:g.islands.m1.balls,offers:g.islands.offers.used,chestSkipped:g.islandSkipDrop,
      perfect:g.stat?.perfect,longest:g.stat?.longest,credits:g.tour.islandCredits};
  },{gym,start,end});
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
  let previous='',last=[0,0],shot=false,zoneShot=false;
  for(;;) {
    const g=await p.evaluate(()=>{
      const g=window.tennis,b=g.ball;
      return {mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),score:g.score,
        zone:g.court?.zone&&g.time>=g.court.zone.at?g.court.zone.kind:null,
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
    if((g.zone==='ice'||g.zone==='wind')&&!zoneShot){
      zoneShot=true;
      await p.screenshot({path:dir+'/'+label+'-'+g.zone+'.png',scale:'css'});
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
  await p.evaluate(({start,hero})=>{
    const g=window.tennis, a=g.islands;
    a.cleared.fill(10,0,start/10);a.m1.introSeen=true;a.m1.stars.fill(7,0,start);
    a.m1.firstPick[0]=true;
    a.m1.chestSeq=4;
    a.boxes=[1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+seq*30000}));
    g.selectHero(hero);
    if(start===20)g.claimPrize(1,30,undefined,true);
    if(start===30){
      const m=a.m1;
      m.stamps=15;
      m.owned.push('boat-tide','trail-tide');
      m.wear.boat='boat-tide';
      m.wear.trail='trail-tide';
    }
    g.saveIsland();
  },{start,hero});
  await p.waitForTimeout(750);
  const fresh=await snap('home');
  assert.equal(fresh.cleared,0);
  assert.equal(fresh.boxes.length,4);
  assert.equal(fresh.hero,hero);
  if(gym===3)assert.equal(fresh.boat,'skin-4');
  if(gym===4)assert.equal(fresh.boat,'boat-tide');
  await tap(630,1479+edge);await snap('map');
  await tap(630,1479+edge);await snap('stage');
  await tap(450,1480+edge);await snap('start');await tap(610,1114);
  for(let slot=start;slot<end;slot++){
    const label='lv'+(slot+1);
    let n=0, result;
    do{
      result=await play(slot,label+'-'+(++n));
      assert.ok(n<8);
      if(result.score[0]<result.score[1]){
        await tap(634,1490+edge*.76);
        await snap(label+'-retry-stage');
        await tap(450,1480+edge);await snap(label+'-retry');await tap(607,1114);
      }
    }while(result.score[0]<result.score[1]);
    assert.equal(result.cleared,slot-start+1);
    if(slot===end-1)await tap(121,994+edge*.2,1160);
    else {
      await tap(634,1490+edge*.76,980);
      const confirm=await snap(label+'-consent');
      assert.equal(confirm.mode,'home');assert.equal(confirm.boxes.length,4);
      await tap(606,1115);
    }
  }
  await p.waitForTimeout(970);
  const won=await snap('boss');
  assert.equal(won.deferred&mask,mask);assert.equal(won.hero,recruit);
  await tap(488,1495+edge*.77,1580);
  if(won.stars.every(x=>x===7)){
    await snap('master');await tap(599,1495+edge*.77,1680);
  }
  await snap('sail');await tap(611,1495+edge*.77,1340);await snap('next');
  await tap(804,86-edge);await snap('events');
  if(won.voyage.open)await tap(166,230-edge);
  const daily=await snap('daily');
  await tap(453,1480+edge*.82,780);
  let tried=0, reward;
  do{
    reward=await play(-1,'daily-'+(++tried));
    assert.ok(tried<6);
    if(reward.score[0]<reward.score[1])await tap(625,1490+edge*.72);
  }while(reward.score[0]<reward.score[1]);
  assert.equal(reward.balls-daily.balls,5);
  await tap(196,1490+edge*.72);await snap('sea');
  await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1500);
  const restart=await snap('restart');
  assert.equal(restart.hero,recruit);assert.equal(restart.cleared,10);
  assert.deepEqual(restart.boxes.map(b=>b[0]),[1,2,3,4]);
  assert.equal(restart.voyage.paid&1,1);assert.equal(restart.stickers.length,0);
  if(gym===3)assert.equal(restart.boat,'skin-4');
  if(gym===4){
    assert.equal(restart.boat,'boat-tide');assert.equal(restart.wear.trail,'trail-tide');
    assert.equal(restart.stamps,15);
  }
  assert.equal(restart.deferred&mask,mask);assert.deepEqual(restart.stars,won.stars);
  assert.deepEqual(errors,[]);
} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
