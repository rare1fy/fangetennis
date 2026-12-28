import { expect, it, vi } from 'vitest';
import { InstancedMesh, Matrix4, Scene } from 'three';
import { Match } from '../src/core/match';
import { createFootwork } from '../src/present/motion';
import { createRallyPose } from '../src/present/eventsPose';
import { createClay } from '../src/present/clay';
import { athlete } from '../src/present/vinyl';
import { disposeScenes } from '../src/present/dispose';

it.each([30, 60, 120])('braces once and settles the running weight within 100 ms at %i Hz', (hz) => {
  const sample = createFootwork();
  let x = 0, tick = 0;
  const move = (v: number) => sample(0, x += v / hz, 8, tick++ / hz);
  move(0);
  expect(move(8).push.x).toBeCloseTo(-1);
  for (let i = 1; i < hz / 2; i++) expect(move(8).push.strength).toBe(0);
  const cut = move(-8);
  expect(cut.push.braking).toBe(true);
  expect(cut.push.x).toBeCloseTo(1);
  expect(cut.push.strength).toBeGreaterThan(0.8);
  expect(sample(0, x, 8, (tick - 1) / hz).push.strength).toBe(0);
  for (let i = 1; i < hz / 2; i++) expect(move(-8).push.strength).toBe(0);
  expect(move(0).push.x).toBeCloseTo(-1);
  for (let i = 1; i < hz / 10; i++) expect(move(0).push.strength).toBe(0);
  expect(cut.run).toBe(0);
  expect(Math.abs(cut.lean)).toBeLessThan(0.04);
  expect(sample(0, x + 6, 8, tick / hz).push.strength).toBe(0);
});

it('keeps the running gait on a sharp cut, anchors scuffs and suppresses them in reduced motion', ({ onTestFinished }) => {
  const g = new Match();
  g.play();
  g.motionOK = true;
  g.phase = 'live';
  g.time = 3;
  g.ball.to = 1;
  // The vinyl rig draws a face texture in the browser. No rasterizer is
  // needed for this test of the real foot transforms and contact geometry.
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const m = athlete(g.hero);
  const pose = createRallyPose();
  const scene = new Scene();
  const clay = createClay(scene);
  const marks = scene.children[2] as InstancedMesh;
  const tick = (dx: number) => {
    g.x += dx / 60;
    g.time += 1 / 60;
    const result = pose(m, g, 0, g.hero);
    clay.begin(g, true, 0);
    clay.plant(m, 0, result.push);
    clay.finish();
    return result;
  };
  tick(0);
  for (let n = 0; n < 25; n++) tick(8);
  const x = g.x;
  expect(tick(-8).push?.braking).toBe(true);
  expect(m.userData.gait).toBeGreaterThanOrEqual(0);
  expect(marks.count).toBe(3);
  for (let n = 0; n < 6; n++) tick(-8);
  const position = new Matrix4();
  marks.getMatrixAt(1, position);
  expect(position.elements[12]).toBeGreaterThan(x - 0.3);
  g.motionOK = false;
  tick(0);
  expect(marks.visible).toBe(false);
  disposeScenes(m, scene);
});

it('stops following the old direction within a quarter second after release', () => {
  const g = new Match();
  g.play();
  g.net = g.follow = true;
  g.x = 5;
  g.ball.x = 0;
  for (let i = 0; i < 15; i++) g.frame(1 / 60, 0, 0);
  expect(Math.abs(g.cx - 5 * 0.56)).toBeLessThan(0.04);
});
