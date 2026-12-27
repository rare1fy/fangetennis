import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { tempo } from '../src/core/tempo';

const idle = [
  [0, 0],
  [0, 0],
];
function tick(game: Match, frames: number) {
  for (let i = 0; i < frames; i++) game.frame(1 / 60, 0, 0);
}

function hit(game: Match, side: number, energy = 4) {
  game.phase = 'live';
  game.eventId = -1;
  game.energy[side] = energy;
  Object.assign(game.ball, { x: 0, z: side ? -9 : 9, h: 1.2, to: side, speed: 17 });
  game.fire(side, 2, 0);
}

it('tosses from the hand only at the end of the opening and subsequent ready phases', () => {
  const game = new Match();
  game.play();
  expect(game.delay).toBe(tempo.opening);
  tick(game, 99);
  expect(game.delay).toBeCloseTo(tempo.countdown, 9);
  tick(game, 128);
  expect(game.ball).toMatchObject({ x: -0.66, h: 1.02 });
  tick(game, 17);
  expect(game.ball.x).toBeCloseTo(-0.27, 1);
  expect(game.ball.h).toBeGreaterThan(2.6);
  tick(game, 17);
  expect(game.phase).toBe('live');
  expect(game.ball.sx).toBeCloseTo(0.9);
  expect(game.ball.sh).toBeCloseTo(2.86);
  expect(game.swings[0].serve).toBe(true);
  for (let round = 1; round <= 2; round++) {
    game.won(0);
    tick(game, 71);
    expect(game.phase).toBe('point');
    tick(game, 1);
    expect(game.phase).toBe('ready');
    expect(game.delay).toBe(tempo.serve);
    tick(game, 81);
    expect(game.phase).toBe('live');
    expect(game.ball.sx).toBeCloseTo(round === 2 ? -0.9 : 0.9);
    expect(game.turns).toBe(0);
  }
  game.home();
  game.training = 9;
  game.play();
  expect(game.delay).toBe(tempo.practice);
  tick(game, 49);
  expect(game.phase).toBe('ready');
  tick(game, 1);
  expect(game.ball.skill).toBe(9);
  game.won(0);
  expect(game.delay).toBe(tempo.point);
  tick(game, 72);
  expect(game.phase).toBe('ready');
});

it('credits the winning point once before the celebration, then resolves after 87 unpaused ticks', () => {
  const game = new Match();
  game.play();
  game.score = [10, 8];
  const played = game.tour.appearances[game.hero];
  const records = game.records[0];
  game.won(0);
  const reward = game.reward;
  expect(reward).not.toBe('');
  game.won(1);
  expect(game.score).toEqual([11, 8]);
  expect(game.finalPoint).toBe(true);
  expect(game.delay).toBe(tempo.finalPoint);
  tick(game, 86);
  game.pauseGame();
  tick(game, 90);
  expect(game.mode).toBe('pause');
  game.play(false);
  expect(game.mode).toBe('play');
  tick(game, 90);
  expect(game.mode).toBe('end');
  expect(game.records[0]).toBe(records + 1);
  expect(game.tour.appearances[game.hero]).toBe(played + 1);
  expect(game.reward).toBe(reward);
});

it.each([30, 60, 90, 120, 144])('advances flight, stamina and positions on one curve at %i Hz', (hz) => {
  const game = new Match();
  game.hero = 0;
  game.play();
  hit(game, 0);
  const shot = game.ball;
  const start = game.time;
  game.growth[0].flow = 3;
  expect(game.focus.banner).toBe(1.12);
  expect(game.energy[0]).toBe(0);
  let previous = 0;
  const frames = Math.round(0.65 * hz);
  for (let i = 1; i <= frames; i++) {
    game.frame(1 / hz, 0.6, 0);
    const seconds = i / hz;
    expect(game.focus.elapsed).toBeCloseTo(seconds, 8);
    expect(shot.realAge).toBeCloseTo(seconds, 8);
    expect(shot.age).toBeCloseTo(game.time - start, 8);
    expect(game.growth[0].flow).toBeCloseTo(3 - shot.age, 8);
    if (seconds <= shot.stop + 1e-10) {
      expect(shot.age).toBeCloseTo(0, 10);
      expect(game.x).toBeCloseTo(0, 10);
    }
    const delta = shot.age - previous;
    expect(delta).toBeGreaterThanOrEqual(0);
    expect(delta).toBeLessThanOrEqual(1 / hz + 1e-10);
    previous = shot.age;
  }
  expect(game.ball).toBe(shot);
  expect(game.x).toBeGreaterThan(0.2);
  expect(shot.stop).toBe(0.38);
  expect(shot.slowSpan).toBe(0.155);
  const lost = frames / hz - shot.stop - shot.age;
  expect(lost).toBeGreaterThan(0.035);
  expect(lost).toBeLessThan(0.065);
  expect(game.stat.ult).toBe(1);
  expect(game.turns).toBe(1);
  expect(game.score).toEqual([0, 0]);
  game.ball.age = 0;
  expect(game.matchDelta(0.0001) / 0.0001).toBeCloseTo(0.44, 5);
});

it('replicates the reflection and rotates the banner without carrying over the old slow motion', () => {
  const host = new Match();
  const room = host.roomEngine([0, 5], 0);
  const players = [new Match(), new Match()];
  const sessions = players.map(() => ({ started: false, done: false }));
  players.forEach((game) => (game.net = true));
  hit(host, 0);
  for (let i = 0; i < 12; i++) room.step(idle);
  expect(host.focus.elapsed).toBeCloseTo(0.2, 8);
  hit(host, 1);
  expect(host.energy).toEqual([0, 0]);
  expect(host.ball.reflected).toBe(true);
  expect(host.focus).toMatchObject({ who: 1, id: 5, banner: 0.72, elapsed: 0 });
  expect(host.ball.slowSpan).toBe(0.21);
  for (let i = 1; i <= 27; i++) {
    room.step(idle);
    if (i % 3) continue; // Snapshots can skip ticks during network jitter.
    for (const [seat, game] of players.entries()) {
      const state = JSON.parse(JSON.stringify(room.state(seat)));
      game.receiveLan(state, sessions[seat]);
      game.frame(1 / 30, 1, 0);
      expect(game.focus.who).toBe(1 - seat);
      expect(game.focus.elapsed).toBeCloseTo(i / 60, 8);
      expect(game.time).toBe(host.time);
      expect(game.ball.age).toBe(host.ball.age);
      expect(game.ball.realAge).toBe(host.ball.realAge);
      expect(game.ball.z).toBeCloseTo(seat ? -host.ball.z : host.ball.z);
    }
  }
  expect(host.ball.stop).toBe(0.15);
  expect(host.ball.age).toBeCloseTo(0.235, 2);
  hit(host, 0, 0);
  expect(host.focus).toBeNull();
  expect(host.ball.cutIn).toBe(false);
  expect(host.turns).toBe(3);
  expect(host.stat.ult).toBe(1);
});

it('keeps rapid exchanges bounded, and awards only one point after the final double bounce', () => {
  const game = new Match();
  const room = game.roomEngine([0, 1], 0);
  for (let i = 0; i < 32; i++) {
    const side = i % 2;
    hit(game, side);
    expect(game.focus.elapsed).toBe(0);
    expect(game.focus.banner).toBe(i ? 0.72 : 1.12);
    expect(game.energy[side]).toBe(0);
    expect(game.turns).toBe(i + 1);
    for (let j = 0; j < 27; j++) room.step(idle);
    expect(game.focus.elapsed).toBeCloseTo(0.45, 8);
    expect(game.ball.age).toBeGreaterThan(0);
    expect(game.hitstop).toBe(0);
    expect(game.score).toEqual([0, 0]);
  }
  game.x = -7;
  const last = game.ball;
  Object.assign(last, { tx: 5.4, tz: 9, spin: 0 });
  for (let j = 0; j < 300 && game.phase === 'live'; j++) room.step(idle);
  expect(last.bounced).toBe(true);
  expect(game.phase).toBe('point');
  expect(game.score).toEqual([0, 1]);
  expect(game.focus).toBeNull();
  expect(game.delay).toBe(tempo.point);
  for (let i = 0; i < 72; i++) room.step(idle);
  expect(game.phase).toBe('ready');
  expect(game.score).toEqual([0, 1]);
  expect(game.finalPoint).toBe(false);
  expect(game.hitstop).toBe(0);
});
