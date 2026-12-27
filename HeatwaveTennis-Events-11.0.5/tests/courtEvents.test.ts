import { expect, it } from 'vitest';
import { Mesh, Scene } from 'three';
import { Match } from '../src/core/match';
import { courtEvents } from '../src/present/courtEvents';
import { flightRatio } from '../src/core/flight';

function ballFor(event: number, x = 0, z = 8, tz = -8) {
  const g = new Match();
  g.versus = true;
  g.hero = 0;
  g.rival = 1;
  g.play();
  g.phase = 'live';
  g.eventId = event;
  g.time = 1;
  g.x = x;
  g.z = z;
  g.ai = -6;
  g.aiZ = 10;
  g.ball = { x, z, tx: 0, tz: z, to: 0, h: 1.2, speed: 16, element: -1, finisher: -1 };
  g.fire(0, 1, 0, true);
  Object.assign(g.ball, { tx: x, tz, element: -1, finisher: -1, spin: 0, duration: 0.8, skill: -1 });
  return g;
}

it.each([30, 60, 120])('net affects actual short and deep crossings only at %i Hz', (hz) => {
  for (const [z, tz] of [
    [3, -9],
    [9, -3],
    [8, -8],
  ]) {
    const g = ballFor(8, 0, z, tz);
    const p = g.ball;
    for (let n = 0; n < hz * 0.82 && !p.bounced; n++) {
      g.time += 1 / hz;
      g.advance(1 / hz, 0, 0);
      if (p.z > 0) expect(p.netJet).toBeUndefined();
      if (p.z <= 0) expect(p.netJet).toBeCloseTo(0.36);
    }
    expect(p.bounced).toBe(true);
    expect(p.touchAge).toBeLessThan(0.8);
    expect(p.netX).toBeCloseTo(0);
  }
  const outside = ballFor(8, 4);
  for (let j = 0; j < 0.61 * hz; j++) outside.advance(1 / hz, 0, 0);
  expect(outside.ball.netChecked).toBe(true);
  expect(outside.ball.netJet).toBeUndefined();
});
it('does not change speed before crossing, then accelerates smoothly', () => {
  for (const net of [0.23, 0.5, 0.76]) {
    const p = { skill: -1, element: -1, finisher: -1, netJet: 0.36 };
    const speed = (t: number) => (flightRatio(p, t + 0.00001, net) - flightRatio(p, t, net)) / 0.00001;
    expect(speed(net)).toBeCloseTo(1, 5);
    expect(speed(net + 0.04)).toBeCloseTo(1.18, 3);
    expect(speed(net + 0.09)).toBeCloseTo(1.36, 5);
  }
});
it('mirrors the charged net on the second seat and excludes finishers', () => {
  const g = new Match();
  const room = g.roomEngine([1, 2], 0, 11);
  Object.assign(g.ball, { netX: 2.7, netJet: 0.36 });
  expect(room.state(1).ball.netX).toBe(-2.7);
  const game = ballFor(8);
  game.ball.finisher = 0;
  for (let n = 0; n < 38; n++) game.advance(1 / 60, 0, 0);
  expect(game.ball.netJet).toBeUndefined();
});
it('rotates standard solo events between points but respects event practice and the endgame', () => {
  const g = new Match();
  g.play();
  const seen = [g.eventId];
  for (let i = 1; i < 11; i++) {
    g.score = [Math.ceil(i / 2), Math.floor(i / 2)];
    g.ready();
    if (g.eventId !== seen.at(-1)) {
      expect(seen.slice(-3)).not.toContain(g.eventId);
      seen.push(g.eventId);
    }
  }
  expect(seen.length).toBeGreaterThanOrEqual(4);
  g.demo10 = 8;
  g.play();
  g.score = [4, 4];
  g.ready();
  expect(g.eventId).toBe(8);
  g.score = [10, 10];
  g.ready();
  expect(g.eventId).toBe(4);
});
it('uses solid peel models and depth-tested batches for all events, clearing on switch', () => {
  const scene = new Scene(),
    update = courtEvents(scene);
  const g = ballFor(5);
  const batch = scene.getObjectByName('Court event') as Mesh;
  const peel = scene.getObjectByName('Banana peel') as Mesh;
  expect(peel.geometry.index.count).toBeGreaterThan(300);
  for (let i = 0; i <= 12; i++) {
    g.eventId = i;
    g.turns = 9;
    g.time = 1;
    g.ball.age = 0.21;
    g.ball.charge106 = true;
    g.lastMark = { x: 3, z: 8, color: '#ff0', pair: '', kind: -1 };
    g.lastDrop = 0.86;
    Object.assign(g.ball, { netAt: 0.95, netX: 0 });
    for (const d of g.growth) d.peel = { at: i === 5 ? 0.93 : 1.2, x: 2, z: 7.5 };
    update(g);
    expect(peel.visible).toBe(i === 5);
    if (i === 5) {
      expect(peel.position.x).toBe(2);
      expect(peel.position.z).toBe(7.5);
    }
    expect(batch.visible, String(i)).toBe(true);
    expect(!Array.isArray(batch.material) && batch.material.depthTest).toBe(true);
    const count = batch.geometry.drawRange.count;
    const a = batch.geometry.getAttribute('position');
    expect(count).toBeLessThanOrEqual(a.count);
    expect(a.array.slice(0, count * 3).every(Number.isFinite)).toBe(true);
    if (i === 7) for (let j = 0; j < count; j++) expect(a.getY(j)).toBeLessThan(0.04);
  }
  g.eventId = -1;
  update(g);
  expect(batch.visible).toBe(false);
});
