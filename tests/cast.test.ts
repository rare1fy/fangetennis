import { looks } from '../tools/roster.mjs';
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, expect, test } from 'vitest';
import { Match } from '../src/core/match';
import {
  athlete,
  clipspec,
  courtStride,
  groundFeet,
  pose,
  prepare,
  sampleAthlete,
  type Athlete,
} from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { disposeScenes } from '../src/present/dispose';
import { choices } from '../src/present/looks';
import { clamp, courtScales, createFootwork } from '../src/present/motion';

beforeAll(() => installCast(readFileSync('src/assets/cast.txt', 'utf8')));

function checkClips(m: Athlete, name: string, soles: number[]) {
  const file = readFileSync('TennisV8/models/' + name + '.glb');
  const end = 20 + file.readUInt32LE(12);
  const glb = JSON.parse(file.toString('utf8', 20, end));
  const joints = glb.skins[0].joints;
  expect(joints).toHaveLength(m.userData.look >= 12 ? 29 : 27);
  expect(joints.map((i) => glb.nodes[i].name)).toEqual(m.skin.skeleton.bones.map((b) => b.name));
  const body = glb.meshes.flatMap((m) => m.primitives).find((p) => p.attributes.WEIGHTS_0 != null);
  expect(glb.accessors[body.attributes.POSITION].count).toBe(m.skin.geometry.attributes.position.count);
  if (m.userData.look >= 12) {
    // Check the texture actually bound to the skinned material. A preview atlas
    // or vertex-colour-only export here visibly blurs the face in close-ups.
    const material = glb.materials[body.material].pbrMetallicRoughness;
    const image = glb.images[glb.textures[material.baseColorTexture.index].source];
    const start = end + 8 + (glb.bufferViews[image.bufferView].byteOffset ?? 0);
    expect(glb.extras.provenance.generator).toBe('Hunyuan3D-2.1');
    expect(glb.extras.provenance.geometrySHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(glb.accessors[body.attributes.TEXCOORD_0].count).toBe(m.skin.geometry.attributes.position.count);
    expect(image.mimeType).toBe('image/png');
    expect(file.toString('ascii', start + 12, start + 16)).toBe('IHDR');
    expect([file.readUInt32BE(start + 16), file.readUInt32BE(start + 20)]).toEqual([2048, 2048]);
    expect(file[start + 25]).toBe(2); // PNG truecolour
  }
  expect(glb.animations).toHaveLength(clipspec.length);
  expect(glb.animations.map((a) => a.name)).toEqual(clipspec.map(([clip]) => clip));

  // Check the actual exported keys against the installed rig, including the
  // root and the racket. Opposite quaternion signs give the same rotation.
  for (const [i, [clip, frames]] of clipspec.entries()) {
    const animation = glb.animations[i],
      mid = Math.round(frames / 2);
    sampleAthlete(m, clip, mid / frames, mid / 30);
    m.updateMatrixWorld(true);
    for (const index of soles) {
      const foot = m.skin.getVertexPosition(index, new Vector3()).applyMatrix4(m.skin.matrixWorld);
      expect(foot.y, clip).toBeGreaterThan(-0.02);
    }
    const rotations = new Set<number>();
    let error = 0,
      motion = 0;
    for (const {
      sampler,
      target: { node, path },
    } of animation.channels) {
      const part = glb.nodes[node].name;
      const bone = part === m.name ? m : m.parts[part];
      const expected = (
        path === 'rotation' ? bone.quaternion : path === 'translation' ? bone.position : bone.scale
      ).toArray();
      const a = glb.accessors[animation.samplers[sampler].output],
        view = glb.bufferViews[a.bufferView];
      const dim = expected.length;
      if (a.componentType !== 5126 || a.count !== frames + 1) throw Error(clip + ' / ' + part);
      const keys = new Float32Array(
        file.buffer,
        file.byteOffset + end + 8 + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
        a.count * dim,
      );
      if (!keys.every(Number.isFinite)) throw Error(clip + ' / ' + part);
      let sign = 1;
      if (path === 'rotation') {
        rotations.add(node);
        if (expected.reduce((sum, v, k) => sum + v * keys[mid * dim + k], 0) < 0) sign = -1;
        for (let k = dim; k < keys.length; k++) motion = Math.max(motion, Math.abs(keys[k] - keys[k % dim]));
      }
      for (let k = 0; k < dim; k++)
        error = Math.max(error, Math.abs(expected[k] - sign * keys[mid * dim + k]));
    }
    expect(
      joints.every((j) => rotations.has(j)),
      clip,
    ).toBe(true);
    expect(motion, clip).toBeGreaterThan(0.01);
    expect(error, clip).toBeLessThan(0.0003); // cast quantizes positions to 1/7000
  }
}

function checkSkin(m: Athlete) {
  const { position, skinWeight, skinIndex } = m.skin.geometry.attributes;
  const bones = m.skin.skeleton.bones;
  const blend = new Set<string>();
  const soles = [-1, -1];
  for (let v = 0; v < position.count; v++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(v, k),
        joint = bones[skinIndex.getComponent(v, k)];
      if (!joint || weight < 0 || weight > 1) throw Error('Invalid influence at vertex ' + v);
      sum += weight;
      if (weight > 0 && weight < 1) blend.add(joint.name);
      const foot = joint.name === 'ShoeR' ? 0 : joint.name === 'ShoeL' ? 1 : -1;
      if (foot >= 0 && weight >= 0.5 && (soles[foot] < 0 || position.getY(v) < position.getY(soles[foot])))
        soles[foot] = v;
    }
    if (!(Math.abs(sum - 1) < 1e-5)) throw Error('Invalid weights at vertex ' + v);
  }
  for (const part of ['Arm', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Shoe'])
    for (const side of ['L', 'R']) expect(blend.has(part + side), part + side).toBe(true);
  expect(Math.min(...soles)).toBeGreaterThanOrEqual(0);
  return soles;
}

// As in footwork.test, measure real vertices in world space, not the
// solver's contact flags. Each imported shoe has its own sole geometry.
function run(m: Athlete, id: number, soles: number[]) {
  const game = new Match();
  game.hero = id;
  game.versus = true;
  game.play();
  game.time = 3;
  game.eventId = -1;
  game.phase = 'live';
  game.fire(1, 1, 0, true);
  game.ball.tx = 0;
  game.advance(1 / 60, 1, 0);
  const step = game.x,
    scale = courtScales[id];
  expect(step).toBeGreaterThan(0);
  m.scale.setScalar(scale);
  for (const [side, dx, dz] of [
    [0, 1, 0],
    [1, 0.8, 0.6],
    [0, 0, 1],
    [0, 0, -1],
  ]) {
    const sign = side ? 1 : -1,
      move = createFootwork();
    const last = [new Vector3(), new Vector3()],
      p = new Vector3();
    const drift = [0, 0],
      samples = [0, 0];
    let lowest = Infinity,
      air = 0;
    for (let f = 0; f <= 60; f++) {
      const t = f / 60,
        x = (f - 30) * dx * step,
        z = (-6.5 + (f - 30) * dz * step) * sign;
      const c = move(side, x, z, t, 'live', { to: 0 }, scale);
      pose(m, t, c.run, 1, true, 'Drive', c.step, c.lean * sign);
      prepare(m, !!side, c.run, 1);
      m.position.set(x, 0.025, z);
      m.rotation.set(0, (side ? 0 : Math.PI) + sign * (clamp(-x * 0.052, -0.4, 0.4) + c.lean * 0.31), 0);
      courtStride(m, c, side, c.run, 1);
      groundFeet(m);
      m.updateMatrixWorld(true);
      for (let j = 0; j < 2; j++) {
        m.skin.getVertexPosition(soles[j], p).applyMatrix4(m.skin.matrixWorld);
        lowest = Math.min(lowest, p.y);
        if (f > 15 && p.y < 0.038 && last[j].y < 0.038) {
          drift[j] += Math.hypot(p.x - last[j].x, p.z - last[j].z);
          samples[j]++;
        }
        last[j].copy(p);
      }
      if (last[0].y > 0.042 && last[1].y > 0.042) air++;
    }
    const label = [side, dx, dz].join('/');
    expect(lowest, label).toBeCloseTo(0.025, 2);
    expect(air, label).toBeGreaterThan(7);
    for (let j = 0; j < 2; j++) {
      expect(samples[j], label).toBeGreaterThan(2);
      expect(drift[j] / (samples[j] * step), label).toBeLessThan(0.22);
    }
  }
}

test.each([...looks.keys()] as number[])(
  'installed look %i matches baked poses and plants both shoes',
  (look) => {
    const id = look % 6,
      m = athlete(id, look);
    try {
      expect(choices(id)).toContain(look);
      expect(m.userData.look).toBe(look);
      const soles = checkSkin(m);
      checkClips(m, looks.get(look), soles);
      run(m, id, soles);
    } finally {
      disposeScenes(m);
    }
  },
);

test.each([12, 13, 14, 15, 16, 17])('human %i uses its fitted hinges and shoulder caps', (look) => {
  const m = athlete(look % 6, look);
  try {
    const body = m.userData.body;
    const { skinWeight, skinIndex } = m.skin.geometry.attributes;
    const neutral = new Quaternion();
    let twist = 0,
      bend = 0,
      knee = 0,
      ankle = 0,
      poseKnee = 0;
    for (const side of ['R', 'L']) {
      const p = m.parts;
      const arm = p['Arm' + side];
      const cap = p['Deltoid' + side];
      expect(cap.parent).toBe(p.Chest);
      expect(cap.position.distanceTo(arm.position)).toBeLessThan(1e-6);
      expect(p['Knee' + side].position.length()).toBeCloseTo(body.thigh, 5);
      expect(p['Shoe' + side].getWorldPosition(new Vector3()).y).toBeCloseTo(body.ankleHeight, 5);
      expect(p['Elbow' + side].position.length()).toBeCloseTo(body.upperArm, 5);
      const index = m.skin.skeleton.bones.indexOf(cap);
      let painted = 0;
      for (let i = 0; i < skinIndex.count; i++)
        for (let j = 0; j < 4; j++)
          if (skinIndex.getComponent(i, j) === index && skinWeight.getComponent(i, j) > 0.05) painted++;
      expect(painted).toBeGreaterThan(25);
    }
    for (const [clip, frames] of clipspec) {
      for (let f = 0; f <= frames; f++) {
        sampleAthlete(m, clip, f / frames, f / 30);
        for (const side of ['R', 'L']) {
          const elbow = m.parts['Elbow' + side].quaternion;
          const flex = m.parts['Knee' + side].rotation.x;
          twist = Math.max(twist, Math.abs(elbow.y));
          bend = Math.max(bend, elbow.angleTo(neutral));
          knee = Math.max(knee, Math.abs(flex));
          ankle = Math.max(ankle, m.parts['Shoe' + side].quaternion.angleTo(neutral));
          if (clip === 'Portrait') poseKnee = Math.max(poseKnee, Math.abs(flex));
        }
      }
    }
    expect(twist).toBeLessThan(1e-5);
    expect(bend).toBeLessThan(2.0);
    expect(knee).toBeLessThan(1.85);
    expect(ankle).toBeLessThan(1.2);
    expect(poseKnee).toBeLessThan(0.35);
  } finally {
    disposeScenes(m);
  }
});
