import { afterEach, describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { islandKey, tourFrom } from '../src/core/islandTour';
import { roomSpeed } from '../src/core/movement';
import {
  ArenaPlay, arenaFrom, arenaLength, arenaRival, arenaSlot, arenaWeek, cards, choices, eligible,
  nextArena, openArena, pickCard, retire, revive, settleArena, themes, weekEnds,
} from '../src/core/m3Arena';
import { runOffer, sponsor } from '../src/platform/rewarded';

function fixture(gyms = 6) {
  const disk = new Map<string, string>();
  const store = {
    readStore: (key: string) => disk.get(key) ?? null,
    writeStore: (key: string, value: string) => { disk.set(key, value); },
  };
  const load = () => new Match(store);
  const g = load();
  g.islands = tourFrom({ cleared: Array(gyms).fill(10) });
  openArena(g);
  return { g, disk, load, store };
}
function start(g: Match) {
  g.beginActivity('arena', arenaSlot(nextArena(g)));
  expect(g.activity).toBe('arena');
  expect(g.islands.arena.phase).toBe('playing');
  expect(g.target).toBe(3);
  expect(g.islandGear).toBeNull();
}
function finish(g: Match, side = 0) {
  g.score[side] = 2;
  g.won(side);
  const after = JSON.stringify(g.islands);
  settleArena(g, !side);
  g.won(side);
  g.award10(!side);
  expect(JSON.stringify(g.islands)).toBe(after);
  expect(g.arena).toBeNull();
  g.showResult(side);
  g.home();
}
function pick(g: Match, index = 0) {
  const before = g.islands.arena;
  const options = choices(before);
  expect(new Set(options).size).toBe(3);
  expect(pickCard(g, before, -1)).toBe(false);
  expect(pickCard(g, before, options[index])).toBe(true);
  expect(pickCard(g, before, options[(index + 1) % 3])).toBe(false);
}
function winRun(g: Match, length: number) {
  for (let i = 0; i < length; i++) {
    start(g);
    expect(g.arena.skills.length).toBe(i);
    finish(g);
    if (i + 1 < length) pick(g, i % 3);
  }
  expect(g.islands.arena).toMatchObject({ phase: 'won', stage: length, skills: [] });
  expect(choices(g.islands.arena)).toEqual([]);
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('weekly arena and run commitments', () => {
  it('opens at 3/6 gyms, pays each weekly reward once without ads, keeps club and daily receipts isolated', () => {
    const { g, load } = fixture(2);
    expect(arenaLength(g.islands)).toBe(0);
    g.beginActivity('arena', 16);
    expect(g.mode).toBe('home');
    g.islands.cleared[2] = 10;
    const before = JSON.stringify([g.circuit, g.islands.voyage, g.islands.offers, g.records, g.gear, g.draws]);
    winRun(g, 3);
    expect(g.islands.m1.balls).toBe(12);
    g.islands.cleared.fill(10, 3, 6);
    winRun(g, 6);
    winRun(g, 6);
    expect(g.islands.m1.balls).toBe(24);
    expect(load().islands.arena).toEqual(g.islands.arena);
    expect(JSON.stringify([g.circuit, g.islands.voyage, g.islands.offers, g.records, g.gear, g.draws])).toBe(before);
  });

  it('locks the current player and trial length, resumes pending cards and the next bout across restart', () => {
    const { g, load } = fixture(3);
    start(g);
    finish(g);
    g.islands.cleared.fill(10, 3, 6);
    g.saveIsland();
    const h = load();
    expect(choices(h.islands.arena)).toEqual(choices(g.islands.arena));
    h.beginActivity('arena', arenaSlot(h.islands.arena));
    expect(h.mode).toBe('home');
    pick(h);
    const j = load();
    expect(j.islands.arena).toEqual(h.islands.arena);
    j.hero = 1;
    j.beginActivity('arena', arenaSlot(j.islands.arena));
    expect(j.mode).toBe('home');
    j.hero = 0;
    start(j);
    expect(j.islands.arena.length).toBe(3);
    finish(j);
    pick(j);
    start(j);
    finish(j);
    expect(nextArena(j).length).toBe(6);
  });

  it('tracks six individual champions across weeks without changing the weekly purse or crediting trials', () => {
    vi.useFakeTimers();
    const { g, load } = fixture(3);
    winRun(g, 3);
    expect(g.islands.arena.champions).toBe(0);
    g.islands.cleared.fill(10, 3, 6);
    for (let hero = 0; hero < 6; hero++) {
      g.hero = hero;
      winRun(g, 6);
      const a = g.islands.arena;
      expect(a.champions).toBe((2 << hero) - 1);
      expect(arenaFrom({ ...a, champions: undefined }).champions).toBe(1 << hero);
      expect(arenaFrom({ ...a, champions: undefined, phase: 'out' }).champions).toBe(0);
    }
    expect(g.islands.m1.balls).toBe(24);
    vi.setSystemTime(weekEnds(g.islands.arena.week));
    expect(openArena(load())).toMatchObject({ champions: 63, wins: 0, crown: false });
  });

  it('gives a last-shot movement tip and a free path to restart before offering a revive', () => {
    const { g } = fixture(3);
    start(g);
    finish(g);
    pick(g);
    start(g);
    g.score[1] = 2;
    Object.assign(g.ball, { tx: -5, tz: g.z, hidden: false, split: false, fooled: false, lift: false });
    g.won(1);
    expect(g.coachHint).toContain('左');
    expect(g.milestone).toContain('免费重开');
    g.home();
    expect(retire(g, g.islands.arena)).toBe(true);
    start(g);
    expect(g.islands.offers.used).toBe(0);
    expect(g.islands.arena).toMatchObject({ skills: [], stage: 0, wins: 1, serial: 2 });
  });

  it('does not admit a locked recruit, or offer a revival after exhausting the shared daily quota', async () => {
    const { g, store } = fixture(3);
    g.hero = 5;
    g.beginActivity('arena', arenaSlot(nextArena(g)));
    expect(g.mode).toBe('home');
    g.hero = 0;
    const video = vi.fn(async () => 'complete' as const);
    sponsor.init(store, () => {}, video);
    g.islands.offers.date = 99991231;
    g.islands.offers.used = 6;
    start(g);
    g.score[1] = 2;
    g.won(1);
    expect(g.milestone).toContain('今日激励已用完');
    g.home();
    expect(await runOffer(g, 'revive', () => revive(g, g.islands.arena))).toBe(false);
    expect(video).not.toHaveBeenCalled();
    expect(retire(g, g.islands.arena)).toBe(true);
    start(g);
  });

  it('retains the exact score on pause, counts closing the game or leaving a live bout as a loss', () => {
    const { g, load } = fixture();
    start(g);
    g.score = [1, 2];
    g.pauseGame();
    g.frame(0.1, 1, 1);
    g.play(false);
    expect(g.score).toEqual([1, 2]);
    expect(g.islands.arena.phase).toBe('playing');
    expect(load().islands.arena.phase).toBe('loss');
    g.home();
    expect(g.islands.arena.phase).toBe('loss');
    g.beginActivity('arena', arenaSlot(g.islands.arena));
    expect(g.mode).toBe('home');
    expect(retire(g, g.islands.arena)).toBe(true);
    start(g);
    expect(g.islands.arena.serial).toBe(2);
  });

  it('keeps a single revival after cancellation, failed storage or duplicate callbacks and retries the same opponent', async () => {
    const { g, load, store } = fixture();
    start(g);
    finish(g);
    pick(g);
    start(g);
    const opponent = g.opponent(), skills = g.arena.skills.slice();
    finish(g, 1);
    const a = g.islands.arena;
    const apply = () => revive(g, a);
    for (const result of ['error', 'cancel'] as const) {
      sponsor.init(store, () => {}, async () => result);
      expect(await runOffer(g, 'revive', apply)).toBe(false);
      expect(g.islands.arena).toBe(a);
    }
    sponsor.init(store, () => {}, async () => 'complete');
    const failing = vi.spyOn(store, 'writeStore').mockImplementationOnce(() => { throw Error('full'); });
    expect(await runOffer(g, 'revive', apply)).toBe(false);
    expect(g.islands.arena).toBe(a);
    expect(g.islands.offers.used).toBe(0);
    failing.mockRestore();
    g.saveIsland();
    expect(await runOffer(g, 'revive', apply)).toBe(true);
    expect(await runOffer(g, 'revive', apply)).toBe(false);
    const h = load();
    expect(h.islands.offers.used).toBe(1);
    start(h);
    expect(h.opponent()).toBe(opponent);
    expect(h.arena.skills).toEqual(skills);
    expect(load().islands.arena.phase).toBe('out');
    finish(h, 1);
    expect(h.islands.arena).toMatchObject({ phase: 'out', skills: [], revived: false });
    expect(revive(h, h.islands.arena)).toBe(false);
  });

  it('expires an old round at Monday midnight, retains best record and never reopens previous weeks', () => {
    const monday = Date.parse('2027-01-04T00:00:00+08:00');
    vi.useFakeTimers();
    vi.setSystemTime(monday - 1);
    const { g, load } = fixture();
    const week = arenaWeek();
    expect(weekEnds(week)).toBe(monday);
    winRun(g, 6);
    start(g);
    const oldEvent = g.eventId;
    vi.setSystemTime(monday);
    finish(g);
    expect(g.islands.arena).toMatchObject({ week: week + 1, wins: 0, best: 6, phase: 'expired' });
    expect(g.islands.m1.balls).toBe(24);
    vi.setSystemTime(monday - 1);
    const h = load();
    expect(openArena(h).week).toBe(week + 1);
    start(h);
    expect(h.eventId).not.toBe(oldEvent);
    expect(h.eventId).toBe(themes[(week + 1) % 6][1]);
    expect(h.opponent()).toBe(arenaRival(h.islands.arena));
  });

  it('rejects a late revive and a stale draw after a new week, and sanitizes impossible picks', () => {
    vi.useFakeTimers();
    const { g } = fixture();
    start(g); finish(g);
    const a = g.islands.arena;
    expect(arenaFrom({ ...a, phase: 'ready', skills: [50] }).phase).toBe('idle');
    expect(arenaFrom({ ...a, phase: 'pick', stage: 0 }).phase).toBe('idle');
    expect(arenaFrom({ ...a, phase: 'ready', stage: 2, skills: [0, 1] }).skills).toEqual([]);
    pick(g); start(g); finish(g, 1);
    const failed = g.islands.arena;
    vi.setSystemTime(weekEnds(a.week));
    expect(revive(g, failed)).toBe(false);
    expect(pickCard(g, a, choices(a)[0])).toBe(false);
    expect(openArena(g).phase).toBe('expired');
  });

  it('refuses an uncommitted match when saving fails, allows a later retry', () => {
    const { g, store, disk } = fixture();
    const previous = disk.get(islandKey), old = g.islands.arena;
    vi.spyOn(store, 'writeStore').mockImplementationOnce(() => { throw Error('disk full'); });
    g.beginActivity('arena', arenaSlot(nextArena(g)));
    expect(g.mode).toBe('home');
    expect(disk.get(islandKey)).toBe(previous);
    expect(g.islands.arena).toBe(old);
    g.saveIsland();
    start(g);
    g.home();
    g.guided = true;
    g.startSolo();
    expect(g.arena).toBeNull();
  });
});

describe('temporary powers', () => {
  it('only softens wide opposing fusion shots during the first three matches', () => {
    const { g } = fixture();
    start(g);
    const time = (stage: number, side = 1, gap = 4, combo = '31') => {
      g.islands.arena.stage = stage;
      Object.assign(g.ball, { tx: g.x + gap, duration: .6, combo });
      g.arena.shot(g, side, false, g.ball);
      return g.ball.duration;
    };
    expect(time(0)).toBeCloseTo(.66);
    expect(time(1, 1, -4)).toBeCloseTo(.66);
    expect(time(2)).toBeCloseTo(.68);
    expect(time(2, 0)).toBe(.6);
    expect(time(2, 1, 3.5)).toBe(.6);
    expect(time(2, 1, 4, '')).toBe(.6);
    for (const i of [3, 4, 5]) expect(time(i)).toBe(.6);
  });

  it('has three unique, legal options after every valid collection through pick five without consuming ordinary draws', () => {
    const a = arenaFrom();
    const random = vi.spyOn(Math, 'random');
    function check(skills: number[]) {
      const set = eligible(skills);
      const options = choices({ ...a, phase: 'pick', skills, stage: skills.length + 1 });
      expect(set.length).toBeGreaterThanOrEqual(4);
      expect(new Set(options).size).toBe(3);
      for (const id of options) expect(set.includes(id)).toBe(true);
      if (skills.length < 4) for (const id of set)
        if (id > (skills[skills.length - 1] ?? -1)) check([...skills, id]);
    }
    check([]);
    expect(random).not.toHaveBeenCalled();
  });

  it.each(cards.map((c, i) => [i, c[0]] as const))('applies and bounds ability %i %s', id => {
    const { g } = fixture();
    start(g);
    g.phase = 'live';
    g.fire(0, 1, 0, true);
    g.ball.to = 0;
    const base = g.contactZone(), pace = roomSpeed(g, 0);
    g.energy[0] = 1;
    const power = g.arena = new ArenaPlay([id]);
    power.ready(g);
    const incoming = { ...g.ball, finisher: 1 };
    const ordinary = () => Object.assign(g.ball, {
      finisher: -1, mix: -1, skill: -1, duration: 1, blade: false, reflected: false,
      combo: '', drop: false, element: -1, fakeTarget: null, arenaIce: false, arenaSprint: false, gearArc: 0,
    });
    ordinary();
    power.shot(g, id === 4 ? 1 : 0, false, incoming);
    switch (id) {
      case 0: expect(Math.abs(g.ball.gearArc)).toBe(1.28); break;
      case 1: expect(g.ball.gearPhantom).toBe(true); break;
      case 2: expect(g.contactZone().reach).toBeGreaterThan(base.reach); break;
      case 3: expect(roomSpeed(g, 0)).toBeCloseTo(pace * 1.06); break;
      case 4:
        expect(g.ball.duration).toBe(1);
        expect(roomSpeed(g, 0)).toBeCloseTo(pace * 1.15);
        break;
      case 5: expect(g.pace10(1, g.growth[1])).toBe(0.92); break;
      case 6: case 7:
        expect(g.energy[0]).toBe(1.5);
        power.shot(g, 0, false, incoming);
        expect(g.energy[0]).toBe(1.5);
        break;
      case 8:
        expect(power.rescue()).toBe('凤凰之心');
        power.ready(g);
        expect(power.rescue()).toBe('');
        break;
      case 9: expect(g.ball.duration).toBeCloseTo(.94); break;
      case 10: expect(g.ball.duration).toBeCloseTo(.92); break;
      case 11: expect(g.zone10()).toBeCloseTo(1.08); break;
    }
    ordinary();
    power.shot(g, id === 4 ? 1 : 0, false, incoming);
    if ([0, 1, 4, 5, 10].includes(id)) {
      expect(g.ball.gearArc).toBe(0);
      expect(g.ball.fakeTarget).toBeNull();
      expect(g.ball.duration).toBe(1);
      expect(g.ball.arenaIce).toBe(false);
      expect(g.ball.arenaSprint).toBe(false);
    }
    g.home();
    expect(g.arena).toBeNull();
  });
});
