// Exercise the unchanged preview through one touch, including the long second press.
// Never attach to the owner's browser or write to the source save. Each case gets a disposable profile.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const host='http://127.0.0.1:8787';
const root='qa-output/m3/night12/arena/';
const tag=process.argv[2]||'release';
const deadline=process.argv[3]?Date.parse(process.argv[3]):Date.now()+200000;
const heights=process.argv[4]?[+process.argv[4]]:[640,800];
assert.match(tag,/^[a-z0-9-]+$/);
assert.ok(heights.every(h=>[640,800].includes(h)) && deadline>Date.now()+30000);
const dir=root+tag;
await mkdir(dir,{recursive:true});
const prior=JSON.parse(await readFile('qa-output/m3/night11/arena/live/results.json','utf8'));
const key='tennis.island-tour.1',pref='tennis.selectedHero.v1';
const log={start:new Date().toISOString(),host,tag,heights,errors:[],cases:[]};
const save=()=>writeFile(dir+'/results.json',JSON.stringify(log,null,2));
const browser=await chromium.launch({channel:'msedge',args:['--use-angle=d3d11']});
const timeout=setTimeout(()=>void browser.close(),deadline-Date.now());
let current;
try{
  for(const h of heights){
    const src=prior.screens.find(t=>t.h===h&&t.key.endsWith('-restore'));
    assert.equal(src.arena.phase,'ready');
    assert.equal(src.arena.stage,1);
    assert.equal(src.hero,5);
    assert.equal(src.balls,12);
    assert.equal(src.used,0);
    assert.deepEqual(src.arena.skills,[4]);
    const initial={cleared:Array(6).fill(10),arena:src.arena,
      m1:{introSeen:true,stars:Array(60).fill(3),firstPick:[true],balls:src.balls}};
    const context=await browser.newContext({
      viewport:{width:360,height:h},deviceScaleFactor:1,hasTouch:true,isMobile:true,
      storageState:{cookies:[],origins:[{origin:host,localStorage:[
        {name:key,value:JSON.stringify(initial)},{name:pref,value:String(src.hero)},
      ]}]},
    });
    // Observe UI labels and event times. No edits to application functions or game state.
    await context.addInitScript(()=>{
      const qa=window.arenaObservation={text:new Map(),touch:[]};
      const ctx=CanvasRenderingContext2D.prototype;
      const fill=ctx.fillText;
      ctx.fillText=function(...args){
        const label=String(args[0]);
        if(/开始挑战|海上挑战|擂台|比赛暂停|重开|换回|第.*场|惜败|极限慢球|退出比赛|复活|继续游戏|激励|本周累计|已领取|剩余|赛间可离开|上周已结束|开赛后/.test(label))
          qa.text.set(label,performance.now());
        return fill.apply(this,args);
      };
      for(const type of ['pointerdown','pointerup','pointercancel']){
        addEventListener(type,e=>qa.touch.push({type,ms:performance.now(),x:e.clientX,y:e.clientY}),{capture:true,passive:true});
      }
    });
    const p=current=await context.newPage();
    p.setDefaultTimeout(10500);
    p.on('pageerror',e=>log.errors.push(e.message));
    const cdp=await context.newCDPSession(p);
    const dy=(h-640)/2,e=h===640?0:135,footer=1480+.83*e;
    const info={h,source:src.key,screens:[],touch:[]};
    log.cases.push(info);
    const sameWeek=Math.floor((Date.now()-Date.UTC(1970,0,4,16))/604800000)===src.arena.week;
    info.fixedCalendar=!sameWeek;
    if(!sameWeek)await p.clock.setFixedTime(src.now);
    const at=(x,y)=>({x:x*.4,y:y*.4+dy,id:1});
    const input=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[at(x,y)],
    });
    const tap=async(x,y=footer,delay=590)=>{
      await p.touchscreen.tap(x*.4,y*.4+dy);
      await p.waitForTimeout(delay);
    };
    const state=()=>p.evaluate(([key,pref])=>{
      const save=JSON.parse(localStorage.getItem(key));
      const text=[...window.arenaObservation.text].filter(([,time])=>performance.now()-time<260).map(([label])=>label);
      return {hero:Number(localStorage.getItem(pref)),arena:save.arena,balls:save.m1.balls,
        used:save.offers?.used||0,labels:text,development:!!window.tennis};
    },[key,pref]);
    const snap=async(name,expected)=>{
      const s=await state();
      info.screens.push({name,wall:new Date().toISOString(),...s});
      await p.screenshot({path:dir+'/'+h+'-'+name+'.png',scale:'css'});
      console.log(h,name,s.hero,s.arena.phase,s.arena.stage,s.balls,s.used,s.labels.join(' '));
      await save();
      assert.equal(s.development,false);
      assert.equal(s.balls,12);
      assert.equal(s.hero,5);
      assert.equal(s.used,0);
      assert.equal(s.arena.wins,3);
      assert.equal(s.arena.best,src.arena.best);
      if(expected)assert.match(s.labels.join('|'),expected);
      return s;
    };
    const lobby=async()=>{
      await p.waitForFunction(()=>window.arenaObservation.text.has('开始挑战'),null,{timeout:17500});
      await p.waitForTimeout(1380);
    };
    const enter=async()=>{
      await tap(636,1480+e);
      await tap(380,1490+e);
      await tap(791,74-e,770);
    };
    const response=await p.goto(host+'/',{waitUntil:'domcontentloaded',timeout:18000});
    assert.equal(response.status(),200);
    info.etag=response.headers().etag;
    await lobby();
    await enter();
    const ready=await snap('ready',/开始第 ?2 ?场/);
    assert.deepEqual(ready.arena,src.arena);
    await tap(450,footer,4800);
    const play=await state();
    assert.equal(play.arena.phase,'playing');
    await input('touchStart',450,1230);
    for(let i=1;i<=8;i++){
      await input('touchMove',450+i*17,1230-i*15);
      await p.waitForTimeout(42);
    }
    await snap('drag');
    await input('touchEnd');
    await tap(84,80-e,740);
    const paused=await snap('pause',/比赛暂停/);
    assert.equal(paused.arena.phase,'playing');
    info.beforeReload=await p.evaluate(()=>window.arenaObservation.touch);
    await p.reload({waitUntil:'domcontentloaded',timeout:18000});
    await lobby();
    await enter();
    const loss=await snap('interrupted',/第 ?2 ?场惜败/);
    assert.ok(loss.labels.some(t=>t.includes('复活')));
    assert.deepEqual(loss.arena.skills,[4]);
    await tap(450,1042+.23*e);
    await snap('card',/极限慢球/);
    await tap(450,1042+.23*e);
    await tap(210);
    await snap('confirm',/取消重开/);
    await tap(632,footer,100);
    await input('touchStart',632,footer);
    if(h===800)await p.waitForTimeout(520);
    await input('touchEnd');
    await p.waitForTimeout(740);
    const cancelled=await snap('cancel',/第 ?2 ?场惜败/);
    const events=await p.evaluate(()=>window.arenaObservation.touch.slice(-4));
    info.cancelEvents=events;
    assert.deepEqual(events.map(v=>v.type),['pointerdown','pointerup','pointerdown','pointerup']);
    info.delay=events[2].ms-events[1].ms;
    info.hold=events[3].ms-events[2].ms;
    assert.ok(info.delay<350);
    assert.ok(h!==800||info.hold>350);
    assert.deepEqual(cancelled.arena,loss.arena);
    await tap(210);
    await snap('again',/取消重开/);
    await tap(210,footer,670);
    const restart=await snap('restart');
    assert.equal(restart.arena.phase,'playing');
    assert.equal(restart.arena.serial,src.arena.serial+1);
    assert.equal(restart.arena.stage,0);
    assert.equal(restart.arena.length,6);
    assert.deepEqual(restart.arena.skills,[]);
    await p.waitForTimeout(2900);
    await tap(820,80-e,650);
    await snap('leave',/退出比赛/);
    await tap(600,980,850);
    const out=await snap('out',/第 ?1 ?场惜败/);
    assert.equal(out.arena.phase,'loss');
    info.touch=await p.evaluate(()=>window.arenaObservation.touch);
    await save();
    await context.close();
  }
  assert.deepEqual(log.errors,[]);
}catch(err){
  log.errors.push(String(err));
  if(current&&!current.isClosed()){
    await current.screenshot({path:dir+'/unexpected.png'}).catch(()=>{});
    log.recent=await current.evaluate(()=>[...window.arenaObservation.text].slice(-16)).catch(()=>[]);
  }
  throw err;
}finally{
  clearTimeout(timeout);
  await browser.close();
  log.finish=new Date().toISOString();
  await save();
}
