import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { createCourtControls } from '../src/core/controls';
import { dailyEvent, drillLane, seasonDay, stations } from '../src/core/circuit';
const memory = () => {
  const values = new Map<string, string>();
  return {
    readStore: (key: string) => values.get(key),
    writeStore: (key: string, v: string) => values.set(key, v),
  };
};
function end(g: Match, side = 0) {
  g.score[side] = g.target - 1;
  g.ready();
  g.won(side);
  for (let i = 0; i < 60; i++) g.frame(1 / 30, 0, 0);
  expect(g.mode).toBe('end');
}
it.each([0, 1, 2])(
  'plays ten real feeds, records best for challenge %i and keeps ladder separate',
  (slot) => {
    const store = memory(),
      g = new Match(store);
    g.beginActivity('drill', slot);
    const input = createCourtControls(g, () => {
      throw Error('Unexpected manual shot');
    });
    input.touch('down', 720, 1360, 1);
    for (let i = 0; i < 2500 && g.mode === 'play'; i++) {
      const p = g.ball,
        go = g.phase === 'live' && !p.to && p.age > 0.22;
      const offset = slot === 1 ? drillLane(g.round) * 0.62 : 0;
      const dx = (go ? p.tx + offset : 0) - g.x,
        dz = (go ? Math.abs(p.tz) + 0.23 : 8) - g.z,
        r = Math.max(0.55, Math.hypot(dx, dz));
      input.touch('move', 720 + (dx / r) * 57, 1360 + (dz / r) * 57, 1);
      g.frame(1 / 30, g.joy[2], g.joy[3]);
    }
    expect(g.mode).toBe('end');
    expect(g.score[0] + g.score[1]).toBe(10);
    expect(g.score[0]).toBeGreaterThanOrEqual(8);
    expect(g.lastWin).toBe(0);
    const again = new Match(store);
    expect(again.circuit.best[slot]).toBe(g.score[0]);
    expect(again.circuit.xp[0]).toBe(again.tour.mp[0]);
    expect(again.rank10()).toBe(1000);
    expect(again.records[0]).toBe(0);
    again.equip('venue', 1);
    expect(again.courtId).toBe(1);
    again.equip('venue', 2);
    expect(again.courtId).toBe(1);
    g.replay();
    for (let i = 0; i < 2500 && g.mode === 'play'; i++) g.frame(1 / 30, 1, 0);
    expect(g.lastWin).toBe(1);
    expect(g.circuit.best[slot]).toBe(again.circuit.best[slot]);
  },
);
it('keeps stage, hero, unlocked venues and equipped shot across restart', () => {
  const store = memory(),
    g = new Match(store);
  g.beginActivity('journey', 5);
  expect(g.mode).toBe('home');
  g.equip('trail', 1);
  expect(g.circuit.colors[0]).toBe(0);
  stations.forEach(([rival, , level, event], i) => {
    g.beginActivity('journey', i);
    expect([g.opponent(), g.difficulty, g.eventId]).toEqual([rival, level, event]);
    end(g);
    expect(g.circuit.stars[i]).toBe(2);
  });
  g.home();
  g.equip('venue', 2);
  g.equip('trail', 1);
  const again = new Match(store);
  expect(again.circuit.colors[0]).toBe(1);
  expect(again.courtId).toBe(2);
  again.guided = true;
  again.startSolo();
  for (let i = 0; i < 210 && again.phase === 'ready'; i++) again.frame(1 / 30, 0, 0);
  expect(again.ball.tint).toBe('#12fff2');
});
it('saves a cup between matches and only awards a daily bonus once', () => {
  const store = memory(),
    g = new Match(store);
  g.hero = 3;
  g.beginActivity('cup');
  end(g);
  const a = new Match(store);
  a.beginActivity('cup');
  expect(a.hero).toBe(3);
  end(a);
  a.replay();
  end(a);
  expect(a.circuit.crowns).toBe(1);
  expect(a.circuit.stage).toBe(0);
  a.replay();
  end(a, 1);
  expect(a.circuit.stage).toBe(0);
  const before = a.circuit.xp[3];
  a.beginActivity('daily');
  expect(a.eventId).toBe(dailyEvent(seasonDay()));
  end(a);
  a.replay();
  end(a);
  expect(a.circuit.xp[3] - before).toBe(39);
  expect(a.rank10()).toBe(1000);
});

it('carries legacy mastery into unlocks and awards solo XP only once', () => {
  const store = memory(),
    first = new Match(store);
  first.tour.mp[0] = 40;
  first.save10();
  const g = new Match(store);
  expect(g.circuit.xp[0]).toBe(40);
  g.guided = true;
  g.startSolo();
  end(g);
  expect(g.tour.mp[0]).toBe(54);
  expect(g.circuit.xp[0]).toBe(54);
  g.home();
  g.beginActivity('drill', 1);
  g.phase = 'live';
  g.ball.tactic = '前压';
  g.ball.tx = -5;
  g.won(0);
  expect(g.score).toEqual([0, 1]);
});
