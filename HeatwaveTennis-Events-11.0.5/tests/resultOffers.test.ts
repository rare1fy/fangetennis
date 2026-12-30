import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { sponsor } from '../src/platform/rewarded';
import { drawIslandResult } from '../src/ui/m1Result';
import { inside, Paint } from '../src/ui/paint';

afterEach(() => vi.restoreAllMocks());
function setup(losses: number, edge: number, slot=0) {
  vi.spyOn(sponsor, 'label').mockReturnValue('免费助阵');
  const game = new Match();
  if(slot){game.islands.cleared[0]=10;game.islands.cleared[1]=slot-10}
  game.beginActivity('island', slot);
  game.islands.losses[slot] = losses - 1;
  game.score = [0, game.target - 1];
  game.won(1);
  game.showResult(1);
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(
    {
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      measureText: () => ({ width: 100 }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  const view = { left: 0, top: -edge, width: 900, height: 1600 + 2 * edge, edge };
  const labels: string[] = [];
  function tap(ms: number, x = 708, y = 1273 + edge * 0.48, details = false) {
    const p = new Paint(ctx, {}, null, ms, true, ms, view);
    labels.length = 0;
    const ink = p.ink.bind(p);
    p.ink = (...args) => { labels.push(String(args[0])); return ink(...args); };
    const calls: string[] = [];
    drawIslandResult(p, game, (cmd) => calls.push(cmd), ms, details);
    p.targets
      .reverse()
      .find((b) => inside(b, x, y))
      ?.tap();
    return calls;
  }
  return { game, tap, labels };
}

function noDrop(slot: number, edge: number, stars: number[], claimed: number) {
  const view = setup(1, edge);
  const g = view.game;
  g.home();
  const gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = slot % 10;
  g.islands.m1.stars.fill(7, 0, gym * 10);
  g.islands.m1.stars.splice(gym * 10, stars.length, ...stars);
  g.islands.m1.claimed[gym] = claimed;
  g.islands.boxes = [1, 2, 3, 4].map(seq => ({seq, items: [2]}));
  g.beginActivity('island', slot, false, true);
  g.stat.perfect = g.stat.longest = 12;
  if (g.court) g.court.successes = g.court.opportunities = 4;
  g.score = [g.target - 1, 2];
  g.won(0);
  g.showResult(0);
  expect(g.islandAward).toBeFalsy();
  expect(view.tap(1800, 633, 1490 + edge * .76)).toEqual(['advanceTour']);
  return view;
}

function missAt(slot: number, edge: number, losses = 1, perfect = 0) {
  const view = setup(1, edge), g = view.game;
  g.home();
  const gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = slot % 10;
  g.islands.losses[slot] = losses - 1;
  g.beginActivity('island', slot);
  g.phase = 'live';
  Object.assign(g.ball, { tx: -4, tz: g.z, hidden: false, split: false, fooled: false, lift: false });
  g.won(1);
  expect(g.coachHint).toContain('往左');
  g.ready();
  g.phase = 'live';
  g.score = [0, g.target - 1];
  g.stat.perfect = perfect;
  Object.assign(g.ball, { tx: 0, tz: 4, hidden: false, split: false, fooled: false, lift: false });
  g.won(1);
  g.showResult(1);
  return view;
}

it.each([59, 60, 82, 95, 99])('only shows the final miss on an elite loss at slot %i', slot => {
  const {game, tap, labels} = missAt(slot, 0);
  expect(tap(1700)).toEqual(['assist']);
  expect(game.coachHint).toBe('落点偏短，提前向前跑');
  const line = '最后一球 · ' + game.coachHint;
  expect(labels.filter(v => v === line)).toHaveLength(slot < 60 ? 0 : 1);
  expect(labels.some(v => v.includes('往左'))).toBe(false);
  expect(labels.some(v => v.includes('首次回击放融合技'))).toBe(true);
  expect(game.islands.offers.used).toBe(0);
  game.coachHint = ' ';
  tap(1700);
  expect(labels).toContain('下一次挑战');
  expect(labels.some(v => v.includes('最后一球'))).toBe(false);
});

it('keeps the save message and ignores stale results', () => {
  const {game, tap, labels} = missAt(99, 0);
  game.islandDirty = true;
  tap(1700);
  expect(labels).toContain('保存中，请稍候');
  expect(labels.some(v => v.includes('最后一球'))).toBe(false);
  game.islandDirty = false;
  game.m1Result.slot = 98;
  tap(1700);
  expect(labels.some(v => v.includes('最后一球'))).toBe(false);
});

it('does not repeat an identical tip or show an earlier point as the final miss', () => {
  const {game, tap, labels} = missAt(82, 0);
  Object.assign(game.islands.offers, {date: 99991231, used: 6});
  game.coachHint = '长短球交替，回中后留意前场';
  tap(1700);
  expect(labels.filter(v => v.includes(game.coachHint))).toHaveLength(1);
  game.coachHint = '早点回中，站稳再接';
  game.finalPoint = false;
  tap(1700);
  expect(labels.some(v => v.includes('最后一球'))).toBe(false);
});

for (const edge of [0, 135]) {
  it('keeps technique stars, trial and a normal retry alongside final advice at edge ' + edge, () => {
    const {game, tap, labels} = missAt(99, edge, 5, 8);
    expect(tap(1700)).toEqual(['trial']);
    expect(labels).toContain('技巧星已保留');
    expect(labels).toContain('精准回击 2 次');
    expect(labels).toContain('最后一球 · ' + game.coachHint);
    expect(tap(1700, 633, 1490 + edge * .76)).toEqual(['rematch']);
    expect(game.islands.tried[99]).toBe(false);
    expect(game.islands.m1.stars[99]).toBe(2);
  });
  it('keeps equipment recommendations at the daily limit at edge ' + edge, () => {
    const {game, tap, labels} = missAt(95, edge, 3);
    Object.assign(game.islands.offers, {date: 99991231, used: 6});
    expect(tap(1700)).toEqual([]);
    expect(labels).toContain('推荐 风铃 · 幸运小丑');
    expect(labels).toContain('最后一球 · ' + game.coachHint);
  });
  it('announces the newly unlocked star prize over unclaimed earlier ones at edge ' + edge, () => {
    const { labels, game } = noDrop(64, edge, [7,7,7,7], 0);
    expect(labels).toContain('15 星可领 · 冠军网球 ×30');
    expect(game.islands.m1.balls).toBe(0);
    expect(game.islands.m1.claimed[6]).toBe(0);
  });
  it('shows both the missing star and deferred epic after a 14-star clear at edge ' + edge, () => {
    const { labels } = noDrop(79, edge, [3,3,1,1,1,1,1,1,1], 0);
    expect(labels).toContain('本场未掉箱 · 本馆下次金箱必出史诗');
    expect(labels).toContain('本馆补 1 星可领 · 冠军网球 ×30');
  });
  it('keeps recruit news ahead of milestone hints at edge ' + edge, () => {
    const { labels, tap } = noDrop(2, edge, [7,7], 0);
    expect(labels).toEqual(expect.arrayContaining(['雷影入队','速度＋救球','回访第2关集印章']));
    expect(tap(1800,100,988+edge*.2)).toEqual(['fieldRecruit']);
  });
  for (const [losses, cmd] of [
    [1, 'assist'],
    [5, 'trial'],
  ] as const) {
    it('keeps the ' + cmd + ' action untappable during the result reveal at edge ' + edge, () => {
      const { game, tap } = setup(losses, edge,16);
      for (const ms of [0, 210, 575, 701, 840]) expect(tap(ms)).toEqual(['skipResult']);
      expect(tap(885)).toEqual([cmd]);
      expect(tap(1700)).toEqual([cmd]);
      expect(tap(1700, 633, 1490 + edge * 0.76)).toEqual(['rematch']);
      expect(game.islands.tried[16]).toBe(false);
    });
  }
  it('keeps detail controls isolated from retry and trial at edge ' + edge, () => {
    const { tap } = setup(5, edge);
    expect(tap(1800, 445, 218, true)).toEqual([]);
    expect(tap(1800, 705, 1270, true)).toEqual([]);
    expect(tap(1800, 450, 1300, true)).toEqual(['resultDetails']);
    expect(tap(1800, 622, 1495 + edge * 0.76, true)).toEqual(['resultDetails']);
  });
}

it.each([0,135])('shows the next recruit separately from progress towards a new prize at inset %i',edge=>{
  const {labels,game,tap}=noDrop(22,edge,[7,7],0);
  expect(labels).toEqual(expect.arrayContaining(['再过 7 关','夜瞳入队','再得 1 星可领 · 精良装备自选']));
  expect(game.islands.m1.claimed[2]).toBe(0);
  expect(tap(1800,763,669+edge*.12)).toEqual([]);
  expect(game.islands.cleared[2]).toBe(3);
  game.m1Result!.before=1;
  tap(1800,763,669+edge*.12);
  expect(labels).not.toContain('再过 7 关');
});
it('distinguishes the final tour cup from a recruit and keeps the new 25 star prize',()=>{
  const {labels}=noDrop(98,0,Array(8).fill(7),0);
  expect(labels).toEqual(expect.arrayContaining(['再过 1 关','巡回赛金杯','25 星可领 · 限定拖尾']));
});
