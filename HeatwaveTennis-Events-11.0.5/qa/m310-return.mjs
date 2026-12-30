// Seed a 29-star gym with unclaimed rewards and a deferred chest, then use one finger.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const height=Number(process.argv[2]);
assert.ok([640,800].includes(height));
const series=process.argv[3]||'first';
assert.match(series,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night8/return/'+series+'/'+height;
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
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,activity:g.activity,cleared:g.islands.cleared[1],voyage:g.islands.voyage,
      stars:g.islands.m1.stars.slice(10,20),owned:g.gear.owned,rank:g.rank10(),
      award:g.islandAward?.items.length??0,boxes:g.islands.boxes.map(b=>[b.seq,b.items.length,Math.max(0,Math.round((b.readyAt-Date.now())/1000))]),
      deferred:g.islands.deferredGold,claimed:g.islands.m1.claimed[1],firstPick:g.islands.m1.firstPick[0],tickets:g.islands.m1.tickets,stickers:g.islands.m1.stickers,balls:g.islands.m1.balls,offers:g.islands.offers.used,chestSkipped:g.islandSkipDrop,
      trail:g.islands.m1.wear.trail,boat:g.islands.m1.wear.boat,skins:g.islands.m1.owned,zones:g.court?.successes, stamps:g.islands.m1.stamps, perfect:g.stat?.perfect,longest:g.stat?.longest,credits:g.tour.islandCredits};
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
  if(series.startsWith('trial')){
    // Reward UI fixture. A borrowed racket and a newly earned skin share a slot.
    await p.evaluate(()=>{
      const g=window.tennis, s=g.islands;
      s.cleared[0]=10;s.m1.introSeen=true;s.m1.firstPick[0]=true;s.m1.stars.fill(7,0,10);
      s.m1.stars[0]=3;s.offers.loan={id:87,left:3,hero:g.hero};
      g.saveIsland();g.beginActivity('island',0);
    });
    await p.waitForTimeout(920);
    await p.evaluate(()=>{
      const g=window.tennis;
      g.score=[1,2];g.stat.perfect=2;
      g.won(1);g.showResult(1);
    });
    await p.waitForTimeout(1880);
    await snap('loss');
    await tap(614,1498+edge*.76,1650);
    await snap('master');
    const before=await p.evaluate(()=>window.tennis.islands.offers.loan);
    assert.ok(before?.left);
    await tap(640,1491+edge*.77,1050);
    await snap('road');
    assert.equal(await p.evaluate(()=>window.tennis.islands.m1.wear.racket),'skin-0');
    assert.deepEqual(await p.evaluate(()=>window.tennis.islands.offers.loan),before);
  } else if(series.startsWith('sail')){
    // Only this branch is a seeded winning point to inspect all three reward controls.
    await p.evaluate(()=>{
      const g=window.tennis,s=g.islands,m=s.m1;
      s.cleared[0]=10;s.cleared[1]=9;
      m.introSeen=true;m.firstPick[0]=true;m.stars.fill(7,0,19);
      m.chestSeq=4;s.boxes=[1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+170000}));
      g.selectHero(1);g.saveIsland();
      g.beginActivity('island',19,false,true);
    });
    await p.waitForTimeout(950);
    await p.evaluate(()=>{
      const g=window.tennis;
      g.score=[g.target-1,0];g.stat.perfect=15;g.stat.longest=12;g.court.successes=7;
      g.won(0);g.showResult(0);
    });
    await p.waitForTimeout(2110);await snap('win');
    await tap(121,994+edge*.2,2120);await snap('boss');
    await tap(488,1495+edge*.77,1730);await snap('master');
    const action=series.split('-')[1];
    await tap({equip:659,keep:369,later:156}[action],1495+edge*.77,1520);
    const sal=await snap('sail');
    assert.equal(sal.boat,action==='equip'?'skin-4':undefined);
    assert.equal(sal.claimed,action==='later'?0:32);
    await tap(611,1495+edge*.77,1340);await snap('next');
  }else{
  await p.evaluate(()=>{
    const g=window.tennis,s=g.islands,m=s.m1;
    s.cleared[0]=s.cleared[1]=10;
    m.introSeen=true;m.firstPick[0]=true;m.stars.fill(7,0,20);m.stars[12]=3;
    s.deferredGold=2;m.chestSeq=4;
    s.boxes=[1,2,3,4].map(seq=>({seq,items:[0],readyAt:Date.now()+170000}));
    g.selectHero(3);g.saveIsland();
  });
  await p.waitForTimeout(750);
  const fresh=await snap('home');
  assert.equal(fresh.hero,3);assert.equal(fresh.boxes.length,4);
  await tap(813,688-edge*.52);await snap('album');
  if(series.startsWith('stamp')){
    await tap(450,1483+edge);
    await snap('stage');
    await tap(450,1480+edge);await snap('consent');
    await tap(610,1114);
    const result=await play(15,'stamp');
    assert.equal(result.stamps,4);
    assert.deepEqual(result.stars,fresh.stars);
    assert.equal(result.award,0);
    const equip=height===640||series==='stamp3';
    if(equip)await tap(121,994+edge*.2,1380);
    else await tap(630,1490+edge*.76,1320);
    await snap(equip?'appearance':'main');
    if(equip&&series!=='stamp1'){
      await tap(635,1487+edge*.77);await snap('wear');
      if (series==='stamp3') {
        await tap(635,1492+edge*.78,85);
        await tap(635,1492+edge*.78,525);
        const view=await snap('preview');
        assert.equal(view.hero,3);
        await tap(636,1492+edge*.78);
        const next=await snap('next');
        assert.equal(next.hero,1);
        assert.equal(next.mode,'home');
      }
    }
    await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');
    await p.waitForTimeout(2160);
    const restart=await snap('restart');
    assert.equal(restart.stamps,4);
    if(equip&&series!=='stamp1') assert.equal(restart.trail,'trail-tide');
    assert.equal(restart.deferred&2,2);
    assert.equal(restart.boxes.length,4);
    assert.deepEqual(restart.stars,fresh.stars);
  }else{
  await tap(732,226-edge);await tap(295,999+edge*.29);
  await snap('cup');
  await tap(628,1480+edge);await snap('prizes');
  if(series!=='before'){
    await tap(656,1470+edge);await snap('stage');
    await tap(452,1480+edge);await snap('consent');
    await tap(618,1112);
    const result=await play(12,'boost');
    assert.deepEqual(result.stars,Array(10).fill(7));
    await tap(630,1490+edge*.76,1800);await snap('remaining');
    if (series !== 'pass1') {
      await tap(610,1481+edge*.77);
      const granted=await snap('granted');
      assert.equal(granted.claimed,32);
      assert.equal(granted.boat,'skin-4');
      assert.equal(granted.skins.filter(id=>id==='skin-4').length,1);
      await tap(450,1480+edge,1100);await snap('dock');
    }
    await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');
    await p.waitForTimeout(2150);
    const restart=await snap('restart');
    assert.deepEqual(restart.stars,result.stars);
    assert.equal(restart.deferred&2,2);assert.equal(restart.boxes.length,4);
    assert.equal(restart.stickers.length,0);
    if(series!=='pass1'){
      assert.equal(restart.boat,'skin-4');assert.equal(restart.claimed,32);
    }
  }
  }
  }
  assert.deepEqual(errors,[]);

} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
