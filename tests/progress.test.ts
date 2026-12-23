import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import {
  rollSoloSeason,
  soloRank,
  soloSeasonMs,
  soloTier,
  soloTiers,
  settleSolo,
} from '../src/core/progress';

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
      if (difficulty === 1 && target === 7) expect(first).toEqual([4, 13, 22, 32, 43, 60, 79]);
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

it('does not turn losing three of every five long expert games into a top-tier run', () => {
  const tour = new Match().fresh10();
  let peak = 1000;
  for (let n = 0; n < 280; n++) {
    settleSolo(tour, 2, n % 5 < 2, performance, 2, 11);
    peak = Math.max(peak, soloRank(tour));
  }
  expect(peak).toBeLessThan(soloTiers[soloTiers.length - 2].minimum);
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
  expect(new Match(store).rank10()).toBe(2200);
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
