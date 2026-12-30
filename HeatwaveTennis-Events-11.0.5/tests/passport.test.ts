import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import {
  claimRoute,
  choices,
  daysOpen,
  passportFrom,
  prizeBalls,
  prizeSteps,
  recordRoute,
  waitingPrize,
} from '../src/core/passport';
import { seasonDay } from '../src/core/m2Voyage';
import { duplicateShards } from '../src/equipment/gear';

function profile() {
  const db = new Map<string, string>();
  const load = () => {
    const g = new Match({ readStore: (k) => db.get(k) ?? null, writeStore: (k, v) => db.set(k, v) });
    g.home();
    return g;
  };
  return { load, g: load() };
}
const today = seasonDay();
function idle(g: Match) {
  g.stat = { perfect: 0, ult: 0, longest: 0, net: 0, lobs: 0, fused: 0 };
  g.score = [0, 2];
}

describe('七日航线和夺杯礼', () => {
  it('一场真实结算只记一次，未开站无法提前领取', () => {
    const { load, g } = profile();
    expect(g.islands.passport.start).toBe(0);
    g.beginActivity('island', 0);
    g.score[1] = g.target - 1;
    g.won(1);
    g.showResult(1);
    g.award10(false);
    expect(g.islands.passport.matches).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(claimRoute(g, 'week', 0, 30)).toBe(false);
    g.home();
    expect(waitingPrize(g.islands, 'week')).toBe(true);
    expect(claimRoute(g, 'week', 1, -1)).toBe(false);
    expect(claimRoute(g, 'week', 0, 60)).toBe(false);
    expect(claimRoute(g, 'week', 0, 30)).toBe(true);
    const next = load();
    expect(next.gear.owned).toContain(30);
    expect(claimRoute(next, 'week', 0, 33)).toBe(false);
    expect(next.islands.m1.balls).toBe(15);
    expect(waitingPrize(next.islands, 'week')).toBe(false);
  });
  it('断签补做、四场保底与回拨不重置；试用装备计入穿戴', () => {
    const { g } = profile();
    idle(g);
    recordRoute(g, false, today - 9);
    g.gear.slots[g.hero] = [-1, -1, -1];
    g.islands.offers.loan = { hero: g.hero, id: 60, left: 3 };
    for (let i = 0; i < 3; i++) recordRoute(g, false, today);
    expect(prizeSteps(g.islands, 'week').map((r) => r.ready)).toEqual([
      true,
      false,
      false,
      false,
      true,
      false,
      false,
    ]);
    recordRoute(g, false, today);
    expect(prizeSteps(g.islands, 'week').every((x) => x.ready)).toBe(true);
    const reloaded = passportFrom(g.islands.passport);
    expect(daysOpen(reloaded, today - 100)).toBe(7);
    expect(reloaded.matches[6]).toBe(4);
  });
  it('达成目标可以提早领，最后一站只发所选三件同套史诗', () => {
    const { g } = profile();
    idle(g);
    recordRoute(g, false, today - 6);
    g.stat.perfect = 2;
    g.stat.longest = 4;
    g.stat.ult = 1;
    g.score[0] = 2;
    recordRoute(g, true);
    recordRoute(g, true);
    expect(prizeSteps(g.islands, 'week').every((x) => x.ready)).toBe(true);
    expect(claimRoute(g, 'week', 6, 61)).toBe(false);
    expect(claimRoute(g, 'week', 6, 63)).toBe(true);
    expect(g.gear.owned.slice(-3)).toEqual([63, 64, 65]);
    expect(g.islands.m1.balls).toBe(80);
  });
  it('老存档的主岛、精英、满星分开领取，集齐后补球', () => {
    const { g, load } = profile();
    g.islands.cleared.fill(10);
    g.gear.owned = Array.from({ length: 90 }, (_, i) => i);
    expect(waitingPrize(g.islands, 'cups')).toBe(true);
    expect(claimRoute(g, 'cups', 10, -1)).toBe(false);
    expect(claimRoute(g, 'eliteCups', 7, -1)).toBe(false);
    const first = prizeSteps(g.islands, 'cups')[0];
    expect(choices(g, first)).toEqual([]);
    expect(prizeBalls(first, [])).toBe(95);
    expect(claimRoute(g, 'cups', 7, -1)).toBe(true);
    g.islands.m1.stars.fill(7);
    expect(claimRoute(g, 'eliteCups', 14, -1)).toBe(true);
    const next = load();
    expect(next.islands.m1.balls).toBe(545);
    expect(claimRoute(next, 'eliteCups', 14, -1)).toBe(false);
  });
  it('背包、心愿、碎片和领取状态作为一笔保存，出错可重试', () => {
    const { g } = profile();
    g.islands.cleared.fill(10);
    g.islands.m1.stars.fill(7);
    g.gear.owned.push(60);
    g.islands.m1.wish = 61;
    const old = JSON.stringify([g.gear, g.islands]);
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(claimRoute(g, 'cups', 10, 60)).toBe(false);
    expect(JSON.stringify([g.gear, g.islands])).toBe(old);
    g.saveIsland = save;
    expect(claimRoute(g, 'cups', 10, 60)).toBe(true);
    expect(g.gear.shards).toBe(duplicateShards[2]);
    expect(g.islands.m1.wish).toBe(-1);
    expect(g.islands.m1.balls).toBe(200);
  });
});
