// Refit a straight section across each hinge in its own joint coordinates.
// The elbow and knee use the same topology on all six bodies. Keep the
// generated torso, hands, hems, boots and the artist's face UVs untouched.
import { BufferAttribute, Vector3 } from 'three';
import sharp from 'sharp';
import { pad, raster } from './kit-uv.mjs';
import { kits, freeStrip, connectRings } from './fit-legs.mjs';

const white = [248, 248, 255],
  cream = [255, 244, 225],
  gold = [255, 213, 8];
// upper arm and cuff radius, wristband start, end, base, inlay
const bands = {
  Ember: [0.125, 0.185, 0.402, 0.668, cream],
  Volt: [0.139, 0.176, 0.354, 0.667, [54, 45, 53], gold],
  Frost: [0.132, 0.18, 0.33, 0.668, white, [17, 78, 227]],
  Mint: [0.12, 0.176, 0.368, 0.686, [24, 182, 52], gold],
  Vesper: [0.128, 0.172, 0.377, 0.643, [81, 32, 102], [209, 75, 244]],
  Nova: [0.123, 0.175, 0.345, 0.672, cream, [255, 191, 9]],
};

function smooth(x, lo, hi) {
  const u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return u * u * (3 - 2 * u);
}
function mix(a, b, f) {
  return a + (b - a) * f;
}
// A long, nearly linear middle region keeps the inside of a bent limb
// from turning inside-out. Ease out at the two ends to meet the rigid parts.
function blend(t, half) {
  const x = Math.min(1, Math.abs(t / half));
  const y = x < 0.68 ? x : 0.84 - (1 - x) ** 2 / 0.64;
  return 0.5 + (Math.sign(t) * y) / 1.68;
}
function merge(a, b, t) {
  const weights = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const w = mix(a[k] || 0, b[k] || 0, t);
    if (w > 1e-7) weights[k] = w;
  }
  return weights;
}

const AX = new Vector3(1, 0, 0),
  AZ = new Vector3(0, 0, 1);
const on = (p, around, axis, angle) => p.sub(around).applyAxisAngle(axis, angle).add(around);
function vertices({ g, bones, body }) {
  const { position, skinWeight, skinIndex, uv, color } = g.attributes;
  const { stance, hipHeight, hipDepth, thigh, shin, shoulderHeight, upperArm } = body;
  const hip = new Vector3(0, hipHeight, hipDepth),
    knee = new Vector3(0, hipHeight - thigh, hipDepth),
    shoe = new Vector3(0, knee.y - shin, hipDepth);
  const elbow = new Vector3(0, -upperArm, 0);
  return Array.from({ length: position.count }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(position, i);
    const weights = {};
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w) weights[bones[skinIndex.getComponent(i, k)].name] = w;
    }
    const sign = p.x < 0 ? -1 : 1,
      side = sign < 0 ? 'R' : 'L';
    const w = (key) => weights[key + side] || 0;
    const v = {
      p,
      weights,
      sign,
      uv: [uv.getX(i), uv.getY(i)],
      color: color && new Vector3().fromBufferAttribute(color, i),
    };
    const calf = w('Shoe') + w('Knee'),
      leg = calf + w('Hip');
    const fore = w('Wrist') + w('Elbow'),
      reach = fore + w('Arm') + w('Deltoid');
    const q = p.clone();
    if (leg > 0.2) {
      on(q, hip, AX, -stance.hip * leg);
      on(q, knee, AX, -stance.knee * calf);
      on(q, shoe, AX, -stance.shoe * w('Shoe'));
      q.x -= (sign * body.hipWidth) / 2;
      q.z -= hipDepth;
      v.limb = 'leg';
      v.h = q.y;
      v.x = q.x;
      v.z = q.z;
    } else if (reach > 0.08) {
      q.x -= (sign * body.shoulderWidth) / 2;
      q.y -= shoulderHeight;
      q.applyAxisAngle(AZ, -sign * stance.spread);
      on(q, elbow, AX, -stance.elbow * fore);
      v.limb = 'arm';
      v.h = -q.y;
      v.x = q.x;
      v.z = q.z;
    }
    return v;
  });
}

function replaceBand(vertices, indices, limb, low, high, rings) {
  const keep = [],
    cuts = new Map(),
    ends = [new Map(), new Map()];
  const value = (v) => (v.limb === limb ? v.h : limb === 'arm' ? -1 : 1);
  const key = (v) => v.p.toArray().join('/');
  const edge = (i, j, k) => {
    if (value(vertices[i]) > value(vertices[j])) [i, j] = [j, i];
    const id = i + '/' + j + '/' + k;
    if (cuts.has(id)) return cuts.get(id);
    const a = vertices[i],
      b = vertices[j],
      h = k ? high : low;
    if (a.limb !== limb || b.limb !== limb || a.sign !== b.sign)
      throw Error('Missing ' + limb + ' attachment');
    const t = (h - a.h) / (b.h - a.h);
    const v = {
      p: a.p.clone().lerp(b.p, t),
      limb,
      h,
      sign: a.sign,
      x: mix(a.x, b.x, t),
      z: mix(a.z, b.z, t),
      weights: merge(a.weights, b.weights, t),
      color: a.color?.clone().lerp(b.color, t),
      uv: a.uv.map((x, n) => mix(x, b.uv[n], t)),
    };
    const n = vertices.push(v) - 1;
    cuts.set(id, n);
    return n;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const x = value(vertices[a]),
      y = value(vertices[b]),
      z = value(vertices[c]);
    if (Math.max(x, y, z) <= low || Math.min(x, y, z) >= high) {
      keep.push(a, b, c);
      continue;
    }
    const tri = [a, b, c];
    for (let k = 0; k < 2; k++) {
      const h = k ? high : low;
      if (k ? Math.max(x, y, z) < h : Math.min(x, y, z) > h) continue;
      const poly = [];
      let start, end;
      for (let j = 0; j < 3; j++) {
        const u = tri[j],
          v = tri[(j + 1) % 3],
          first = value(vertices[u]) < h,
          second = value(vertices[v]) < h;
        if (first !== Boolean(k)) poly.push(u);
        if (first !== second) {
          const n = edge(u, v, k);
          poly.push(n);
          if (first) start = n;
          else end = n;
        }
      }
      // Traverse both boundaries in the direction of increasing polar angle.
      if (limb === 'leg') [start, end] = [end, start];
      ends[k].set(key(vertices[start]), [vertices[start], key(vertices[end])]);
      for (let j = 2; j < poly.length; j++) keep.push(poly[0], poly[j - 1], poly[j]);
    }
  }
  const tau = 2 * Math.PI;
  for (const sign of [-1, 1]) {
    function vertex(src, theta) {
      const v = { ...src, strip: true, theta, color: new Vector3(1, 1, 1) };
      return { i: vertices.push(v) - 1, theta };
    }
    function boundary(edges) {
      const first = [...edges].find(([, [v]]) => v.sign === sign)?.[0];
      let k = first;
      const ring = [];
      do {
        const pair = edges.get(k);
        if (!pair) throw Error('Open ' + limb + ' contour');
        edges.delete(k);
        const [v, next] = pair,
          t = Math.atan2(v.x, v.z);
        ring.push(vertex(v, t < 0 ? t + tau : t));
        k = next;
      } while (k !== first);
      const split = ring.findIndex(
        ({ theta }, i) => theta - ring[(i + ring.length - 1) % ring.length].theta < -Math.PI,
      );
      if (split < 0) throw Error('Invalid ' + limb + ' winding');
      return ring.slice(split).concat(ring.slice(0, split));
    }
    let bottom = boundary(ends[0]);
    for (const [h, r] of rings) {
      const ring = Array.from({ length: 32 }, (_, i) => {
        const t = (tau * i) / 32;
        return vertex({ sign, h, limb, x: Math.sin(t) * r, z: Math.cos(t) * r }, t);
      });
      connectRings(keep, bottom, ring, limb === 'arm');
      bottom = ring;
    }
    connectRings(keep, bottom, boundary(ends[1]), limb === 'arm');
  }
  if (ends.some((e) => e.size)) throw Error('Unexpected extra ' + limb + ' contour');
  return keep;
}

function bandsFor(name) {
  const [r, cuff, start, end] = bands[name],
    calf = kits[name][0];
  const arm = {
    low: 0.253,
    high: 0.724,
    rings: [
      [0.274, r * 1.035],
      [0.295, r * 1.06],
      [(0.295 + start) / 2, r * 1.075],
      [start - 0.014, r * 1.09],
      [start - 0.005, r * 1.105],
      [start + 0.002, r * 1.15],
      [start + 0.014, r * 1.18],
      [start + 0.037, r * 1.23],
      ...Array.from({ length: 7 }, (_, i) => [
        mix(start + 0.042, end - 0.024, (i + 1) / 7),
        mix(r * 1.23, cuff, smooth(i, -2.4, 5)),
      ]),
      [end - 0.013, cuff * 0.997],
      [end - 0.005, cuff * 0.98],
      [end + 0.001, cuff * 0.952],
      [end + 0.012, cuff * 0.942],
      [(end + 0.012 + 0.724) / 2, cuff * 0.943],
    ],
  };
  const leg = {
    low: 0.429,
    high: 0.551,
    rings: [0.442, 0.455, 0.468, 0.482, 0.496, 0.51, 0.524, 0.538].map((h, i) => [
      h,
      calf * (0.98 + i * 0.008),
    ]),
  };
  return { arm, leg };
}

// Diffuse steep shoulder and hip transitions across welded one-rings. UV
// islands must move as a single surface even when their coordinates differ.
function relaxWeights(points, indices) {
  const welded = new Map();
  const nodes = points.map((v) => {
    const p = v.p;
    const a = Math.abs(p.x);
    let strength = 0;
    if (p.y > 1 && p.y < 1.58 && a > 0.16 && a < 0.74 && Math.abs(p.z) < 0.36) {
      strength =
        smooth(p.y, 1.075, 1.21) * smooth(p.y, 1.58, 1.47) * smooth(a, 0.16, 0.25) * smooth(a, 0.74, 0.61);
    } else if (p.y > 0.46 && p.y < 0.92) {
      strength = smooth(p.y, 0.46, 0.575) * smooth(p.y, 0.92, 0.79);
    }
    if (!strength) return;
    const key = p.toArray().join('/');
    if (!welded.has(key)) welded.set(key, { p, strength, weights: v.weights, links: new Set() });
    return welded.get(key);
  });
  for (let i = 0; i < indices.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const u = nodes[indices[i + j]],
        v = nodes[indices[i + ((j + 1) % 3)]];
      if (!u || !v) continue;
      u.links.add(v);
      v.links.add(u);
    }
  for (const n of welded.values()) {
    n.ring = Array.from(n.links, (v) => [v, 1 / Math.max(0.006, n.p.distanceTo(v.p))]);
    const total = n.ring.reduce((a, [, w]) => a + w, 0);
    for (const pair of n.ring) pair[1] /= total;
  }
  for (let step = 0; step < 18; step++) {
    for (const n of welded.values()) {
      if (!n.ring.length) {
        n.next = n.weights;
        continue;
      }
      const w = {};
      for (const [v, t] of n.ring) for (const k in v.weights) w[k] = (w[k] || 0) + t * v.weights[k];
      n.next = merge(n.weights, w, n.strength * 0.59);
    }
    for (const n of welded.values()) n.weights = n.next;
  }
  nodes.forEach((n, i) => {
    if (n) points[i].weights = n.weights;
  });
}

function poseHinge(v, body, profile) {
  const { h, x, z, sign, limb, weights } = v;
  if (!limb) return;
  const side = sign > 0 ? 'L' : 'R';
  const { low, high } = profile[limb];
  const { stance, hipHeight, hipDepth, thigh, shoulderHeight, upperArm } = body;
  let amount =
    limb === 'arm'
      ? smooth(h, low - 0.078, low) * smooth(h, high + 0.066, high)
      : smooth(h, low - 0.087, low) * smooth(h, high + 0.11, high);
  if (!amount) return;
  if (weights) {
    const reach = limb === 'arm' ? ['Arm', 'Elbow', 'Wrist'] : ['Hip', 'Knee', 'Shoe'];
    const carried = reach.reduce((n, k) => n + (weights[k + side] || 0), 0);
    amount *= smooth(carried, 0.54, 0.9);
  }
  let target, p;
  if (limb === 'arm') {
    const w = blend(h - upperArm, 0.236);
    p = new Vector3(x, -h, z);
    on(p, new Vector3(0, -upperArm, 0), AX, stance.elbow * w);
    p.applyAxisAngle(AZ, sign * stance.spread);
    p.x += (sign * body.shoulderWidth) / 2;
    p.y += shoulderHeight;
    target = { ['Arm' + side]: 1 - w, ['Elbow' + side]: w };
  } else {
    const w = blend(hipHeight - thigh - h, mix(0.165, 0.202, smooth(z, 0.02, -0.095)));
    p = new Vector3(x + (sign * body.hipWidth) / 2, h, z + hipDepth);
    on(p, new Vector3(0, hipHeight - thigh, hipDepth), AX, stance.knee * w);
    on(p, new Vector3(0, hipHeight, hipDepth), AX, stance.hip);
    target = { ['Hip' + side]: 1 - w, ['Knee' + side]: w };
  }
  if (amount === 1) {
    v.p = p;
    v.weights = target;
  } else {
    v.p = v.p.clone().lerp(p, amount);
    v.weights = merge(weights, target, amount);
  }
}

function compact(g, bones, points, indices) {
  const used = new Set(indices),
    id = new Int32Array(points.length),
    index = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  const final = points.filter((_, i) => used.has(i));
  let n = 0;
  points.forEach((v, i) => {
    if (used.has(i)) id[i] = n++;
  });
  for (const [key, attr] of Object.entries(g.attributes)) {
    const arr = new attr.array.constructor(final.length * attr.itemSize);
    g.setAttribute(key, new BufferAttribute(arr, attr.itemSize, attr.normalized));
  }
  const { position, uv, color, skinWeight, skinIndex } = g.attributes;
  final.forEach((v, i) => {
    position.setXYZ(i, v.p.x, v.p.y, v.p.z);
    uv.setXY(i, ...v.uv);
    if (color) color.setXYZ(i, v.color.x, v.color.y, v.color.z);
    const sorted = Object.entries(v.weights)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = sorted.reduce((t, [, w]) => t + w, 0);
    if (total < 0.86) throw Error('Incomplete hinge binding');
    sorted.forEach(([k, w], j) => {
      skinIndex.setComponent(i, j, index[k]);
      skinWeight.setComponent(i, j, w / total);
    });
  });
  g.setIndex(indices.map((i) => id[i]));
  return final;
}
function unwrap(points, indices, profile) {
  const covered = new Uint8Array(2048 ** 2);
  const pts = points.map((v) => (v.strip ? null : [v.uv[0] * 2048 - 0.5, v.uv[1] * 2048 - 0.5]));
  const outside = [];
  for (let i = 0; i < indices.length; i += 3) {
    if (!points[indices[i]].strip) outside.push(indices[i], indices[i + 1], indices[i + 2]);
  }
  raster({ index: { array: outside, count: outside.length } }, pts, covered, () => {});
  for (const [limb, { low, high }] of Object.entries(profile)) {
    const [x, y] = freeStrip(covered);
    for (let j = 0; j < 44; j++) covered.fill(1, (y + j) * 2048 + x, (y + j) * 2048 + x + 162);
    for (const v of points) {
      if (!v.strip || v.limb !== limb) continue;
      v.uv = [
        (x + 6 + (150 * (v.h - low)) / (high - low)) / 2048,
        (y + 6 + 16 * (1 + Math.cos(v.theta))) / 2048,
      ];
    }
  }
}

const seams = {
  Ember: [224, 28, 37],
  Volt: gold,
  Frost: [17, 78, 227],
  Mint: [24, 182, 52],
  Nova: [255, 191, 9],
};
async function retouch(mesh, points, name) {
  const { g, texture } = mesh;
  const [, skin] = kits[name];
  const [, , start, end, cloth, stripe] = bands[name];
  const pixels = await sharp(texture).removeAlpha().raw().toBuffer();
  const covered = new Uint8Array(2048 ** 2);
  const pts = points.map((v) => [
    v.uv[0] * 2048 - 0.5,
    v.uv[1] * 2048 - 0.5,
    v.limb === 'arm' && v.h > 0.11 && Math.abs(v.p.x) > 0.48 ? v.h : -1,
    v.limb === 'leg' ? v.h : 1,
    v.strip ? 1 : 0,
    Math.abs(v.p.x),
    v.p.y,
  ]);
  raster(g, pts, covered, (t, at) => {
    const h = at(2),
      y = at(3);
    let color,
      amount = 1,
      shade = 1;
    if (h > 0.225) {
      const height = (h - start) / (end - start);
      const weight = smooth(h, start - 0.003, start + 0.003) * smooth(h, end + 0.003, end - 0.003);
      const line = stripe ? smooth(height, 0.317, 0.343) * smooth(height, 0.683, 0.657) : 0;
      const contact = Math.min(Math.abs(h - start), Math.abs(h - end));
      shade = 1 - 0.12 * Math.exp(-((contact / 0.009) ** 2));
      color = cloth.map((v, i) => mix(skin[i], mix(v, stripe?.[i] ?? v, line), weight));
      amount = smooth(h, 0.225, 0.25);
    } else if (y >= 0.429 && y <= 0.551 && at(4) > 0.5) {
      color = skin;
    } else if (at(5) > 0.295 && at(6) > 1.135 && at(6) < 1.33) {
      // The underside of the vest is visible on serves. Extend the piping
      // across the axilla instead of stretching the projected shirt pixels.
      const a = at(5),
        height = at(6);
      amount =
        smooth(a, 0.295, 0.34) *
        smooth(a, 0.486, 0.428) *
        smooth(height, 1.135, 1.19) *
        smooth(height, 1.33, 1.273);
      if (!amount) return;
      const rim = seams[name];
      const d = a - 0.31 - 0.068 * (1.35 - height) - 0.068 * smooth(height, 1.257, 1.137);
      const edge = smooth(d, -0.007, 0.007);
      // The purple polo has long sleeves, keep its authored seam.
      if (name === 'Vesper') return;
      color = rim.map((v, i) => mix(v, skin[i], edge));
      shade = 1 - 0.076 * Math.exp(-((d / 0.015) ** 2));
    } else return;
    for (let i = 0; i < 3; i++) pixels[t + i] = Math.round(mix(pixels[t + i], color[i] * shade, amount));
  });
  pad(covered, pixels);
  mesh.texture = await sharp(pixels, { raw: { width: 2048, height: 2048, channels: 3 } })
    .png()
    .toBuffer();
}

export async function fitHinges(mesh, name) {
  const { g, body, bones } = mesh;
  if (!body?.legVersion || body.hingeVersion) return;
  const profile = bandsFor(name),
    points = vertices(mesh);
  let indices = g.index.array;
  for (const [limb, { low, high, rings }] of Object.entries(profile)) {
    indices = replaceBand(points, indices, limb, low, high, rings);
  }
  for (const v of points) poseHinge(v, body, profile);
  relaxWeights(points, indices);
  unwrap(points, indices, profile);
  const final = compact(g, bones, points, indices);
  await retouch(mesh, final, name);
  body.hingeVersion = 1;
}
