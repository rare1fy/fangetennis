import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { tourFrom } from '../src/core/islandTour';
import { seasonDay, voyageBoard } from '../src/core/m2Voyage';
import { createUI } from '../src/ui';
import { SeaChallenges } from '../src/ui/m2Voyage';

afterEach(()=>vi.restoreAllMocks());

function harness(edge:number,gyms=2,paid=0) {
  const labels:string[]=[];
  const ctx=new Proxy({
    globalAlpha:1,
    fillText:(v:string)=>labels.push(v),
    measureText:()=>({width:110}),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const g=new Match();
  g.islands=tourFrom({cleared:Array(gyms).fill(10),
    boxes:[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+300000})),
    voyage:{day:seasonDay(),open:false,count:3,remaining:0,paid}});
  const ui=createUI({},(cmd,value)=>{
    if(cmd==='special'||cmd==='revenge'||cmd==='encounter')g.beginActivity(cmd,Number(value));
    else if(cmd==='home')g.home();
    else if(cmd==='rematch')g.replay();
  });
  let time=0,pointer=0;
  function frame(dt=600){
    labels.length=0;
    ui.draw(ctx,g,time+=dt,{left:0,top:-edge,width:900,height:1600+2*edge,edge});
  }
  function tap(x:number,y:number){
    ui.pointer('down',x,y,++pointer);frame(16);
    ui.pointer('up',x,y,pointer);frame(16);frame();
  }
  function back(){ui.key('Escape');frame(16);frame()}
  function finish(side=0){
    g.score[side]=g.target-1;g.won(side);g.showResult(side);frame(16);frame(1900);
  }
  frame();frame();
  const sea=()=>tap(380,1490+edge);
  const stage=()=>tap(640,1485+edge);
  const badge=()=>tap(804,85-edge);
  const start=()=>tap(452,1480+edge*.82);
  return {g,ui,labels,tap,frame,finish,back,stage,badge,sea,start};
}

for(const edge of [0,135]){
  it('keeps stage, map and result return routes distinct after clearing the second gym at inset '+edge,()=>{
    const h=harness(edge),{g,labels}=h;
    const sealed=JSON.stringify(g.islands.boxes);
    h.stage();
    expect(labels).toContain('每日');
    h.stage();expect(h.ui.page).toBe('stages');expect(labels).toContain('每日');
    h.badge();expect(labels).toContain('海上挑战');
    h.back();expect(h.ui.page).toBe('stages');expect(labels).toContain('开始挑战');
    h.badge();h.start();expect(g.activity).toBe('special');
    h.finish(1);
    expect(labels).toContain('再来一场');expect(g.islands.m1.balls).toBe(0);
    h.tap(613,1490+edge*.72);expect(g.mode).toBe('play');
    h.finish();expect(g.islands.m1.balls).toBe(5);expect(labels).toContain('再练一场');
    h.tap(613,1490+edge*.72);expect(g.special.claimed).toBe(true);
    h.finish();expect(g.islands.m1.balls).toBe(5);
    h.back();expect(h.ui.page).toBe('islands');
    h.sea();expect(labels).toContain('今日首胜已领 · 可继续练习');
    h.back();h.stage();
    expect(labels).not.toContain('每日');
    h.badge();expect(labels).not.toContain('海上挑战');
    expect(g.islands.offers.used).toBe(0);
    expect(JSON.stringify(g.islands.boxes)).toBe(sealed);
  });

  it('opens the encounter first and then the unclaimed daily and revenge at inset '+edge,()=>{
    const h=harness(edge,5),{g,labels}=h;
    Object.assign(g.islands.voyage,{count:1,open:true,remaining:3});
    h.stage();h.stage();expect(labels).toContain('奇遇');
    h.badge();expect(labels).toContain('略过');
    h.tap(554,1480+edge*.82);expect(g.activity).toBe('encounter');
    h.finish();
    h.back();expect(g.islands.m1.balls).toBe(8);
    expect(labels).toContain('每日');
    h.sea();h.start();expect(g.activity).toBe('special');
    h.finish();h.tap(185,1490+edge*.72);
    expect(labels).toContain('复仇');
    h.stage();expect(labels).toContain('复仇');
    h.badge();h.start();expect(g.activity).toBe('revenge');
    h.finish();h.back();
    expect(g.islands.m1.balls).toBe(18);
    expect(g.islands.offers.used).toBe(0);
    expect(g.islands.boxes).toHaveLength(4);
    h.stage();expect(labels).not.toContain('复仇');
  });
}

it('offers daily only after gym two, hides redeemed shortcuts and restores the next morning',()=>{
  const sea=new SeaChallenges(),g=new Match();
  const day=Date.UTC(2026,11,31,15,59,57);
  const clock=vi.spyOn(Date,'now').mockReturnValue(day);
  g.islands=tourFrom({cleared:[10,9],voyage:{day:seasonDay(),open:false,count:3,remaining:0,paid:0}});
  expect(sea.available(g,true)).toBe(false);
  g.beginActivity('island',19);g.score=[g.target-1,1];g.won(0);g.home();
  expect(sea.available(g,true)).toBe(true);
  const daily=voyageBoard(g.islands).special;
  g.beginActivity('special',daily.slot);g.score=[g.target-1,1];g.won(0);g.home();
  expect(sea.available(g,true)).toBe(false);
  expect(sea.available(g,false)).toBe(true);
  clock.mockReturnValue(day+4000);
  expect(sea.available(g,true)).toBe(true);
  g.beginActivity('special',daily.slot);
  expect(g.mode).toBe('home');
  expect(g.islands.m1.balls).toBe(5);
});
