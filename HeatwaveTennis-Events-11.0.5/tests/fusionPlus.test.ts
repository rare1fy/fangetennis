import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { returnPace } from '../src/core/movement';
import { eventPennants } from '../src/present/eventPennants';
import { Mesh, Scene } from 'three';

function rally(id: number, mix: number, z = 8) {
  const g = new Match();
  g.hero = id;
  g.rival = 0;
  g.home();
  g.versus = true;
  g.play();
  g.phase = 'live';
  g.time = 6;
  g.x = -1;
  g.ai = 2;
  g.z = z;
  g.aiZ = 8;
  g.eventId = 3;
  Object.assign(g.growth[0], { level: 1, perks: [mix], meter: 2 });
  g.ball = { tx: -1, tz: z, x: -1, z, h: 1.2, speed: 17, finisher: -1, element: -1, to: 0 };
  return g;
}

it('keeps perfect ice mirror wide without revealing its real lane', () => {
  const g = rally(2, 4);
  g.fire(0, 2, 0);
  expect(g.ball.combo).toBe('24');
  expect(g.ball.tx).toBeLessThanOrEqual(-3.68);
  expect(g.ball.fakeTarget).toBeGreaterThan(3);
});
it.each([1, 4])('front court star perfect inherits the short reverse bounce with mentor %i', (mix) => {
  const g = rally(5, mix, 4.8);
  g.fire(0, 2, 0);
  expect(g.ball.skill).toBe(18);
  expect(Math.abs(g.ball.tz)).toBeCloseTo(5.85);
  expect(Math.abs(g.ball.tx)).toBeGreaterThan(5);
});
it('defended thunder assists expire, reset and do not stack with dash or reflection', () => {
  for (const [combo, united, reflected, hooked, expected] of [
    ['13', false, false, false, 1.05],
    ['13', false, false, true, 1],
    ['13', true, false, false, 1.06],
    ['51', true, false, false, 1.06],
    ['51', true, true, false, 1],
  ] as const) {
    const g = rally(3, 2);
    Object.assign(g.ball, { combo, united, reflected, hooked });
    g.fire(0, 1, 0);
    expect(returnPace(g, 1, 1)).toBe(expected);
    g.growth[1].dashBack = g.time + 0.1;
    expect(returnPace(g, 1, 1)).toBe(1.1);
    g.time += 0.26;
    expect(returnPace(g, 1, 1)).toBe(1);
    g.ready();
    expect(g.growth[1].returnSpan).toBe(0);
  }
});
it('shadow fire redirects exactly one quarter of knockback only on a wrong read', () => {
  const receive = (misreadDir: number, quality: number) => {
    const g = rally(3, 2);
    Object.assign(g.ball, { combo: '40', united: true, element: 4, mix: 0, misreadDir });
    g.fire(0, quality, 0);
    return g.growth[0];
  };
  const normal = receive(0, 1),
    wrong = receive(-1, 1);
  expect(wrong.sidePush).toBeCloseTo(-normal.push * 0.25);
  expect(wrong.push + Math.abs(wrong.sidePush)).toBeCloseTo(normal.push);
  expect(receive(1, 2).sidePush).toBe(0);
});
it('windsocks follow crosswind without adding more meshes per frame', () => {
  const scene = new Scene(),
    g = rally(3, 1);
  const update = eventPennants(scene);
  const sock = scene.children[0] as Mesh;
  const tip = () => sock.geometry.getAttribute('position').getX(24);
  g.round = 1;
  update(g);
  const right = tip();
  g.round = 2;
  update(g);
  expect(tip()).toBeLessThan(right - 2.5);
  g.eventId = 7;
  update(g);
  expect(sock.visible).toBe(false);
  expect(scene.children.length).toBe(1);
});
