import { describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { tourFrom } from '../src/core/islandTour';
import { courtKinds } from '../src/core/m2Court';
import {
  hasTreasureChoice,
  startTreasure,
  treasureStop,
  treasureLedger,
  breakTile,
  gatherGem,
  payTreasure,
  type TreasureCourse,
} from '../src/core/treasure';
import type { Ball } from '../src/core/types';

function bounce(c: TreasureCourse, tx: number) {
  const p = { tx, tz: -6.35, bounced: true, to: 1 } as Ball;
  c.shot = p;
  breakTile(c, p, 1);
  breakTile(c, p, 1.01);
}

function game(slot: number) {
  const g = new Match();
  g.home();
  g.islands = tourFrom({ cleared: Array(10).fill(10) });
  g.islands.m1.seenRules = (1 << 19) - 1;
  g.islands.m1.lessonsRead = 255;
  g.chooseTreasure(slot, true);
  g.beginActivity('island', slot);
  g.ready();
  g.phase = 'live';
  g.time = 6;
  g.ai = 0;
  g.aiZ = 9;
  return g;
}

describe('island treasure runs', () => {
  it('uses twenty separate non-obstacle matches, without turning a corrupt save into a claim', () => {
    const active = Array.from({ length: 100 }, (_, i) => i).filter((i) => treasureStop(i) >= 0);
    expect(active).toHaveLength(20);
    expect(active.flatMap(courtKinds)).toEqual([]);
    expect(active.filter((i) => i % 10 === 9)).toEqual([]);
    expect(treasureLedger([3, 2, 4, -1, 8, 999, 3])).toEqual(Array(20).fill(0));
  });
  it('requires a player return that actually lands, and only awards it on a win', () => {
    for (const side of [0, 1] as const) {
      const g = game(1);
      g.fire(0, 1, 0, true);
      expect(g.treasure.shot).toBeNull();
      g.fire(0, 1, 0, false);
      Object.assign(g.ball, {
        sx: 0,
        sz: 8,
        tx: -3,
        tz: -6.35,
        to: 1,
        duration: 0.8,
        age: 0.795,
        finisher: -1,
        element: -1,
        mix: -1,
        combo: '',
        drop: false,
      });
      expect(g.treasure.amount).toBe(0);
      g.advance(1 / 60, 0, 0);
      expect(g.treasure.amount).toBe(4);
      g.score[side] = g.target - 1;
      g.won(side);
      g.showResult(side);
      expect(g.m1Result?.treasure ?? 0).toBe(side ? 0 : 4);
      expect(tourFrom(g.islands).m1.treasure[0]).toBe(side ? 0 : 4);
    }
  });
  it('plays a spatial cue once for a new tile or collected gem, even across repeated frames', () => {
    const g = game(33);
    const cues = vi.spyOn(g, 'playCue');
    g.fire(0, 1, 0, false);
    Object.assign(g.ball, {
      sx: 0, sz: 8, tx: -3, tz: -6.35, to: 1, duration: 0.8, age: 0.795,
      finisher: -1, element: -1, mix: -1, combo: '', drop: false,
    });
    g.advance(1 / 60, 0, 0);
    const gemX = g.treasure.gem;
    expect(gemX).toBeLessThan(0);
    g.x = gemX;
    g.z = 4.2;
    for (let i = 0; i < 4; i++) g.advance(1 / 60, 0, 0);
    expect(cues.mock.calls.filter(([key]) => key === 'breakTile' || key === 'gem')).toEqual([
      ['breakTile', -3], ['gem', gemX],
    ]);
  });

  it('counts each half once and pays the difference on a replay', () => {
    const ledger = treasureLedger(null);
    const c = startTreasure(6, ledger, false);
    bounce(c, 0);
    bounce(c, 3);
    expect(c.hits).toBe(1);
    expect(payTreasure(c, 11, ledger)).toBe(0);
    expect(payTreasure(c, 6, ledger)).toBe(3);
    expect(payTreasure(c, 6, ledger)).toBe(0);
    const replay = startTreasure(6, ledger, false);
    bounce(replay, -2);
    expect(replay.amount).toBe(0);
    bounce(replay, 2);
    expect(payTreasure(replay, 6, ledger)).toBe(3);
    expect(startTreasure(6, ledger, false)).toBeNull();
  });
  it('supports steady then double, without resetting progress between points', () => {
    const ledger = treasureLedger(null);
    expect(hasTreasureChoice(33, ledger)).toBe(true);
    const c = startTreasure(33, ledger, false);
    bounce(c, 1);
    bounce(c, 1);
    expect(payTreasure(c, 33, ledger)).toBe(4);
    expect(hasTreasureChoice(33, ledger)).toBe(false);
    const d = startTreasure(33, ledger, false);
    expect(d.route).toBe('double');
    bounce(d, 1);
    bounce(d, -1);
    gatherGem(d, 0, 4.2, 2);
    expect(d.amount).toBe(0);
    gatherGem(d, d.gem, 4.2, 3);
    expect(payTreasure(d, 33, ledger)).toBe(4);
    expect(startTreasure(33, ledger, true)).toBeNull();
  });
  it('allows an early pickup before the second brick, with no mid-match route swap', () => {
    const g = game(33);
    const c = g.treasure;
    expect(c.route).toBe('double');
    g.chooseTreasure(33, false);
    bounce(c, -3);
    gatherGem(c, c.gem, 4.2, 2);
    expect(c.amount).toBe(0);
    bounce(c, 1);
    expect(payTreasure(c, 33, g.islands.m1.treasure)).toBe(8);
  });
});
