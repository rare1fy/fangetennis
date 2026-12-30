import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { footwork } from '../src/core/data';
import { createPrediction } from '../src/net/prediction';

function setup(ping = 90) {
  const g = new Match();
  g.hero = 3;
  g.net = true;
  g.play();
  g.phase = 'live';
  g.time = 3;
  g.lan.ping = ping;
  g.ball = { x: 0, z: -9, h: 1.3, tx: 3.1, tz: 7, to: 0, age: 0 };
  return g;
}

it.each([40, 90, 150, 230])('reconciles stops and reversals at %i ms RTT with dropped packets', (ping) => {
  const g = setup(ping);
  const render = createPrediction();
  const speed = 7.644 * footwork(g.hero);
  // A recorded stick profile with one immediate reversal and one stop.
  const axis = (t: number) => (t < 480 ? 1 : t < 960 ? -1 : t < 1440 ? 0 : t < 1920 ? -1 : 0);
  const position = (t: number) =>
    (speed * Math.max(-480, Math.min(Math.max(0, t), Math.max(0, 960 - t), 1440 - t))) / 1000;
  let raw = 0,
    predicted = 0,
    jerk = 0,
    rawJerk = 0;
  let previous = 2,
    previousRaw = 2,
    lastStep = 0,
    lastRawStep = 0;
  for (let i = 0; i < 160; i++) {
    const now = (i * 1000) / 60;
    if (i % 2 === 0 && ![32, 86, 88].includes(i)) {
      g.time = 3 + now / 1000;
      g.x = position(now - ping);
      g.z = 8;
      g.ai = 2 * Math.cos(now / 430);
      g.aiZ = 8;
      g.ball = { ...g.ball, x: now / 820, z: now / 310, age: now / 1000 };
      render.receive(g, i, now);
    }
    const serverX = g.x,
      serverBall = g.ball;
    const v = render.sample(g, axis(now), 0, now);
    raw += Math.abs(g.x - position(now));
    predicted += Math.abs(v.x - position(now));
    const step = v.ai - previous,
      rawStep = g.ai - previousRaw;
    jerk += Math.abs(step - lastStep);
    rawJerk += Math.abs(rawStep - lastRawStep);
    previous = v.ai;
    previousRaw = g.ai;
    lastStep = step;
    lastRawStep = rawStep;
    expect(g.x).toBe(serverX);
    expect(g.ball).toBe(serverBall);
    expect(v.contactZone()).toEqual(g.contactZone());
    expect(Math.abs(v.x - serverX)).toBeLessThanOrEqual(0.881);
    expect(v.time).toBeLessThanOrEqual(g.time);
    expect(v.ball.z).toBeLessThanOrEqual(g.ball.z);
  }
  expect(predicted).toBeLessThan(raw * 0.75);
  expect(jerk).toBeLessThan(rawJerk * 0.25);
  expect(render.sample(g, 0, 0, 2700).x).toBeCloseTo(g.x, 2);
});

it('never blends across a reveal, a bounce, contact or a round change', () => {
  const g = setup(),
    render = createPrediction();
  g.ball.hidden = true;
  render.receive(g, 1, 0);
  render.sample(g, 1, 0, 0);
  for (const [i, change] of [{ hidden: false }, { bounced: true }, { to: 1 }, { to: 0 }].entries()) {
    g.time += 1 / 30;
    g.ball = { ...g.ball, ...change, x: i % 2 ? 3 : -3, z: i };
    if (i === 3) g.round++;
    render.receive(g, 2 * i + 3, 33 * (i + 1));
    const v = render.sample(g, 1, 0, 33 * (i + 1));
    expect(v.ball).toEqual(g.ball);
    expect(v.time).toBe(g.time);
    if (i === 3) expect(v.x).toBe(g.x);
  }
});

it('returns to authoritative values on a stall, hit stop and reconnect', () => {
  const g = setup(),
    render = createPrediction();
  render.receive(g, 54, 0);
  render.sample(g, 1, 0, 0);
  expect(render.sample(g, 1, 0, 16).x).toBeGreaterThan(g.x);
  g.hitstop = 0.08;
  expect(render.sample(g, 1, 0, 32)).toBe(g);
  g.hitstop = 0;
  expect(render.sample(g, 1, 0, 340)).toBe(g);
  render.reset();
  g.x = -4;
  g.ai = 5;
  g.time = 0;
  render.receive(g, 0, 360);
  const v = render.sample(g, 1, 0, 360);
  expect([v.x, v.ai, v.time]).toEqual([-4, 5, 0]);
  g.net = false;
  expect(render.sample(g, 1, 0, 410)).toBe(g);
});

it('allows only the room engine to change the score and return a shot', () => {
  const host = new Match(),
    client = setup();
  const room = host.roomEngine([3, 5], 1, 5);
  const render = createPrediction(),
    session = { started: false, done: false };
  let packets = 0;
  for (let tick = 0; tick < 600; tick++) {
    const now = (tick * 1000) / 60;
    room.step([
      [0, 0],
      [0, 0],
    ]);
    if (!(tick % 3)) {
      const packet = JSON.parse(JSON.stringify(room.state(0)));
      client.receiveLan(packet, session);
      render.receive(client, packet.frame, now);
      packets++;
    }
    const view = render.sample(client, 1, -1, now);
    expect(view.score).toBe(client.score);
    expect(view.turns).toBe(client.turns);
    if (client.phase === 'point') break;
  }
  expect(packets).toBeGreaterThan(15);
  expect(client.score).toEqual(host.score);
  expect(client.phase).toBe('point');
});

it.each(['ready','point','live'] as const)('smooths 30 Hz %s snapshots without mutating the match', phase => {
  const g = setup(), render = createPrediction();
  g.phase = phase;
  let prior = 0;
  for (let i = 0; i < 60; i++) {
    const now = i * 1000 / 60;
    if (!(i % 2)) {
      g.time = 3 + i / 60;
      g.delay = 5 - g.time;
      g.ball = { ...g.ball, x: g.time - 3 };
      render.receive(g, i, now);
    }
    const before = g.time, delay = g.delay;
    const view = render.sample(g, 0, 0, now);
    if (i > 6) {
      expect(view.time - prior).toBeGreaterThan(0.01);
      expect(view.time - prior).toBeLessThan(0.022);
      expect(view.delay).toBeCloseTo(5 - view.time);
      expect(view.ball.x).toBeCloseTo(view.time - 3);
    }
    expect(g.time).toBe(before);
    expect(g.delay).toBe(delay);
    prior = view.time;
  }
});

it('tracks the displayed runner immediately without changing authoritative tracking or the shot', () => {
  const g = setup(), render = createPrediction();
  g.follow = true;
  g.ball.x = g.x = g.cx = 0;
  const z = g.z, ball = g.ball;
  render.receive(g, 2, 0);
  render.sample(g, 0, 0, 0);
  const displayed = render.sample(g, 1, 0, 16);
  g.frame(.016, 1, 0, displayed);
  expect(g.cx).toBeCloseTo(displayed.x * .56 * (1 - Math.exp(-.016 * 11)), 6);
  expect(g.cx).toBeGreaterThan(0);
  expect([g.x, g.z, g.ball]).toEqual([0, z, ball]);
});
