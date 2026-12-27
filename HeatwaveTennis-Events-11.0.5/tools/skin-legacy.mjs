// Refit the six textured Hunyuan A-poses to the tennis skeleton.
// Run with node tools/skin-legacy.mjs [source-model-directory] [output-directory].
// The input GLBs keep their original JPEG, UVs, triangle order and material.
// Only the bind-space positions and normals change. The game supplies motion
// and the racket, whose socket is at the right palm rather than the sleeve.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = resolve(process.argv[2] ?? join(root, '../hunyuan3d-characters/models'));
const output = resolve(process.argv[3] ?? join(root, 'TennisV8/models/legacy'));
const Vec = Vector3;
const ramp = (v, a, b) => MathUtils.smoothstep((v - a) / (b - a), 0, 1);
const down = new Vec(0, -1, 0);
const scale = 3.4 / 1.8;

// Measured on the original 1.8 m meshes. Positive X landmarks are mirrored.
// Use a separate underarm cut per silhouette to separate distal arms from
// dresses or shorts even where their front projections overlap.
const players = [
  {
    name: 'Ember',
    source: 'char01_red_striker',
    cut: 0.97,
    waist: 0.839,
    neck: 1.237,
    shoulder: [0.274, 1.122, 0.046],
    elbow: [0.439, 0.878, 0.059],
    grip: [0.551, 0.625, 0.11],
    hip: [0.132, 0.686, 0.074],
    knee: [0.166, 0.436, 0.045],
    shoe: [0.218, 0.161, 0.009],
    armSpace: 0.332,
    legSpace: 0.17,
  },
  {
    name: 'Volt',
    source: 'char02_bolt_boy',
    cut: 1.065,
    waist: 0.886,
    neck: 1.301,
    shoulder: [0.197, 1.191, -0.008],
    elbow: [0.375, 0.936, -0.026],
    grip: [0.509, 0.702, 0.005],
    hip: [0.109, 0.725, 0.024],
    knee: [0.129, 0.493, 0.001],
    shoe: [0.177, 0.149, -0.023],
    armSpace: 0.257,
    legSpace: 0.151,
  },
  {
    name: 'Frost',
    source: 'char03_blue_visor',
    cut: 1.062,
    waist: 0.93,
    neck: 1.267,
    shoulder: [0.163, 1.167, 0.032],
    elbow: [0.331, 0.959, 0.028],
    grip: [0.473, 0.763, 0.087],
    hip: [0.112, 0.761, 0.046],
    knee: [0.146, 0.494, 0.032],
    shoe: [0.221, 0.159, -0.008],
    armSpace: 0.242,
    legSpace: 0.154,
    hem: 0.667,
  },
  {
    name: 'Mint',
    source: 'char04_green_buns',
    cut: 1.073,
    waist: 0.95,
    neck: 1.262,
    shoulder: [0.151, 1.148, 0.061],
    elbow: [0.326, 0.954, 0.065],
    grip: [0.454, 0.797, 0.108],
    hip: [0.111, 0.793, 0.077],
    knee: [0.166, 0.507, 0.053],
    shoe: [0.234, 0.159, 0.023],
    armSpace: 0.228,
    legSpace: 0.15,
    hem: 0.702,
  },
  {
    name: 'Vesper',
    source: 'char05_purple_shades',
    cut: 1.094,
    waist: 0.927,
    neck: 1.336,
    shoulder: [0.17, 1.205, 0.022],
    elbow: [0.314, 0.999, 0.006],
    grip: [0.435, 0.813, 0.026],
    hip: [0.101, 0.765, 0.031],
    knee: [0.135, 0.505, -0.003],
    shoe: [0.184, 0.164, -0.037],
    armSpace: 0.23,
    legSpace: 0.143,
  },
  {
    name: 'Nova',
    source: 'char06_yellow_ponytail',
    cut: 1.078,
    waist: 0.98,
    neck: 1.29,
    shoulder: [0.159, 1.18, 0.1],
    elbow: [0.32, 0.977, 0.077],
    grip: [0.426, 0.783, 0.101],
    hip: [0.121, 0.796, 0.109],
    knee: [0.166, 0.511, 0.091],
    shoe: [0.212, 0.148, 0.054],
    armSpace: 0.239,
    legSpace: 0.157,
    hem: 0.762,
  },
];

function load(path) {
  const bytes = readFileSync(path);
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2)
    throw Error('Expected GLB 2.0');
  const length = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const bin = bytes.subarray(28 + length);
  const get = (i) => {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    if (v.byteStride || a.sparse) throw Error('Expected tightly packed accessors');
    const C = { 5125: Uint32Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
    return new C(
      bin.buffer,
      bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * { SCALAR: 1, VEC3: 3 }[a.type],
    );
  };
  return { doc, bin, get };
}

function save(path, doc, bin, fields) {
  const chunks = [bin];
  let offset = bin.length;
  for (const [values, format, type, width, target] of fields) {
    if (offset % 4 !== 0) throw Error('Unaligned GLB buffer');
    const byteLength = values.byteLength;
    const view = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength, target }) - 1;
    doc.accessors.push({ bufferView: view, componentType: format, type, count: values.length / width });
    chunks.push(Buffer.from(values.buffer, values.byteOffset, byteLength));
    offset += byteLength;
  }
  doc.buffers[0].byteLength = offset;
  const json = Buffer.from(JSON.stringify(doc));
  const size = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(28 + size, 32);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + offset, 8);
  header.writeUInt32LE(size, 12);
  header.write('JSON', 16);
  json.copy(header, 20);
  header.writeUInt32LE(offset, size + 20);
  header.writeUInt32LE(0x004e4942, size + 24);
  writeFileSync(path, Buffer.concat([header, ...chunks]));
}

// Weld only for weight calculation. UV seams keep their separate glTF vertices.
function graph({ positions: p, indices: tri }) {
  const cells = new Map(),
    verts = [],
    adj = [],
    map = [];
  for (let i = 0; i < p.length; i += 3) {
    const v = [...p.slice(i, i + 3)],
      k = v.map((x) => Math.round(x * 1e5)).join('.');
    if (!cells.has(k)) {
      cells.set(k, verts.length);
      verts.push(v);
      adj.push(new Set());
    }
    map.push(cells.get(k));
  }
  for (let i = 0; i < tri.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = map[tri[i + k]],
        b = map[tri[i + ((k + 1) % 3)]];
      adj[a].add(b);
      adj[b].add(a);
    }
  return { verts, adj, map };
}
function components(g, limit) {
  const seen = new Set(),
    islands = [];
  for (let i = 0; i < g.verts.length; i++) {
    if (g.verts[i][1] > limit || seen.has(i)) continue;
    let group = [i];
    seen.add(i);
    for (let k = 0; k < group.length; k++)
      for (const v of g.adj[group[k]])
        if (!seen.has(v) && g.verts[v][1] <= limit) {
          group.push(v);
          seen.add(v);
        }
    islands.push(group);
  }
  return islands;
}

function markLimbs(g, body) {
  const regions = g.verts.map(() => '');
  for (const group of components(g, body.cut)) {
    const mid = group.reduce((p, i) => p.add(new Vec(...g.verts[i])), new Vec()).divideScalar(group.length);
    if (Math.abs(mid.x) < 0.19 || mid.z < -0.106) continue;
    for (const i of group) regions[i] = 'arm';
  }
  // The long ponytail passes behind the hitting arm. Follow its own topology
  // down from the hair tie instead of painting it with forearm weights.
  if (body.name === 'Nova') {
    const locks = components(g, 1.53).find((group) =>
      group.some((i) => g.verts[i][1] < 0.92 && g.verts[i][2] < -0.18),
    );
    if (!locks || locks.length > 1300) throw Error('Ponytail is not separated');
    for (const i of locks) regions[i] = 'locks';
  }
  if (body.name === 'Frost') {
    for (const group of components(g, 1.42))
      if (group.length < 650) for (const i of group) regions[i] = 'head';
  }
  return regions;
}

function skeleton(b) {
  const joints = [];
  const get = (name) => joints.find((j) => j.name === name);
  const add = (name, parent, source, rest = source, direction = null) => {
    const rot = new Quaternion();
    if (direction) rot.setFromUnitVectors(direction.clone().sub(source).normalize(), down);
    joints.push({ name, parent, source, rest, rot });
  };
  const [hx, hy, hz] = b.hip;
  const len = (u, v) => new Vec(...u).distanceTo(new Vec(...v));
  const upperArm = len(b.shoulder, b.elbow),
    forearm = len(b.elbow, b.grip);
  const thigh = len(b.hip, b.knee),
    shin = len(b.knee, b.shoe);
  const rise = thigh + shin + b.shoe[1] - hy;
  const center = (y) => new Vec(0, y, hz);
  const bind = (p) => new Vec(p.x, p.y + rise, p.z - hz);
  add('Base', null, new Vec());
  for (const [name, parent, y] of [
    ['Pelvis', 'Base', hy + 0.015],
    ['Spine', 'Pelvis', b.waist],
    ['Chest', 'Spine', b.shoulder[1] - 0.056],
    ['Head', 'Chest', b.neck],
  ]) {
    add(name, parent, center(y), bind(center(y)));
  }
  for (const [i, name] of ['Tail', 'TailMid', 'TailTip'].entries()) {
    const p = new Vec(0, hy, hz - 0.13 - 0.08 * i);
    add(name, ['Pelvis', 'Tail', 'TailMid'][i], p, bind(p));
  }
  for (const sign of [-1, 1]) {
    const suffix = sign < 0 ? 'R' : 'L';
    const point = ([x, y, z]) => new Vec(x * sign, y, z);
    const arm = point(b.shoulder),
      elbow = point(b.elbow),
      grip = point(b.grip);
    const eye = point([0.094, b.neck + 0.147, hz + 0.21]);
    const ear = point([0.213, b.neck + 0.146, hz]);
    const ea = b.name === 'Nova' && sign < 0 ? new Vec(-0.201, 1.595, -0.194) : ear;
    const tip =
      b.name === 'Nova' && sign < 0
        ? new Vec(-0.407, 1.133, -0.168)
        : ear.clone().add(new Vec(sign * 0.05, 0.098, 0));
    add('Eye' + suffix, 'Head', eye, bind(eye));
    add('Ear' + suffix, 'Head', ea, bind(ea));
    add('EarTip' + suffix, 'Ear' + suffix, tip, bind(tip));
    const upper = bind(arm);
    upper.x = sign * b.armSpace;
    const lower = upper.clone().addScaledVector(down, upperArm);
    add('Arm' + suffix, 'Chest', arm, upper, elbow);
    add('Elbow' + suffix, 'Arm' + suffix, elbow, lower, grip);
    add(
      'Wrist' + suffix,
      'Elbow' + suffix,
      grip,
      lower.clone().addScaledVector(down, forearm),
      grip.clone().addScaledVector(grip.clone().sub(elbow), 1),
    );
    const hip = point(b.hip),
      knee = point(b.knee),
      shoe = point(b.shoe);
    const top = bind(hip);
    top.x = sign * b.legSpace;
    const mid = top.clone().addScaledVector(down, thigh);
    add('Hip' + suffix, 'Pelvis', hip, top, knee);
    add('Knee' + suffix, 'Hip' + suffix, knee, mid, shoe);
    add('Shoe' + suffix, 'Knee' + suffix, shoe, mid.clone().addScaledVector(down, shin));
  }
  const hand = get('WristR');
  add('Racket', 'WristR', hand.source, hand.rest.clone());
  return { joints, gripIndex: joints.indexOf(hand), upperArm, forearm, thigh, shin };
}

// Use distances along each measured segment to avoid a horizontal elbow
// crease. The support around a joint extends onto both adjacent segments.
function paint(g, b, rig) {
  const region = markLimbs(g, b);
  const ids = Object.fromEntries(rig.joints.map(({ name }, i) => [name, i]));
  const elbow = new Vec(...b.elbow);
  const armAxis = new Vec(...b.grip).sub(new Vec(...b.shoulder)).normalize();
  const wrist = new Vec(...b.grip),
    axis = wrist.clone().sub(elbow).normalize();
  let weights = g.verts.map(([px, y, z], i) => {
    const x = Math.abs(px),
      side = px < 0 ? 'R' : 'L',
      tag = region[i];
    const w = new Float64Array(rig.joints.length);
    const ink = (name, m) => (w[ids[name]] += Math.max(0, m));
    if (tag === 'locks') {
      const section = ramp(y, 1.555, 1.296) * 0.46;
      const end = section * ramp(y, 1.314, 0.986);
      ink('Head', 1 - section);
      ink('EarR', section - end);
      ink('EarTipR', end);
      return w;
    }
    if (tag === 'head' || y > b.neck + 0.043) {
      const bun = b.name === 'Mint' ? ramp(y, 1.505, 1.664) * ramp(x, 0.081, 0.155) * 0.48 : 0;
      ink('Head', 1 - bun);
      ink('Ear' + side, bun);
      return w;
    }
    const point = new Vec(x, y, z);
    const arm =
      tag === 'arm'
        ? 1
        : y < b.cut
          ? 0
          : ramp(x, b.shoulder[0] - 0.068, b.shoulder[0] + 0.061) *
            ramp(y, b.neck + 0.003, b.shoulder[1] + 0.028);
    if (arm > 0) {
      const fore = ramp(point.clone().sub(elbow).dot(armAxis), -0.1, 0.095);
      const hand = ramp(point.clone().sub(wrist).dot(axis), -0.098, -0.018);
      ink('Arm' + side, arm * (1 - fore));
      ink('Elbow' + side, arm * fore * (1 - hand));
      ink('Wrist' + side, arm * fore * hand);
    }
    if (arm === 1) return w;
    const head = ramp(y, b.neck - 0.082, b.neck + 0.022);
    const chest = ramp(y, b.waist - 0.023, b.shoulder[1] - 0.058);
    const upper = ramp(y, b.hip[1] - 0.019, b.waist + 0.021);
    const lower = 1 - upper;
    ink('Head', (1 - arm) * head);
    ink('Chest', (1 - arm) * (1 - head) * chest);
    ink('Spine', (1 - arm) * (1 - head) * (1 - chest) * upper);
    // Keep skirt fronts anchored to the belt, and blend each side into its
    // moving thigh. A shared centre strip prevents a split in deep lunges.
    let leg = ramp(y, b.hip[1] + 0.065, b.hip[1] - 0.129);
    leg *= 1 - 0.94 * ramp(y, b.hip[1] - 0.225, b.hip[1] - 0.114) * (1 - ramp(x, 0.003, 0.085));
    if (b.hem) {
      const flank = ramp(x, 0.014, 0.146);
      leg *= 1 - (1 - flank) * 0.46 * ramp(y, b.hem - 0.047, b.hem + 0.007);
    }
    const knee = ramp(y, b.knee[1] + 0.082, b.knee[1] - 0.088);
    const foot = ramp(y, b.shoe[1] + 0.109, b.shoe[1] + 0.008);
    const mass = (1 - arm) * (1 - head) * (1 - chest) * lower;
    ink('Pelvis', mass * (1 - leg));
    ink('Hip' + side, mass * leg * (1 - knee));
    ink('Knee' + side, mass * leg * knee * (1 - foot));
    ink('Shoe' + side, mass * leg * knee * foot);
    return w;
  });

  // Diffuse on the surface, never across a gap between the wrist and hip.
  // Each UV split receives the same normalized skin weights.
  const links = g.verts.map((p, i) => {
    const pairs = [...g.adj[i]].map((j) => [
      j,
      1 / Math.max(0.012, new Vec(...p).distanceTo(new Vec(...g.verts[j]))),
    ]);
    const sum = pairs.reduce((a, v) => a + v[1], 0);
    return pairs.map(([j, v]) => [j, v / sum]);
  });
  for (let step = 0; step < 4; step++) {
    weights = weights.map((w, i) => {
      const q = w.slice();
      for (let k = 0; k < w.length; k++) {
        q[k] *= 0.68;
        for (const [j, f] of links[i]) q[k] += 0.32 * f * weights[j][k];
      }
      return q;
    });
  }
  return weights.map((w) => {
    const entries = Array.from(w, (v, i) => [i, v])
      .filter((e) => e[1] > 0.001)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const sum = entries.reduce((a, e) => a + e[1], 0);
    if (!Number.isFinite(sum) || sum <= 0) throw Error('Missing vertex weights');
    return entries.map(([k, v]) => [k, v / sum]);
  });
}

function refit(g, b, rig, weights, positions, normals) {
  const ids = new Uint16Array(g.map.length * 4),
    factors = new Float32Array(g.map.length * 4);
  const p = new Vec(),
    n = new Vec(),
    sample = new Vec();
  const min = new Vec(Infinity, Infinity, Infinity),
    max = new Vec(-Infinity, -Infinity, -Infinity);
  const soleMin = min.clone(),
    soleMax = max.clone();
  const ankle = rig.joints.find((j) => j.name === 'ShoeL').rest;
  const soleLimit = 0.065;
  for (const [i, v] of g.map.entries()) {
    p.set(0, 0, 0);
    n.set(0, 0, 0);
    for (const [k, [j, w]] of weights[v].entries()) {
      const { source, rest, rot } = rig.joints[j];
      p.addScaledVector(sample.fromArray(g.verts[v]).sub(source).applyQuaternion(rot).add(rest), w);
      n.addScaledVector(sample.fromArray(normals, i * 3).applyQuaternion(rot), w);
      ids[i * 4 + k] = j;
      factors[i * 4 + k] = w;
    }
    // Fold the fingers of the racket hand towards the palm. The socket
    // stays at the centre of the grip while the hand remains wrist-driven.
    if (weights[v][0][0] === rig.gripIndex) {
      const pivot = rig.joints[rig.gripIndex].rest;
      sample.copy(p).sub(pivot);
      const fold = ramp(-sample.y, 0.002, 0.123);
      p.x += fold * (0.044 - 0.31 * sample.x);
      p.y += fold * 0.039;
      p.z -= fold * 0.105 * sample.z;
    }
    if (p.y < soleLimit) {
      const local = sample.set(Math.abs(p.x), p.y, p.z).sub(ankle);
      soleMin.min(local);
      soleMax.max(local);
    }
    p.multiplyScalar(scale);
    min.min(p);
    max.max(p);
    p.toArray(positions, i * 3);
    n.normalize().toArray(normals, i * 3);
  }
  if (!Number.isFinite(min.y) || !Number.isFinite(soleMin.x)) throw Error('Invalid sole bounds');
  for (let i = 1; i < positions.length; i += 3) positions[i] -= min.y;
  for (const j of rig.joints) if (j.name !== 'Base') j.rest.multiplyScalar(scale).y -= min.y;
  const body = {
    height: max.y - min.y,
    shoulderHeight: rig.joints.find((j) => j.name === 'ArmL').rest.y,
    pelvisHeight: rig.joints.find((j) => j.name === 'Pelvis').rest.y,
    upperArm: rig.upperArm * scale,
    forearm: rig.forearm * scale,
    thigh: rig.thigh * scale,
    shin: rig.shin * scale,
    sole: {
      center: soleMax
        .clone()
        .add(soleMin)
        .multiplyScalar(0.5 * scale)
        .toArray(),
      radius: soleMax
        .clone()
        .sub(soleMin)
        .multiplyScalar(0.5 * scale)
        .toArray(),
    },
  };
  return { ids, factors, body };
}

function bounds(acc, data) {
  const min = [Infinity, Infinity, Infinity],
    max = min.map((v) => -v);
  for (let i = 0; i < data.length; i++) {
    if (!Number.isFinite(data[i])) throw Error('Invalid mesh coordinate');
    const d = i % 3;
    min[d] = Math.min(min[d], data[i]);
    max[d] = Math.max(max[d], data[i]);
  }
  Object.assign(acc, { min, max });
}

function build(b, id) {
  const { doc, bin, get } = load(join(source, b.source, 'opt_10k.glb'));
  const primitive = doc.meshes[0].primitives[0];
  const attr = primitive.attributes;
  if (doc.meshes.length !== 1 || doc.nodes.length !== 1 || doc.skins || doc.images.length !== 1)
    throw Error('Expected a single baked character');
  const positions = get(attr.POSITION);
  const normals = get(attr.NORMAL);
  const g = graph({ positions, indices: get(primitive.indices) });
  const rig = skeleton(b),
    weights = paint(g, b, rig);
  const { ids, factors, body } = refit(g, b, rig, weights, positions, normals);
  bounds(doc.accessors[attr.POSITION], positions);
  bounds(doc.accessors[attr.NORMAL], normals);
  const index = doc.accessors.length;
  attr.JOINTS_0 = index;
  attr.WEIGHTS_0 = index + 1;
  const nodes = (doc.nodes = []),
    joints = [];
  const extras = { body, number: id };
  doc.extras = extras;
  nodes.push({ name: b.name, children: [], extras });
  const indices = { root: 0 };
  const bind = new Float32Array(16 * rig.joints.length);
  for (const [i, j] of rig.joints.entries()) {
    const parent = indices[j.parent ?? 'root'];
    const rel = j.rest.clone();
    if (j.parent) rel.sub(rig.joints[parent - 1].rest);
    indices[j.name] = nodes.length;
    joints.push(nodes.length);
    (nodes[parent].children ??= []).push(nodes.length);
    nodes.push({ name: j.name, translation: rel.toArray() });
    new Matrix4().makeTranslation(-j.rest.x, -j.rest.y, -j.rest.z).toArray(bind, 16 * i);
  }
  nodes[0].children.push(nodes.length);
  nodes.push({ name: 'Player', mesh: 0, skin: 0 });
  doc.meshes[0].name = 'Player';
  doc.skins = [{ name: b.name + 'Rig', joints, inverseBindMatrices: index + 2, skeleton: indices.Base }];
  doc.asset.generator = 'Heatwave Tennis / skin-legacy';
  save(join(output, b.name + '.glb'), doc, bin, [
    [ids, 5123, 'VEC4', 4, 34962],
    [factors, 5126, 'VEC4', 4, 34962],
    [bind, 5126, 'MAT4', 16],
  ]);
  console.log(
    b.name,
    'blended vertices',
    weights.filter((w) => w.length > 1).length,
    'of',
    weights.length,
    'height',
    body.height.toFixed(3),
    'arm',
    (body.upperArm + body.forearm).toFixed(3),
  );
}

mkdirSync(output, { recursive: true });
players.forEach(build);
