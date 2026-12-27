// Skin the A-pose produced by Hunyuan3D 2.1. Fit to the original turntable,
// paint anatomical fields, diffuse on edges, then invert the blended A pose.
// The projection seam duplicates only UVs. Joint weights and normals stay welded.
import * as T from 'three';
import sharp from 'sharp';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readMesh } from './mesh-io.mjs';
const ramp = (a, b, x) => {
  let t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (x, y, k) => x + (y - x) * k;

// Extend edge texels, including the narrow negative spaces between limbs.
// Nearest colour avoids a transparent/dark fringe under anisotropic sampling.
async function plate(file, size) {
  const pixels = await sharp(file).ensureAlpha().raw().toBuffer();
  if (pixels.length !== 4 * size * size) throw Error(file + ' has inconsistent dimensions');
  let length = 0;
  const queue = new Uint32Array(size * size),
    seen = new Uint8Array(size * size);
  for (let i = 0; i < seen.length; i++)
    if (pixels[i * 4 + 3] > 205) {
      seen[i] = 1;
      queue[length++] = i;
    }
  if (!length) throw Error(file + ' lacks a silhouette');
  for (let k = 0; k < length; k++) {
    const i = queue[k];
    for (const j of [i - 1, i + 1, i - size, i + size])
      if (j >= 0 && j < seen.length && !seen[j] && Math.abs((j % size) - (i % size)) < 2) {
        seen[j] = 1;
        queue[length++] = j;
        pixels.copy(pixels, 4 * j, 4 * i, 4 * i + 3);
      }
    pixels[i * 4 + 3] = 255;
  }
  const tail = (24 * size) / 512;
  for (let y = 0; y < tail; y++) pixels.fill(255, y * size * 4, (y * size + tail) * 4);
  return { input: pixels, raw: { width: size, height: size, channels: 4 } };
}

export async function paintAnimal(dir, id) {
  const { width: size } = await sharp(join(dir, id + '-view0.png')).metadata();
  if (!size || size % 512 !== 0) throw Error('Unexpected projection size');
  const scale = size / 512;
  const images = await Promise.all(
    [0, 2].map(async (i, k) => ({
      ...(await plate(join(dir, id + '-view' + i + '.png'), size)),
      left: k * size,
      top: 0,
    })),
  );
  if ([0, 1, 4].includes(id))
    for (const side of [1, 3]) {
      const profile = await plate(join(dir, id + '-view' + side + '.png'), size);
      const patch = await sharp(profile.input, { raw: profile.raw })
        .extract({ left: 192 * scale, top: 195 * scale, width: 128 * scale, height: 116 * scale })
        .png()
        .toBuffer();
      images.push({ input: patch, left: side === 1 ? 0 : 384 * scale, top: 195 * scale });
    }
  return sharp({ create: { width: size * 2, height: size, channels: 3, background: '#ffffff' } })
    .composite(images)
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export async function bindAnimal(dir, id, m) {
  const file = join(dir, id + '14.glb'),
    { g } = readMesh(file);
  const pose = readFileSync(join(dir, id + '.pose'));
  const ref = new T.Box3().setFromArray(new Float32Array(pose.buffer, pose.byteOffset, pose.length / 4));
  const radius = ref.max.x,
    height = ref.max.y;
  g.computeBoundingBox();
  const bb = g.boundingBox,
    center = bb.getCenter(new T.Vector3()),
    size = bb.getSize(new T.Vector3());
  const points = g.attributes.position;
  const scale = height / size.y;
  const pivot = [];
  for (let i = 0; i < points.count; i++) {
    const y = (points.getY(i) - bb.min.y) * scale;
    if (y > 0.8 && y < 1.34 && Math.abs(points.getX(i) - center.x) * scale > 0.61) pivot.push(points.getZ(i));
  }
  const z0 = pivot.sort((a, b) => a - b)[Math.floor(pivot.length * 0.5)];
  if (!isFinite(z0)) throw Error('Unrecognised pose');
  for (let i = 0; i < points.count; i++) {
    const x = ((points.getX(i) - center.x) * radius * 2) / size.x;
    const y = (points.getY(i) - bb.min.y) * scale;
    let z = (points.getZ(i) - z0) * scale;
    points.setXYZ(i, x, y, z);
  }
  // Fit the two inferred cylindrical tails to the resting curve of the
  // three tail joints. Retain the generated surface, including its tapered tip.
  if (id <= 1) {
    const start = id === 0 ? 0.392 : 0.443;
    let depth = start;
    for (let i = 0; i < points.count; i++)
      if (points.getY(i) < 0.99 && Math.abs(points.getX(i)) < 0.21) depth = Math.max(depth, -points.getZ(i));
    for (let i = 0; i < points.count; i++) {
      const z = -points.getZ(i),
        x = points.getX(i),
        y = points.getY(i);
      if (z <= start || Math.abs(x) > 0.23 || y > 0.99 || y < 0.52) continue;
      const t = Math.min(1, (z - start) / (depth - start));
      const spread = lerp(1, id === 0 ? 1.55 : 2.28, ramp(0, 0.32, t));
      const zEnd = id === 0 ? 1.27 : 1.13;
      points.setXYZ(
        i,
        x * spread + (id === 0 ? 0.19 : -0.205) * t * t,
        0.79 + (y - 0.79) * spread + (id === 0 ? 0.43 : 0.33) * t * t,
        -lerp(start, zEnd, t),
      );
    }
  }
  const joints = m.skin.skeleton.bones,
    ids = Object.fromEntries(joints.map((b, i) => [b.name, i]));
  const parts = m.parts;
  const base = joints.map((b) => b.matrixWorld.clone().invert());
  for (const s of [-1, 1]) {
    const j = s < 0 ? 'R' : 'L';
    parts['Arm' + j].rotation.z = s * 0.81;
    parts['Hip' + j].rotation.z = s * 0.152;
    parts['Shoe' + j].rotation.z = -s * 0.152;
  }
  m.updateMatrixWorld(true);
  const bind = joints.map((b, i) => b.matrixWorld.clone().multiply(base[i]).elements);
  const adj = Array.from({ length: points.count }, () => new Set());
  for (let i = 0; i < g.index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = g.index.getX(i + k),
        b = g.index.getX(i + ((k + 1) % 3));
      adj[a].add(b);
      adj[b].add(a);
    }
  }
  const pos = Array.from({ length: points.count }, (_, i) => new T.Vector3().fromBufferAttribute(points, i));
  const tailDepth = Math.max(
    ...pos.filter((p) => p.y < 1.14 && p.y > 0.55 && Math.abs(p.x) < 0.39).map((p) => -p.z),
  );
  const tail = tailDepth > 0.58;
  const weights = pos.map(({ x, y, z }) => {
    const w = new Float64Array(joints.length);
    const a = Math.abs(x),
      j = x < 0 ? 'R' : 'L';
    function add(name, value) {
      w[ids[name]] += value;
    }
    const trail = tail
      ? ramp(id === 1 ? 0.432 : 0.354, id === 1 ? 0.56 : 0.51, -z) *
        ramp(0.38, 0.27, a) *
        ramp(1.47, 1.26, y) *
        ramp(1.2, 0.908, y - Math.max(0, -z - 0.46) * 0.68)
      : 0;
    const t = ramp(0.32, tailDepth, -z);
    add('Tail', trail * (1 - ramp(0.02, 0.52, t)));
    add('TailMid', trail * (ramp(0.02, 0.52, t) - ramp(0.55, 0.96, t)));
    add('TailTip', trail * ramp(0.55, 0.96, t));
    const head = ramp(1.399, 1.622, y);
    let ear = id === 3 ? ramp(0.62, 0.81, a) * ramp(1.73, 1.99, y) : ramp(2.49, 2.74, y) * ramp(0.27, 0.5, a);
    const end = id === 3 ? ramp(2.31, 1.98, y) : ramp(2.65, height - 0.04, y);
    add('Ear' + j, head * ear * (1 - end));
    add('EarTip' + j, head * ear * end);
    const eye = 0.42 * ramp(0.195, 0.04, Math.hypot(a - 0.308, y - 2.13)) * ramp(0.46, 0.66, z);
    add('Eye' + j, head * eye);
    add('Head', head * (1 - ear - eye));
    const body = 1 - head - trail;
    const d = (a - 0.392) * Math.sin(0.81) + (1.4 - y) * Math.cos(0.81);
    const arm =
      body *
      ramp(0.35, 0.572, a) *
      ramp(1.58, 1.408, y) *
      ramp(0.425, 0.638, y) *
      ramp(0.39, 0.18, Math.abs(z));
    const e = ramp(0.275, 0.563, d),
      h = ramp(0.73, 0.9, d);
    add('Arm' + j, arm * (1 - e));
    add('Elbow' + j, arm * (e - h));
    add('Wrist' + j, arm * h);
    const leg = (body - arm) * ramp(0.84, 0.57, y);
    const l = 0.77 - y + 0.15 * (a - 0.195);
    const knee = ramp(0.18, 0.447, l),
      shoe = ramp(0.486, 0.622, l);
    add('Hip' + j, leg * (1 - knee));
    add('Knee' + j, leg * (knee - shoe));
    add('Shoe' + j, leg * shoe);
    const torso = body - arm - leg,
      chest = ramp(1.06, 1.39, y),
      spine = ramp(0.785, 1.059, y);
    add('Chest', torso * chest);
    add('Spine', torso * (spine - chest));
    add('Pelvis', torso * (1 - spine));
    return w;
  });
  // Edge-based smoothing cannot bleed across the air gap between wrist and hip.
  for (let pass = 0; pass < 3; pass++) {
    const old = weights.slice();
    for (let i = 0; i < pos.length; i++) {
      if (pos[i].y < 0.19 || !adj[i].size) continue;
      const w = (weights[i] = old[i].slice()),
        v = pos[i];
      const f = 0.46 / adj[i].size;
      for (const n of adj[i]) {
        if (v.y < 0.56 && v.x * pos[n].x < 0) continue;
        for (let k = 0; k < w.length; k++) w[k] += f * (old[n][k] - old[i][k]);
      }
    }
  }
  const rest = [],
    weight = [],
    index = [],
    matrix = new T.Matrix4();
  for (let i = 0; i < points.count; i++) {
    const w = weights[i],
      active = Array.from(w, (_, k) => k)
        .filter((k) => w[k] > 0.001)
        .sort((a, b) => w[b] - w[a])
        .slice(0, 4);
    const total = active.reduce((s, k) => s + w[k], 0);
    if (!(total > 0)) throw Error('Unweighted vertex');
    matrix.elements.fill(0);
    for (let k = 0; k < 4; k++) {
      const j = active[k] ?? 0,
        a = active[k] == null ? 0 : w[j] / total;
      index.push(j);
      weight.push(a);
      for (let c = 0; c < 16; c++) matrix.elements[c] += a * bind[j][c];
    }
    const p = pos[i].clone().applyMatrix4(matrix.invert());
    rest.push(p.x, p.y, p.z);
  }
  const floor = Math.min(...rest.filter((x, i) => i % 3 === 1));
  for (let i = 1; i < rest.length; i += 3) rest[i] -= floor * ramp(0.37, 0, rest[i]);
  g.setAttribute('position', new T.Float32BufferAttribute(rest, 3));
  g.computeVertexNormals();
  const xyz = [],
    norm = [],
    uv = [],
    rgb = [],
    jointsOut = [],
    values = [],
    indices = [],
    used = new Map();
  const vertex = (i, back, tuft, cheek) => {
    const key = 8 * i + (cheek ? 4 : Number(back) + Number(tuft) * 2);
    if (used.has(key)) return used.get(key);
    const v = xyz.length / 3;
    used.set(key, v);
    xyz.push(...rest.slice(i * 3, i * 3 + 3));
    norm.push(...g.attributes.normal.array.subarray(i * 3, i * 3 + 3));
    jointsOut.push(...index.slice(i * 4, i * 4 + 4));
    values.push(...weight.slice(i * 4, i * 4 + 4));
    const { x, y, z } = pos[i];
    const u = 0.5 + (back ? -x : x) / 3.9;
    if (cheek) {
      // Use a true profile for the wraparound cheek marking. Both sides
      // are stored in the unused margins of the frontal projection.
      uv.push(((x > 0 ? 64 : 448) - (Math.sign(x) * z * 512) / 3.9) / 1024, 0.5 - (y - 1.79) / 3.9);
      rgb.push(1, 1, 1);
    } else if (tuft) {
      const t = (-z - 0.37) / (tailDepth - 0.37);
      const c =
        id === 2
          ? 0xfffefa
          : t > 0.84
            ? 0xffefce
            : id === 1
              ? 0xff8f2b
              : Math.floor(t * 6) % 2 === 0
                ? 0x713732
                : 0xe76535;
      uv.push(0.012, 0.022);
      rgb.push(...new T.Color(c).toArray());
    } else {
      uv.push((Number(back) + u) / 2, 0.5 - (y - 1.79) / 3.9);
      rgb.push(1, 1, 1);
    }
    return v;
  };
  for (let i = 0; i < g.index.count; i += 3) {
    const tri = Array.from(g.index.array.subarray(i, i + 3));
    const back = tri.reduce((s, k) => s + pos[k].z, 0) < 0;
    // Keep the rear of the jersey out of the fur even on deeper torsos.
    const tuft =
      tail &&
      tri.every((k) => {
        const { x, y, z } = pos[k];
        if (z < -0.5) return Math.abs(x) < 0.39 && y < 1.46;
        return (
          z < (id === 1 ? -0.427 : -0.355) &&
          Math.abs(x) < (id === 2 ? 0.165 : 0.12) &&
          Math.abs(y - 0.795) < (id === 2 ? 0.185 : 0.116)
        );
      });
    const cheek =
      [0, 1, 4].includes(id) &&
      tri.every((k) => {
        const { x, y, z } = pos[k];
        return Math.abs(x) > 0.23 && y > 1.475 && y < 2.13 && Math.abs(z) < 0.36;
      });
    for (const k of tri) indices.push(vertex(k, back, tuft, cheek));
  }
  // In a frontal reference short tails are fully occluded. Restore just that
  // accessory from our existing rig when no tail is reconstructed.
  if (!tail) {
    const original = m.skin.geometry,
      a = original.attributes,
      cache = new Map();
    for (let i = 0; i < original.index.count; i += 3) {
      const j = original.index.getX(i);
      if (!joints[a.skinIndex.getX(j)].name.startsWith('Tail')) continue;
      for (let k = 0; k < 3; k++) {
        const n = original.index.getX(i + k);
        if (!cache.has(n)) {
          cache.set(n, xyz.length / 3);
          for (const [key, dst] of [
            ['position', xyz],
            ['normal', norm],
            ['color', rgb],
            ['skinIndex', jointsOut],
            ['skinWeight', values],
          ]) {
            const b = a[key];
            dst.push(...b.array.subarray(n * b.itemSize, (n + 1) * b.itemSize));
          }
          uv.push(0.012, 0.022);
        }
        indices.push(cache.get(n));
      }
    }
  }
  const mesh = new T.BufferGeometry().setIndex(indices);
  for (const [name, buf, n] of [
    ['position', xyz, 3],
    ['normal', norm, 3],
    ['color', rgb, 3],
    ['uv', uv, 2],
    ['skinWeight', values, 4],
  ])
    mesh.setAttribute(name, new T.Float32BufferAttribute(buf, n));
  mesh.setAttribute('skinIndex', new T.Uint16BufferAttribute(jointsOut, 4));
  const texture = await paintAnimal(dir, id);
  const provenance = {
    generator: 'Hunyuan3D-2.1',
    seed: 1133 + id,
    geometrySHA256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    accessoryTail: !tail,
  };
  console.log(id, 'tail', tailDepth.toFixed(2), 'center', z0.toFixed(2), 'floor', floor.toFixed(3));
  return {
    g: mesh,
    bones: joints.map((b) => ({ name: b.name, translation: b.position.toArray() })),
    texture,
    mimeType: 'image/png',
    provenance,
  };
}
