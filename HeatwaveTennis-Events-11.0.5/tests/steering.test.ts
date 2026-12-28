import { expect, it, vi } from 'vitest';
import { footwork } from '../src/core/data';
import { Match } from '../src/core/match';
import { createRooms } from '../src/net/client';
import { createPrediction } from '../src/net/prediction';
import * as platform from '../src/platform/socket';

function play(hero = 0) {
  const game = new Match();
  game.hero = hero;
  game.play();
  game.phase = 'live';
  game.time = 3;
  game.eventId = -1;
  game.ball = { x: 0, z: -9, h: 1.8, to: 0, tx: 0, tz: 9 };
  game.fire(1, 1, 0, true);
  Object.assign(game.ball, { tx: 0, tz: 9, duration: 1, spin: 0 });
  return game;
}

it('rejects thumb jitter, keeps a baseline sprint straight and preserves diagonal travel', () => {
  const g = play();
  g.joy = [200, 800, 0, 0, 1];
  g.steer(211, 807);
  expect(g.joy.slice(2, 4)).toEqual([0, 0]);
  g.steer(230, 800);
  expect(g.joy[2]).toBeGreaterThan(0.1);
  expect(g.joy[2]).toBeLessThan(0.16);
  g.steer(300, 807);
  expect(g.joy[2]).toBeCloseTo(1);
  expect(g.joy[3]).toBe(0);
  g.steer(g.joy[0] - 60, g.joy[1] - 80);
  expect(g.joy[2]).toBeCloseTo(-0.6);
  expect(g.joy[3]).toBeCloseTo(-0.8);
});

it('brakes on pulling back from a sprint without creeping or reversing at the old centre', () => {
  const g = play();
  g.joy = [100, 300, 0, 0, 1];
  g.steer(250, 300);
  const centre = g.joy[0];
  for (let x = 249; x >= centre; x--) {
    g.steer(x, 300);
    expect(g.joy[2]).toBeGreaterThanOrEqual(0);
    if (x <= centre + 24) expect(g.joy[2]).toBe(0);
  }
  g.steer(centre - 12, 300);
  expect(g.joy[2]).toBeLessThan(0);
  g.steer(centre - 110, 300);
  // A fresh gesture may reuse the same touch ID.
  g.joy = [100, 300, 0, 0, 1];
  g.steer(100, 300);
  expect(g.joy).toEqual([100, 300, 0, 0, 1]);
});

it.each([30, 60, 120])('plants and reverses in the first local frame under 150 ms RTT at %i Hz', (hz) => {
  for (const action of [0, -1]) {
    const g = play();
    g.net = true;
    g.lan.ping = 150;
    const render = createPrediction(),
      speed = 9.1 * footwork(g.hero);
    let last = 0;
    for (let i = 0; i <= hz * 0.8; i++) {
      const now = (i * 1000) / hz;
      if (i % (hz / 30) === 0) {
        // Snapshots at 30 Hz, with alternate packets one tick late.
        const t = Math.max(0, now - 150 - ((i / (hz / 30)) % 2 ? 16 : 0));
        g.x = (speed * (Math.min(t, 400) + action * Math.max(0, t - 400))) / 1000;
        g.time = 3 + now / 1000;
        g.ball = { ...g.ball, age: now / 1000 };
        render.receive(g, i + 1, now);
      }
      const before = g.x;
      const view = render.sample(g, now < 400 ? 1 : action, 0, now);
      if (now === 400) expect(view.x - last).toBeCloseTo((action * speed) / hz, 5);
      if (!action && now >= 700) expect(view.x).toBeCloseTo(0.4 * speed, 2);
      expect(Math.abs(view.x - g.x)).toBeLessThanOrEqual(0.881);
      expect(g.x).toBe(before);
      last = view.x;
    }
  }
});

it('predicts dash speed without announcing a skill or overriding forced displacement', () => {
  const g = play(1);
  g.net = true;
  g.ball.tx = 5;
  const render = createPrediction();
  render.receive(g, 1, 0);
  render.sample(g, 0, 0, 0);
  const view = render.sample(g, 1, 0, 1000 / 60);
  expect(view.x - g.x).toBeCloseTo((9.1 * footwork(1) * 1.35) / 60, 5);
  expect(g.ball.dashed).toBeFalsy();
  g.growth[0].slide10 = g.time + 0.2;
  expect(render.sample(g, 1, 0, 35).x).toBe(g.x);
  g.growth[0].slide10 = 0;
  g.growth[0].sidePush = -0.4;
  expect(render.sample(g, 1, 0, 50).x).toBe(g.x);
});

it('sends direction changes early and keeps rapid pointer noise within the room budget', () => {
  vi.useFakeTimers();
  vi.setSystemTime(10000);
  const g = play(),
    rooms = createRooms(g);
  const moves: number[][] = [];
  let connect: () => void;
  vi.spyOn(platform, 'roomURL').mockReturnValue('ws://localhost/room');
  vi.spyOn(platform, 'openSocket').mockImplementation((_url, opened) => {
    connect = opened;
    return {
      send(raw) {
        const packet = JSON.parse(raw);
        if (packet.op === 'input') moves.push(packet.move);
      },
      close() {},
    };
  });
  try {
    rooms.join();
    connect();
    g.reset('play');
    rooms.move(1, 0);
    vi.setSystemTime(10004);
    rooms.move(0.95, 0.05);
    rooms.move(-1, 0);
    vi.setSystemTime(10008);
    rooms.move(0, 0, true);
    expect(moves).toEqual([[1, 0], [-1, 0], [0, 0]]);
    for (let t = 10010; t < 11000; t++) {
      vi.setSystemTime(t);
      rooms.move(t % 2 ? -1 : 1, 0);
    }
    expect(moves.length).toBeLessThan(90);
  } finally {
    rooms.leave();
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
