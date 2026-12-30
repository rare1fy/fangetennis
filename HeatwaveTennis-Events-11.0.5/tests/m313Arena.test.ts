import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { arenaFrom, arenaSlot, arenaWeek, choices, nextArena, revive } from '../src/core/m3Arena';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Paint, inside } from '../src/ui/paint';
import { sponsor } from '../src/platform/rewarded';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
const monday = Date.parse('2027-01-04T00:00:00+08:00');
function setup(phase: 'ready'|'pick'|'loss'|'won', wins = 2, left = 3600000) {
  vi.useFakeTimers();
  vi.setSystemTime(monday-left);
  const g = new Match(), screen = new ArenaScreen();
  g.islands.cleared.fill(10,0,3);
  g.islands.m1.balls = wins===3 ? 12 : 0;
  const a = nextArena(g);
  Object.assign(a,{week:arenaWeek(),serial:2,wins,best:wins,phase:'pick'});
  a.stage=1;
  a.skills.push(choices(a)[1]);
  a.stage=2;
  if(phase!=='pick')a.skills.push(choices(a)[1]);
  if(phase==='won'){a.stage=3;a.skills=[];}
  a.phase=phase;
  g.islands.cleared.fill(10,0,6);
  g.selectHero(5);
  g.islands.arena = arenaFrom(a);
  screen.open();
  const draw=(ms=1000)=>{
    const lines:string[]=[];
    const ctx=new Proxy({
      globalAlpha:1,measureText:()=>({width:100}),fillText:(v:string)=>lines.push(v),
      createLinearGradient:()=>({addColorStop(){}}),
    },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    const p=new Paint(ctx,{},null,ms,false);
    screen.draw(p,g,(cmd,arg)=>{
      if(cmd==='arena')g.beginActivity('arena',Number(arg));
      if(cmd==='hero')g.selectHero(Number(arg));
    },()=>{});
    return {text:lines.join('|'),tap:(x=210,y=1480)=>p.targets.slice().reverse().find(t=>inside(t,x,y))?.tap()};
  };
  return {g,screen,a,draw};
}

it.each(['','看视频复活','免费复活'])('distinguishes a free six-match restart from the original loss with %s',offer=>{
  const {g,draw}=setup('loss');
  vi.spyOn(sponsor,'label').mockReturnValue(offer);
  const run=vi.spyOn(sponsor,'run').mockResolvedValue(false);
  const loss=draw();
  expect(loss.text).toContain('免费重开进六场');
  loss.tap();
  const confirm=draw(1500);
  expect(confirm.text).toContain('星璃');
  expect(confirm.text).toContain('六场冠军赛');
  expect(confirm.text).toContain('本周 2 胜保留');
  expect(confirm.text).toContain('再赢 1 场');
  confirm.tap();
  expect(g.mode).toBe('play');
  expect(g.islands.arena).toMatchObject({length:6,stage:0,hero:5,skills:[],wins:2});
  g.score=[2,2];g.won(0);
  expect(g.islands.m1.balls).toBe(12);
  expect(g.islands.arena).toMatchObject({best:2,wins:3,stage:1,length:6,phase:'pick'});
  expect(run).not.toHaveBeenCalled();
  expect(g.islands.offers.used).toBe(0);
});

it('names the previous trial winner separately from the starter and does not repay a weekly prize',()=>{
  const {g,draw}=setup('won',3);
  const page=draw();
  expect(page.text).toContain('赤焰 · 体验赛通关');
  expect(page.text).toContain('星璃');
  expect(page.text).toContain('第 1 场');
  expect(page.text).toContain('挑战六场擂台');
  page.tap(480);
  g.score=[2,2];g.won(0);
  expect(g.islands.m1.balls).toBe(12);
  expect(g.islands.arena).toMatchObject({wins:3,phase:'pick',stage:1,length:6,hero:5,crown:false});
});
it('keeps the old cards on cancel, and restores the original player without silently reviving',()=>{
  const {g,a,draw}=setup('loss');
  vi.spyOn(sponsor,'label').mockReturnValue('看视频复活');
  const run=vi.spyOn(sponsor,'run').mockResolvedValue(false);
  draw().tap();
  draw(1500).tap(650);
  draw(1610).tap(650);
  expect(g.hero).toBe(5);
  expect(g.islands.arena).toEqual(a);
  draw(2040).tap(650);
  draw(2140).tap(650);
  expect(g.hero).toBe(0);
  expect(g.islands.arena).toEqual(a);
  expect(run).not.toHaveBeenCalled();
  expect(revive(g,g.islands.arena)).toBe(true);
  g.beginActivity('arena',arenaSlot(g.islands.arena));
  expect(g.islands.arena).toMatchObject({length:3,stage:2,hero:0,revived:true,skills:a.skills});
});
it.each(['pick','ready'] as const)('can finish the original trial from %s after unlocking six',phase=>{
  const {g,draw}=setup(phase);
  if(phase==='pick'){
    draw().tap(450,815);
    draw(1510).tap();
  }
  const old=draw(2300);
  expect(old.text).toContain('换回赤焰');
  old.tap(450);
  draw(2420).tap(450);
  expect(g.mode).toBe('home');
  draw(2900).tap(450);
  expect(g.islands.arena).toMatchObject({length:3,stage:2,hero:0});
  g.score=[2,2];g.won(0);
  expect(g.islands.arena).toMatchObject({phase:'won',stage:3,champions:0,crown:false});
  expect(g.islands.m1.balls).toBe(12);
});
it('retiring is separate from starting six, with the current player kept',()=>{
  const {g,draw}=setup('ready');
  draw().tap(770,75);
  const prompt=draw(1500);
  expect(prompt.text).toContain('下轮可挑战六场');
  prompt.tap();
  draw(1610).tap();
  expect(g.mode).toBe('home');
  expect(g.islands.arena).toMatchObject({phase:'out',length:3,stage:2,skills:[]});
  expect(draw(2100).text).toContain('星璃');
  draw(2550).tap();
  expect(g.islands.arena).toMatchObject({length:6,stage:0,wins:2,hero:5});
});
it('never promises the same three-win prize twice or across weeks',()=>{
  const paid=setup('loss',3);
  paid.draw().tap();
  const text=paid.draw(1600).text;
  expect(text).toContain('三胜奖已领取');
  expect(text).not.toContain('再赢');
  vi.setSystemTime(monday-2000);
  const prompt=paid.draw(2000);
  expect(prompt.text).toContain('跨周不计胜场');
  expect(prompt.text).not.toContain('再赢');
  vi.setSystemTime(monday);
  prompt.tap();
  expect(paid.g.mode).toBe('home');
  paid.draw(3000);
  expect(paid.g.islands.arena).toMatchObject({phase:'expired',wins:0});
  expect(paid.g.islands.m1.balls).toBe(12);
});
