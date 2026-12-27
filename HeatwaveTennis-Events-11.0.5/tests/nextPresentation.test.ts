import { it, expect } from 'vitest';
import * as T from 'three';
import { createFootwork } from '../src/present/motion';
import { updateEchoes, type Echo } from '../src/present/courtEcho';
import { defeatPlayer, makeDefeat } from '../src/present/defeat';
import { rigs } from '../src/present/landmarks';
import { vinylRun } from '../src/present/VinylRun.mjs';

it('freezes a ground-level chase, trails on the correct side, and clears when disabled or reset', () => {
  const scene = new T.Scene(),
    layers: Echo[] = [];
  const m = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  scene.add(m);
  for (const dir of [1, -1]) {
    const capture = (n: number, active = true) => updateEchoes(scene, layers, m, n, active, dir, -1);
    m.position.x = 0;
    capture(3);
    capture(3);
    expect(layers.filter((l) => l.visible)).toHaveLength(1);
    const first = layers[0],
      saved = first.geometry.attributes.position.array.slice();
    m.position.x = dir * 0.25;
    capture(3.07);
    expect(first.position.x * dir).toBeLessThan(0);
    expect(first.geometry.attributes.position.array).toEqual(saved);
    capture(3.15);
    capture(3.22);
    expect(layers).toHaveLength(3);
    updateEchoes(scene, layers, m, 3.54, true, 0, -1);
    expect(layers.every((l) => !l.visible)).toBe(true);
    capture(4);
    capture(4.01, false);
    expect(layers.every((l) => !l.visible)).toBe(true);
  }
});

it('plays six independent loss rigs with planted shoes and a matching idle seam', () => {
  const signatures = new Set();
  for (const [id, rig] of rigs.entries()) {
    const data = makeDefeat(id, rig);
    const player = defeatPlayer(JSON.parse(JSON.stringify(data)));
    const pos = new Float32Array((player.mesh.uvs.length / 2) * 3);
    const take = (s: number) => {
      player.animate(s, pos);
      return pos.slice();
    };
    const start = take(0),
      fall = take(0.6),
      end = take(2.5);
    signatures.add(fall[0]);
    const error = (a: Float32Array, b: Float32Array) =>
      a.reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
    expect(error(end, take(7.3))).toBeLessThan(0.002);
    expect(error(end, take(2.49999))).toBeLessThan(0.002);
    expect(error(start, fall)).toBeGreaterThan(10);
    for (let j = 0; j < player.mesh.hull; j++)
      if (player.mesh.uvs[j * 2 + 1] > 0.88) expect(fall[j * 3 + 1]).toBe(start[j * 3 + 1]);
  }
  expect(signatures.size).toBe(6);
});

it('blends from a shuffle to sprint on distance and keeps the foot phase frozen in hitstop', () => {
  const move = createFootwork();
  let x = 0,
    gait = move(0, 0, 9, 0);
  for (let step = 1; step < 61; step++) {
    x += (step <= 30 ? 3.5 : 8.07) / 60;
    gait = move(0, x, 9, step / 60);
    if (step === 30) expect(gait.gaitFast).toBe(0);
    const p = vinylRun(T, 0, gait, 0, step / 60);
    expect([...p.foot.flat(), ...p.axis, ...p.body].every(Number.isFinite)).toBe(true);
  }
  expect(gait.gaitFast).toBeGreaterThan(0.75);
  const phase = gait.gaitPhase;
  expect(move(0, x, 9, 1).gaitPhase).toBe(phase);
});
