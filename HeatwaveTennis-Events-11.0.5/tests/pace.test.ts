import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { progress } from '../src/core/flight';
import { footwork } from '../src/core/data';

const ids = [0, 1, 2, 3, 4, 5];
const speed = (id: number) => 9.1 * footwork(id);

function serve(game: Match, x = 0, receiver = 0) {
  const z = receiver ? -9 : 9;
  game.phase = 'live';
  game.time = 3;
  game.eventId = -1;
  game.ball = { x: 0, z: -z, h: 1.8, to: receiver, tx: 0, tz: 0 };
  game.fire(1 - receiver, 1, 0, true);
  Object.assign(game.ball, { tx: x, tz: z, duration: 0.8, spin: 0 });
}

function solo(id: number, x = 0) {
  const game = new Match();
  game.hero = id;
  game.play();
  serve(game, x);
  return game;
}

it.each([30, 60, 120])('tracks stick strength and stops or reverses on the first frame at %i Hz', (hz) => {
  for (const id of ids) {
    const game = solo(id);
    const step = speed(id) / hz;
    game.frame(1 / hz, 0.5, 0);
    expect(game.x).toBeCloseTo(step / 2, 8);
    game.frame(1 / hz, -1, 0);
    expect(game.x).toBeCloseTo(-step / 2, 8);
    const stopped = game.x;
    game.frame(1 / hz, 0, 0);
    expect(game.x).toBe(stopped);
    game.frame(1 / hz, 0.6, -0.8);
    expect(Math.hypot(game.x - stopped, game.z - 9)).toBeCloseTo(step, 8);
  }
});

it('matches solo displacement on both sides of a mirrored room', () => {
  for (const id of ids) {
    const local = solo(id);
    const server = new Match();
    const room = server.roomEngine([id, id], 1);
    serve(server);
    const move = [0.6, -0.8];
    for (let i = 0; i < 15; i++) {
      local.frame(1 / 60, move[0], move[1]);
      room.step([move, move]);
    }
    for (const side of [0, 1]) {
      const state = room.state(side);
      expect(state.x).toBeCloseTo(local.x, 8);
      expect(state.z).toBeCloseTo(local.z, 8);
    }
  }
});

it('retains the long-distance dash bonus and scales the CPU chase with the same running pace', () => {
  const fox = solo(1, 5.4);
  fox.frame(1 / 60, 1, 0);
  expect(fox.x * 60).toBeCloseTo(speed(1) * 1.35, 6);
  // The first chase now uses each difficulty's own speed budget, with
  // the same global run scale and footwork multiplier as the player.
  for (const [level, pace] of [7.11, 7.73, 9.27].entries()) {
    const cpu = solo(0);
    cpu.soloRival = 3;
    cpu.difficulty = level;
    serve(cpu, 5.4, 1);
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      const { ai, aiZ } = cpu;
      cpu.frame(1 / 60, 0, 0);
      peak = Math.max(peak, Math.hypot(cpu.ai - ai, cpu.aiZ - aiZ) * 60);
    }
    expect(peak).toBeCloseTo(pace * footwork(3), 6);
  }
});

it('all six players can chase an ordinary wide serve after a 200 ms read without a dive', () => {
  for (const id of ids) {
    for (const x of [-4.8, 4.8]) {
      const game = solo(id, x);
      for (let f = 0; f < 72 && game.phase === 'live' && game.ball.to === 0; f++) {
        const dx = Math.max(-1, Math.min(1, (x - game.x) / 0.38));
        game.frame(1 / 60, f < 12 ? 0 : dx, 0);
      }
      expect(game.ball.to).toBe(1);
      expect(game.dive[0]).toBeLessThan(0);
    }
  }
});


it('protects every skill from a crawling release or airborne braking', () => {
  for (let skill = 0; skill <= 35; ++skill) {
    let last = 0, speed = .86;
    for (let frame = 1; frame <= 100; ++frame) {
      const next = progress(frame / 100, skill);
      const step = (next - last) * 100;
      expect(step).toBeGreaterThanOrEqual(speed - 1e-9);
      last = next;
      speed = step;
    }
    expect(last).toBeCloseTo(1, 8);
  }
});

it.each([-4,4])('bows a cross-court drive without moving the advertised bounce at x=%d', x => {
  const g = solo(0, x);
  const b = g.ball;
  Object.assign(b, { element: -1, skill: -1, finisher: -1, sx: 0 });
  for (let i = 0; i < 24; i++) g.frame(1/60, 0, 0);
  expect(Math.abs(b.x - x / 2)).toBeGreaterThan(.5);
  for (let i = 0; i < 26 && !b.bounced; i++) g.frame(1/60, 0, 0);
  expect(b.bounced).toBe(true);
  expect(b.x).toBeCloseTo(x, 7);
  expect(b.z).toBeCloseTo(9, 7);
});
