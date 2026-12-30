import { expect, it } from 'vitest';
import { Match } from '../src/core/match';

function ball(event: number, x = 0, z = 8, tz = -8) {
  const g = new Match();
  g.versus = true;
  g.play();
  g.phase = 'live';
  g.eventId = event;
  g.round = 1;
  g.time = 1;
  g.ball = {
    x,
    z,
    tx: x,
    tz,
    to: 1,
    h: 1.2,
    sx: x,
    sz: z,
    sh: 1.2,
    age: 0,
    duration: 0.8,
    element: -1,
    finisher: -1,
    mix: -1,
    skill: -1,
    spin: 0,
    wind10: 2.2,
  };
  return g;
}

function step(g: Match) {
  g.time += 1 / 120;
  g.advance(1 / 120, 0, 0);
}

it.each([3, 6])('event %i rounds the wind at the sideline rather than riding the wall', (event) => {
  const g = ball(event, 5.75);
  let peak = 0,
    peakChange = 0,
    last = 0;
  for (let i = 0; i < 96; i++) {
    const x = g.ball.x;
    step(g);
    const vx = (g.ball.x - x) * 120;
    peakChange = Math.max(peakChange, Math.abs(vx - last));
    peak = Math.max(peak, g.ball.x);
    last = vx;
  }
  expect(peak).toBeGreaterThan(6.9);
  expect(peak).toBeLessThan(7.65);
  expect(peakChange).toBeLessThan(4);
  expect(g.ball.x).toBeCloseTo(5.75);
});

it('limits a near-net updraft without moving the advertised landing spot', () => {
  const g = ball(12, 0, 2, -10),
    base = ball(-1, 0, 2, -10);
  let maxRise = 0;
  for (let i = 0; i < 96; i++) {
    const before = g.ball.h - base.ball.h;
    step(g);
    step(base);
    maxRise = Math.max(maxRise, (g.ball.h - base.ball.h - before) * 120);
  }
  expect(maxRise).toBeGreaterThan(9);
  expect(maxRise).toBeLessThan(20);
  expect(g.ball.z).toBeCloseTo(-10);
});

it('keeps net acceleration readable when multiple perks fire in the same exchange', () => {
  const g = ball(8);
  Object.assign(g.ball, { flashStep: true, jet10: 0.2, gearJet: 0.38 });
  let maxSpeed = 0;
  for (let i = 0; i < 96 && !g.ball.bounced; i++) {
    const z = g.ball.z;
    step(g);
    maxSpeed = Math.max(maxSpeed, (z - g.ball.z) * 120);
  }
  expect(g.ball.netJet).toBeGreaterThan(0);
  expect(maxSpeed).toBeLessThan(45);
  expect(g.ball.bounced).toBe(true);
});

it.each([30, 60, 120])('keeps all court events moving forward until first bounce at %i Hz', (hz) => {
  for (let event = 0; event <= 12; event++) {
    for (let element = 0; element < 6; element++) {
      const g = ball(event);
      const p = g.ball;
      g.turns = 5;
      Object.assign(p, { element, skill: [10, 11, 20, 15, 19, 26][element], tx: 2.5 });
      if (element === 2) p.iceCut = 0.58;
      if (element === 4) Object.assign(p, { fakeTarget: -2.5, reveal: 0.46 });
      if (event === 11) g.strike10(0, 1, g.growth[0], p, p, false, false);
      let last = 0,
        worst = 0;
      for (let i = 0; i < hz && !p.bounced; i++) {
        const prevZ = p.z;
        g.time += 1 / hz;
        g.advance(1 / hz, 0, 0);
        if (p.bounced) break;
        const speed = (prevZ - p.z) * hz;
        worst = Math.min(worst, speed - last);
        last = speed;
      }
      const label = 'event ' + event + ' element ' + element;
      expect(worst, label).toBeGreaterThan(-1e-6);
      expect(p.bounced, label).toBe(true);
      expect(p.z, label).toBeCloseTo(-8);
      expect(p.x, label).toBeCloseTo(2.5);
    }
  }
});

it.each([30, 60, 120])('samples a curved shot on the exact net boundary at %i Hz', (hz) => {
  const net = 3.5 / 12.5,
    amplitude = 1.6;
  for (const crossing of [3.4999, 3.5001]) {
    const g = ball(8, crossing - amplitude * Math.sin(net * Math.PI), 3.5, -9);
    g.ball.gearArc = amplitude;
    for (let i = 0; i < hz && !g.ball.netChecked; i++) {
      g.time += 1 / hz;
      g.advance(1 / hz, 0, 0);
    }
    expect(g.ball.netChecked).toBe(true);
    if (crossing < 3.5) expect(g.ball.netX).toBeCloseTo(crossing, 6);
    else expect(g.ball.netJet).toBeUndefined();
  }
});
