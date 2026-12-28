import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { grandstand } from '../src/present/grandstand';
import { disposeScenes } from '../src/present/dispose';
import { athlete } from '../src/present/vinyl';
import { createVinyl } from '../src/present/Vinyl42.mjs';

it('packs only visible spectators without changing colours or applause on a camera cut', () => {
  const g = new Match();
  g.play();
  g.motionOK = g.ace = true;
  g.phase = 'live';
  g.time = 3;
  const scene = new T.Scene();
  let picks = 0;
  const seats = [-10, 0, 10].map((x, i) => [x, 0, 0, i]);
  const stand = grandstand(scene, seats, (palette) => palette[picks++ % palette.length]);
  const [bodies, faces] = scene.children as T.InstancedMesh[];
  const sample = (mesh: T.InstancedMesh, index: number) => {
    const matrix = new T.Matrix4(), color = new T.Color();
    mesh.getMatrixAt(index, matrix);
    mesh.getColorAt(index, color);
    return [matrix.elements, color.toArray()];
  };
  const fan = (i: number) => [
    sample(bodies, i * 3), sample(bodies, i * 3 + 1), sample(bodies, i * 3 + 2),
    sample(faces, i * 3), sample(faces, i * 3 + 2),
    sample(faces, bodies.count + i * 2), sample(faces, bodies.count + i * 2 + 1),
  ];
  stand.update(g, false);
  const original = seats.map((_, i) => fan(i));
  const lens = new T.PerspectiveCamera(38, 9 / 16, 0.1, 260);
  for (const x of [0, 10, 20, -10]) {
    lens.position.set(x, 1, 10);
    lens.updateMatrixWorld();
    stand.update(g, false, lens);
    expect(bodies.count).toBe(x === 20 ? 0 : 3);
    expect(faces.count).toBe(x === 20 ? 0 : 5);
    if (x !== 20) expect(fan(0)).toEqual(original[1 + x / 10]);
  }
  lens.aspect = 7;
  lens.updateProjectionMatrix();
  stand.update(g, true, lens);
  expect(faces.count).toBe(9);
  stand.update(g, false, lens);
  expect(seats.map((_, i) => fan(i))).toEqual(original);
  const uploads = bodies.instanceMatrix.version;
  stand.update(g, false, lens);
  expect(bodies.instanceMatrix.version).toBe(uploads);
  expect(picks).toBe(seats.length * 3);
  disposeScenes(scene);
});

it('keeps the full finger rig and racket motion while reducing court skinning and face uploads', ({ onTestFinished }) => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  const preview = createVinyl(T, 0);
  const player = athlete(0), court = player.userData.vinyl;
  for (const side of ['L', 'R']) {
    const a = preview.root.getObjectByName('Glove_' + side) as T.SkinnedMesh;
    const b = court.root.getObjectByName('Glove_' + side) as T.SkinnedMesh;
    expect(b.geometry.index.count * 4).toBe(a.geometry.index.count);
    expect(b.skeleton.bones.map(o => o.name)).toEqual(a.skeleton.bones.map(o => o.name));
    const weights = b.geometry.attributes.skinWeight;
    for (let i = 0; i < weights.count; ++i) {
      const sum = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      expect(sum).toBeCloseTo(1, 5);
    }
  }
  const a = preview.root.getObjectByName('Face').material.map;
  const b = court.root.getObjectByName('Face').material.map;
  expect(b.image.width * 2).toBe(a.image.width);
  const full = a.version, reduced = b.version;
  for (const clip of [1, 7, 14, 20]) {
    for (let i = 0; i < 60; ++i) {
      const t = i * court.clips[clip].duration / 60;
      const pose = preview.sample(clip, t);
      expect(court.sample(clip, t).racketCenter).toEqual(pose.racketCenter);
    }
  }
  expect(b.version - reduced).toBeGreaterThan(0);
  expect(b.version - reduced).toBeLessThan(a.version - full);
  preview.dispose();
  disposeScenes(player);
});
