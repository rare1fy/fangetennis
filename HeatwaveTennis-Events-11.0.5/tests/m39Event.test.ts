import { afterEach,expect,it,vi } from 'vitest';
import { Match } from '../src/core/match';
import { tourFrom } from '../src/core/islandTour';
import { voyageBoard,seasonDay,openVoyage } from '../src/core/m2Voyage';
import { SeaChallenges } from '../src/ui/m2Voyage';
import { Paint, inside } from '../src/ui/paint';
import { podium } from '../src/ui/match';

afterEach(()=>vi.restoreAllMocks());
const midnight=Date.UTC(2026,11,31,16);

function fixture(edge=0,motion=true) {
  const labels:string[]=[];
  const ctx=new Proxy({
    globalAlpha:1,
    fillText:(v:string)=>labels.push(v),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const g=new Match(),sea=new SeaChallenges(),act=vi.fn();
  g.islands=tourFrom({cleared:[10,10,10,10,10],
    voyage:{day:seasonDay(),count:3,open:false,remaining:0,paid:0}});
  const map=[380,1490+edge] as const,stage=[804,85-edge] as const;
  const paint=(at:number)=>new Paint(ctx,{},null,at,motion,at,{left:0,top:-edge,width:900,height:1600+2*edge,edge});
  function tap(p:Paint,xy:readonly [number,number]){
    const b=p.targets.slice().reverse().find(b=>inside(b,...xy));
    expect(b).toBeDefined();
    b.tap();
  }
  function open(from:'map'|'stage',at=0){
    const p=paint(950);
    if(from==='map')p.shiftY(edge,()=>sea.entry(p,g,380,1490));
    else p.shiftY(-edge,()=>sea.entry(p,g,804,85,()=>{}));
    tap(p,from==='map'?map:stage);
    draw(at);
  }
  function draw(elapsed:number){
    const p=paint(1000+elapsed);
    labels.length=0;
    sea.draw(p,g,act,()=>sea.back());
    return p;
  }
  function result(){
    labels.length=0;
    podium(paint(6400),g,act,undefined,false,true);
    return labels.join(' ');
  }
  return {sea,g,labels,act,map,stage,tap,open,draw,result};
}

for(const edge of [0,135])for(const motion of [false,true]){
  it('ignores only immediate repeated map taps at edge '+edge+' motion '+motion,()=>{
    const h=fixture(edge,motion);
    h.open('map');
    h.tap(h.draw(110),h.map);
    expect(h.act).not.toHaveBeenCalled();
    h.tap(h.draw(112),[620,h.map[1]]);
    expect(h.act).toHaveBeenCalledWith('special',seasonDay()*10);
    h.act.mockClear();
    h.tap(h.draw(300),h.map);
    expect(h.act).toHaveBeenCalledTimes(1);
  });
  it('does not enter the arena accidentally from the stage badge at edge '+edge+' motion '+motion,()=>{
    const h=fixture(edge,motion);
    h.open('stage');h.tap(h.draw(110),h.stage);h.draw(120);
    expect(h.labels).toContain('海上挑战');
    h.tap(h.draw(300),h.stage);h.draw(316);
    expect(h.labels).not.toContain('海上挑战');
    h.sea.back();h.open('map');h.tap(h.draw(110),h.stage);h.draw(120);
    expect(h.labels).not.toContain('海上挑战');
  });
}

it('rejects a held challenge across midnight but accepts a fresh selection immediately',()=>{
  const clock=vi.spyOn(Date,'now').mockReturnValue(midnight-1);
  const h=fixture();
  h.open('map');const held=h.draw(500);
  const slot=voyageBoard(h.g.islands).special.slot;
  clock.mockReturnValue(midnight);
  h.tap(held,h.map);
  expect(h.act).not.toHaveBeenCalled();
  h.tap(h.draw(501),h.map);
  expect(h.act).toHaveBeenCalledWith('special',slot+10);
});

it.each(['special','revenge'] as const)('separates old %s practice from the new first win on a resumed game',kind=>{
  const clock=vi.spyOn(Date,'now').mockReturnValue(midnight-1000);
  const h=fixture(),g=h.g;
  const card=voyageBoard(g.islands)[kind];
  function finish(){
    g.score=[g.target-1,1];g.won(0);g.showResult(0);
  }
  g.beginActivity(kind,card.slot);
  finish();
  expect(g.islands.m1.balls).toBe(5);
  g.replay();g.pauseGame();
  clock.mockReturnValue(midnight);g.play(false);finish();
  expect(g.islands.m1.balls).toBe(5);
  expect(voyageBoard(g.islands)[kind].claimed).toBe(false);
  expect(g.milestone).toContain('新活动');
  g.home();const current=openVoyage(g)[kind];
  g.beginActivity(kind,current.slot);finish();g.home();
  expect(g.islands.m1.balls).toBe(10);
  clock.mockReturnValue(midnight-3000);
  expect(voyageBoard(g.islands)[kind].claimed).toBe(true);
  g.beginActivity(kind,current.slot);finish();
  expect(g.islands.m1.balls).toBe(10);
});

it.each(['loss','practice','first win'])('updates a %s left on the final screen across midnight without further payment',state=>{
  const clock=vi.spyOn(Date,'now').mockReturnValue(midnight-2000);
  const h=fixture(),g=h.g;
  if(state==='practice')g.islands.voyage.paid=1;
  g.beginActivity('special',voyageBoard(g.islands).special.slot);
  const side=state==='loss'?1:0;
  g.score[side]=g.target-1;g.won(side);g.showResult(side);
  expect(h.result()).toContain(state==='loss'?'再来一场':'再练一场');
  const before=JSON.stringify(g.islands);
  clock.mockReturnValue(midnight);
  const result=h.result();
  expect(result).toContain('返回海图');
  expect(result).not.toContain('重试获胜');
  expect(result).not.toContain('今日首胜奖励已领');
  expect(result).toContain(state==='first win'?'上期首胜':'新活动');
  expect(JSON.stringify(g.islands)).toBe(before);
});

it('does not dismiss the next encounter with a stale skip, even after the last encounter of the day',()=>{
  const clock=vi.spyOn(Date,'now').mockReturnValue(midnight-1000);
  const h=fixture(),g=h.g;
  g.islands.voyage.open=true;
  h.open('stage');
  const shown=h.draw(500);
  expect(h.labels).toContain('略过');
  clock.mockReturnValue(midnight);
  h.draw(600);
  expect(h.labels.join('')).toContain('发现新奇遇');
  Object.assign(g.islands.voyage,{open:true,count:1,remaining:4});
  h.tap(shown,[162,1480]);
  expect(g.islands.voyage.open).toBe(true);
  expect(g.islands.m1.balls).toBe(0);
});

it.each([0,-5000])('allows play after a negative mini-game frame clock starting at %i',at=>{
  const h=fixture();
  h.open('map',at);
  h.draw(-5000);
  h.tap(h.draw(-4700),h.map);
  expect(h.act).toHaveBeenCalledWith('special',seasonDay()*10);
});
