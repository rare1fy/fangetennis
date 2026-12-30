import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { islandConfig, islandKey, stageInfo, tourFrom, unlocked } from '../src/core/islandTour';
import { exclusiveGoods } from '../src/core/m1Cosmetics';
import { goalsFor, prizeFor, settleM1, starCount, unlockedPrize } from '../src/core/m1';

function fixture(initial: unknown = {}) {
  const data = new Map([[islandKey, JSON.stringify(initial)]]);
  const store = {
    readStore: (key: string) => data.get(key) ?? null,
    writeStore: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  const load = () => {
    const g = new Match(store);
    g.home();
    return g;
  };
  return { load, store };
}

function decide(g: Match, side: 0 | 1, loser = 1) {
  g.score[side] = g.target - 1;
  g.score[1 - side] = loser;
  g.won(side);
  expect(g.finalPoint).toBe(true);
  g.showResult(side);
}

describe('Island save migration and star ownership', () => {
  it('restores old wins, trophies and pending choices without reissuing boxes or star payouts', () => {
    const old = {
      cleared: [10, 10, 10, 10, 10, 10, 10, 3],
      boxes: [0, 1, 2, 3].map((id) => ({ items: [id] })),
      pending: { items: [52] },
    };
    const { load } = fixture(old);
    const g = load(),
      m = g.islands.m1;
    expect(m.stars).toEqual([...Array(73).fill(1), ...Array(27).fill(0)]);
    expect(m.owned).toEqual(
      expect.arrayContaining(['skin-9', 'skin-7', 'skin-10', 'skin-11', 'skin-6', 'skin-8', 'frame-gold']),
    );
    expect(m.stickers).toEqual([]);
    expect(m.balls).toBe(0);
    expect(unlockedPrize(m, 0)).toEqual([0, 5, 10]);
    expect(unlockedPrize(m, 6)).toEqual([5, 10]);
    expect(g.saveIsland()).toBe(true);
    expect(load().islands).toEqual(g.islands);
    expect(g.islands.boxes).toEqual(old.boxes);
    expect(g.islands.pending).toEqual(old.pending);
  });

  it('rejects forged route data and does not turn a legacy elite unlock into a shortcut', () => {
    const cleared = [10, 0, 10, 10, 10, 10, 10, 10, 10, 10];
    expect(tourFrom({ cleared: { 0: 10 } }).cleared).toEqual(Array(10).fill(0));
    for (const legacy of [undefined, { 0: true }, [1], ['true']]) {
      const save = tourFrom({ cleared, legacy, m1: { version: 1 } });
      expect(save.cleared).toEqual([10, ...Array(9).fill(0)]);
      expect(unlocked(save, 6)).toBe(false);
    }
    const save = tourFrom({ cleared });
    expect(save.cleared).toEqual([10, 0, 0, 0, 0, 0, 10, 0, 0, 0]);
    expect(unlocked(save, 6)).toBe(true);
    expect(unlocked(save, 7)).toBe(false);
    expect(tourFrom(save)).toEqual(save);
  });

  it('does not infer victories, rewards, unlocked stages or wear slots from corrupt fields', () => {
    const save = tourFrom({
      cleared: [1, 10, -1, 2.5, 10],
      losses: [0, 3, 5, ...Array(97).fill(5)],
      m1: {
        stars: Array(100).fill(7),
        claimed: Array(10).fill(63),
        firstPick: [true],
        balls: -1,
        streak: 2.5,
        goldMiss: 5,
        owned: ['skin-99', 'sticker-1', 'trail-star', 'trail-star', {}],
        stickers: [47, 48, 48, 81, -1, '51'],
        wear: { ball: 'trail-star', trail: 'trail-star', frame: 'frame-summer' },
      },
    });
    const m = save.m1;
    expect(m.stars).toEqual([7, 6, ...Array(98).fill(0)]);
    expect(m.claimed).toEqual([1, ...Array(9).fill(0)]);
    expect(m.firstPick[0]).toBe(false);
    expect(m.owned).toEqual(['trail-star']);
    expect(m.stickers).toEqual([47, 48]);
    expect(m.wear).toEqual({ trail: 'trail-star' });
    expect([m.balls, m.streak, m.goldMiss]).toEqual([0, 0, 0]);
    expect(islandConfig(save, 2)).toBeUndefined();
    expect(tourFrom(save)).toEqual(save);
    expect(tourFrom({ m1: { stars: [7], claimed: [63] } }).m1).toEqual(tourFrom().m1);
  });

  it('keeps both loss stars after reload and adds only the missing win on replay', () => {
    const { load } = fixture({ cleared: [2] });
    const g = load();
    g.beginActivity('island', 2);
    expect(settleM1(g, true)).toBe(false);
    g.stat.perfect = 2;
    g.stat.longest = 4;
    g.court.opportunities = g.court.successes = 1;
    decide(g, 1);
    expect(g.m1Result).toMatchObject({ before: 0, earned: 6, after: 6, title: -1 });
    const h = load();
    expect(h.islands.m1.stars[2]).toBe(6);
    expect(islandConfig(h.islands, 3)).toBeUndefined();
    h.beginActivity('island', 2);
    h.court.opportunities = 1;
    decide(h, 0);
    expect(h.m1Result).toMatchObject({ before: 6, earned: 1, after: 7 });
    expect(settleM1(h, true)).toBe(false);
    expect(load().islands.m1.stars[2]).toBe(7);
    expect(islandConfig(load().islands, 3)).toBeDefined();
  });
});

describe('M1 one-time rewards', () => {
  it('offers every crossed threshold independently and restores all 300 stars / exclusive items', () => {
    const { load } = fixture({ cleared: Array(10).fill(10), m1: { stars: Array(100).fill(7) } });
    const g = load();
    for (let gym = 0; gym < 10; gym++) {
      expect(starCount(g.islands.m1, gym)).toBe(30);
      const prizes = gym === 0 ? [0, 5, 10, 15, 20, 25, 30] : [5, 10, 15, 20, 25, 30];
      expect(unlockedPrize(g.islands.m1, gym)).toEqual(prizes);
      for (const threshold of prizes.reverse()) {
        if (prizeFor(gym, threshold).kind === 'gear') {
          expect(g.claimPrize(gym, threshold)).toBe(false);
          expect(g.claimPrize(gym, threshold, 3)).toBe(false);
        }
        expect(g.claimPrize(gym, threshold, 0)).toBe(true);
        expect(g.claimPrize(gym, threshold, 1)).toBe(false);
      }
      expect(unlockedPrize(load().islands.m1, gym)).toEqual([]);
    }
    const h = load();
    expect(h.islands.m1.balls).toBe(10 * 30 + 4 * 60);
    expect(h.islands.m1.tickets).toBe(10);
    expect(h.islands.m1.owned.sort()).toEqual(exclusiveGoods.filter(q => !q.id.endsWith('-tide') && q.id !== 'frame-legend').map((item) => item.id).sort());
    expect(h.gear).toEqual(g.gear);
    expect(h.islands.m1.claimed).toEqual(Array(10).fill(63));
  });

  it('keeps a valid first clear and master honor distinct across replay, including losses', () => {
    const { load } = fixture({ cleared: [9], m1: { stars: [3, ...Array(8).fill(7)] } });
    const g = load();
    g.beginActivity('island', 9);
    g.stat.perfect = 9;
    g.stat.longest = 9;
    decide(g, 0);
    expect(g.m1Result).toMatchObject({ boss: true, master: false, title: 5 });
    expect(g.claimPrize(0, 0, 1)).toBe(true);
    const h = load();
    h.beginActivity('island', 0);
    h.stat.perfect = 1;
    decide(h, 1);
    expect(h.m1Result).toMatchObject({ boss: false, master: true, title: -1 });
    expect(h.claimPrize(0, 30)).toBe(true);
    h.beginActivity('island', 9);
    decide(h, 0);
    expect(h.m1Result).toMatchObject({ boss: false, master: false });
    expect(h.claimPrize(0, 0, 2)).toBe(false);
    expect(load().islands.m1.tickets).toBe(1);
  });

  it('reserves the grand title for the last missing gym on a legacy route', () => {
    const g = fixture({ cleared: [10, 10, 10, 10, 0, 0, 10, 10, 10, 9] }).load();
    g.beginActivity('island', 99);
    decide(g, 0);
    expect(g.m1Result).toMatchObject({ boss: true, title: 5 });
    g.islands.cleared[4] = 10;
    g.islands.cleared[5] = 9;
    g.beginActivity('island', 59);
    decide(g, 0);
    expect(g.m1Result).toMatchObject({ boss: true, title: 7 });
  });

  it('rolls back balances, gear, claims, wishes and chest order on rejected and throwing saves', () => {
    const { load } = fixture({
      cleared: [10],
      m1: { stars: Array(10).fill(7), wish: 36 },
      boxes: [{ items: [5], seq: 1 }],
    });
    const g = load();
    const initial = JSON.stringify([g.islands, g.gear]);
    const save = g.saveIsland.bind(g);
    for (const reject of [
      () => false,
      () => {
        throw new Error('quota');
      },
    ]) {
      g.saveIsland = reject;
      for (const threshold of [0, 5, 10, 15, 20, 25, 30]) expect(g.claimPrize(0, threshold, 0)).toBe(false);
      expect(g.takeChest(0)).toEqual([]);
      expect(JSON.stringify([g.islands, g.gear])).toBe(initial);
    }
    g.saveIsland = save;
    expect(g.claimPrize(0, 0, 0)).toBe(true);
    expect(g.claimPrize(0, 15)).toBe(true);
    expect(g.islands.m1.wish).toBe(-1);
    expect(load().claimPrize(0, 0, 0)).toBe(false);
    expect(load().claimPrize(0, 15)).toBe(false);
    expect(load().islands.m1.balls).toBe(30);
  });

  it('retries the same finishing award when storage recovers, without rerolling it', () => {
    const { load, store } = fixture();
    const g = load(),
      write = store.writeStore;
    g.beginActivity('island', 0);
    store.writeStore = () => {
      throw new Error('disk full');
    };
    decide(g, 0);
    expect(g.islandDirty).toBe(true);
    const box = g.islandAward;
    expect(g.islands.boxes).toEqual([box]);
    expect(load().islands.cleared[0]).toBe(0);
    store.writeStore = write;
    expect(g.saveIsland()).toBe(true);
    expect(g.islandDirty).toBe(false);
    expect(load().islands.boxes).toEqual([box]);
    expect(load().islands.m1.stars[0]).toBe(g.islands.m1.stars[0]);
  });
});

describe('M1 match objectives', () => {
  it('offers two distinct achievable skills on every stage, independent of the win', () => {
    const ids = new Set<string>();
    const g = fixture().load();
    for (let slot = 0; slot < 100; slot++) {
      const info = stageInfo(slot),
        goals = goalsFor(slot);
      expect(new Set(goals.map((v) => v.key)).size).toBe(3);
      expect(goals[0].key).toBe('win');
      for (const goal of goals) {
        expect(goal.min).toBeGreaterThan(0);
        expect(goal.min).toBeLessThanOrEqual(goal.key === 'score' ? info.length - 1 : info.length);
        ids.add(goal.id);
      }
      g.islands = tourFrom({
        cleared: Array.from({ length: 10 }, (_, i) => Math.max(0, Math.min(10, slot - i * 10))),
      });
      g.beginActivity('island', slot);
      g.stat.perfect = goals.find((v) => v.key === 'perfect')?.min ?? 0;
      g.stat.longest = goals.find((v) => v.key === 'longest')?.min ?? 0;
      if (g.court) g.court.opportunities = g.court.successes = goals[2].min;
      decide(g, 1, goals.find((v) => v.key === 'score')?.min ?? 0);
      expect(g.m1Result?.after).toBe(6);
      g.home();
    }
    expect(ids.size).toBe(300);
  });
  it('lets a shutout satisfy the rally goal without feeding the AI', () => {
    const g = fixture({ cleared: [1] }).load();
    g.beginActivity('island', 1);
    decide(g, 0, 0);
    expect(g.m1Result).toMatchObject({ after: 7, title: 1 });
  });
  it('requires a winning player fusion on the actual last shot', () => {
    for (const kind of ['winner', 'reply', 'next', 'loss', 'ordinary']) {
      const g = fixture().load();
      g.beginActivity('island', 0);
      g.phase = 'live';
      const d = g.growth[0];
      d.level = kind === 'ordinary' ? 1 : 2;
      d.perks = [1];
      d.meter = 1;
      d.perfect = 2;
      g.energy[0] = kind === 'ordinary' ? 0 : 4;
      g.ball.z = 9;
      g.fire(0, 2, 0.2);
      expect(g.m1LastFused).toBe(kind !== 'ordinary');
      if (kind === 'reply') {
        g.fire(1, 1, 0.2);
        g.fire(0, 1, 0.2);
      }
      if (kind === 'next') g.ready();
      if (kind === 'loss') g.fire(1, 1, 0.2);
      decide(g, kind === 'loss' ? 1 : 0);
      expect(g.m1Result.title === 2).toBe(kind === 'winner');
    }
  });
});
