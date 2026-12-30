import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { GearPlay } from '../src/equipment/effects';
import { attackingShoes, guardPercent, itemCharge, itemTechnique, racketStyle } from '../src/equipment/gear';
import { createCourt, lavaDuration } from '../src/core/m2Court';

afterEach(() => vi.restoreAllMocks());

function active(slots: number[]) {
  const g = new Match();
  g.beginActivity('island', 0);
  g.phase = 'live';
  g.islandGear = new GearPlay(g.hero, slots);
  g.energy[0] = 0;
  g.time = 4;
  Object.assign(g.ball, { to: 1, z: 9, finisher: -1, combo: '', fusion: -1 });
  return g;
}

it('lets every racket, shoe or band act by itself at the advertised grade, once per point', () => {
  for (let id = 0; id < 90; id++) {
    const part = id % 3,
      slots = [-1, -1, -1];
    slots[part] = id;
    const g = active(slots);
    const k = g.islandGear;
    expect(k.two).toBe(-1);
    const act = () => {
      if (part === 0) {
        g.z = racketStyle(id) === '网前' ? 4 : 9;
        g.x = 4;
        k.strike(g, 2, g.ball);
      } else if (part === 1) {
        g.court = createCourt(['lava']);
        g.court.effect = 'lava';
        g.court.effectUntil = g.time + lavaDuration;
        k.step(g, 0, 1);
      } else {
        g.x = 3;
        g.z = 8;
        k.strike(g, 1, g.ball);
        k.step(g, 0, 1);
        if (attackingShoes(id)) g.z = 4;
        else g.x = 1;
        k.step(g, 0, 1);
      }
    };
    act();
    expect(k.triggers[0]?.id).toBe(id);
    if (part === 1) {
      expect(itemTechnique(id)).toContain(guardPercent(id) + '%');
      expect(g.court.effectUntil - g.time).toBeCloseTo(lavaDuration * (1 - guardPercent(id) / 100));
      expect(g.court.successes).toBe(0);
    } else {
      expect(itemTechnique(id)).toContain('+' + itemCharge(id));
      expect(g.energy[0]).toBe(itemCharge(id));
    }
    const first = k.triggers[0];
    act();
    expect(k.triggers).toHaveLength(1);
    if (part === 1) expect(g.court.effectUntil - g.time).toBeCloseTo(lavaDuration);
    else expect(g.energy[0]).toBe(itemCharge(id));
    g.round++;
    act();
    expect(k.triggers[0]).not.toBe(first);
    expect(k.triggers).toHaveLength(1);
  }
});

it('checks court positioning and keeps both feedback messages during a rapid recovery', () => {
  const g = active([0, -1, 2]),
    k = g.islandGear;
  g.z = 4;
  g.x = 0;
  k.strike(g, 1, g.ball);
  k.step(g, 0, 1);
  expect(g.energy[0]).toBe(0);
  g.z = 9;
  g.x = 3;
  k.strike(g, 1, g.ball);
  expect(g.energy[0]).toBe(1);
  g.x = 1.2;
  g.time += 0.12;
  k.step(g, -1, 1);
  expect(g.energy[0]).toBe(1.5);
  expect(k.triggers.map(t => t.id)).toEqual([0, 2]);
  g.round++;
  g.energy[0] = 3.8;
  k.strike(g, 1, g.ball);
  expect(g.energy[0]).toBe(4);
});

it('leaves the current launch, contact, ordinary movement and ball clock untouched', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.51);
  // Same tier and attributes. Only the baseline racket activates on a good return.
  const shots = [0, 3].map((id) => {
    const g = active([id, -1, -1]);
    g.z = 9;
    g.fire(0, 1, 0);
    const { duration, tx, tz, speed, spin, skill } = g.ball;
    for (let i = 0; i < 24; i++) g.advance(1 / 120, 0.45, 0);
    return {
      energy: g.energy[0],
      timing: [
        duration,
        tx,
        tz,
        speed,
        spin,
        skill,
        g.hitstop,
        g.grade.quality,
        g.x,
        g.z,
        g.ball.age,
        g.ball.x,
        g.ball.z,
        g.ball.h,
      ],
    };
  });
  expect(shots[0].energy - shots[1].energy).toBe(1);
  expect(shots[0].timing).toEqual(shots[1].timing);
});

it('does not charge on a cast or from standing still and does not award an avoidance', () => {
  const g = active([0, 1, 2]),
    k = g.islandGear;
  g.z = 9;
  g.ball.finisher = 0;
  k.strike(g, 2, g.ball);
  g.ball.finisher = -1;
  g.ball.combo = '01';
  k.strike(g, 2, g.ball);
  k.step(g, 0, 1);
  expect(g.energy[0]).toBe(0);
  g.court = createCourt(['ice']);
  Object.assign(g.court, { effect: 'ice', effectUntil: 4.5, opportunities: 1 });
  k.step(g, 0, 1);
  expect(g.court.effectUntil).toBeCloseTo(4.325);
  expect(g.court.successes).toBe(0);
  expect(g.court.opportunities).toBe(1);
  g.round++;
  g.court = null;
  Object.assign(g.growth[0], { burn: 6, slow: 0.24 });
  k.step(g, 0, 1);
  expect(g.growth[0].burn).toBeCloseTo(5.3);
});
