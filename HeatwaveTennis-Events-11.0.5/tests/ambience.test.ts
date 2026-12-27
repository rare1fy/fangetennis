import { expect, test } from 'vitest';
import { InstancedMesh, Scene, ShadowMaterial } from 'three';
import { Match } from '../src/core/match';
import { tempo } from '../src/core/tempo';
import { createArena, harborLights } from '../src/present/arena';
import { applause, grandstand } from '../src/present/grandstand';
import { disposeScenes } from '../src/present/dispose';

test('the winning end reacts first and reduced motion does not drive a stadium wave', () => {
  const frame = new Match();
  frame.play();
  frame.phase = 'point';
  frame.motionOK = true;
  frame.delay = tempo.point - 0.25;
  for (const winner of [0, 1]) {
    frame.lastWin = winner;
    const end = winner ? -12 : 12;
    expect(applause(frame, 8, end, 0, false)).toBeGreaterThan(0);
    expect(applause(frame, 8, -end, 0, false)).toBe(0);
  }
  const scene = new Scene();
  const stand = grandstand(
    scene,
    [
      [9, 1, -12, 0],
      [-9, 1, 12, 1],
    ],
    (colors) => colors[0],
  );
  const faces = scene.children[1] as InstancedMesh;
  stand.update(frame, false);
  expect(faces.count).toBe(10);
  frame.time += 0.1;
  stand.update(frame, true);
  expect(faces.count).toBe(6);
  frame.motionOK = false;
  expect(applause(frame, 8, -12, 0, true)).toBe(0);
  disposeScenes(scene);
});

test('compact courts skip harbour flares, rain instances and the skinned shadow pass', () => {
  const scene = new Scene();
  const arena = createArena(scene);
  const glow = harborLights(scene);
  const rain = scene.children.find((m) => m instanceof InstancedMesh);
  const shadows = scene.children.find((m) => 'material' in m && m.material instanceof ShadowMaterial);
  const lamps = scene.children[scene.children.length - 1];
  for (const compact of [false, true, false]) {
    arena.weather(21.4, false, compact, true);
    glow(21.4, 1, 0, compact);
    expect(arena.stage.rain.value).toBeGreaterThan(0.9);
    expect(arena.stage.detail.value).toBe(Number(!compact));
    expect(shadows.visible).toBe(!compact);
    expect(lamps.visible).toBe(!compact);
    expect(rain.visible).toBe(!compact);
  }
  arena.stage.sunset.value = 1;
  arena.weather(21.4, false, false, true);
  expect(rain.visible).toBe(false);
  expect(arena.stage.sunset).toBe(arena.sea.material.uniforms.sunset);
  disposeScenes(scene);
});
