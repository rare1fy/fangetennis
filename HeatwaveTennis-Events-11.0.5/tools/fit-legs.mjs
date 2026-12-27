// The generated boot and leg are a single surface. Work in straight-leg
// coordinates, add cross sections at the hinge and turn the shoe rim
// back inside the boot before the shin starts. No runtime geometry pass.
import { BufferAttribute, Vector3 } from 'three';
import sharp from 'sharp';
import { pad, raster } from './kit-uv.mjs';

export const kits = {
  // calf radius, skin, leather, optional sock stripe
  Ember: [0.123, [249, 168, 103], [224, 28, 37]],
  Volt: [0.128, [223, 137, 73], [54, 45, 53], [255, 213, 8]],
  Frost: [0.134, [251, 185, 135], [17, 78, 227]],
  Mint: [0.129, [251, 181, 125], [24, 182, 52]],
  Vesper: [0.117, [249, 170, 118], [116, 29, 159], [162, 48, 216]],
  Nova: [0.122, [225, 142, 82], [74, 56, 57], [54, 45, 53]],
};
// The cutoff and two support rings avoid coinciding with existing
// vertex heights on any of the six skins. This prevents sliver faces.
const kneeCut = 0.4875;
const axis = new Vector3(1, 0, 0);
function turn(p, pivot, angle) {
  return p.sub(pivot).applyAxisAngle(axis, angle).add(pivot);
}
function ramp(x, lo, hi) {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

// Straight surface height, new height, radius as a fraction of calf girth.
// The tucked-in vertices between .39 and .41 absorb the ankle rotation.
const profile = [
  [0.31, 0.256, 1.28],
  [0.34, 0.281, 1.34],
  [0.36, 0.302, 1.33],
  [0.372, 0.316, 1.25],
  [0.381, 0.322, 1.13],
  [0.388, 0.318, 1.025],
  [0.394, 0.296, 0.974],
  [0.4, 0.26, 0.91],
  [0.406, 0.257, 0.78],
  [0.412, 0.295, 0.865],
  [0.42, 0.33, 0.89],
  [0.43, 0.355, 0.91],
  [0.445, 0.386, 0.945],
  [0.46, 0.416, 0.965],
  [0.475, 0.446, 0.98],
  [kneeCut, 0.473, 0.995],
  [0.505, 0.5, 1],
  [0.52, 0.524, 1.01],
  [0.535, 0.543, 1.02],
  [0.55, 0.558, 1.03],
  [0.57, 0.571, 1.05],
  [0.59, 0.59, 1.07],
];
function section(y) {
  const i = profile.findIndex(([v]) => v >= y);
  if (i <= 0) return [y - 0.054 * ramp(y, 0.094, 0.31), 1.28];
  const [lo, h0, r0] = profile[i - 1],
    [hi, h1, r1] = profile[i],
    t = (y - lo) / (hi - lo);
  return [mix(h0, h1, t), mix(r0, r1, t)];
}

// Share cuts between adjacent faces. UV duplicates still interpolate their
// own UVs, but their rest positions follow the same canonical edge.
function slice(g, points, low) {
  const cuts = [low, kneeCut, 0.5198, 0.5462];
  const edges = new Map(),
    indices = [];
  function cut(i, j, h) {
    if (points[i].p.y > points[j].p.y) [i, j] = [j, i];
    const key = i + '/' + j + '/' + h;
    if (edges.has(key)) return edges.get(key);
    const a = points[i],
      b = points[j],
      t = (h - a.p.y) / (b.p.y - a.p.y);
    const p = a.p.clone().lerp(b.p, t);
    p.y = h;
    const idx = points.length;
    const tint = a.tint?.clone().lerp(b.tint, t);
    points.push({ p, side: a.side, u: mix(a.u, b.u, t), v: mix(a.v, b.v, t), tint });
    edges.set(key, idx);
    return idx;
  }
  function emit(poly) {
    for (let k = 2; k < poly.length; k++) indices.push(poly[0], poly[k - 1], poly[k]);
  }
  for (let i = 0; i < g.index.count; i += 3) {
    let poly = Array.from(g.index.array.subarray(i, i + 3));
    const first = points[poly[0]].side;
    if (first && poly.every((j) => points[j].side === first)) {
      const heights = poly.map((j) => points[j].p.y);
      const lo = Math.min(...heights),
        hi = Math.max(...heights);
      for (const h of cuts) {
        if (h <= lo || h >= hi) continue;
        const lower = [],
          upper = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k],
            b = poly[(k + 1) % poly.length],
            ya = points[a].p.y,
            yb = points[b].p.y;
          if (ya <= h) lower.push(a);
          if (ya >= h) upper.push(a);
          if ((ya - h) * (yb - h) < 0) {
            const id = cut(a, b, h);
            lower.push(id);
            upper.push(id);
          }
        }
        emit(lower);
        poly = upper;
      }
    } else {
      // A skirt/shorts triangle may share one of the cross-section
      // edges. Split the same edge in the same order, using the
      // unmodified third corner as fan centre to avoid a T-junction.
      for (let k = 0; k < 3; k++) {
        const a = poly[k],
          b = poly[(k + 1) % 3];
        if (!points[a].side || points[a].side !== points[b].side) continue;
        const [lo, hi] = points[a].p.y < points[b].p.y ? [a, b] : [b, a];
        const line = [lo];
        for (const h of cuts) {
          if (h > points[lo].p.y && h < points[hi].p.y) line.push(cut(line.at(-1), hi, h));
        }
        line.push(hi);
        if (lo !== a) line.reverse();
        poly = [poly[(k + 2) % 3], ...line];
        break;
      }
    }
    emit(poly);
  }
  return indices;
}

// Replace the irregular band between the tongue and the knee with
// evenly spaced rings. Only the two end contours depend on the source.
function bridge(points, indices, body, low) {
  const ends = [low, kneeCut];
  const loops = ends.map(() => new Map());
  const keep = [];
  const key = (i) => points[i].p.toArray().join('/');
  for (let i = 0; i < indices.length; i += 3) {
    const tri = indices.slice(i, i + 3);
    if (!tri.every((j) => points[j].side && points[j].p.y >= low && points[j].p.y <= kneeCut)) {
      keep.push(...tri);
      continue;
    }
    for (let k = 0; k < 3; k++) {
      const a = tri[k],
        b = tri[(k + 1) % 3],
        e = ends.indexOf(points[a].p.y);
      if (e < 0 || points[b].p.y !== ends[e]) continue;
      const [u, v] = e === 0 ? [a, b] : [b, a];
      loops[e].set(key(u), [u, key(v)]);
    }
  }

  // Both sides of a leg share one strip of fabric. Fit it into the
  // unused space on the original sheet, leaving a border for filtering.
  const covered = new Uint8Array(2048 ** 2);
  const pts = points.map(({ u, v }) => [u * 2048 - 0.5, v * 2048 - 0.5]);
  raster({ index: { array: keep, count: keep.length } }, pts, covered, () => {});
  const [x, y] = freeStrip(covered);
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? 'L' : 'R';
    const cx = (sign * body.hipWidth) / 2;
    const tau = 2 * Math.PI;
    function vertex(p, theta) {
      const u = (x + 6 + (150 * (p.y - low)) / (kneeCut - low)) / 2048;
      const v = (y + 6 + 16 * (1 + Math.cos(theta))) / 2048;
      const i = points.length;
      points.push({ p, side, u, v, strip: true, tint: new Vector3(1, 1, 1) });
      return { i, theta };
    }
    function boundary(loop) {
      const start = [...loop].find(([, [i]]) => points[i].side === side)?.[0];
      if (!start) throw Error('Missing leg contour ' + side);
      let k = start;
      const ring = [];
      do {
        if (!loop.has(k)) throw Error('Open leg contour');
        const [i, next] = loop.get(k);
        const p = points[i].p;
        const angle = Math.atan2(p.x - cx, p.z - body.hipDepth);
        ring.push(vertex(p, angle < 0 ? angle + tau : angle));
        loop.delete(k);
        k = next;
      } while (k !== start);
      // Begin just after the angular wrap, preserving the original
      // traversal even where a tiny edge doubles back.
      const pivot = ring.findIndex(
        ({ theta }, i) => theta - ring[(i + ring.length - 1) % ring.length].theta < -Math.PI,
      );
      return ring.slice(pivot).concat(ring.slice(0, pivot));
    }
    let bottom = boundary(loops[0]);
    for (const [h] of profile) {
      if (h <= low || h >= kneeCut) continue;
      const ring = Array.from({ length: 40 }, (_, i) => {
        const theta = (i * tau) / 40;
        return vertex(
          new Vector3(cx + Math.sin(theta) * 0.15, h, body.hipDepth + Math.cos(theta) * 0.15),
          theta,
        );
      });
      connectRings(keep, bottom, ring);
      bottom = ring;
    }
    connectRings(keep, bottom, boundary(loops[1]));
  }
  if (loops.some((loop) => loop.size)) throw Error('Unexpected extra leg contours');
  return keep;
}

// Stitch contours of unequal length by advancing the nearer next edge.
// Legs run upwards and arms downwards, so the latter reverse their winding.
export function connectRings(dst, a, b, reverse = false) {
  const tau = 2 * Math.PI;
  const emit = (x, y, z) => (reverse ? dst.push(x, z, y) : dst.push(x, y, z));
  let i = 0,
    j = 0;
  while (i < a.length || j < b.length) {
    const u = a[i % a.length],
      v = b[j % b.length];
    const nextU = a[(i + 1) % a.length],
      nextV = b[(j + 1) % b.length];
    const du = nextU.theta + (i + 1 === a.length ? tau : 0) - v.theta;
    const dv = nextV.theta + (j + 1 === b.length ? tau : 0) - u.theta;
    if (j === b.length || (i < a.length && du < dv)) {
      emit(u.i, nextU.i, v.i);
      i++;
    } else {
      emit(u.i, nextV.i, v.i);
      j++;
    }
  }
}

export function freeStrip(covered) {
  const columns = new Uint16Array(2048);
  for (let y = 0; y < 2048; y++) {
    let width = 0;
    for (let x = 0; x < 2048; x++) {
      columns[x] = covered[y * 2048 + x] ? 0 : columns[x] + 1;
      width = columns[x] >= 44 ? width + 1 : 0;
      if (width === 162) return [x - 161, y - 43];
    }
  }
  throw Error('No room for a sock strip');
}

async function paint(mesh, name, points) {
  const { g, texture } = mesh;
  const [, skin, boot, trim] = kits[name];
  const pixels = await sharp(texture).removeAlpha().raw().toBuffer();
  const covered = new Uint8Array(2048 ** 2);
  const pts = points.map(({ u, v, p, side, strip }) => [
    u * 2048 - 0.5,
    v * 2048 - 0.5,
    side ? p.y : 2,
    p.z,
    strip ? 1 : 0,
  ]);
  raster(g, pts, covered, (t, at) => {
    const h = at(2);
    if (h < 0.265 || h > 0.55) return;
    const z = at(3);
    const coverage = ramp(h, 0.268, 0.315) * ramp(h, 0.55, 0.53);
    // Keep the original fasteners on the instep. The red tongue stops
    // at the rim instead of climbing up onto the kneecap.
    const amount = at(4) > 0.5 ? 1 : coverage * (1 - ramp(z, 0.11, 0.193) * ramp(h, 0.37, 0.315));
    const sock = name === 'Ember' ? skin : [248, 248, 255];
    const stripe = trim ? ramp(h, 0.431, 0.435) * ramp(h, 0.455, 0.451) : 0;
    const bare = ramp(h, 0.467, 0.471);
    const edge = ramp(h, 0.399, 0.406);
    const heel = name === 'Volt' || name === 'Nova' ? ramp(z, -0.065, -0.13) : 0;
    const occlusion = 1 - 0.18 * Math.exp(-(((h - 0.403) / 0.014) ** 2));
    for (let l = 0; l < 3; l++) {
      const cloth = mix(sock[l], trim?.[l] ?? 0, stripe);
      const leather = mix(boot[l], name === 'Volt' ? [255, 213, 8][l] : [255, 191, 9][l], heel);
      const color = mix(leather, mix(cloth, skin[l], bare), edge);
      pixels[t + l] = Math.round(mix(pixels[t + l], color * occlusion, amount));
    }
  });
  pad(covered, pixels);
  mesh.texture = await sharp(pixels, { raw: { width: 2048, height: 2048, channels: 3 } })
    .png()
    .toBuffer();
}

function compact(g, points, indices) {
  // Keep original attribute data outside the replaced band.
  const used = new Set(indices),
    remap = new Int32Array(points.length);
  const final = points.filter((_, i) => used.has(i));
  let n = 0;
  points.forEach((_, i) => {
    if (used.has(i)) remap[i] = n++;
  });
  for (const [key, attr] of Object.entries(g.attributes)) {
    const array = new attr.array.constructor(final.length * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      if (!used.has(i)) continue;
      const offset = i * attr.itemSize;
      array.set(attr.array.subarray(offset, offset + attr.itemSize), remap[i] * attr.itemSize);
    }
    g.setAttribute(key, new BufferAttribute(array, attr.itemSize, attr.normalized));
  }
  g.setIndex(indices.map((i) => remap[i]));
  return final;
}

export async function fitLegs(mesh, name) {
  const { g, bones, body } = mesh;
  if (!body?.stance || body.legVersion) return;
  const { position, skinWeight, skinIndex, uv, color } = g.attributes;
  const joints = Object.fromEntries(bones.map(({ name }, i) => [name, i]));
  const stance = body.stance;
  const hip = new Vector3(0, body.hipHeight, body.hipDepth);
  const knee = hip.clone();
  knee.y -= body.thigh;
  const ankle = knee.clone();
  ankle.y -= body.shin;
  const points = Array.from({ length: position.count }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(position, i);
    const suffix = p.x < 0 ? 'R' : 'L';
    const weight = (key) => {
      for (let j = 0; j < 4; j++)
        if (skinIndex.getComponent(i, j) === joints[key + suffix]) return skinWeight.getComponent(i, j);
      return 0;
    };
    const boot = weight('Shoe'),
      calf = boot + weight('Knee'),
      leg = calf + weight('Hip');
    const side = leg > 0.36 ? suffix : null;
    if (side) {
      turn(p, hip, -stance.hip * leg);
      turn(p, knee, -stance.knee * calf);
      turn(p, ankle, -stance.shoe * boot);
    }
    const tint = color && new Vector3().fromBufferAttribute(color, i);
    return { p, side, u: uv.getX(i), v: uv.getY(i), tint, source: i };
  });
  const low = { Ember: 0.32, Volt: 0.32, Frost: 0.305, Mint: 0.335, Vesper: 0.295, Nova: 0.3 }[name];
  const indices = bridge(points, slice(g, points, low), body, low);
  const final = compact(g, points, indices);
  const out = g.attributes;
  const radius = kits[name][0];
  final.forEach(({ p, side, u, v, tint, source }, i) => {
    if (!side) return;
    const y = p.y;
    if (y > 0.59) return;
    const x0 = ((side === 'R' ? -1 : 1) * body.hipWidth) / 2;
    const dx = p.x - x0,
      dz = p.z - hip.z;
    const [h, r] = section(y);
    const shape = ramp(y, 0.24, 0.32 + 0.025 * ramp(dz, 0.06, 0.18)) * ramp(y, 0.59, 0.505);
    const scale = mix(1, (r * radius) / Math.max(0.06, Math.hypot(dx, dz)), shape);
    const pos = new Vector3(x0 + dx * scale, h, hip.z + dz * scale);
    // The two rings inside the boot share the same bend so that
    // the lining can rotate without pinching the exposed sock.
    const shoe = 0.5 * (ramp(y, 0.4, 0.394) + ramp(y, 0.412, 0.406));
    const shin = ramp(pos.y, knee.y + 0.151, knee.y - 0.151);
    const part = ramp(y, 0.59, 0.55);
    const weights = new Map();
    if (source !== undefined) {
      for (let j = 0; j < 4; j++) {
        const id = skinIndex.getComponent(source, j);
        weights.set(id, (weights.get(id) ?? 0) + skinWeight.getComponent(source, j) * (1 - part));
      }
    }
    const add = (key, w) => {
      const id = joints[key + side];
      weights.set(id, (weights.get(id) ?? 0) + w * part);
    };
    add('Hip', (1 - shin) * (1 - shoe));
    add('Knee', shin * (1 - shoe));
    add('Shoe', shoe);
    const sorted = [...weights]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = sorted.reduce((sum, [, w]) => sum + w, 0);
    if (total < 0.99) throw Error(name + ' incomplete leg binding at ' + y);
    for (let j = 0; j < 4; j++) {
      out.skinIndex.setComponent(i, j, sorted[j]?.[0] ?? 0);
      out.skinWeight.setComponent(i, j, (sorted[j]?.[1] ?? 0) / total);
    }
    turn(pos, ankle, stance.shoe * shoe);
    turn(pos, knee, stance.knee * shin);
    turn(pos, hip, stance.hip);
    if (source !== undefined) pos.lerp(new Vector3().fromBufferAttribute(position, source), 1 - part);
    out.position.setXYZ(i, pos.x, pos.y, pos.z);
    out.uv.setXY(i, u, v);
    if (out.color && tint) out.color.setXYZ(i, tint.x, tint.y, tint.z);
  });
  await paint(mesh, name, final);
  body.legVersion = 1;
}
