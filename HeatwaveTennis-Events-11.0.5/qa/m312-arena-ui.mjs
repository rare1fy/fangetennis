// Preset the third-island ceremony. Pass "live" to play the matches using one touch and real clocks.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const root = 'qa-output/m3/night10/arena/', tag = process.argv[2] || 'pass2';
const before = tag === 'before', live = tag.startsWith('live');
const stop = process.argv[3] ? Date.parse(process.argv[3]) : Date.now()+750000;
const heights = process.argv[4] ? [+process.argv[4]] : [640,800];
assert.match(tag,/^[a-z0-9-]+$/);
assert.ok(heights.every(h=>h===640||h===800) && stop>Date.now()+10000);
const dir = root+tag;
await mkdir(dir,{recursive:true});
const server = await createServer({
  plugins:[{
    name:'trial-entry',enforce:'pre',
    async load(id){
      if(before) for(const name of ['match.ts','m3Arena.ts'])
        if(id.endsWith('/src/ui/'+name)) return readFile(root+'pre/'+name,'utf8');
    },
    transform(source,id){
      if(id.endsWith('/src/ui/index.ts'))return source.replace(
        'const voyage = new Voyage(renderIslands);', '$& window.arenaQA={voyage,open};');
    },
  }],
  cacheDir:root+'cache',logLevel:'error',
  server:{host:'127.0.0.1',port:5687,strictPort:true,watch:null,hmr:false},
});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--use-angle=d3d11','--disable-background-timer-throttling']});
const errors=[],screens=[];
const deadline=setTimeout(()=>void browser.close(),stop-Date.now());
let screen;
try{
  for(const h of heights){
    const e=h===640?0:135,dy=(h-640)/2,footer=1480+e*.83,resultY=1486+e*.72;
    const p=screen=await browser.newPage({
      viewport:{width:360,height:h},deviceScaleFactor:1,isMobile:true,hasTouch:true,
    });
    const cdp=await p.context().newCDPSession(p);
    p.on('pageerror',err=>errors.push(err.message));
    let moves=0;
    const tap=async (x,y=footer,delay=570)=>{
      await p.touchscreen.tap(x*.4,y*.4+dy);
      await p.waitForTimeout(delay);
    };
    const snap=async key=>{
      const state=await p.evaluate(()=>{
        const g=window.tennis;
        return {mode:g.mode,phase:g.phase,score:g.score,hero:g.hero,arena:g.islands.arena,balls:g.islands.m1.balls,
          milestone:g.milestone,coach:g.coachHint,used:g.islands.offers.used,now:Date.now()};
      });
      await p.screenshot({path:dir+'/'+h+'-'+key+'.png',scale:'css'});
      screens.push({h,key,moves,wall:new Date().toISOString(),...state});
      console.log(h,key,state.mode,state.score,state.arena.phase,state.arena.stage,state.arena.wins,state.balls,moves);
      await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
      assert.equal(state.used,0);
      return state;
    };
    const play=async (key,stage)=>{
      assert.ok(await p.evaluate(i=>window.tennis.mode==='play'&&window.tennis.islands.arena.stage===i,stage));
      if(live) {
        let down=false,last=[0,0],first=false;
        const input=async (type,x,y)=>{
          await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x*.4,y:y*.4+dy,id:1}]});
          down=type!=='touchEnd';
          if(type==='touchMove')moves++;
        };
        const start=moves;
        for(;;){
          const g=await p.evaluate(()=>{
            const g=window.tennis,b=g.ball;
            return {mode:g.mode,phase:g.phase,x:g.x,z:g.z,joy:g.joy?.slice(0,2),
              chase:g.phase==='live'&&b.to===0&&!b.hidden&&!b.warn&&!b.split&&b.age>.12,
              tx:b.forecast??b.tx,tz:Math.abs(b.tz)};
          });
          if(g.mode==='end')break;
          assert.equal(g.mode,'play');
          if(g.phase==='point'||g.phase==='ready'){
            if(down)await input('touchEnd');
            if(!first&&g.phase==='point'){first=true;await snap(key+'-point');}
            await p.waitForTimeout(42);
            continue;
          }
          if(!down){last=[0,0];await input('touchStart',450,1240);}
          const dx=(g.chase?g.tx:0)-g.x,dz=(g.chase?g.tz:7.55)-g.z;
          const d=Math.hypot(dx,dz),gain=d<.39?0:Math.min(91/d,88);
          const a=[Math.round(dx*gain),Math.round(dz*gain)];
          if(Math.hypot(a[0]-last[0],a[1]-last[1])>4){
            const [x,y]=g.joy??[450,1240];
            await input('touchMove',x+a[0],y+a[1]);last=a;
          }
          await p.waitForTimeout(36);
        }
        if(down)await input('touchEnd');
        assert.ok(moves>start);
      }else{
        await p.evaluate(()=>{
          const g=window.tennis;
          g.score=[2,2];g.won(0);g.showResult(0);
        });
      }
      await p.waitForTimeout(1650);
      return snap(key);
    };
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.arenaQA);
    await p.waitForTimeout(1250);
    const end=await p.evaluate(async()=>{
      const {tourFrom}=await import('/src/core/islandTour.ts');
      const {arenaWeek,weekEnds}=await import('/src/core/m3Arena.ts');
      const g=window.tennis,q=window.arenaQA;
      g.islands=tourFrom({cleared:[10,10,10],m1:{stars:Array(30).fill(3),firstPick:[true]}});
      g.islands.m1.introSeen=true;g.saveIsland();
      q.open('base');q.open('islands');
      q.voyage.init(g,29);q.voyage.celebrate(2,false);
      return weekEnds(arenaWeek());
    });
    await p.waitForTimeout(1520);
    const initial=await snap('award');
    await tap(190,1490+e*.77);
    await snap('trial');
    await tap(450);
    await p.waitForFunction(()=>window.tennis.mode==='play'&&window.tennis.phase==='live',null,{timeout:18000});
    await tap(820,80-e);
    const dialog=await snap('quit');
    assert.equal(dialog.mode,'pause');
    await tap(600,978,900);
    const lost=await snap('loss');
    assert.equal(lost.arena.phase,'loss');
    if(!live)await p.clock.setFixedTime(end-67000);
    await tap(210);
    await snap('restart');
    await tap(210);
    const first=await play('first',0);
    assert.equal(first.arena.serial,2);
    await tap(450,resultY,760);
    const pick=await snap('pick');
    if(pick.arena.phase!=='pick')throw Error('First bout lost');
    await tap(450,822);await tap(450);
    await snap('ready');
    if(!live){
      await tap(780,81-e);await snap('retire');
      await tap(215,footer,110);await tap(215,footer,540);
      const out=await snap('retire-double');
      assert.equal(out.mode,before?'play':'home');
      if(!before)await tap(620);
      await play('replay',0);
      await tap(450,resultY,720);await tap(450,822);await tap(450);
      await snap('again');
    }
    await tap(450);
    const second=await play('second',1);
    if(live){
      await tap(450,resultY,720);
      await snap('next');
      if(second.arena.phase==='pick'){
        await tap(450,822);await tap(450);
        await snap('final');
        await tap(450);
        const last=await play('third',2);
        await tap(450,resultY,720);
        await snap('finished');
        if(last.arena.phase==='won')assert.equal(last.balls,initial.balls+12);
      }
    }else{
      assert.equal(second.balls,initial.balls+12);
      await p.clock.setFixedTime(end);
      await p.waitForTimeout(990);
      await snap('result-monday');
      await tap(450,resultY,830);
    }
    if(live){await p.clock.setFixedTime(end);await p.waitForTimeout(980);}
    const newWeek=await snap('monday');
    assert.equal(newWeek.arena.phase,'expired');
    assert.equal(newWeek.arena.best,Math.max(...screens.filter(s=>s.h===h).map(s=>s.arena.stage)));
    assert.equal(newWeek.arena.wins,0);
    assert.equal(newWeek.arena.skills.length,0);
    await p.reload();
    await p.waitForFunction(()=>window.tennis?.mode==='home');
    await p.waitForTimeout(1450);
    await tap(636,1480+e);await tap(380,1490+e);await tap(791,74-e);
    const reload=await snap('reload');
    assert.deepEqual(reload.arena,newWeek.arena);
    assert.equal(reload.balls,newWeek.balls);
    await tap(450);
    const start=await snap('new-run');
    assert.equal(start.mode,'play');
    assert.equal(start.arena.serial,newWeek.arena.serial+1);
    assert.equal(start.arena.stage,0);
    await p.close();
  }
  assert.deepEqual(errors,[]);
}catch(err){
  if(screen&&!screen.isClosed())await screen.screenshot({path:dir+'/unexpected.png'}).catch(()=>{});
  throw err;
}finally{
  clearTimeout(deadline);
  await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
  await browser.close();await server.close();
}
