import { expect, it } from 'vitest';
import { isShot, rows } from '../src/core/data';
import { Match } from '../src/core/match';

function incoming(hero: number, lead: number) {
  const game = new Match();
  game.hero = hero;
  game.play();
  game.phase = 'live';
  game.time = 5;
  game.eventId = -1;
  game.soloRival = 5;
  game.ball = { x: 0, z: -9, h: 1.8, to: 0, tx: 0, tz: 0 };
  game.fire(1, 1, 0, true);
  Object.assign(game.ball, { tx: 0, tz: 9, duration: 1 });
  game.z = 9 - lead;
  return game;
}

it.each([30, 60, 120])('converts a planted read into a first-bounce return at %i Hz', (hz) => {
  for (let hero = 0; hero < 6; hero++) {
    for (const lead of [0.87, 0.9, 1, 1.25, 1.4]) {
      const game = incoming(hero, lead);
      const ball = game.ball;
      const planted = lead < 1.36;
      expect(game.contactZone().ready).toBe(planted);
      for (let i = 0; i < hz * 2 && game.ball === ball && game.phase === 'live'; i++)
        game.frame(1 / hz, 0, 0);
      expect(game.ball.to).toBe(1);
      expect(!!ball.bounced).toBe(planted);
      expect(!!ball.loaded).toBe(planted);
      expect(game.grade.quality).toBe(planted ? 2 : 1);
      expect(game.score).toEqual([0, 0]);
    }
  }
});

it('never promises contact through a decoy, knockdown, wrong side, fatigue or a late arrival', () => {
  const game = incoming(0, 1.25);
  const ball = game.ball;
  expect(game.contactZone(1).ready).toBe(false);
  ball.forecast = 0.2;
  expect(game.contactZone()).toMatchObject({ x: 0.2, ready: false });
  ball.forecast = ball.tx;
  ball.split = true;
  expect(game.contactZone().ready).toBe(false);
  ball.split = false;
  ball.hidden = true;
  expect(game.contactZone().ready).toBe(false);
  ball.hidden = false;
  game.fall[0] = game.time;
  expect(game.contactZone().ready).toBe(false);
  game.fall[0] = -10;
  game.turns = 20;
  expect(game.contactZone().ready).toBe(false);
  game.turns = 0;
  game.x = 1;
  expect(game.contactZone().ready).toBe(false);
  game.growth[0].perks = [5];
  expect(game.contactZone().ready).toBe(true);
  game.x = -6;
  for (let f = 0; f < 61; f++) game.frame(1 / 60, 0, 0);
  expect(ball.bounced).toBe(true);
  game.x = ball.tx;
  expect(game.contactZone().ready).toBe(false);
  for (let f = 0; f < 40; f++) game.frame(1 / 60, 0, 0);
  expect(game.score).toEqual([0, 1]);
});

it('mirrors contact and charge from each seat of the authoritative room', () => {
  for (const side of [0, 1]) {
    const game = new Match();
    const room = game.roomEngine([0, 2], 1 - side);
    game.eventId = -1;
    game.phase = 'live';
    game.fire(1 - side, 1, 0, true);
    const sign = side ? -1 : 1;
    Object.assign(game.ball, { tx: sign * 1.1, tz: sign * 9, duration: 1 });
    if (side) game.aiZ = 7.75;
    else game.z = 7.75;
    game.growth[side].perks = [5];
    const viewer = new Match();
    viewer.net = true;
    const session = { started: false, done: false };
    for (let f = 0; f < 60; f++) {
      room.step([
        [0, 0],
        [0, 0],
      ]);
      viewer.receiveLan(room.state(side), session);
      expect(viewer.contactZone().ready).toBe(game.contactZone(side).ready);
    }
    expect(viewer.grade.quality).toBe(2);
    expect(room.state(side).perfect).toBe(1);
    expect(room.state(1 - side).perfect).toBe(0);
  }
});

it('caps the displayed perfect zone by the worn racket reach on a late ultimate', () => {
  const game = incoming(1, 0);
  game.turns = 30;
  game.growth[0].perks = [5];
  game.ball.element = game.ball.finisher = 0;
  game.x = 0.85;
  expect(game.contactZone().halfWidth).toBeLessThan(game.x);
  expect(game.contactZone().ready).toBe(false);
});

it('slows on pullback, stops at the visible stick center and reverses across it', () => {
  const game = incoming(0, 0);
  game.joy = [100, 300, 0, 0, 5];
  game.steer(103, 301);
  expect(game.joy[2]).toBe(0);
  game.steer(105, 300);
  expect(game.joy[2]).toBeGreaterThan(0);
  game.steer(158, 300);
  expect(game.joy[2]).toBeCloseTo(1);
  for (let x = 157; x >= 146; x--) game.steer(x, 300);
  expect(game.joy[2]).toBeGreaterThan(0);
  expect(game.joy[2]).toBeLessThan(1);
  game.steer(100, 300);
  expect(game.joy[2]).toBe(0);
  game.steer(80, 300);
  expect(game.joy[2]).toBeLessThan(0);
  game.frame(1 / 60, game.joy[2], game.joy[3]);
  expect(game.x).toBeLessThan(0);
  expect(game.joy[4]).toBe(5);
  game.joy = [100, 300, 0, 0, 6];
  game.steer(140, 340);
  game.steer(130, 330);
  expect(game.joy[2]).toBeGreaterThan(0);
  expect(game.joy[2]).toBeCloseTo(game.joy[3]);
  game.steer(-20, 180);
  expect(Math.hypot(game.joy[2], game.joy[3])).toBeCloseTo(1);
  game.steer(game.joy[0], game.joy[1]);
  expect(game.joy.slice(2, 4)).toEqual([0, 0]);
});

it('keeps camera preference separate from movement bounds', () => {
  const fixed = incoming(0, 0),
    follow = incoming(0, 0);
  expect(fixed.follow).toBe(false);
  follow.changePref('follow');
  fixed.x = follow.x = 7.24;
  for (const game of [fixed, follow]) game.frame(0.05, 1, 0);
  expect(fixed.x).toBe(follow.x);
  expect(fixed.cx).toBe(0);
  expect(follow.cx).toBeGreaterThan(0);
});

it('keeps ordinary returns straight, wind shots on one arc and deliberate feints distinct', () => {
  const shots = rows.flat().filter(isShot);
  expect(shots).toHaveLength(23);
  for (const skill of [-1, ...shots]) {
    const game = incoming(0, 0);
    if (skill !== -1) {
      game.training = skill;
      game.ball.z = -9;
      game.fire(1, 1, 0, true);
    }
    const ball = game.ball;
    expect(ball.skill).toBe(skill);
    Object.assign(ball, { tx: 3, tz: 9, duration: 1 });
    game.x = -7;
    game.turns = 24;
    let last = 0,
      turns = 0,
      direction = 0;
    for (let f = 0; f < 200 && !ball.bounced; f++) {
      game.frame(1 / 120, 0, 0);
      const delta = Math.sign(ball.x - last);
      if (direction && delta && direction !== delta) turns++;
      direction = delta || direction;
      last = ball.x;
      expect(Number.isFinite(ball.x + ball.z + ball.h)).toBe(true);
    }
    expect(ball.bounced).toBe(true);
    expect(ball.x).toBeCloseTo(ball.tx);
    if (skill === 19 || skill === 35) expect(turns).toBeGreaterThan(1);
    else expect(turns).toBeLessThanOrEqual(ball.element === 3 ? 1 : 0);
  }
});

it('carries an ordinary cross-court return through the bounce without a second curve', () => {
  const game = incoming(0, 0);
  const ball = game.ball;
  Object.assign(ball, { x: -5, sx: -5, tx: -3, cutSpin: 1 });
  game.x = 6;
  for (let f = 0; f < 130 && game.phase === 'live'; f++) {
    const x = ball.x;
    game.frame(1 / 60, 0, 0);
    expect(ball.x).toBeGreaterThanOrEqual(x);
  }
  expect(game.score).toEqual([0, 1]);
});

it('keeps long practice sessions free from match point modifiers', () => {
  const game = new Match();
  game.training = 9;
  game.play();
  game.score = [12, 7];
  game.ready();
  expect(game.ace).toBe(false);
  expect(game.ignition()).toBe(0);
  game.training = -1;
  game.ready();
  expect(game.ace).toBe(true);
});
