import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { arenaFrom, arenaSlot, arenaWeek, choices, openArena, weekEnds } from '../src/core/m3Arena';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Voyage } from '../src/ui/islandTour';
import { Paint, inside } from '../src/ui/paint';

it.each([2,5])('protects the exact ceremony entry area for gym index %i',gym=>{
  const g=new Match(), view=new Voyage();
  g.islands.cleared.fill(10,0,gym+1);
  g.islands.m1.claimed[gym]=1;
  view.celebrate(gym,false);
  const ctx=new Proxy({
    globalAlpha:1,measureText:()=>({width:100}),
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
  },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const tap=(ms:number,x:number)=>{
    const p=new Paint(ctx,{},null,ms,false);
    view.draw(p,g,false,false,(cmd,arg)=>{
      if(cmd==='arena')g.beginActivity('arena',Number(arg));
    },()=>{},()=>{});
    const hit=p.targets.slice().reverse().find(t=>inside(t,x,1490));
    expect(hit).toBeTruthy();
    hit.tap();
  };
  tap(1000,190);
  expect(view.sea.active).toBeTruthy();
  tap(1110,190);
  expect(g.mode).toBe('home');
  tap(1160,600);
  expect(g.mode).toBe('play');
  expect(g.islands.arena.length).toBe(gym+1);
});

function fixture(stage = 5, best = stage, length = 6, hero = 0) {
  const g = new Match(), screen = new ArenaScreen();
  g.islands.cleared.fill(10, 0, length);
  g.selectHero(hero);
  g.gear.slots[1]=[3,4,5];
  const a = g.islands.arena;
  Object.assign(a,{week:arenaWeek(),wins:Math.min(3,stage),phase:'pick',length,best,hero,serial:1});
  for (let i=1; i<=stage; i++) {
    a.stage=i;
    a.skills.push(choices(a)[0]);
  }
  a.phase='ready';
  const calls: string[]=[];
  function draw(ms:number, entry=false) {
    const words:string[]=[];
    const ctx=new Proxy({
      globalAlpha:1,fillText:(v:string)=>words.push(String(v)),measureText:()=>({width:100}),
      createLinearGradient:()=>({addColorStop(){}}),
    },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    const p=new Paint(ctx,{},null,ms,false);
    if(entry) screen.entry(p,g,source=>screen.open(source));
    else screen.draw(p,g,(cmd,arg)=>{
      calls.push(cmd);
      if(cmd==='hero')g.selectHero(Number(arg));
      if(cmd==='arena')g.beginActivity('arena',Number(arg));
    },()=>calls.push('back'));
    return {
      text:words.join('|'),
      tap:(x=600,y=1480)=>p.targets.slice().reverse().find(t=>inside(t,x,y))?.tap(),
    };
  }
  function settle(side=0) {
    g.beginActivity('arena',arenaSlot(a));
    expect(g.mode).toBe('play');
    g.score=[2,2];
    g.won(side);
    g.showResult(side);
    const milestone=g.milestone;
    g.home();
    screen.open();
    return milestone;
  }
  return { g, a, screen, calls, draw, settle };
}

it.each([[3,'半决赛'],[4,'冠军决赛']] as const)('records the first advance past %i wins only when supported by the all-time best', (stage,label)=>{
  const f=fixture(stage);
  expect(f.settle()).toContain('首次闯入'+label);
  expect(f.g.islands.arena.best).toBe(stage+1);
  expect(f.draw(900).text).toContain(label+' · 选一项能力');
  const old=fixture(stage,5);
  old.a.week=arenaWeek();
  old.a.wins=3;
  expect(old.settle()).toContain('晋级'+label);
  expect(old.g.islands.m1.balls).toBe(0);
  const legacy=fixture(stage,0);
  expect(legacy.settle()).not.toContain('首次');
});
it('retains the best and roster across weeks independently of the weekly purse',()=>{
  const {g,a}=fixture(5,6);
  a.week=arenaWeek()-1;
  a.champions=5;
  a.crown=true;
  const next=openArena(g);
  expect(next).toMatchObject({wins:0,best:6,champions:5,crown:false,phase:'expired'});
});
it('keeps trial completion separate from championship, with no roster shortcut',()=>{
  const f=fixture(2,2,3);
  expect(f.settle()).toContain('体验赛通关');
  const page=f.draw(900).text;
  expect(page).not.toContain('半决赛');
  expect(page).not.toContain('换雷影');
  expect(f.g.islands.arena.champions).toBe(0);
  expect(f.g.islands.m1.balls).toBe(12);
});
it('stops a double tap on the trophy without delaying a separate button',()=>{
  const f=fixture(3);
  f.draw(800,true).tap(791,74);
  f.draw(900).tap(791,74);
  expect(f.draw(990).text).not.toContain('结束本轮？');
  f.draw(995).tap(600);
  expect(f.calls).toEqual(['arena']);
});
it.each([0,1])('a second tap on the result cannot switch or launch the next run after side %i wins',side=>{
  const f=fixture();
  f.a.revived=side===1;
  const result=f.settle(side);
  expect(result).toContain(side===1?'止步冠军决赛':'夺冠球员 1/6');
  const initial=f.g.islands.arena;
  f.draw(900).tap(600);
  f.draw(1010).tap(205);
  expect(f.g.islands.arena).toBe(initial);
  expect(f.calls).toEqual([]);
  f.draw(1380).tap(600);
  expect(f.calls).toEqual(['arena']);
  expect(f.g.islands.arena).toMatchObject({hero:0,stage:0,serial:2,phase:'playing'});
});
it('only switches on deliberate selection and leaves the previous winner, gear, and weekly rewards intact',()=>{
  const f=fixture();
  const gear=JSON.stringify(f.g.gear);
  f.settle();
  const won=f.g.islands.arena;
  f.draw(1000);
  const page=f.draw(1510);
  expect(page.text).toContain('换雷影');
  expect(page.text).toContain('赤焰再战');
  page.tap(200);
  f.draw(1620).tap(200);
  expect(f.calls).toEqual(['hero']);
  expect(f.g.hero).toBe(1);
  expect(f.g.islands.arena).toBe(won);
  expect(f.g.islands.m1.balls).toBe(12);
  expect(JSON.stringify(f.g.gear)).toBe(gear);
  expect(f.draw(2200).text).toContain('赤焰夺冠');
  f.draw(2300).tap();
  expect(f.g.islands.arena).toMatchObject({hero:1,stage:0,champions:1,crown:true});
});
it.each(['stale','dirty','week','switched','locked'] as const)('rejects an obsolete switch on %s',kind=>{
  const f=fixture();
  f.settle();
  f.draw(1000);
  const old=f.draw(1550);
  if(kind==='stale')f.g.islands.arena=arenaFrom(f.g.islands.arena);
  if(kind==='dirty')f.g.islandDirty=true;
  if(kind==='week')f.g.islands.arena.week--;
  if(kind==='switched')f.g.selectHero(2);
  if(kind==='locked')f.g.islands.cleared.fill(0);
  old.tap(210);
  expect(f.calls).toEqual([]);
});
it('shows the next theme to a full roster and never pays a repeat crown',()=>{
  const f=fixture(5,6);
  f.a.crown=true;
  f.a.champions=63;
  expect(f.settle()).not.toContain('冠军网球');
  expect(f.g.islands.m1.balls).toBe(0);
  expect(f.draw(900).text).toContain('全员已夺冠');
  expect(weekEnds(f.a.week)).toBeGreaterThan(Date.now());
});
