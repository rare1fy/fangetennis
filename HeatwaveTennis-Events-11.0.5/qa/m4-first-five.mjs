// Real-time fresh profile. Playwright only reads match telemetry and drives
// native browser touch events. No fixtures, internal actions, timer changes,
// synthesized scores, replayed saves, seeded RNG or input shortcuts.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const dir = 'qa-output/m3/offers/first-five-' + (process.argv[2] || 'run');
const repeatOnly = process.argv.includes('--replay');
await mkdir(dir, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5541, strictPort: true, hmr: false, watch: null },
});
const trace=[], errors=[];
let browser, p, cdp, down = false, moves = 0;
const snap = async label => {
  const state = await p.evaluate(() => {
    const g = window.tennis;
    return {mode:g.mode,slot:g.activitySlot,score:g.score,hero:g.hero,cleared:g.islands.cleared[0],
      stars:g.islands.m1.stars.slice(0,5),owned:g.gear.owned,rank:g.rank10(),
      award:g.islandAward?.items.length??0,boxes:g.islands.boxes.map(b=>[b.seq,b.items.length,Math.max(0,Math.round((b.readyAt-Date.now())/1000))]),
      balls:g.islands.m1.balls,offers:g.islands.offers.used,chestSkipped:g.islandSkipDrop,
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
  await p.touchscreen.tap(x*.4,y*.4);
  await p.waitForTimeout(ms);
};
const dispatch = async (type,x,y) => {
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x*.4,y:y*.4,id:1}]});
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
      return {prompt:performance.now()-window.storyPoint?.t<220?window.storyPoint:null,mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),score:g.score,
        chase:g.phase==='live'&&b.to===0&&!b.hidden&&b.age>.10,tx:b.forecast??b.tx,tz:Math.abs(b.tz)};
    });
    if(g.mode==='end')break;
    if(g.prompt){
      if(down)await dispatch('touchEnd');
      await tap(g.prompt.x,g.prompt.y,670);
      continue;
    }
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
  browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  p=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  cdp=await p.context().newCDPSession(p);
  p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  // Follow the visible story prompt instead of assuming play has already resumed.
  await p.addInitScript(()=>{
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...args){
      if(text==='知道了'||text==='继续比赛'){
        const pt=this.getTransform().transformPoint({x,y});
        window.storyPoint={x:pt.x/this.canvas.width*900,y:pt.y/this.canvas.height*1600,t:performance.now()};
      }
      return fill.call(this,text,x,y,...args);
    };
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(()=>window.tennis?.mode==='home');
  await p.waitForTimeout(2200);
  const fresh=await snap('00-home');
  assert.equal(fresh.cleared,0);
  assert.equal(fresh.boxes.length,0);
  await tap(634,1475);
  for(let i=1;i<=4;i++){
    await snap('01-intro-'+i);
    await tap(450,1480);
  }
  await snap('02-stage1');
  await tap(450,1480);
  for(let slot=0;slot<5;slot++){
    let n=0, result;
    do {
      const name='03-level'+(slot+1)+'-try'+(++n);
      assert.ok(n<10);
      result=await play(slot,name);
      if(result.score[0]<result.score[1]){
        await tap(634,1490);
        if(result.boxes.length===4){
          await tap(450,1480);await snap(name+'-retry');await tap(607,1114);
        }
      }
    }while(result.score[0]<result.score[1]);
    assert.equal(result.cleared,slot+1);
    if(slot===0){
      await tap(197,1490);
      await snap('04-stage2');
      await tap(320,838);
      await snap('05-replay-preview');
      if (repeatOnly) {
        let replay,tries=0;
        do {
          assert.ok(tries<6);
          await tap(tries?634:450,1480);
          replay=await play(0,'05-replay-try'+(++tries));
        } while(replay.score[0]<replay.score[1]);
        assert.equal(replay.award,1);
        assert.equal(replay.boxes.length,2);
        assert.equal(replay.rank,result.rank);
        assert.equal(replay.cleared,1);
        assert.deepEqual(replay.credits,result.credits);
        await tap(197,1490);
        await tap(320,838);
        await snap('05-replay-after');
        break;
      }
      await tap(630,400);
      await tap(450,1480);
    }else if(slot===3){
      await tap(634,1490);
      const prompt=await snap('08-no-drop');
      assert.equal(prompt.mode,'home');
      assert.equal(prompt.boxes.length,4);
      assert.equal(prompt.cleared,4);
      await tap(609,1114);
    }else if(slot<4)await tap(634,1490);
  }
  if (!repeatOnly) {
    await tap(197,1490);
    await snap('09-stage6');
    for (const x of [416,244,555,630,320]) await tap(x,837);
    await snap('10-replay');
    await tap(450,1480);
    await snap('11-replay-full');
    await tap(605,1114);
    const last=await play(0,'12-replay');
    assert.equal(last.cleared,5);
    assert.equal(last.credits.length,5);
    assert.equal(last.boxes.length,4);
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  if(p)await snap('unexpected').catch(()=>{});
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
