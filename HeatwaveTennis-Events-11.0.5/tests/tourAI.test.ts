import { afterEach, describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { stageInfo } from '../src/core/islandTour';
import { tourProfile, tourStroke } from '../src/core/tourAI';

function island(slot: number, losses = 0, replay = false) {
  const g = new Match();
  g.islands.cleared.fill(10);
  if (!replay) g.islands.cleared[Math.floor(slot / 10)] = slot % 10;
  g.islands.losses[slot] = losses;
  g.beginActivity('island', slot);
  expect(g.mode).toBe('play');
  return g;
}

afterEach(() => vi.restoreAllMocks());

describe('Island CPU difficulty', () => {
  it('keeps the whole route readable, with progressively stronger opponents by gym', () => {
    const profiles = Array.from({ length: 100 }, (_, i) => tourProfile(i));
    for (const a of profiles) {
      expect(a.reaction - a.jitter).toBeGreaterThanOrEqual(0.2);
      expect(a.correction).toBeGreaterThanOrEqual(0.09);
      expect(a.recovery).toBeLessThan(a.pace);
      expect(a.boss).toBe(a.slot % 10 === 9);
      for (const value of [a.perfect, a.attack, a.adapt, a.rescue, a.skill]) {
        expect(value).toBeGreaterThan(0);
        expect(value).toBeLessThan(1);
      }
    }
    for (let i = 0; i < 90; i += 10) {
      const before = profiles.slice(i, i + 10);
      const after = profiles.slice(i + 10, i + 20);
      for (const key of [
        'reaction',
        'miss',
        'correction',
        'pace',
        'recovery',
        'attack',
        'perfect',
      ] as const) {
        const sum = (group: typeof profiles) => group.reduce((n, p) => n + p[key], 0);
        const direction = ['reaction', 'miss', 'correction'].includes(key) ? -1 : 1;
        expect((sum(after) - sum(before)) * direction).toBeGreaterThan(0);
      }
    }
  });

  it.each([0, 29, 59, 79, 99])('waits for the visible shot and keeps one read on stage index %i', (slot) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.61);
    const g = island(slot);
    g.phase = 'live';
    g.fire(0, 1, 0, true);
    const p = g.ball;
    Object.assign(p, { sx: 0, tx: 4, sz: 8, tz: -8, duration: 1.4, element: -1, spin: 0 });
    const start = g.ai;
    g.frame(0.02, 0, 0);
    const { delay, depthError, deviation } = p.read;
    expect(delay).toBeGreaterThanOrEqual(g.tourAI.reaction - g.tourAI.jitter);
    expect(delay).toBeLessThanOrEqual(g.tourAI.reaction + g.tourAI.jitter);
    for (let tick = 0; p.age < delay && tick < 60; tick++) {
      expect(g.ai).toBe(start);
      g.frame(0.02, 0, 0);
    }
    expect(g.ai).toBeGreaterThan(start);
    expect(p.read).toMatchObject({ delay, depthError, deviation });
    expect(p.read.at).toBeGreaterThan(g.time);
  });

  it('keeps the previous aim briefly after pursuing the wrong decoy', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.61);
    const g = island(99);
    g.phase = 'live';
    g.fire(0, 1, 0, true);
    const p = g.ball;
    Object.assign(p, {
      sx: 0,
      tx: 4,
      sz: 8,
      tz: -8,
      duration: 1.4,
      spin: 0,
      element: 4,
      guess: -1,
      fakeTarget: -4,
      reveal: 0.5,
    });
    g.frame(0.02, 0, 0);
    expect(p.split).toBe(true);
    for (let tick = 0; p.split && tick < 60; tick++) g.frame(0.02, 0, 0);
    expect(p.split).toBe(false);
    expect(p.read.aim).toBeLessThan(0);
    expect(p.read.at - g.time).toBeGreaterThan(0.08);
    for (let tick = 0; g.time < p.read.at && tick < 20; tick++) {
      g.frame(0.02, 0, 0);
      if (p.read.aim > 0) break;
    }
    expect(p.read.aim).toBeGreaterThan(0);
  });

  it('eases only the unfinished stage, caps at five losses and resets after the win', () => {
    const slot = 64;
    const base = tourProfile(slot);
    const g = island(slot, 4);
    const a = g.tourAI;
    expect(a.reaction).toBeGreaterThan(base.reaction);
    expect(a.miss).toBeGreaterThan(base.miss);
    expect(a.recovery).toBeLessThan(base.recovery);
    expect(a.rescue).toBeLessThan(base.rescue);
    g.score[1] = g.target - 1;
    g.won(1);
    expect(g.tourAI).toBe(a);
    expect(g.islands.losses[slot]).toBe(5);
    g.showResult(1);
    g.beginActivity('island', slot, true);
    expect(g.islandTrial).toBe(true);
    expect(g.tourAI).toEqual(tourProfile(slot, 999));
    expect(g.target).toBe(stageInfo(slot).length);
    g.score[0] = g.target - 1;
    g.won(0);
    expect(g.islands.losses[slot]).toBe(0);
    g.showResult(0);
    g.beginActivity('island', slot + 1);
    expect(g.tourAI).toEqual(tourProfile(slot + 1));
    expect(island(slot, 8, true).tourAI).toEqual(base);
  });

  it('clears the island snapshot before ordinary singles', () => {
    const g = island(89, 5);
    g.home();
    g.guided = true;
    g.selectRules(7, 2);
    g.startSolo();
    expect(g.tourAI).toBeNull();
    expect(g.difficulty).toBe(2);
    expect(g.target).toBe(7);
  });

  it('reserves extra flight time for consecutive losses in the later gyms', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    for (const slot of [0, 15, 29]) expect(tourProfile(slot, 5).extraTime).toBe(0);
    expect(tourProfile(99, 2).extraTime).toBe(0);
    expect(tourProfile(99, 3).extraTime).toBeCloseTo(1 / 3);
    expect(tourProfile(99, 5).extraTime).toBe(1);
    expect(island(99, 5, true).tourAI.extraTime).toBe(0);
    const hit = (side: number, assist: boolean) => {
      const g = island(99, 5);
      if (!assist) g.tourAI.extraTime = 0;
      g.phase = 'live';
      g.x = 3;
      g.ball.z = side ? -8 : 8;
      g.fire(side, 1, 0);
      return g.ball;
    };
    const rival = hit(1, false),
      slower = hit(1, true);
    expect(slower.duration).toBeGreaterThan(rival.duration);
    expect(slower.duration - rival.duration).toBeLessThanOrEqual(0.300001);
    const cross = (assist: boolean) => {
      const g = island(99, 5);
      g.x = 3;
      if (!assist) g.tourAI.extraTime = 0;
      Object.assign(g.ball, { tx: -4, tz: 8, duration: 0.72, spin: 0, finisher: -1 });
      tourStroke(g, 1, false, false);
      return Math.abs(g.ball.tx);
    };
    expect(cross(true)).toBeLessThan(cross(false));
    expect(hit(0, true)).toEqual(hit(0, false));
  });
});
