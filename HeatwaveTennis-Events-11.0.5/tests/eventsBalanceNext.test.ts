import { it, expect } from 'vitest';
import { Match } from '../src/core/match';

function court(side: number, hero = 4) {
  const g = new Match();
  g.home();
  const room = g.roomEngine(side ? [0, hero] : [hero, 0], 0);
  g.phase = 'live';
  g.time = 6;
  g.secondInput = [0, 0];
  g.eventId = 3;
  g.x = g.ai = 0;
  g.z = g.aiZ = 8;
  g.hits[side] = 2;
  g.ball = {
    x: 0,
    tx: 0,
    tz: side ? -8 : 8,
    z: side ? -8 : 8,
    h: 1.2,
    speed: 17,
    finisher: -1,
    element: -1,
    to: side,
  };
  return { g, room };
}

it.each([0, 1])('reads the receiver at reveal for one return only (seat %i)', (side) => {
  const { g, room } = court(side);
  g.fire(side, 1, 0);
  expect(g.ball.skill).toBe(9);
  expect(g.growth[side].centerRead).toBe(false);
  for (let i = 0; i < 120 && !g.growth[side].centerRead; i++) {
    g.time += 1 / 60;
    g.advance(1 / 60, 0, 0);
  }
  expect(g.growth[side].centerRead).toBe(true);
  expect(g.growth[1 - side].centerRead).toBe(false);
  expect(room.state(side).growth[0].centerRead).toBe(true);
  expect(room.state(1 - side).growth[1].centerRead).toBe(true);
  g.ball.z = side ? -8 : 8;
  g.fire(side, 2, 0);
  expect(g.growth[side].centerRead).toBe(false);
  expect(Math.abs(g.ball.tx)).toBeCloseTo(5.55);
  expect(g.ball.tz).toBeCloseTo(side ? 10.1 : -10.1);
  expect(g.ball.sliceX * Math.sign(g.ball.tx)).toBeCloseTo(2.4);
  expect(room.state(1).ball.sliceX).toBeCloseTo(-g.ball.sliceX);
  g.growth[side].centerRead = true;
  g.ready();
  expect(g.growth[side].centerRead).toBe(false);
});

it.each([0, 1])('committing to a side avoids the next corner shot (seat %i)', (side) => {
  const { g } = court(side);
  g.fire(side, 2, 0);
  expect(g.ball.skill).toBe(19);
  // Remove the existing 9% open-court correction for 98 sense.
  const rawWidth = (Math.abs(g.ball.tx) - 5.48 * 0.09) / 0.91;
  expect(rawWidth).toBeGreaterThanOrEqual(2.65);
  expect(rawWidth).toBeLessThanOrEqual(3.4);
  for (let i = 0; i < 120 && g.ball.age < g.ball.duration * 0.6; i++) {
    if (side) g.x = 1.8;
    else g.ai = 1.8;
    g.time += 1 / 60;
    g.advance(1 / 60, 0, 0);
  }
  expect(g.ball.split).toBe(false);
  expect(g.growth[side].centerRead).toBe(false);
});

it.each(['training', 'lesson', 'drilling', 'switch'])('does not carry a read into %s', (mode) => {
  const { g } = court(0);
  g.growth[0].centerRead = true;
  if (mode === 'switch') g.hero = 1;
  else if (mode === 'drilling') g.activity = 'drill';
  else if (mode === 'lesson') g.lesson = 0;
  else g.training = 0;
  g.fire(0, 2, 0);
  expect(g.growth[0].centerRead).toBe(false);
  expect(Math.abs(g.ball.sliceX || 0)).toBeLessThan(2.4);
});

it.each([0, 1])('ice lightning keeps its short bounce in both tiers (seat %i)', (side) => {
  for (const full of [false, true]) {
    const { g } = court(side, 2);
    Object.assign(g.growth[side], { level: full ? 2 : 1, perks: [1], meter: 2 });
    g.energy[side] = full ? 4 : 0;
    g.fire(side, 2, 0);
    expect(g.ball.combo).toBe('21');
    expect(g.ball.united).toBe(full);
    expect(g.ball.drop).toBe(true);
    expect(Math.abs(g.ball.tx)).toBeCloseTo(full ? 4.82 : 4.7);
    expect(g.ball.tz).toBeCloseTo(side ? 1.95 : -1.95);
  }
});

it.each([0, 1])('ice ultimate ricochets once off the tape before its short landing (seat %i)', (side) => {
  const { g, room } = court(side, 2);
  g.eventId = -1;
  g.energy[side] = 4;
  g.fire(side, 2, 0.3);
  const b = g.ball;
  expect(b.finisher).toBe(2);
  expect(b.drop).toBe(true);
  const duration = b.duration,
    target = [b.tx, b.tz];
  let peak = 0,
    contact = 0;
  for (let i = 0; i < 360 && !b.bounced; i++) {
    g.time += 1 / 240;
    g.advance(1 / 240, 0, 0);
    if (b.sz * b.z > 0) expect(b.clip).toBeFalsy();
    if (b.clip && !contact) {
      contact = b.clipAt;
      expect(b.h).toBeLessThan(1.25);
      expect(room.state(1).ball.clipX).toBeCloseTo(-b.clipX);
    }
    if (contact) {
      expect(b.clipAt).toBe(contact);
      peak = Math.max(peak, b.h);
    }
  }
  expect(peak).toBeGreaterThan(1.8);
  expect(peak).toBeLessThan(2.1);
  expect(b.bounced).toBe(true);
  expect([b.tx, b.tz]).toEqual(target);
  expect(Math.abs(b.touchAge - duration)).toBeLessThan(0.005);
});
