import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3, Scene, InstancedMesh } from 'three';
import { Match } from '../src/core/match';
import { tempo } from '../src/core/tempo';
import { frameCourt } from '../src/present/direction';
import { createClay } from '../src/present/clay';
import { disposeScenes } from '../src/present/dispose';

function lens() {
  const camera = new PerspectiveCamera(43, 9 / 16, 0.1, 260);
  const match = new Match();
  match.play();
  match.follow = false;
  const update = (delay: number, impulse = 0) => {
    match.delay = delay;
    frameCourt(camera, match, impulse);
    return [...camera.projectionMatrix.elements, ...camera.matrixWorld.elements];
  };
  return { camera, match, update };
}

it('frames the opening safely and reaches the regular view before the ball is tossed', () => {
  const { camera, match, update } = lens();
  const regular = update(tempo.toss);
  expect(update(tempo.opening)).not.toEqual(regular);
  expect(update(0.85)).toEqual(regular);
  for (let n = 0; n <= 100; n++) {
    update((tempo.countdown * n) / 100);
    for (const z of [9, -9]) {
      const pt = new Vector3(0, 1.4, z).project(camera);
      expect(Math.max(Math.abs(pt.x), Math.abs(pt.y))).toBeLessThan(0.99);
    }
  }
  match.training = 9;
  expect(update(tempo.countdown)).toEqual(regular);
  match.training = -1;
  match.motionOK = false;
  expect(update(tempo.countdown, 1)).toEqual(regular);
});

it('brings both point views home, keeping the celebration close for the final point', () => {
  const { match, update } = lens();
  const regular = update(0.2);
  match.phase = 'point';
  match.x = 5;
  match.ai = -5;
  for (const winner of [0, 1]) {
    match.lastWin = winner;
    expect(update(tempo.point)).toEqual(regular);
    expect(update(0.55)).not.toEqual(regular);
    expect(update(0)).toEqual(regular);
  }
  match.finalPoint = true;
  expect(update(0)).not.toEqual(regular);
  match.motionOK = false;
  expect(update(0.5)).toEqual(regular);
});

it('emits clay once per bounce and clears the pool on compact and reduced-motion frames', () => {
  const scene = new Scene(),
    { match } = lens(),
    clay = createClay(scene);
  const grains = scene.children[1] as InstancedMesh;
  match.phase = 'live';
  match.time = match.lastDrop = 1;
  match.lastMark = { kind: -1, x: 0, z: 8, color: '#fff', pair: null };
  const tick = (compact = false) => {
    clay.begin(match, compact, 0);
    clay.finish();
    return grains.count;
  };
  expect(tick()).toBe(10);
  expect(tick()).toBe(10);
  match.time += 0.42;
  expect(tick()).toBe(0);
  clay.spray(1, 8, 12, 1);
  expect(tick()).toBe(12);
  expect(tick(true)).toBe(0);
  match.motionOK = false;
  match.lastDrop = match.time;
  expect(tick()).toBe(0);
  disposeScenes(scene);
});
