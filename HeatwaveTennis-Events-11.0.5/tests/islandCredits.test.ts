import { openWhenReady } from './chestClock';
import { describe, expect, it } from 'vitest';
import { islandKey, tourFrom } from '../src/core/islandTour';
import { Match } from '../src/core/match';

function fixture() {
  const disk = new Map<string, string>();
  const store = {
    reject: (_key: string, _value: string) => false,
    readStore: (key: string) => disk.get(key) ?? null,
    writeStore(key: string, value: string) {
      if (this.reject(key, value)) throw new Error('storage full');
      disk.set(key, value);
    },
  };
  return { disk, store, load: () => new Match(store) };
}

function win(g: Match, slot: number, hero = 0) {
  g.hero = hero;
  g.beginActivity('island', slot);
  expect(g.mode).toBe('play');
  g.score[0] = g.target - 1;
  g.won(0);
  g.showResult(0);
}

describe('Island first-clear account and character score', () => {
  it('never saves a bonus before its clear and chest, even when other keys are writable', () => {
    const { load, store } = fixture();
    const g = load();
    store.reject = (key) => key === islandKey;
    win(g, 0, 2);
    expect(g.islandDirty).toBe(true);
    expect(g.rank10()).toBe(1000);
    expect(g.reward).not.toContain('首次通关');
    store.reject = () => false;
    const restart = load();
    expect(restart.islands.cleared[0]).toBe(0);
    expect(restart.islands.boxes).toEqual([]);
    expect(restart.islands.m1.pendingScores).toEqual([]);
    expect(restart.islands.m1.stars[0]).toBe(0);
    expect(restart.rank10()).toBe(1000);
    win(restart, 0, 4);
    expect(load().rank10()).toBe(1008);
    expect(load().tour.elo).toEqual([1000, 1000, 1000, 1000, 1008, 1000]);
  });

  it('retries the original award in the same session without crediting a new hero', () => {
    const { load, store } = fixture();
    const g = load();
    store.reject = (key) => key === islandKey;
    win(g, 0, 3);
    const chest = g.islandAward;
    g.home();
    g.hero = 5;
    store.reject = () => false;
    expect(g.saveIsland()).toBe(true);
    expect(g.saveIsland()).toBe(true);
    expect(g.islandDirty).toBe(false);
    expect(load().tour.elo[3]).toBe(1008);
    expect(load().tour.elo[5]).toBe(1000);
    expect(load().islands.boxes).toEqual([chest]);
  });

  it('recovers missing tour writes after restart even if players opened chests or changed heroes', () => {
    const { load, store } = fixture();
    const g = load();
    g.islands.cleared[0] = 3;
    store.reject = (key) => key === 'tour10';
    win(g, 3, 1);
    expect(g.islandDirty).toBe(true);
    expect(g.reward).not.toContain('首次通关');
    expect(openWhenReady(g, 0)).toHaveLength(1);
    const h = load();
    expect(h.islands.cleared[0]).toBe(4);
    expect(h.islands.boxes).toHaveLength(0);
    expect(h.islands.m1.balls).toBe(5);
    win(h, 4, 5);
    win(h, 4, 0);
    expect(h.islands.m1.pendingScores).toEqual([
      { slot: 3, hero: 1 },
      { slot: 4, hero: 5 },
    ]);
    store.reject = () => false;
    const restored = load();
    expect(restored.rank10()).toBe(1020);
    expect(restored.tour.elo).toEqual([1000, 1008, 1000, 1000, 1000, 1012]);
    expect(restored.islands.boxes).toHaveLength(2);
    expect(restored.tour.islandCredits).toEqual([3, 4]);
    expect(restored.islands.m1.pendingScores).toEqual([]);
    expect(restored.islandDirty).toBe(false);
    expect(load().rank10()).toBe(1020);
  });

  it('retries only the missing score without replaying settlement, XP or a manual prize', () => {
    const { load, store } = fixture();
    const g = load();
    g.islands = tourFrom({ cleared: [4] });
    store.reject = (key) => key === 'tour10';
    win(g, 4, 2);
    const xp = g.circuit.xp[2];
    expect(g.award10(true)).toBe('');
    expect(g.circuit.xp[2]).toBe(xp);
    expect(g.rank10()).toBe(1000);
    expect(g.claimPrize(0, 5)).toBe(true);
    expect(g.islandDirty).toBe(true);
    store.reject = () => false;
    expect(g.saveIsland()).toBe(true);
    expect(g.reward).toContain('首次通关  +12');
    expect(g.islandDirty).toBe(false);
    expect(g.saveIsland()).toBe(true);
    expect(g.tour.islandCredits).toEqual([4]);
    const restored = load();
    expect(restored.rank10()).toBe(1012);
    expect(restored.circuit.xp[2]).toBe(xp);
    expect(restored.claimPrize(0, 5)).toBe(false);
    expect(restored.islands.m1.tickets).toBe(1);
    expect(restored.islands.boxes).toEqual([g.islandAward]);
  });

  it('does not pay twice if the score was saved but clearing the pending record failed', () => {
    const { load, store, disk } = fixture();
    const g = load();
    g.islands.cleared[0] = 9;
    let writes = 0;
    store.reject = (key) => key === islandKey && ++writes > 1;
    win(g, 9, 5);
    expect(g.rank10()).toBe(1020);
    expect(g.islandDirty).toBe(true);
    const interrupted = disk.get(islandKey)!;
    expect(JSON.parse(interrupted).m1.pendingScores).toEqual([{ slot: 9, hero: 5 }]);
    expect(JSON.parse(disk.get('tour10')!).islandCredits).toEqual([9]);
    expect(load().rank10()).toBe(1020);
    store.reject = () => false;
    const h = load();
    expect(h.islandDirty).toBe(false);
    expect(JSON.parse(disk.get(islandKey)!).m1.pendingScores).toEqual([]);
    expect(h.islands.boxes).toEqual([g.islandAward]);
    expect(h.tour.elo[5]).toBe(1020);
    disk.set(islandKey, interrupted);
    expect(load().rank10()).toBe(1020);
    expect(load().rank10()).toBe(1020);
  });

  it('recovers stage 100 after closing on the decisive point and claiming 60 balls while tour writes fail', () => {
    const { load, store, disk } = fixture();
    const g = load();
    g.islands = tourFrom({
      cleared: [...Array(9).fill(10), 9],
      m1: { version: 1, stars: Array(99).fill(7), claimed: Array(10).fill(63), chestSeq: 99 },
    });
    g.hero = 5;
    g.beginActivity('island', 99);
    g.stat.perfect = g.target;
    g.score[0] = g.target - 1;
    store.reject = (key) => key === 'tour10';
    g.won(0); // No showResult or home before the reload.
    expect(g.m1Result).toMatchObject({ slot: 99, after: 7, boss: true, master: true, title: 7 });
    expect(JSON.parse(disk.get(islandKey)!).m1.pendingScores).toEqual([{ slot: 99, hero: 5 }]);
    const h = load();
    expect(h.islands.boxes).toEqual([g.islandAward]);
    expect(h.islands.boxes[0].seq).toBe(100);
    expect(h.claimPrize(9, 30)).toBe(true);
    expect(openWhenReady(h, 0)).toHaveLength(3);
    expect(h.islands.m1.balls).toBe(60 + 30 + 8); // Elite star award, gold chest, mastered cup.
    expect(h.rank10()).toBe(1000);
    store.reject = () => false;
    const restored = load();
    expect(restored.islands.m1.pendingScores).toEqual([]);
    expect(restored.tour.islandCredits).toEqual([99]);
    expect(restored.tour.elo).toEqual([1000, 1000, 1000, 1000, 1000, 1020]);
    expect(restored.takeChest(0)).toEqual([]);
    expect(restored.claimPrize(9, 30)).toBe(false);
    win(restored, 99, 0);
    expect(restored.m1Result).toMatchObject({ boss: false, master: false });
    const replay = load();
    expect(replay.islands.boxes.map((box) => box.seq)).toEqual([101]);
    expect(replay.islands.m1.balls).toBe(98);
    expect(replay.tour.islandCredits).toEqual([99]);
    expect(replay.rank10()).toBe(1020);
    expect(replay.tour.elo[0]).toBe(1000);
  });

  it('settles 100 deferred first clears exactly once across 100 restarts and six heroes', () => {
    const { load, store, disk } = fixture();
    const expected = Array(6).fill(1000);
    store.reject = (key) => key === 'tour10';
    for (let slot = 0; slot < 100; slot++) {
      const g = load();
      expect(g.islands.m1.pendingScores).toHaveLength(slot);
      const hero = slot % 6;
      win(g, slot, hero);
      const stage = slot % 10;
      expected[hero] += stage === 9 ? 20 : stage === 4 || slot >= 60 ? 12 : 8;
      expect(g.rank10()).toBe(1000);
      expect(g.islandDirty).toBe(true);
      expect(openWhenReady(g, 0)).toHaveLength(g.islandAward!.items.length);
    }
    const interrupted = disk.get(islandKey)!;
    expect(JSON.parse(interrupted).m1.pendingScores).toHaveLength(100);
    store.reject = () => false;
    const recovered = load();
    expect(recovered.tour.elo).toEqual(expected);
    expect(recovered.rank10()).toBe(2088);
    expect(recovered.tour.islandCredits).toEqual(Array.from({ length: 100 }, (_, i) => i));
    expect(recovered.islands.m1.pendingScores).toEqual([]);
    expect(recovered.islands.boxes).toEqual([]);
    // Simulate losing only the final pending-list cleanup while keeping the durable receipts.
    disk.set(islandKey, interrupted);
    const again = load();
    expect(again.tour.elo).toEqual(expected);
    expect(again.rank10()).toBe(2088);
    expect(again.islands).toEqual(recovered.islands);
    expect(again.gear).toEqual(recovered.gear);
    expect(again.circuit.xp).toEqual(recovered.circuit.xp);
  });

  it('does not infer credits from historic wins or malformed entries', () => {
    const { load, disk } = fixture();
    const old = { cleared: [10, 0, 0, 0, 0, 0, 9] };
    disk.set(islandKey, JSON.stringify(old));
    expect(load().rank10()).toBe(1000);
    const islands = tourFrom(old);
    islands.m1.pendingScores = [
      { slot: 0, hero: 9 },
      { slot: 10, hero: 0 },
      { slot: 60.5, hero: 0 },
      { slot: -1, hero: 1 },
      { slot: 100, hero: 1 },
      { slot: 68, hero: 2 },
      { slot: 68, hero: 3 },
    ];
    disk.set(islandKey, JSON.stringify(islands));
    const recovered = load();
    expect(recovered.tour.elo).toEqual([1000, 1000, 1012, 1000, 1000, 1000]);
    expect(recovered.tour.islandCredits).toEqual([68]);
    disk.set(islandKey, JSON.stringify(islands));
    disk.set('tour10', JSON.stringify({ ...recovered.tour, islandCredits: [-1, 68, 68, 68.5, '68', 100] }));
    expect(load().tour.islandCredits).toEqual([68]);
    expect(load().rank10()).toBe(1012);
  });
});
