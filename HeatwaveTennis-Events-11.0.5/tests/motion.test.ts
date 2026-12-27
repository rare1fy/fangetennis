import { beforeAll } from 'vitest';
import { installCast } from '../src/present/cast';
import { readFileSync as readCast } from 'node:fs';
beforeAll(() => installCast(readCast('src/assets/cast.txt', 'utf8')));
import { captureAfterImage } from '../src/present/afterImage';
import { MeshBasicMaterial } from 'three';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Bone, Mesh, Group, Vector3, SkinnedMesh } from 'three';
import { athlete, sampleAthlete, clipspec } from '../src/present/athletes';
import { createFootwork, frameImpact, strokeAge } from '../src/present/motion';
import { createContactPose } from '../src/present/contact';
import type { CourtFrame } from '../src/present/state';
import { disposeScenes } from '../src/present/dispose';

test.each([0, 1, 2, 3, 4, 5])('athlete %i matches GLB clips, loops seamlessly, stays above ground', (id) => {
  const model = athlete(id);
  const file = readFileSync(new URL('../TennisV8/models/' + model.name + 'Human.glb', import.meta.url));
  expect(file.toString('ascii', 0, 4)).toBe('glTF');
  expect(file.readUInt32LE(8)).toBe(file.length);
  const glb = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  expect(glb.animations.map((c: { name: string }) => c.name)).toEqual(clipspec.map((c) => c[0]));
  expect(glb.skins).toHaveLength(1);
  expect(glb.skins[0].joints).toHaveLength(29);
  const body = glb.meshes.find((mesh: any) => mesh.primitives[0].attributes.WEIGHTS_0 !== undefined);
  expect(body.primitives[0].attributes.JOINTS_0).toBeDefined();
  expect(model.skin).toBeInstanceOf(SkinnedMesh);
  expect(clipspec.length).toBeGreaterThanOrEqual(23);
  const { skinIndex, skinWeight, position } = model.skin.geometry.attributes;
  sampleAthlete(model, 'Ready', 0, 0);
  model.updateMatrixWorld(true);
  const foot: number[] = [],
    v = new Vector3();
  const blend = new Set<string>();
  let valid = true;
  for (let n = 0; n < position.count; n++) {
    const w = skinWeight.getX(n);
    const sum = w + skinWeight.getY(n) + skinWeight.getZ(n) + skinWeight.getW(n);
    if (Math.abs(sum - 1) > 1e-5 || !Number.isFinite(sum)) valid = false;
    for (let j = 0; j < 4; j++) {
      const k = skinIndex.getComponent(n, j),
        weight = skinWeight.getComponent(n, j);
      if (k >= 29 || weight < 0) valid = false;
      if (weight > 0 && weight < 1) blend.add(model.skin.skeleton.bones[k].name);
    }
    if (model.skin.getVertexPosition(n, v).applyMatrix4(model.skin.matrixWorld).y < 0.022) foot.push(n);
  }
  expect(valid).toBe(true);
  expect(foot.length).toBeGreaterThan(10);
  for (const part of [
    'ArmL',
    'ElbowL',
    'WristR',
    'KneeR',
    'ShoeL',
    'Spine',
    'Chest',
    'DeltoidR',
    'DeltoidL',
  ]) {
    expect(blend.has(part), part).toBe(true);
  }
  let min = Infinity,
    triangles = 0;
  model.traverse((o) => {
    if (o instanceof Mesh) triangles += (o.geometry.index || o.geometry.attributes.position).count / 3;
  });
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThan(36000);

  for (const [name, frames] of clipspec) {
    let start: number[] = [];
    for (let f = 0; f <= frames * 2; f++) {
      sampleAthlete(model, name, f / (2 * frames), f / 60);
      model.updateMatrixWorld(true);
      const values: number[] = [];
      model.traverse((o) => {
        if (o instanceof Bone || o instanceof Group) values.push(...o.matrixWorld.elements);
      });
      expect(values.every(Number.isFinite), name).toBe(true);
      if (f === 0) start = values;
      if (
        f === frames * 2 &&
        ['Sprint', 'Shuffle', 'Retreat', 'Ready', 'Portrait', 'Victory', 'Defeat'].includes(name)
      )
        expect(
          values.every((v, j) => Math.abs(v - start[j]) < 1e-6),
          name,
        ).toBe(true);
      for (const n of foot) {
        model.skin.getVertexPosition(n, v);
        min = Math.min(min, v.applyMatrix4(model.skin.matrixWorld).y);
      }
    }
  }
  expect(min).toBeGreaterThan(-0.02);
  disposeScenes(model);
});

test('reset between rallies and stop a strong hit exactly at contact', () => {
  const cycle = createFootwork();
  cycle(0, 0, 9, 0);
  for (let i = 1; i < 10; i++) cycle(0, i * 0.14, 9, i / 60);
  expect(cycle(0, 1.4, 9, 10 / 60).run).toBeGreaterThan(0.5);
  expect(cycle(0, 1.4, 9, 11 / 60, 'ready').step).toBe(0);
  const shot = { ult: true, t: 1, hold: 0.32 };
  expect(strokeAge(shot, 1, 0.32)).toBe(0);
  expect(strokeAge(shot, 1, 0)).toBeCloseTo(0.17);
  const ball = { force: 4, to: 1, age: 0, stop: 0.05 };
  expect(frameImpact(ball, 0.05, 'live', true).zoom).toBeCloseTo(1.045);
  expect(frameImpact(ball, 0.05, 'live', false).zoom).toBe(1);
});

test('impact aims the string bed from either end of the court, including shots into the body', () => {
  const contact = createContactPose(),
    model = athlete(0),
    centre = new Vector3();
  for (const side of [0, 1])
    for (const x of [-0.52, 0, 0.52]) {
      sampleAthlete(model, x > 0 ? 'Drive' : 'Backhand', 0.5, 0.3);
      model.rotation.y = side ? 0 : Math.PI;
      model.scale.setScalar(0.64);
      model.position.set(0, 0.025, 0);
      const z = side ? 0.36 : -0.36;
      const target = new Vector3(x, 0.87, z);
      const state = {
        time: 10,
        phase: 'live',
        swings: [{}, {}],
        fall: [0, 0],
        ball: { to: 1 - side, sx: x, sh: target.y, sz: z },
      } as unknown as CourtFrame;
      contact(model, state, side, 0, 0);
      model.parts.Racket.localToWorld(centre.set(0, -1, 0));
      expect(centre.distanceTo(target), side + ' / ' + x).toBeLessThan(0.01);
    }
  disposeScenes(model);
});

test('a diving afterimage freezes the deformed body and the racket together', () => {
  const m = athlete(1),
    snapshot = new Group(),
    mat = new MeshBasicMaterial();
  sampleAthlete(m, 'Dive', 0.47, 0.3);
  captureAfterImage(m, snapshot, mat);
  const body = snapshot.children.find(
    (o) => o instanceof Mesh && o.geometry.userData.snapshot !== undefined,
  ) as Mesh;
  const racket = snapshot.children.find((o) => o !== body) as Mesh;
  const attr = body.geometry.attributes.position;
  const point = new Vector3(),
    reference = new Vector3();
  for (let i = 0; i < attr.count; i += 109) {
    expect(
      point.fromBufferAttribute(attr, i).distanceTo(m.skin.getVertexPosition(i, reference)),
    ).toBeLessThan(0.00001);
  }
  expect(racket.matrix.equals(m.parts.Racket.children[0].matrixWorld)).toBe(true);
  const frozen = attr.array.slice();
  sampleAthlete(m, 'Ready', 0, 0);
  m.updateMatrixWorld(true);
  expect(attr.array.every((v, i) => v === frozen[i])).toBe(true);
  captureAfterImage(m, snapshot, mat);
  expect(body.geometry.attributes.position === attr).toBe(true);
  expect(attr.array.some((v, i) => v !== frozen[i])).toBe(true);
  disposeScenes(m, snapshot);
});

test('six service jumps are continuous across release and meet the toss from both ends', () => {
  const contact = createContactPose();
  for (let id = 0; id < 6; id++) {
    const m = athlete(id);
    for (const side of [0, 1]) {
      let last: Vector3 | undefined;
      const sign = side ? -1 : 1,
        target = new Vector3(0.9 * sign, 2.86, 9 * sign);
      for (let frame = -36; frame <= 36; frame++) {
        const sec = frame / 120;
        m.scale.setScalar(1);
        sampleAthlete(m, 'Serve', Math.min(1, 0.5 + sec / 0.8), sec + 0.4);
        m.position.set(0, 0.025, 9 * sign);
        m.scale.setScalar([0.64, 0.66, 0.62, 0.58, 0.68, 0.66][id]);
        m.rotation.y = side ? 0 : Math.PI;
        const shot = { serve: true };
        const state = {
          phase: sec < 0 ? 'ready' : 'live',
          delay: -sec,
          swings: sec < 0 ? [null, null] : [shot, shot],
          ball: {
            to: 1 - side,
            x: target.x,
            h: target.y,
            z: target.z,
            sx: target.x,
            sh: target.y,
            sz: target.z,
          },
        } as unknown as CourtFrame;
        contact(m, state, side, sec, Infinity);
        if (last) expect(m.position.distanceTo(last)).toBeLessThan(0.175);
        if (!frame) {
          const centre = m.parts.Racket.localToWorld(new Vector3(0, -1, 0));
          expect(centre.distanceTo(target)).toBeLessThan(0.001);
        }
        last = m.position.clone();
      }
    }
    disposeScenes(m);
  }
});

test('wide crosscourt shots and their mirrors remain inside the strings', () => {
  const contact = createContactPose(),
    m = athlete(2),
    centre = new Vector3();
  for (const side of [0, 1])
    for (const x of [-2.07, 2.07])
      for (const h of [0.85, 1.3]) {
        const z = side ? -1 : 1,
          target = new Vector3(x, h, 8.54 * z);
        m.scale.setScalar(1);
        sampleAthlete(m, x * z < 0 ? 'Backhand' : 'Drive', 0.5, 0.3);
        m.scale.setScalar(0.62);
        m.position.set(0, 0.025, 9 * z);
        m.rotation.y = side ? 0 : Math.PI;
        const frame = {
          phase: 'live',
          time: 8,
          swings: [{}, {}],
          fall: [-10, -10],
          ball: { to: 1 - side, sx: x, sz: target.z, sh: h },
        } as unknown as CourtFrame;
        contact(m, frame, side, 0, 0);
        m.parts.Racket.localToWorld(centre.set(0, -1, 0));
        expect(centre.distanceTo(target)).toBeLessThan(0.02);
      }
  disposeScenes(m);
});
