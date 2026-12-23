// Bake the six chibi head materials on the existing Hunyuan surfaces.
// node tools/bake-heads.mjs --body <body-maps> --out <complete-maps>
// Without --body, preserve the meshes' original shirt and limb materials.
// All coordinates below are in the existing bind space, with the +Z axis
// facing the front of the player. No vertex, skin weight or UV is edited.
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { readMesh } from "./mesh-io.mjs";

const dimension = 2048;
const root = fileURLToPath(new URL("../TennisV8/models/", import.meta.url));
const faces = {
  Ember: [249, 168, 103],
  Volt: [223, 137, 73],
  Frost: [251, 185, 135],
  Mint: [251, 181, 125],
  Vesper: [249, 170, 118],
  Nova: [225, 142, 82],
};
function smooth(x, a, b) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function mix(c, d, t) {
  return [
    c[0] + (d[0] - c[0]) * t,
    c[1] + (d[1] - c[1]) * t,
    c[2] + (d[2] - c[2]) * t,
  ];
}
function tint(c, v) {
  return [c[0] + v, c[1] + v, c[2] + v];
}
function skin(name, x, y, z) {
  const flesh = faces[name];
  const grad = smooth(y, 1.57, 2.17);
  const face = smooth(z, -0.1, 0.46);
  return [
    flesh[0] + 3 * face - 8 * (1 - grad),
    flesh[1] - 9 + face * 7 + grad * 11,
    flesh[2] - 7 + face * 6 + grad * 8,
  ];
}
function expression(original, flesh) {
  const [r, g, b] = original;
  const highlight = smooth(b, 153, 193) * smooth(g, 160, 202);
  // Keep the original eye, brow and smile contours. Replace the dark
  // shadow projected onto the jaw with a continuous skin material.
  const ink = Math.max(
    smooth(r, 176, 119),
    smooth(g, 123, 70) * smooth(r, 225, 193),
    smooth(b - r, 12, 58),
  );
  return mix(mix(flesh, original, ink), [255, 250, 235], highlight);
}
function stud(c, x, y, z, centre, silver = false) {
  const dx = x - centre[0],
    dy = y - centre[1],
    dz = z - centre[2];
  const distance = Math.hypot(dx, dy, dz);
  const gold = silver ? [194, 186, 207] : [255, 200, 17];
  const metal = tint(gold, 30 * smooth(dy, -0.05, 0.05) - 18);
  const shine = smooth(
    Math.hypot(dx + 0.009, dy - 0.025, dz - 0.054),
    0.045,
    0.006,
  );
  return mix(
    c,
    mix(metal, [255, 254, 228], shine),
    smooth(distance, 0.09, 0.083),
  );
}
// A smooth arch above the ear separates hair from the lobe. Projecting
// the illustrated ear from both cameras used to leave a second ear.
function sideburn(a, y, z, front, base, earCentre, earY, rad, depth) {
  const tip = front + (y - base) * 0.074;
  const t = (z - earCentre) / rad;
  const rim = base + (earY - base) * Math.sqrt(Math.max(0, 1 - t * t));
  const behind = depth + Math.max(0, 1.77 - y) * 0.31;
  const side =
    smooth(z, tip + 0.006, tip - 0.006) * smooth(y, rim - 0.007, rim + 0.007);
  const lobe =
    smooth(a, 0.373, 0.45) *
    smooth(y, rim + 0.004, rim - 0.005) *
    smooth(z, depth - 0.009, depth + 0.004);
  const back =
    smooth(z, behind + 0.008, behind - 0.005) *
    smooth(Math.abs(z) + a, 0.19, 0.262);
  return Math.max(back, side) * (1 - lobe) * smooth(y, 1.559, 1.57);
}
function flame(p, a, y, z, c, flesh) {
  const g = c[1];
  const crest = 2.178 + 0.217 * z - 0.124 * z * z;
  const dy = y - crest;
  const cloth = [255, 194 + (9 * dy) / 0.125, 10];
  const tip = Math.max(
    smooth(y, 2.88, 3.1),
    smooth(g, 50, 125) * smooth(y, 2.47, 2.63),
  );
  const red = mix([205, 22, 27], [255, 53, 36], smooth(y, 2.21, 2.8));
  if (dy >= 0)
    return mix(cloth, mix(red, [255, 124, 20], tip), smooth(dy, 0.093, 0.106));
  const shadow = [53, 41, 47];
  const face =
    p && y < 2.079 && y > 1.625 && a < 0.344 ? expression(c, flesh) : flesh;
  const hair = mix(
    face,
    shadow,
    sideburn(a, y, z, 0.197, 1.83, 0.005, 1.945, 0.129, -0.157),
  );
  return mix(hair, cloth, smooth(dy, -0.137, -0.119));
}
function bolt(p, x, a, y, z, c, flesh) {
  const [, g, b] = c;
  const mark =
    x > 0 && y > 2.13 ? smooth(g - b, 118, 170) * smooth(g, 134, 180) : 0;
  const brown = mix([60, 35, 33], [99, 64, 58], smooth(y, 2, 3.15));
  const line = 2.413 + 0.108 * smooth(a, 0, 0.5);
  const hair = Math.max(
    smooth(y, line - 0.012, line + 0.008),
    sideburn(a, y, z, 0.23, 1.92, -0.035, 2.131, 0.151, -0.158),
  );
  const face =
    p && y > 1.67 && a < 0.449 && y < 2.395 ? expression(c, flesh) : flesh;
  const shaded = mix(face, brown, hair);
  if (y < 1.875) return stud(shaded, a, y, z, [0.527, 1.746, 0.168]);
  return mix(shaded, [255, 228 + 16 * smooth(y, 2.19, 2.9), 7], mark);
}
function ice(p, a, y, z, c, flesh) {
  const [r, , b] = c;
  const hair = mix([136, 184, 246], [189, 212, 255], smooth(y, 1.55, 3.1));
  // Preserve the shaped, multicolour visor. It extends out in front of
  // the bangs and wraps behind the bob. Neither panel should paint an ear.
  const panel = smooth(z, 0.062, 0.101) * smooth(y, 2.251, 2.262);
  if (panel > 0.001) return mix(hair, c, panel);
  if (z < -0.39 && a < 0.65)
    return mix(
      hair,
      [9, 68, 227],
      smooth(Math.abs(y - 2.46), 0.118, 0.109) *
        smooth(a + 0.285 * (y - 2.46), 0.61, 0.596),
    );
  if (y < 2.284 && z > 0.244 && a < 0.505) {
    if (y > 1.696 && y < 2.262 && a < 0.361) return expression(c, flesh);
    return mix(flesh, hair, smooth(b - r, -59, 24));
  }
  if (y < 1.683 && a < 0.247 && z > -0.281) return flesh;
  return hair;
}
function mint(p, a, y, z, c, flesh) {
  const [r, g, b] = c;
  const hair = mix([4, 153, 69], [38, 214, 125], smooth(y, 1.54, 2.97));
  const green = smooth(g - r, -12, 39);
  const front = p && y < 2.319 && y > 1.65 && a < 0.378;
  const face = front ? expression(c, flesh) : flesh;
  const edge = p ? green : 0;
  const mask = Math.max(
    edge,
    smooth(y, 2.41, 2.45),
    sideburn(a, y, z, 0.29, 1.856, 0.03, 2.011, 0.14, -0.137),
  );
  const coat = mix(face, hair, mask);
  const tie = Math.abs(
    a +
      1.12 * (y - 2.48) -
      0.338 -
      0.069 * z -
      0.272 * (Math.hypot(z, 0.084) + z),
  );
  const stripe = smooth(tie, 0.043, 0.032) * smooth(y, 2.176, 2.195);
  const star =
    a > 0.365 && y < 1.89
      ? smooth(g - b, 130, 173) * smooth(g, 135, 181) * smooth(z, 0.096, 0.147)
      : 0;
  return mix(coat, [255, 224, 14], Math.max(stripe, star));
}
function dark(p, x, a, y, z, c, flesh) {
  const [r, , b] = c;
  const grape = mix([57, 21, 75], [141, 38, 177], smooth(y, 1.805, 2.86));
  const lock = smooth(b - r, -10, 14);
  const lockEnd = x < -0.01 && ((z > 0.5 && a > 0.27) || z > 0.55 || a > 0.51);
  const glass = z > 0.29 && y > 1.8 && y < 2.136 && b > r * 0.89 && b > 89;
  const side = sideburn(a, y, z, 0.28, 1.857, 0.067, 2.009, 0.145, -0.157);
  const hair = Math.max(smooth(y, 2.397, 2.421), side, p ? lock : 0);
  const face =
    p && y > 1.704 && y < 2.41 && a < 0.427 ? expression(c, flesh) : flesh;
  const coat = mix(face, grape, hair);
  if (glass && !lockEnd && (x > 0 || (z < 0.55 && a < 0.302))) return c;
  const bar =
    smooth(a, 0.435, 0.476) *
    smooth(z, -0.029, 0.009) *
    smooth(z, 0.34, 0.313) *
    smooth(Math.abs(y - 2.045 - 0.089 * z), 0.044, 0.037) *
    smooth(a, 0.616, 0.585);
  const shade = mix(coat, [190, 56, 222], bar);
  if (y < 1.82)
    return stud(shade, a, y, z, [x < 0 ? 0.42 : 0.505, 1.7, 0.168], true);
  return shade;
}
function sun(p, x, a, y, z, c, flesh) {
  const cord =
    z < -0.42 &&
    y > 2.418 &&
    Math.abs(y - 2.549 - 0.406 * x - 0.185 * (z + 0.665)) < 0.058 &&
    x < 0.185 &&
    x > -0.25;
  if (cord) return [68, 41, 29];
  const hair = mix([244, 169, 6], [255, 210, 35], smooth(y, 2.02, 2.97));
  // The braid overlaps the headband only on the right-hand side of the
  // athlete. Use bind-space depth to keep the visible ribbon continuous.
  const braid =
    smooth(-x, 0.25, 0.27) *
    smooth(z, -0.187, -0.208) *
    smooth(Math.hypot(x, z + 0.058), 0.57, 0.595);
  const seam = 2.224 + 0.395 * z - 0.061 * z * z;
  const dy = y - seam;
  const brown = mix(
    flesh,
    [121, 68, 22],
    sideburn(a, y, z, 0.137, 1.91, -0.064, 1.975, 0.142, -0.204),
  );
  const coat =
    p && y > 1.65 && y < 2.158 && a < 0.392 && z > 0.324
      ? expression(c, flesh)
      : brown;
  const mat = mix(coat, hair, Math.max(smooth(dy, -0.03, 0.03), braid));
  const stripe = smooth(Math.abs(dy), 0.13, 0.118) * (1 - braid);
  if (y < 1.86)
    return stud(mat, a, y, z, [x < 0 ? 0.433 : 0.509, 1.696, 0.102]);
  return mix(mat, [252, 238, 222], stripe);
}
function material(name, x, y, z, r, g, b) {
  const a = Math.abs(x),
    c = [r, g, b],
    flesh = skin(name, x, y, z);
  if (y < 1.615 && Math.hypot(x, z) < 0.329) return flesh;
  const front = z > 0.278;
  switch (name) {
    case "Ember":
      return flame(front, a, y, z, c, flesh);
    case "Volt":
      return bolt(front, x, a, y, z, c, flesh);
    case "Frost":
      return ice(front, a, y, z, c, flesh);
    case "Mint":
      return mint(front, a, y, z, c, flesh);
    case "Vesper":
      return dark(front, x, a, y, z, c, flesh);
    case "Nova":
      return sun(front, x, a, y, z, c, flesh);
  }
}

// Extend island borders with the nearest covered texel. A full bleed
// protects the tiny lobby avatars and distant players at low mip levels.
function pad(covered, pixels) {
  const d = dimension;
  const costs = new Uint16Array(d * d);
  costs.fill(65535);
  function visit(i, j, weight) {
    const cost = costs[j] + weight;
    if (cost >= costs[i]) return;
    costs[i] = cost;
    pixels[i * 3] = pixels[j * 3];
    pixels[i * 3 + 1] = pixels[j * 3 + 1];
    pixels[i * 3 + 2] = pixels[j * 3 + 2];
  }
  for (let i = 0; i < costs.length; i++) {
    if (covered[i]) {
      costs[i] = 0;
      continue;
    }
    if (i % d > 0) visit(i, i - 1, 3);
    if (i < d) continue;
    visit(i, i - d, 3);
    if (i % d > 0) visit(i, i - d - 1, 4);
    if (i % d < d - 1) visit(i, i - d + 1, 4);
  }
  for (let i = costs.length - 1; i >= 0; i--) {
    if (covered[i]) continue;
    if (i % d < d - 1) visit(i, i + 1, 3);
    if (i >= costs.length - d) continue;
    visit(i, i + d, 3);
    if (i % d > 0) visit(i, i + d - 1, 4);
    if (i % d < d - 1) visit(i, i + d + 1, 4);
  }
}
async function decode(file) {
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    info.channels !== 3 ||
    info.width !== dimension ||
    info.height !== dimension
  )
    throw Error("Expected a 2048x2048 RGB map");
  return data;
}
async function bake(name, source, body, out) {
  const { g, bones, texture } = readMesh(join(source, name + "Human.glb"));
  const { position, uv, normal, skinIndex, skinWeight } = g.attributes;
  const src = await decode(texture);
  const file = name + "Human.png";
  const pixels = body ? await decode(join(body, file)) : Buffer.from(src);
  const covered = new Uint8Array(dimension ** 2);
  const pts = Array.from({ length: position.count }, (_, i) => {
    let h = 0;
    for (let j = 0; j < 4; j++) {
      const bone = bones[skinIndex.getComponent(i, j)];
      if (/^(Head|Eye|Ear)/.test(bone.name)) h += skinWeight.getComponent(i, j);
    }
    return [
      uv.getX(i) * dimension - 0.5,
      uv.getY(i) * dimension - 0.5,
      position.getX(i),
      position.getY(i),
      position.getZ(i),
      h,
      normal.getY(i),
    ];
  });
  let total = 0;
  for (let j = 0; j < g.index.count; j += 3) {
    const a = pts[g.index.array[j]],
      b = pts[g.index.array[j + 1]],
      c = pts[g.index.array[j + 2]];
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = c[0] - a[0],
      f = c[1] - a[1],
      det = u * f - v * w;
    if (Math.abs(det) < 1e-8) continue;
    const maxX = Math.min(
      dimension - 1,
      Math.floor(Math.max(a[0], b[0], c[0])),
    );
    const maxY = Math.min(
      dimension - 1,
      Math.floor(Math.max(a[1], b[1], c[1])),
    );
    const minX = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    for (
      let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
      y <= maxY;
      y++
    )
      for (let x = minX; x <= maxX; x++) {
        const dx = x - a[0],
          dy = y - a[1],
          i = (dx * f - dy * w) / det,
          k = (dy * u - dx * v) / det;
        if (i < -0.00001 || k < -0.00001 || i + k > 1.00001) continue;
        const idx = y * dimension + x;
        covered[idx] = 1;
        if (a[5] + i * (b[5] - a[5]) + k * (c[5] - a[5]) < 0.5) continue;
        const interp = (h) => a[h] + i * (b[h] - a[h]) + k * (c[h] - a[h]);
        const t = 3 * idx;
        const rgb = material(
          name,
          interp(2),
          interp(3),
          interp(4),
          src[t],
          src[t + 1],
          src[t + 2],
        );
        // A subtle vertical bounce tint distinguishes the overlapping locks
        // without painting specular highlights or hard directional shadows.
        const rise = smooth(interp(6), -0.61, 0.93);
        const tintAmount =
          (rise - 0.36) *
          smooth(interp(3), 1.86, 2.32) *
          smooth(Math.max(...rgb), 44, 96);
        rgb[0] += 21 * tintAmount;
        rgb[1] += 16 * tintAmount;
        rgb[2] += 16 * tintAmount;
        for (let l = 0; l < 3; l++)
          pixels[t + l] = Math.max(0, Math.min(255, Math.round(rgb[l])));
        total++;
      }
  }
  if (total < 500000) throw Error("Incomplete head UVs: " + name);
  pad(covered, pixels);
  await sharp(pixels, {
    raw: { width: dimension, height: dimension, channels: 3 },
  })
    .png()
    .toFile(join(out, file));
  console.log(name, total, "head texels");
}
const { values, positionals } = parseArgs({
  options: {
    body: { type: "string" },
    out: { type: "string" },
    models: { type: "string" },
  },
  allowPositionals: true,
});
if (!values.out) throw Error("Specify a new output directory using --out");
const out = resolve(values.out);
if (values.body && out === resolve(values.body))
  throw Error("Keep body maps separate");
await mkdir(out, { recursive: true });
for (const name of positionals.length ? positionals : Object.keys(faces)) {
  if (!Object.hasOwn(faces, name)) throw Error("Unknown player " + name);
  await bake(name, values.models ?? root, values.body, out);
}
