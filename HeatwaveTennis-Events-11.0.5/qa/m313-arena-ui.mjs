// Preset the Star island ceremony. Pass "live" to play the matches using one touch and real clocks.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const root = 'qa-output/m3/night11/arena/', tag = process.argv[2] || 'pass2';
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
      if(before) for(const name of ['m3Arena.ts'])
        if(id.endsWith('/src/ui/'+name)) return readFile(root+'pre/'+name,'utf8');
    },
    transform(source,id){
      if(id.endsWith('/src/platform/rewarded.ts')){
        const mark=source.replace("async run(which:Offer,apply:()=>boolean,unified=false){","$& window.arenaOffers=(window.arenaOffers||0)+1;");
        assert.notEqual(source,mark);
        return mark;
      }
      if(id.endsWith('/src/ui/index.ts'))return source.replace(
        'const voyage = new Voyage(renderIslands);', '$& window.arenaQA={voyage,open,ready:()=>!!screen};');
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
          milestone:g.milestone,coach:g.coachHint,used:g.islands.offers.used,now:Date.now(),gear:g.gear.slots,ads:window.arenaOffers||0};
      });
      await p.screenshot({path:dir+'/'+h+'-'+key+'.png',scale:'css'});
      screens.push({h,key,moves,wall:new Date().toISOString(),...state});
      console.log(h,key,state.mode,state.score,state.arena.phase,state.arena.stage,state.arena.wins,state.balls,moves);
      await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
      assert.equal(state.used,0);assert.equal(state.ads,0);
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
    const trial=async (height,key)=>{
      const d=JSON.parse(await readFile('qa-output/m3/night10/arena/live'+height+'/results.json','utf8'));
      const item=d.screens.find(s=>s.key===key);
      assert.equal(item.hero,0);
      return item;
    };
    const enter=async()=>{
      await tap(636,1480+e);await tap(380,1490+e);await tap(791,74-e);
    };
    const reload=async(hero=-1)=>{
      if(hero>=0)await p.evaluate(id=>window.tennis.selectHero(id),hero);
      await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');
      await p.waitForTimeout(1475);
      await enter();
    };
    const src=await trial(h,'finished');
    // Reuse the old local week without changing match time, RNG or scoring.
    await p.clock.setFixedTime(src.now);
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.arenaQA?.ready());
    await p.waitForTimeout(1440);
    const present=async (source,key)=>{
      await p.evaluate(item=>{
        const g=window.tennis;
        if(g.mode!=='home')g.home();
        const q=window.arenaQA;
        q.voyage.sea.close();q.open('base');
      },source);
      await p.waitForTimeout(370);
      await p.evaluate(async item=>{
        const {tourFrom}=await import('/src/core/islandTour.ts');
        const g=window.tennis,q=window.arenaQA;
        g.islands=tourFrom({cleared:Array(6).fill(10),arena:item.arena,m1:{stars:Array(60).fill(3),firstPick:[true]}});
        g.islands.m1.balls=item.balls;
        g.islands.m1.introSeen=true;
        g.selectHero(5);g.saveIsland();
        q.open('islands');q.voyage.init(g,59);q.voyage.celebrate(5,false);
      },source);
      await p.waitForTimeout(1500);
      const prev=await snap(key+'-award');
      assert.equal(prev.hero,5);assert.deepEqual(prev.arena,source.arena);
      await tap(190,1490+e*.77);
      const now=await snap(key+'-entry');
      assert.deepEqual(now.arena,source.arena);
      return now;
    };
    if(!live){
      const saved=await present(await trial(h,'next'),'trial');
      await tap(420,820);await tap(460);
      const chosen=await snap('trial-confirm');
      assert.equal(chosen.arena.length,3);
      assert.equal(chosen.arena.hero,0);
      assert.equal(chosen.hero,5);
      assert.deepEqual(chosen.arena.skills,[7,9]);
      await reload();
      const loaded=await snap('trial-reload');
      assert.equal(loaded.hero,5);
      assert.deepEqual(loaded.arena,chosen.arena);
      await tap(450,footer,100);await tap(450);
      const restore=await snap('trial-restore');
      assert.equal(restore.hero,0);
      assert.deepEqual(restore.arena,chosen.arena);
      assert.deepEqual(restore.gear,saved.gear);
      await tap(775,80-e);await snap('trial-retire');
      await p.keyboard.press('Escape');await p.waitForTimeout(480);
      assert.deepEqual((await snap('trial-stay')).arena,chosen.arena);
    }
    for(const old of live?[h]:[640,800]){
      const source=await trial(old,'finished'),won=old===640,k=won?'won':'loss';
      const state=await present(source,k);
      if(!won){
        await tap(205);await snap('loss-confirm');
        await tap(655,footer,110);await tap(655);
        const cancel=await snap('loss-cancel');
        assert.equal(cancel.hero,5);assert.deepEqual(cancel.arena,state.arena);
        await reload();
        const back=await snap('loss-reload');
        assert.equal(back.hero,5);assert.deepEqual(back.arena,state.arena);
        await tap(210);await snap('loss-restart');
        await tap(210);
      }else await tap(450);
      const start=await snap(k+'-six');
      assert.equal(start.hero,5);assert.equal(start.mode,'play');
      assert.equal(start.arena.length,6);
      assert.equal(start.arena.serial,source.arena.serial+1);
      assert.equal(start.arena.stage,0);assert.equal(start.arena.wins,source.arena.wins);
      assert.deepEqual(start.arena.skills,[]);
      const result=await play(k+'-result',0);
      assert.equal(result.balls,source.balls+(result.arena.phase==='pick'&&!won?12:0));
      await tap(450,resultY,700);
      const next=await snap(k+'-next');
      if(next.arena.phase==='pick'){
        await tap(435,821);await tap(460);
        const ready=await snap(k+'-ready');
        assert.equal(ready.arena.hero,5);assert.equal(ready.arena.length,6);
        assert.equal(ready.arena.stage,1);
        await reload(4);
        const mismatch=await snap(k+'-away');
        assert.equal(mismatch.hero,4);
        assert.deepEqual(mismatch.arena,ready.arena);
        await tap(450,footer,100);await tap(450);
        const restored=await snap(k+'-restore');
        assert.equal(restored.hero,5);assert.deepEqual(restored.arena,ready.arena);
        assert.deepEqual(restored.gear,state.gear);
        assert.equal(restored.balls,result.balls);
      }else throw Error('first six-match bout was lost');
    }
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
