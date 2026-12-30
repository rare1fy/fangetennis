import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { seasonDay } from '../src/core/circuit';
import { islandKey, tourFrom } from '../src/core/islandTour';
import { ignoreEncounter, openVoyage, voyageBoard, type VoyageCard } from '../src/core/m2Voyage';
import { Match } from '../src/core/match';

const midnight = Date.UTC(2026, 11, 30, 16);
const dayMs = 86_400_000;
let now: number;
beforeEach(() => {
  now = midnight;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

function fixture(cleared = 5) {
  const disk = new Map<string, string>();
  disk.set(islandKey, JSON.stringify({ cleared: Array(cleared).fill(10) }));
  const store = {
    blocked: false,
    readStore: (key: string) => disk.get(key) ?? null,
    writeStore(key: string, value: string) {
      if (this.blocked && key === islandKey) throw new Error('full');
      disk.set(key, value);
    },
  };
  const load = () => new Match(store);
  return { g: load(), load, store };
}

function launch(g: Match, card: VoyageCard) {
  g.beginActivity(card.kind, card.slot);
  expect(g.mode).toBe('play');
  expect(g.special).toEqual(card);
  expect(g.court?.kinds).toEqual(card.kinds);
  expect(g.eventId).toBe(-1);
  expect(g.opponent()).toBe(card.rival);
  expect(g.target).toBe(card.length);
  expect(g.islandGear).toBeNull();
  expect(g.tourAI).toBeNull();
}

function finish(g: Match, side = 0) {
  expect(g.mode).toBe('play');
  g.score[side] = g.target - 1;
  g.ready();
  g.won(side);
  expect(g.finalPoint).toBe(true);
  g.showResult(side);
}

function sail(g: Match, n: number) {
  for (let i = 0; i < n; i++) {
    g.beginActivity('island', 0);
    finish(g, 1);
  }
}

it('unlocks on the second and fifth boss clear, never via a grandfathered elite clear', () => {
  const legacy = tourFrom({ cleared: [10, 9, 0, 0, 0, 0, 10] });
  expect(voyageBoard(legacy)).toMatchObject({ special: null, revenge: null, encounter: null });
  const { g } = fixture(1);
  g.beginActivity('special', seasonDay() * 10);
  expect(g.mode).toBe('home');
  g.islands.cleared[1] = 9;
  g.beginActivity('island', 19);
  finish(g);
  expect(voyageBoard(g.islands).special).toBeTruthy();
  expect(voyageBoard(g.islands).revenge).toBeNull();
  g.islands.cleared.splice(2, 3, 10, 10, 9);
  g.beginActivity('island', 49);
  finish(g);
  expect(voyageBoard(g.islands).revenge).toBeTruthy();
});

it('rotates all six courts offline, with two different guest courts in a revenge match', () => {
  const { g, load } = fixture();
  const kinds = new Set<string>();
  for (let i = 0; i < 6; i++, now += dayMs) {
    const board = voyageBoard(g.islands);
    expect(voyageBoard(load().islands)).toEqual(board);
    const { special, revenge } = board;
    kinds.add(special.kinds[0]);
    expect(new Set(revenge.kinds).size).toBe(2);
    expect(revenge.kinds).not.toContain(['lava', 'boost', 'ice', 'wind', 'phantom'][revenge.rival]);
    expect(g.islands.cleared[revenge.rival]).toBe(10);
    expect(revenge.length).toBe(5);
    expect(special.length).toBe(3);
    launch(g, special);
    g.home();
    launch(g, revenge);
    g.home();
  }
  expect(kinds.size).toBe(6);
});

it.each(['special', 'revenge'] as const)('keeps %s independent of chests, gear, mastery and club first wins', kind => {
  const { g, load } = fixture();
  g.islands.boxes = Array.from({ length: 4 }, () => ({ items: [2] }));
  g.islands.pending = { items: [5] };
  g.islands.m1.party = g.islands.m1.aurora = 3;
  g.islands.losses[50] = 5;
  const snapshot = () => JSON.stringify({
    ...g.islands, voyage: null, m1: { ...g.islands.m1, balls: null },
    gear: g.gear, club: g.circuit, tour: g.tour, records: g.records, book: g.playerBook,
  });
  const before = snapshot();
  launch(g, voyageBoard(g.islands)[kind]);
  g.award10(true);
  expect(g.islands.m1.balls).toBe(0);
  finish(g, 1);
  expect(g.islands.m1.balls).toBe(0);
  g.replay();
  finish(g);
  expect(g.milestone).toContain('+5');
  g.award10(true);
  expect(g.islands.m1.balls).toBe(5);
  expect(g.islandAward).toBeNull();
  expect(g.m1Result).toBeNull();
  expect(snapshot()).toEqual(before);
  const h = load();
  const card = voyageBoard(h.islands)[kind];
  expect(card.claimed).toBe(true);
  launch(h, card);
  finish(h);
  expect(h.islands.m1.balls).toBe(5);
  expect(h.milestone).toContain('已领');
  h.beginActivity('daily');
  finish(h);
  expect(h.circuit.daily).toBe(seasonDay());
  expect(h.circuit.xp[h.hero]).toBe(27);
  expect(h.islands.m1.balls).toBe(5);
  expect(h.court).toBeNull();
});

it('locks the offer at launch, rejects stale clicks, and retains receipts after rollback', () => {
  now--;
  const { g, load } = fixture();
  const old = voyageBoard(g.islands).special;
  launch(g, old);
  g.pauseGame();
  now++;
  g.play(false);
  finish(g);
  expect(g.islands.m1.balls).toBe(5);
  g.home();
  g.beginActivity(old.kind, old.slot);
  expect(g.mode).toBe('home');
  const next = voyageBoard(g.islands).special;
  expect(next.day).toBe(old.day + 1);
  expect(next.claimed).toBe(false);
  launch(g, next);
  now -= 3 * dayMs;
  finish(g);
  const h = load();
  const rolled = voyageBoard(h.islands).special;
  expect(rolled).toEqual({ ...next, claimed: true });
  launch(h, rolled);
  finish(h);
  expect(h.islands.m1.balls).toBe(10);
  now = midnight + dayMs;
  expect(voyageBoard(h.islands).special.claimed).toBe(false);
});

it('keeps a viewed board across a clock rollback without rewriting on every frame', () => {
  const { g, load } = fixture();
  const save = vi.spyOn(g, 'saveIsland');
  const first = openVoyage(g);
  expect(openVoyage(g)).toEqual(first);
  expect(save).toHaveBeenCalledTimes(1);
  now += dayMs;
  const second = openVoyage(g);
  expect(second.day).toBe(first.day + 1);
  expect(save).toHaveBeenCalledTimes(2);
  now -= 2 * dayMs;
  expect(openVoyage(g)).toEqual(second);
  expect(save).toHaveBeenCalledTimes(2);
  expect(openVoyage(load())).toEqual(second);
  launch(g, second.special);
  now += 3 * dayMs;
  openVoyage(g);
  expect(save).toHaveBeenCalledTimes(2);
  finish(g);
  expect(load().islands.m1.balls).toBe(5);
});

it('only counts valid island finishes once, including losses, replays and sailing across days', () => {
  const { g, load } = fixture(0);
  const initial = voyageBoard(g.islands).remaining;
  g.beginActivity('island', 0);
  g.home();
  g.beginActivity('daily');
  finish(g);
  expect(voyageBoard(g.islands).remaining).toBe(initial);
  g.beginActivity('island', 0);
  finish(g);
  g.award10(true);
  expect(voyageBoard(g.islands).remaining).toBe(initial - 1);
  now += dayMs;
  const h = load();
  sail(h, initial - 1);
  expect(voyageBoard(h.islands).encounter).toBeTruthy();
  expect(voyageBoard(load().islands)).toEqual(voyageBoard(h.islands));
});

it('limits appearances to three including ignored or replaced encounters and never blocks sailing', () => {
  const { g, store, load } = fixture();
  const gaps: number[] = [];
  let first: VoyageCard;
  for (let i = 1; i <= 3; i++) {
    const gap = voyageBoard(g.islands).remaining;
    gaps.push(gap);
    sail(g, gap - 1);
    expect(voyageBoard(g.islands).count).toBe(i - 1);
    sail(g, 1);
    g.home();
    const card = voyageBoard(g.islands).encounter;
    if (i === 1) first = card;
    if (i === 2) {
      expect(ignoreEncounter(g, first.slot)).toBe(false);
      g.beginActivity('encounter', first.slot);
      expect(g.mode).toBe('home');
      store.blocked = true;
      expect(ignoreEncounter(g, card.slot)).toBe(false);
      store.blocked = false;
      expect(ignoreEncounter(g, card.slot)).toBe(true);
      expect(voyageBoard(load().islands).encounter).toBeNull();
    }
  }
  expect(gaps.sort()).toEqual([3, 4, 5]);
  const last = voyageBoard(g.islands).encounter;
  sail(g, 6);
  expect(voyageBoard(g.islands)).toMatchObject({ count: 3, remaining: 0, encounter: last });
  now += dayMs;
  expect(voyageBoard(load().islands)).toMatchObject({ count: 0, encounter: null });
});

it('caps a perfect activity day at 46 balls plus one ticket and skips repeat, stale or wrong-kind claims', () => {
  const { g, load } = fixture();
  const board = voyageBoard(g.islands);
  g.beginActivity('revenge', board.special.slot);
  expect(g.mode).toBe('home');
  for (const card of [board.special, board.revenge]) {
    launch(g, card);
    finish(g);
  }
  for (let i = 1; i <= 3; i++) {
    sail(g, voyageBoard(g.islands).remaining);
    const offer = voyageBoard(g.islands).encounter;
    launch(g, offer);
    finish(g, 1);
    expect(voyageBoard(g.islands).encounter).toEqual(offer);
    g.replay();
    finish(g);
    g.award10(true);
    g.replay();
    expect(g.mode).toBe('end');
    expect(voyageBoard(g.islands).encounter).toBeNull();
    expect(offer.length).toBe(3);
    expect(offer.balls).toBe([8,12,16][i-1]);
    expect(load().islands.m1.balls).toBe([18,30,46][i-1]);
    expect(load().islands.m1.tickets).toBe(i === 3 ? 1 : 0);
  }
  sail(g, 10);
  expect(load().islands.m1.balls).toBe(46);
  expect(voyageBoard(g.islands)).toMatchObject({ remaining: 0, count: 3, encounter: null });
});

it('can play an encounter with four boxes and a pending legacy box while the mainline stays blocked', () => {
  const { g, load } = fixture();
  sail(g, voyageBoard(g.islands).remaining);
  g.home();
  g.islands.boxes = Array.from({ length: 4 }, () => ({ items: [11] }));
  g.islands.pending = { items: [13] };
  const offer = voyageBoard(g.islands).encounter;
  g.beginActivity('island', 0);
  expect(g.mode).toBe('home');
  launch(g, offer);
  finish(g);
  const h = load();
  expect(h.islands.boxes).toEqual(g.islands.boxes);
  expect(h.islands.pending).toEqual(g.islands.pending);
  expect(h.islands.m1.balls).toBe(8);
  expect(voyageBoard(h.islands).encounter).toBeNull();
  h.beginActivity('island', 0);
  expect(h.mode).toBe('home');
});

it('retries a failed wallet write with the same receipt, never a second reward', () => {
  const { g, store, load } = fixture();
  launch(g, voyageBoard(g.islands).special);
  store.blocked = true;
  finish(g);
  expect(g.islandDirty).toBe(true);
  expect(load().islands.m1.balls).toBe(0);
  expect(voyageBoard(load().islands).special.claimed).toBe(false);
  store.blocked = false;
  g.award10(true);
  expect(g.saveIsland()).toBe(true);
  expect(g.saveIsland()).toBe(true);
  expect(load().islands.m1.balls).toBe(5);
  expect(voyageBoard(load().islands).special.claimed).toBe(true);
});

it('sanitizes a damaged counter without reopening paid slots or discarding the old save', () => {
  const old = { cleared: [10, 10], boxes: [{ items: [3] }], m1: { balls: 8 } };
  const save = tourFrom({ ...old, voyage: { day: seasonDay(), count: 0, paid: 9, open: true, remaining: -5 } });
  expect(save.m1.balls).toBe(8);
  expect(save.boxes).toEqual(old.boxes);
  expect(voyageBoard(save)).toMatchObject({ count: 3, remaining: 0, encounter: null, special: { claimed: true } });
  const bad = tourFrom({ ...old, voyage: { day: 'invalid', count: -1 } });
  expect(voyageBoard(bad)).toEqual(voyageBoard(tourFrom(old)));
});

it('plays all six characters through the three activity types without borrowing club or mainline draws', () => {
  let seed = 89239;
  vi.spyOn(Math, 'random').mockImplementation(
    () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  );
  for (let hero = 0; hero < 6; hero++, now += dayMs) {
    const { g } = fixture();
    g.hero = hero;
    sail(g, voyageBoard(g.islands).remaining);
    const { special, encounter, revenge } = voyageBoard(g.islands);
    const draws = JSON.stringify(g.draws);
    const xp = g.circuit.xp.slice();
    for (const card of [special, encounter, revenge]) {
      launch(g, card);
      const before = g.islands.m1.balls;
      for (let i = 0; i < 24000 && g.mode !== 'end'; i++) {
        const dx = g.ball.to === 0 ? g.ball.tx - g.x : -g.x;
        g.frame(0.032, Math.abs(dx) < 0.4 ? 0 : Math.sign(dx), 0);
        if (g.phase === 'live' && !Number.isFinite(g.x + g.z + g.ai + g.ball.x + g.ball.z + g.ball.h))
          throw new Error('Invalid flight in ' + card.title);
      }
      expect(g.mode).toBe('end');
      expect(g.eventId).toBe(-1);
      expect(g.islands.m1.balls).toBe(before + (g.lastWin === 0 ? card.balls : 0));
      expect(g.islands.boxes).toEqual([]);
      expect(g.circuit.xp).toEqual(xp);
      expect(JSON.stringify(g.draws)).toBe(draws);
    }
  }
}, 30000);
