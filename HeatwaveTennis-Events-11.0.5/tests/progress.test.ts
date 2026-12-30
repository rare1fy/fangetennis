import { openWhenReady } from './chestClock';
import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { rollSoloSeason, soloRank, soloSeasonMs, soloTier, soloTiers, settleSolo } from '../src/core/progress';

const performance = { perfect: 10, longest: 17 };
const memory = (initial: object) => {
  const values = new Map([['tour10', JSON.stringify(initial)]]);
  return {
    readStore: (key: string) => values.get(key),
    writeStore: (key: string, value: string) => values.set(key, value),
  };
};

it('makes every displayed tier reachable with any single hero in every solo format', () => {
  const game = new Match();
  expect(soloTiers.length).toBe(game.levels10.length);
  for (const difficulty of [0, 1, 2]) {
    for (const target of [5, 7, 11]) {
      const first = [];
      for (const hero of [0, 1, 2, 3, 4, 5]) {
        const tour = game.fresh10();
        let tier = 0;
        const promotions = [];
        for (let n = 1; n <= 280 && tier < soloTiers.length - 1; n++) {
          const { old, delta, label } = settleSolo(tour, hero, true, performance, difficulty, target);
          if (delta <= 0 || soloRank(tour) !== old + delta) throw Error('A win was lost');
          const next = soloTier(soloRank(tour));
          if (next > tier) {
            expect(next).toBe(tier + 1);
            expect(label).toContain(game.levels10[next]);
            promotions.push(n);
            tier = next;
          }
        }
        expect(tier).toBe(soloTiers.length - 1);
        expect(tour.games.filter(Boolean)).toHaveLength(1);
        if (hero === 0) first.push(...promotions);
        else expect(promotions).toEqual(first);
      }
      if (difficulty === 1 && target === 7) expect(first).toEqual([3, 7, 12, 19, 28]);
    }
  }
});

it('rewards longer matches and tougher opponents, protects bronze, and tracks lifetime stats on losses', () => {
  const game = new Match();
  const wins = (target: number, difficulty: number) =>
    settleSolo(game.fresh10(), 1, true, performance, difficulty, target);
  expect(wins(5, 1).delta).toBeLessThan(wins(7, 1).delta);
  expect(wins(7, 1).delta).toBeLessThan(wins(11, 1).delta);
  expect(wins(7, 0).delta).toBeLessThan(wins(7, 1).delta);
  expect(wins(7, 1).delta).toBeLessThan(wins(7, 2).delta);
  expect(wins(5, 1).xp).toBeLessThan(wins(11, 1).xp);
  const t = game.tour;
  const loss = settleSolo(t, 3, false, performance, 1, 7);
  expect(loss.delta).toBe(0);
  expect(t.mp[3]).toBeGreaterThan(0);
  expect(t.perfect[3]).toBe(10);
  expect(t.best).toBe(17);
  expect(t.wins[3]).toBe(0);
  t.soloScore = 1600;
  t.elo[3] = 958;
  expect(settleSolo(t, 3, false, performance, 1, 7).delta).toBeLessThan(0);
  expect(t.elo[3]).toBe(958);
});

it('keeps a 20% win rate below the top tier, even in long expert games', () => {
  const tour = new Match().fresh10();
  let peak = 1000;
  for (let n = 0; n < 280; n++) {
    settleSolo(tour, 2, n % 5 < 1, performance, 2, 11);
    peak = Math.max(peak, soloRank(tour));
  }
  expect(peak).toBeLessThan(soloTiers[soloTiers.length - 1].minimum);
});

it('imports the old weighted rating once and makes specialization and rotation progress equally', () => {
  const legacy = new Match().fresh10();
  legacy.elo = [1000, 1000, 1000, 1720, 1000, 1000];
  const store = memory(legacy);
  const main = new Match(store);
  const rotation = new Match(memory(legacy));
  expect(main.rank10()).toBe(1252);
  for (const g of [main, rotation]) {
    g.target = 7;
    g.difficulty = 1;
    g.play();
  }
  for (let n = 0; n < 120; n++) {
    main.hero = 3;
    rotation.hero = n % 6;
    main.award10(n % 4 !== 3);
    rotation.award10(n % 4 !== 3);
    expect(main.rank10()).toBe(rotation.rank10());
  }
  const restored = new Match(store);
  expect(restored.rank10()).toBe(main.rank10());
  expect(restored.tour.appearances).toEqual([0, 0, 0, 120, 0, 0]);
  expect(restored.tour.wins[3]).toBe(90);
  restored.tour.elo.fill(1000);
  expect(restored.rank10()).toBe(main.rank10());
});

it('resets only seasonal measures once and persists the result before another match', () => {
  const t = new Match().tour;
  settleSolo(t, 4, true, performance, 1, 7);
  t.soloScore = 2000;
  const start = t.start;
  expect(rollSoloSeason(t, start + soloSeasonMs - 1)).toBe(false);
  expect(rollSoloSeason(t, start + soloSeasonMs)).toBe(true);
  expect(t.history).toEqual([2000]);
  expect(soloRank(t)).toBe(1700);
  expect(t.games[4]).toBe(0);
  expect(t.appearances[4]).toBe(1);
  expect(t.wins[4]).toBe(1);
  expect(t.perfect[4]).toBe(10);
  expect(t.mp[4]).toBeGreaterThan(0);
  t.soloScore = 5000;
  t.start = Date.now() - soloSeasonMs;
  const store = memory(t);
  expect(new Match(store).rank10()).toBe(1700);
  expect(JSON.parse(store.readStore('tour10')).history).toEqual([5000, 2000]);
  expect(new Match(store).tour.history).toEqual([5000, 2000]);
});

it('keeps practice, tutorials, exhibition and network results out of the solo season', () => {
  for (const mode of [{ training: 9 }, { lesson: 1 }, { demo10: 4 }, { versus: true }, { net: true }]) {
    const game = new Match();
    game.play();
    Object.assign(game, mode);
    const before = JSON.stringify(game.tour);
    game.award10(true);
    expect(JSON.stringify(game.tour)).toBe(before);
  }
});
it('shares six rank thresholds, protects current solo tier and preserves legacy ratings', () => {
  const game = new Match();
  expect(game.levels10).toHaveLength(6);
  for (const [tier, t] of soloTiers.entries()) {
    game.tour.soloScore = t.minimum;
    expect(soloTier(t.minimum)).toBe(tier);
    expect(settleSolo(game.tour, 0, false, performance, 1, 7).delta).toBe(0);
    expect(settleSolo(game.tour, 0, true, performance, 1, 7).delta).toBe(t.win);
    expect(settleSolo(game.tour, 0, false, performance, 1, 7).delta).toBe(t.loss ? -t.loss : 0);
  }
  game.tour.soloScore = 2680;
  expect(new Match(memory(game.tour)).rank10()).toBe(2680);
});

it('awards island score only on a verified advance, once across heroes and reloads', () => {
  const store = memory(new Match().fresh10());
  for (const [slot, grant] of [
    [0, 8],
    [4, 12],
    [9, 20],
  ]) {
    const game = new Match(store);
    game.home();
    while (game.islands.boxes.length) openWhenReady(game, 0);
    game.islands.cleared[0] = slot;
    game.hero = 0;
    const start = game.rank10();
    const personal = game.tour.elo[0];
    game.beginActivity('island', slot);
    game.score[1] = game.target - 1;
    game.won(1);
    game.showResult(1);
    expect(game.rank10()).toBe(start);
    expect(game.award10(true)).not.toContain('首次通关');
    expect(game.islands.boxes).toHaveLength(0);
    game.beginActivity('island', slot);
    game.score[0] = game.target - 1;
    game.won(0);
    game.showResult(0);
    expect(game.reward).toContain('首次通关');
    expect(game.rank10()).toBe(start + grant);
    expect(game.tour.elo[0]).toBe(personal + grant);
    game.award10(true);
    expect(game.rank10()).toBe(start + grant);
    expect(game.islands.boxes).toHaveLength(1);
    const reloaded = new Match(store);
    reloaded.home();
    reloaded.hero = 1;
    reloaded.beginActivity('island', slot);
    reloaded.score[0] = reloaded.target - 1;
    reloaded.won(0);
    reloaded.showResult(0);
    expect(reloaded.reward).not.toContain('首次通关');
    expect(reloaded.islands.boxes).toHaveLength(2);
    expect(reloaded.rank10()).toBe(start + grant);
  }
});
