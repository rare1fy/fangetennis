import { describe, it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { chestTier, finishIsland, islandConfig, tourFrom } from '../src/core/islandTour';
function setup() {
  const disk = new Map<string, string>();
  return () =>
    new Match(
      {
        readStore: (k) => disk.get(k) ?? null,
        writeStore: (k, v) => {
          disk.set(k, v);
        },
      },
      undefined,
      false,
    );
}
function result(g: Match, slot: number, winner = 0) {
  g.beginActivity('island', slot);
  expect(g.mode).toBe('play');
  expect(g.activitySlot).toBe(slot);
  g.score = [0, 0];
  g.score[winner] = g.target - 1;
  g.won(winner);
  expect(g.finalPoint).toBe(true);
  g.showResult(winner);
}
describe('Island progression and reward transactions', () => {
  it('walks 100 stages, validates unlocks, drop counts and persistence', () => {
    const load = setup();
    const g = load();
    expect(islandConfig(g.islands, 1)).toBeUndefined();
    expect(islandConfig(g.islands, 10)).toBeUndefined();
    expect(islandConfig(g.islands, 60)).toBeUndefined();
    for (let i = 0; i < 100; i++) {
      result(g, i);
      finishIsland(g, true);
      expect(g.islands.boxes).toHaveLength(1);
      expect(g.islands.cleared[Math.floor(i / 10)]).toBe((i % 10) + 1);
      const tier = i % 10 === 9 ? 3 : i % 10 === 4 || i >= 60 ? 2 : 1;
      expect(chestTier(i)).toBe(tier);
      const loot = g.takeChest(0);
      expect(loot).toHaveLength(tier);
      expect(loot.every((x) => g.gear.owned.includes(x.id))).toBe(true);
      expect(g.takeChest(0)).toEqual([]);
      g.home();
    }
    const again = load();
    expect(again.islands.cleared).toEqual(Array(10).fill(10));
    expect(again.gear).toEqual(g.gear);
    expect(again.gear.shards).toBeGreaterThan(0);
  });
  it('prevents a fifth start, supports a legacy pending reward without losing any box', () => {
    const load = setup(),
      g = load();
    for (let i = 0; i < 4; i++) {
      result(g, i);
      g.home();
    }
    g.beginActivity('island', 4);
    expect(g.mode).toBe('home');
    expect(g.islands.pending).toBeNull();
    g.islands.pending = { items: [30, 1] };
    g.saveIsland();
    const again = load();
    expect(again.islands.boxes).toHaveLength(4);
    expect(again.takeChest(-1)).toHaveLength(2);
    expect(again.takeChest(-1)).toEqual([]);
    expect(load().islands.boxes).toEqual(g.islands.boxes);
    expect(islandConfig(again.islands, 4)).toBeUndefined();
    again.takeChest(0);
    expect(islandConfig(load().islands, 4)?.slot).toBe(4);
  });
  it('offers one non-destructive loan on the same stage after five losses', () => {
    const load = setup(),
      g = load(),
      owned = JSON.stringify(g.gear);
    for (let n = 0; n < 5; n++) {
      result(g, 0, 1);
      g.home();
    }
    const next = load();
    next.beginActivity('island', 0, true);
    expect(next.islandTrial).toBe(true);
    expect(next.islandGear?.three).toBe(0);
    expect(JSON.stringify(next.gear)).toBe(owned);
    const second = load();
    second.beginActivity('island', 0, true);
    expect(second.islandTrial).toBe(false);
    expect(JSON.stringify(second.gear)).toBe(owned);
  });
  it('requires main clear before elite but preserves earned legacy elite progress', () => {
    const cleared = [10, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(islandConfig(tourFrom({ cleared }), 60)).toBeUndefined();
    cleared[6] = 3;
    const save = tourFrom(tourFrom({ cleared }));
    expect(islandConfig(save, 63)?.slot).toBe(63);
    expect(islandConfig(save, 64)).toBeUndefined();
    expect(islandConfig(save, 70)).toBeUndefined();
  });
  it('does not pay on defeat, skip islands or regress on replay', () => {
    const g = setup()();
    result(g, 0, 1);
    expect(g.islands.boxes).toHaveLength(0);
    expect(g.islands.losses[0]).toBe(1);
    for (const n of [0, 1, 0]) {
      g.home();
      result(g, n);
    }
    expect(g.islands.cleared[0]).toBe(2);
    expect(tourFrom({ cleared: [2, 10], boxes: [null, { items: [91] }] })).toEqual({
      ...tourFrom(),
      m1: { ...tourFrom().m1, stars: [1, 1, ...Array(98).fill(0)] },
      cleared: [2, ...Array(9).fill(0)],
    });
  });
});
