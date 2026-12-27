import { expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';

function court(level = 1, hero = 0) {
  const g = new Match();
  g.hero = hero;
  g.difficulty = level;
  g.play();
  g.eventId = -1;
  g.phase = 'live';
  g.soloRival = 0;
  g.ball = { x: 0, z: 8, h: 1, to: 0, tx: 0, tz: 8 };
  return g;
}

it('uses both former button regions for movement without queuing an attack', () => {
  const g = court();
  for (const x of [128, 757]) {
    g.joy = [x, 1450, 0, 0, 1];
    g.steer(x - 95, 1450);
    expect(g.joy[2]).toBe(-1);
    expect(g.aim[0]).toEqual([0, 0]);
    expect(g.holdPower[0]).toBe(false);
  }
});

it.each([0, 1])('keeps automatic direction on seat %i even with stale client data', (side) => {
  const g = court();
  g.versus = true;
  g.ball.to = side;
  expect(g.queueAim(-1, 0, side)).toBe(false);
  g.aim[side] = [-1, 0];
  g.fire(side, 2, 0);
  expect(g.ball.tactic).toBeUndefined();
  expect(g.aim[side]).toEqual([0, 0]);
});
it.each([0, 5])('automatically spends a full gauge including reflection for hero %i', (hero) => {
  const g = court(1, hero);
  g.holdPower[0] = true;
  g.energy[0] = 4;
  g.ball.finisher = 3;
  g.fire(0, 2, 0);
  expect(g.ball.finisher).toBe(hero === 5 ? 3 : 0);
  expect(g.energy[0]).toBe(0);
  expect(!!g.ball.reflected).toBe(hero === 5);
});
it('restores V8 recharge in open play while keeping the fusion cooldown and comeback', () => {
  const recharge = (behind: number, fusion = false) => {
    const g = court();
    g.energy[0] = 4;
    g.fire(0, 2, 0);
    g.score[1] = behind;
    if (fusion) g.growth[0].level = 1;
    g.ready();
    // A scheduled event can rotate at the start of the third point.
    g.eventId = -1;
    g.phase = 'live';
    g.ball.z = 8;
    g.fire(0, 2, 0);
    return g.energy[0];
  };
  expect(recharge(0)).toBe(2);
  expect(recharge(2)).toBe(2);
  const regular = recharge(0, true);
  expect(regular).toBeGreaterThan(0);
  expect(regular).toBeLessThan(1);
  expect(recharge(2, true)).toBeGreaterThan(regular);
});

it('uses a different plan when the opponent sprints back across the baseline', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.65);
  try {
    const shot = (level: number) => {
      const g = court(level);
      g.ball.z = -8;
      g.x = 2.1;
      g.growth[0].vx = -6;
      g.fire(1, 2, 0);
      return g.ball;
    };
    expect(Math.abs(shot(0).tx)).toBeLessThan(4);
    expect(Math.abs(shot(1).tx)).toBeLessThan(5);
    expect(shot(2).tx).toBeGreaterThan(5);
  } finally {
    random.mockRestore();
  }
});
