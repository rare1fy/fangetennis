import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { arenaSlot, arenaWeek, choices, nextArena } from '../src/core/m3Arena';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Paint, inside } from '../src/ui/paint';
import { podium } from '../src/ui/match';
import * as style from '../src/ui/m1Style';

const monday = Date.parse('2027-01-04T00:00:00+08:00');
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

function trial(phase: 'ready' | 'pick' | 'loss' = 'ready', left = 9000) {
  vi.useFakeTimers();
  vi.setSystemTime(monday - left);
  const g = new Match(), arena = new ArenaScreen();
  g.islands.cleared.fill(10, 0, 3);
  const a = nextArena(g);
  Object.assign(a, { week:arenaWeek(), phase:'pick', stage:1, best:1, wins:1 });
  if(phase !== 'pick') a.skills.push(choices(a)[0]);
  a.phase = phase;
  g.islands.arena = a;
  arena.open();
  const draw = (ms = 1000) => {
    const words: string[] = [];
    const gradient = () => ({ addColorStop() {} });
    const ctx = new Proxy({
      globalAlpha:1, fillText:(v: string) => words.push(String(v)), measureText:() => ({ width:100 }),
      createLinearGradient:gradient, createRadialGradient:gradient,
    }, { get:(o,k) => Reflect.get(o,k) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
    const p = new Paint(ctx, {}, null, ms, false);
    if(g.mode === 'end') podium(p,g,()=>{});
    else arena.draw(p,g,(cmd,arg) => {
      if(cmd === 'arena') g.beginActivity('arena', Number(arg));
      if(cmd === 'hero') g.selectHero(Number(arg));
    },()=>{});
    return {
      text:words.join('|'),
      tap:(x:number, y=1480) => p.targets.slice().reverse().find(t=>inside(t,x,y))?.tap(),
    };
  };
  return { g, a, draw };
}

it.each(['pick','ready','loss'] as const)('double-tapping end keeps the player out of a new run from %s',phase=>{
  const {g, draw} = trial(phase);
  draw().tap(775,73);
  const confirm = draw(1500);
  expect(confirm.text).toContain('结束本轮？');
  confirm.tap(215);
  const out = g.islands.arena;
  expect(out).toMatchObject({ phase:'out', stage:1, skills:[], wins:1 });
  const ended=draw(1600);
  expect(ended.text).toContain('开赛后退出');
  ended.tap(215);
  expect(g.mode).toBe('home');
  expect(g.islands.arena).toBe(out);
  expect(g.islands.offers.used).toBe(0);
  draw(1700).tap(620);
  expect(g.islands.arena).toMatchObject({phase:'playing', serial:2, wins:1, stage:0});
});

it('protects a different player from a switch when retiring from six matches',()=>{
  const {g,a,draw}=trial();
  g.islands.cleared.fill(10,0,6);
  a.length=6;
  a.champions=1;
  draw().tap(775,73);
  draw(1500).tap(215);
  draw(1610).tap(215);
  expect(g.hero).toBe(0);
  draw(1910).tap(215);
  expect(g.hero).toBe(1);
});

it.each([true,false])('shows actual remaining seconds even in the %s restart prompt',restart=>{
  const { g,draw } = trial('loss');
  if(restart)draw().tap(215);
  else draw().tap(775,73);
  const dialog=draw(1500);
  expect(dialog.text).toContain('剩余 9 秒');
  expect(dialog.text).toContain('跨周不计胜场');
  vi.setSystemTime(monday);
  dialog.tap(215);
  expect(g.mode).toBe('home');
  expect(draw(1600).text).toContain('新赛开幕');
  expect(g.islands.arena).toMatchObject({phase:'expired',best:1,wins:0});
});
it('restarts freely with the old receipt before the reset and never prompts outside the last five minutes',()=>{
  const {g,draw}=trial('loss',3600000);
  draw().tap(215);
  const dialog=draw(1500);
  expect(dialog.text).not.toContain('跨周不计胜场');
  expect(dialog.text).toContain('保留本周胜场和奖励');
  dialog.tap(215);
  expect(g.islands.arena).toMatchObject({phase:'playing',serial:2,wins:1,stage:0});
  expect(g.islands.offers.used).toBe(0);
});

it.each([0,1])('never promises expired cards or revival on a result left open on Monday after side %i wins',side=>{
  const {g,a,draw}=trial();
  g.beginActivity('arena',arenaSlot(a));
  g.score=[2,2];
  g.won(side);
  g.showResult(side);
  const original=g.islands.arena;
  const text=draw().text;
  expect(text).toContain(side ? '返回擂台' : '挑选能力');
  expect(text).not.toContain('已跨周');
  vi.setSystemTime(monday);
  const after=draw(2200).text;
  expect(after).toContain('已跨周');
  expect(after).toContain('返回擂台');
  expect(after).not.toContain('挑选能力');
  expect(g.islands.arena).toBe(original);
  g.home();
  draw(2500);
  expect(g.islands.arena).toMatchObject({phase:'expired',best:side?1:2,wins:0,skills:[]});
});

it('retains the pre-reset prize in the result and the wallet',()=>{
  const {g,a,draw}=trial();
  a.wins=2;
  g.beginActivity('arena',arenaSlot(a));
  g.score=[2,2]; g.won(0); g.showResult(0);
  vi.setSystemTime(monday);
  expect(draw(2000).text).toContain('冠军网球 +12');
  g.home(); draw(2800);
  expect(g.islands.m1.balls).toBe(12);
  expect(g.islands.arena.wins).toBe(0);
});

it('locks the championship prize only while six matches are unavailable',()=>{
  const {g,draw}=trial();
  const icons=vi.spyOn(style,'icon');
  const locks=()=>icons.mock.calls.filter(([,kind,id])=>kind==='sys'&&id===8);
  expect(draw().text).toContain('通关星辉岛');
  expect(locks()).toHaveLength(1);
  icons.mockClear();
  g.islands.cleared.fill(10,0,6);
  expect(draw(1300).text).toContain('下轮进入六场冠军赛');
  expect(locks()).toHaveLength(0);
});

it('does not attach the waiting-page reset notice to a match that finished after the boundary',()=>{
  const {g,a,draw}=trial();
  g.beginActivity('arena',arenaSlot(a));
  vi.setSystemTime(monday);
  g.score=[2,2];g.won(0);g.showResult(0);
  const result=draw().text;
  expect(result).toContain('上周擂台已结束');
  expect(result).toContain('返回擂台');
  expect(result).not.toContain('挑选能力');
  expect(result).not.toContain('已跨周');
  expect(g.islands.arena).toMatchObject({phase:'expired',wins:0,best:1});
  expect(g.islands.m1.balls).toBe(0);
});
