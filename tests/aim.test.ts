import { expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { readAim } from '../src/core/aim';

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

it('distinguishes crosscourt, drive and lob from a drifting thumb', () => {
  expect(readAim([0.1, 0.1])).toBeUndefined();
  expect(readAim([NaN, 0])).toBeUndefined();
  expect(readAim([0.7, 0.3])?.label).toBe('右线');
  expect(readAim([-0.8, -0.8])?.label).toBe('前压左线');
  expect(readAim([0.1, 0.8])?.label).toBe('挑高');
});

it.each([0, 1])('maps a local left drive to the correct lane for seat %i', (side) => {
  const g = new Match();
  const room = g.roomEngine([0, 0], side, 5);
  g.difficulty = 2;
  g.phase = 'live';
  g.ball = { x: 0, z: side ? -8 : 8, h: 1, to: side, tx: 0, tz: 0 };
  expect(room.aim(side, -1, -1, 0, 0)).toBe(true);
  g.fire(side, 2, 0);
  const shot = room.state(side).ball;
  expect(shot.tactic).toBe('前压左线');
  expect(shot.tx).toBeLessThan(-5);
  expect(shot.tz).toBeLessThan(-9);
  expect(shot.pass).toBe(true);
  expect(room.state(1 - side).ball.tx).toBe(-shot.tx);
  expect(room.state(1 - side).ball.tz).toBe(-shot.tz);
  expect(g.aim[side]).toEqual([0, 0]);
});

it('rewards clean contact with angle and depth and leaves desperate returns automatic', () => {
  const hit = (quality: number, z: number) => {
    const g = court();
    g.queueAim(0.7, z);
    g.fire(0, quality, 0);
    expect(g.aim[0]).toEqual([0, 0]);
    return g.ball;
  };
  const safe = hit(1, -0.7);
  const strike = hit(2, -0.7);
  const lob = hit(2, 0.7);
  expect(strike.tx).toBeGreaterThan(safe.tx);
  expect(strike.tz).toBeLessThan(safe.tz);
  expect(lob.lift).toBe(true);
  expect(lob.tz).toBeLessThan(-10);
  expect(lob.duration).toBeGreaterThan(strike.duration);
  expect(hit(0, 0.7).tactic).toBeUndefined();
});

it('keeps a charged reply in reserve, including a possible reflection', () => {
  for (const hero of [0, 5]) {
    const g = court(1, hero);
    g.holdPower[0] = true;
    g.energy[0] = 4;
    g.ball.finisher = 3;
    g.fire(0, 2, 0);
    expect(g.ball.reflected).toBe(false);
    expect(g.ball.finisher).toBe(-1);
    expect(g.energy[0]).toBe(4);
    g.holdPower[0] = false;
    g.ball.finisher = 3;
    g.ball.z = 8;
    g.ball.to = 0;
    expect(g.queueAim(1, -1)).toBe(true);
    g.fire(0, 2, 0);
    expect(g.ball.finisher).toBe(hero === 5 ? 3 : 0);
    expect(g.ball.tactic).toBeUndefined();
    expect(g.energy[0]).toBe(0);
  }
});

it('slows repeated charge cycles across points with a boost for the trailing side', () => {
  const recharge = (behind: number) => {
    const g = court();
    g.energy[0] = 4;
    g.fire(0, 2, 0);
    g.score[1] = behind;
    g.ready();
    g.phase = 'live';
    g.ball.z = 8;
    g.fire(0, 2, 0);
    return g.energy[0];
  };
  const regular = recharge(0);
  expect(regular).toBeGreaterThan(0);
  expect(regular).toBeLessThan(1);
  expect(recharge(2)).toBeGreaterThan(regular);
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
    expect(shot(1).tx).toBeLessThan(-5);
    expect(shot(2).tx).toBeGreaterThan(5);
  } finally {
    random.mockRestore();
  }
});
