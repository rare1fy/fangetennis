import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { chestSeconds, tourFrom } from '../src/core/islandTour';
import { unlockedPrize } from '../src/core/m1';
import { Paint, inside } from '../src/ui/paint';
import { stageCard } from '../src/ui/m1Isles';
import { IslandAlbum } from '../src/ui/m3Album';

afterEach(()=>vi.restoreAllMocks());

function frame(edge=0) {
  const text:string[]=[];
  const ctx=new Proxy({
    globalAlpha:1,
    fillText:(t:string)=>text.push(t),
    measureText:()=>({width:120}),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
  }, {get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const view={left:0,top:-edge,width:900,height:1600+2*edge,edge};
  const paint=new Paint(ctx,{},null,5000,false,5000,view);
  const hit=(x:number)=>paint.targets.slice().reverse().find(b=>inside(b,x,1490+edge*.78))?.tap();
  return {paint,text,hit};
}

it('holds all six guarantees over 60 decisive-point restarts and consumes only the replayed boss',()=>{
  const disk=new Map<string,string>();
  const load=()=>new Match({readStore:k=>disk.get(k)??null,writeStore:(k,v)=>disk.set(k,v)});
  let time=Date.now();
  vi.spyOn(Date,'now').mockImplementation(()=>time);
  function finish(g:Match,slot:number,side=0){
    g.beginActivity('island',slot,false,g.islands.boxes.length===4);
    expect(g.mode).toBe('play');
    g.score[side]=g.target-1;
    const r=vi.spyOn(Math,'random').mockReturnValue(.01);
    g.won(side);
    r.mockRestore();
    expect(g.finalPoint).toBe(true);
  }
  let held:string;
  for(let slot=0;slot<60;slot++){
    const g=load();
    finish(g,slot);
    if(slot===3)held=JSON.stringify(g.islands.boxes);
    if(slot>=3)expect(JSON.stringify(g.islands.boxes)).toBe(held);
    expect(g.islands.deferredGold).toBe((1<<Math.floor((slot+1)/10))-1);
  }
  finish(load(),9);
  expect(load().islands.deferredGold).toBe(63);
  time+=301000;
  expect(load().takeChest(0)).toHaveLength(1);
  finish(load(),9,1);
  expect(load().islands.deferredGold).toBe(63);
  finish(load(),0);
  expect(load().islands.deferredGold).toBe(63);
  for(const gym of [0,5,3,1,4,2]){
    time+=7200000;
    const g=load(),before=g.islands.deferredGold;
    expect(g.takeChest(0).length).toBeGreaterThan(0);
    finish(g,gym*10+9);
    const next=load(),box=next.islands.boxes[3];
    expect(next.islands.deferredGold).toBe(before&~(1<<gym));
    expect(box.items.some(i=>i>=60)).toBe(true);
    expect(chestSeconds(box)).toBe(7200);
    expect(next.islands.m1.goldMiss).toBe(0);
  }
  const g=load();
  expect(g.tour.islandCredits).toHaveLength(60);
  expect(g.islands.m1.tickets).toBe(5);
  expect(g.islands.deferredGold).toBe(0);
  expect(g.islands.offers.used).toBe(0);
  expect(unlockedPrize(g.islands.m1,0)).toContain(0);
  expect(g.claimPrize(0,0,1)).toBe(true);
  expect(load().claimPrize(0,0,1)).toBe(false);
});

it.each([0,135])('keeps only honors and visits in the player album at edge %i',edge=>{
  const g=new Match(),album=new IslandAlbum();
  const actions={back:vi.fn(),field:vi.fn(),visit:vi.fn(),preview:vi.fn()};
  for (const tab of [0,1] as const) {
    album.start(g,tab);
    const {paint,text}=frame(edge);
    album.draw(paint,g,actions);
    expect(text).toContain('球员荣誉');
    expect(text).toContain('回访印章');
    expect(text).not.toContain('海岛奖杯');
    const x=tab===0 ? 620 : 260;
    paint.targets.find(b=>inside(b,x,220-edge))?.tap();
    expect(album.tab).toBe(1-tab);
  }
});

it.each([1,5,7])('explains the held epic on a boss card with saved stars %i',stars=>{
  const g=new Match();
  g.islands=tourFrom({cleared:[10],deferredGold:1});
  g.islands.m1.stars[9]=stars;
  const draw=(node=9)=>{
    const f=frame();
    stageCard(f.paint,g,0,node,vi.fn(),vi.fn(),0);
    return f.text.join('');
  };
  expect(draw()).toContain('史诗');
  expect(draw(8)).not.toContain('史诗');
  g.islands.boxes=[1,2,3,4].map(seq=>({seq,items:[1]}));
  expect(draw()).toContain('顺延');
  g.islands.deferredGold=0;
  expect(draw()).not.toContain('顺延');
});
