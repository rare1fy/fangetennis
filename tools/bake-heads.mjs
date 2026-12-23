// Bake the six chibi head materials on the existing Hunyuan surfaces.
// node tools/bake-heads.mjs --body <body-maps> --out <complete-maps>
// Without --body, preserve the meshes' original shirt and limb materials.
// All coordinates below are in the existing bind space, with the +Z axis
// facing the front of the player. Sample the same surface as the exporter.
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { readMesh } from "./mesh-io.mjs";
import { refineJersey } from "./refine-jerseys.mjs";
import { polishNormals } from "./kit-normals.mjs";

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
  return [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t, c[2] + (d[2] - c[2]) * t];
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
// Landmarks measured on the relief of each head, in bind space. The nose
// line does not generally pass through the origin of the skinned mesh.
// Brows run from the inner corner to the temple, (x, y, half thickness).
const landmarks = {
  Ember: {
    centre: 0,
    brow: [0.099, 1.949, 0.024, 0.286, 2.035, 0.04],
    eye: [0.161, 1.891, 0.046, 0.096],
    smile: [1.711, 0.113, 0.025],
  },
  Volt: {
    centre: -0.002,
    brow: [0.117, 2.137, 0.039, 0.347, 2.289, 0.071],
    eye: [0.183, 2.029, 0.056, 0.118],
    smile: [1.814, 0.131, 0.034],
  },
  Frost: {
    centre: -0.004,
    brow: [0.115, 2.158, 0.032, 0.295, 2.249, 0.046],
    eye: [0.176, 2.067, 0.051, 0.109],
    smile: [1.854, 0.115, 0.031],
    lash: 0.15,
    pigment: [7, 64, 197],
  },
  Mint: {
    centre: -0.001,
    brow: [0.12, 2.126, 0.021, 0.309, 2.244, 0.034],
    eye: [0.188, 1.987, 0.052, 0.112],
    smile: [1.798, 0.099, 0.031],
    lash: 0.117,
    pigment: [4, 172, 84],
  },
  Vesper: {
    centre: 0.045,
    brow: [0.108, 2.16, 0.027, 0.303, 2.26, 0.047],
    smile: [1.756, 0.12, 0.034],
  },
  Nova: {
    centre: 0.041,
    brow: [0.115, 2.049, 0.028, 0.294, 2.167, 0.042],
    eye: [0.17, 1.962, 0.048, 0.104],
    smile: [1.775, 0.103, 0.026],
    lash: 0.123,
  },
};

function stroke(c, ink, distance) {
  return mix(c, ink, smooth(distance, 0.0028, -0.0028));
}

function expression(name, x, y, flesh) {
  const { centre, eye, lash, brow, pigment, smile } = landmarks[name];
  const a = Math.abs(x - centre);
  if (y < 1.9 && a < 0.15) {
    const [base, width, rise] = smile;
    const t = Math.min(1, a / width);
    const curve = base + rise * (0.8 * t * t + 0.2 * t ** 4);
    const d = Math.hypot(Math.max(0, a - width), y - curve);
    const shade = name === "Frost" || name === "Vesper" ? [57, 26, 29] : [117, 51, 22];
    flesh = stroke(flesh, shade, d - (0.009 - 0.003 * t));
  }
  if (a < 0.046 || a > 0.435) return flesh;
  if (eye) {
    const [offset, h, rx, ry] = eye;
    const dx = a - offset,
      dy = y - h;
    const pigment = mix([58, 38, 33], [32, 20, 27], smooth(dy, -ry, 0.04));
    if (lash && dx > 0) {
      // The lashes curve away from the eye without cutting into the brow.
      const t = Math.min(1, dx / lash);
      const tail = ry * (0.68 + 0.29 * t ** 4);
      const thickness = 0.021 * (1 - 0.78 * t ** 3);
      flesh = stroke(
        flesh,
        pigment,
        Math.hypot(Math.max(0, dx - lash), dy - tail) - thickness,
      );
    }
    const rim = (Math.abs(dx / rx) ** 2.32 + Math.abs(dy / ry) ** 2.32) ** (1 / 2.32);
    const glint = Math.hypot((dx + 0.06 * rx) / (0.38 * rx), (dy - 0.345 * ry) / (0.267 * ry));
    const iris = mix(pigment, [255, 250, 232], smooth(glint, 1.12, 0.89));
    flesh = stroke(flesh, iris, (rim - 1) * rx);
  }
  if (name === "Vesper" && x < centre) return flesh;

  // A tapered, bevelled strip follows the sloped brow. The radius also
  // covers the return down to the forehead on both ends of the ridge.
  const [x0, y0, r0, x1, y1, r1] = brow;
  const ux = x1 - x0,
    uy = y1 - y0,
    span = Math.hypot(ux, uy);
  const u = ((a - x0) * ux + (y - y0) * uy) / span;
  const t = Math.max(0, Math.min(1, u / span));
  const v =
    ((y - y0) * ux - (a - x0) * uy) / span - (name === "Mint" ? 0.045 : 0.013) * t * (1 - t);
  const radius = r0 + t * (r1 - r0);
  const corner = name === "Volt" || name === "Vesper" ? 0.023 : radius * 0.86;
  const end = Math.max(-u - r0, u - span - r1) + corner;
  const edge = Math.abs(v) - radius + corner;
  const distance =
    Math.hypot(Math.max(0, end), Math.max(0, edge)) +
    Math.min(0, Math.max(end, edge)) -
    corner;
  const tone = tint(
    pigment ?? [49, 32, 36],
    (10 * v) / radius - 8 * smooth(distance, -0.012, 0),
  );
  return stroke(flesh, tone, distance);
}
function stud(c, x, y, z, centre, silver = false) {
  const dx = x - centre[0],
    dy = y - centre[1],
    dz = z - centre[2];
  const distance = Math.hypot(dx, dy, dz);
  const gold = silver ? [194, 186, 207] : [255, 200, 17];
  const metal = tint(gold, 30 * smooth(dy, -0.05, 0.05) - 18);
  const shine = smooth(Math.hypot(dx + 0.009, dy - 0.025, dz - 0.054), 0.045, 0.006);
  return mix(c, mix(metal, [255, 254, 228], shine), smooth(distance, 0.09, 0.083));
}
// A smooth arch above the ear separates hair from the lobe. Projecting
// the illustrated ear from both cameras used to leave a second ear.
function sideburn(a, y, z, front, base, earCentre, earY, rad, depth) {
  const tip = front + (y - base) * 0.074;
  const t = (z - earCentre) / rad;
  const rim = base + (earY - base) * Math.sqrt(Math.max(0, 1 - t * t));
  const behind = depth + Math.max(0, 1.77 - y) * 0.31;
  const side = smooth(z, tip + 0.006, tip - 0.006) * smooth(y, rim - 0.007, rim + 0.007);
  const lobe =
    smooth(a, 0.373, 0.45) *
    smooth(y, rim + 0.004, rim - 0.005) *
    smooth(z, depth - 0.009, depth + 0.004);
  const back =
    smooth(z, behind + 0.008, behind - 0.005) * smooth(Math.abs(z) + a, 0.19, 0.262);
  return Math.max(back, side) * (1 - lobe) * smooth(y, 1.559, 1.57);
}
function flame(p, x, a, y, z, c, flesh) {
  const g = c[1];
  const crest = 2.178 + 0.217 * z - 0.124 * z * z;
  const dy = y - crest;
  const cloth = [255, 194 + (9 * dy) / 0.125, 10];
  const tip = Math.max(smooth(y, 2.88, 3.1), smooth(g, 50, 125) * smooth(y, 2.47, 2.63));
  const red = mix([205, 22, 27], [255, 53, 36], smooth(y, 2.21, 2.8));
  if (dy >= 0) return mix(cloth, mix(red, [255, 124, 20], tip), smooth(dy, 0.093, 0.106));
  const shadow = [53, 41, 47];
  const face =
    p && y < 2.124 && y > 1.625 && a < 0.372 ? expression("Ember", x, y, flesh) : flesh;
  const hair = mix(face, shadow, sideburn(a, y, z, 0.197, 1.83, 0.005, 1.945, 0.129, -0.157));
  const lower = 2.108 - 0.282 * x * x;
  const edge = smooth(z, 0.04, 0.29);
  const seam = (1 - edge) * (dy + 0.126) + edge * (y - lower);
  return mix(hair, cloth, smooth(seam, -0.006, 0.005));
}
function bolt(p, x, a, y, z, c, flesh) {
  const [, g, b] = c;
  const mark = x > 0 && y > 2.13 ? smooth(g - b, 118, 170) * smooth(g, 134, 180) : 0;
  const brown = mix([60, 35, 33], [99, 64, 58], smooth(y, 2, 3.15));
  const line = 2.413 + 0.108 * smooth(a, 0, 0.5);
  const hair = Math.max(
    smooth(y, line - 0.012, line + 0.008),
    sideburn(a, y, z, 0.23, 1.92, -0.035, 2.131, 0.151, -0.158),
  );
  const face =
    p && y > 1.67 && a < 0.449 && y < 2.395 ? expression("Volt", x, y, flesh) : flesh;
  const shaded = mix(face, brown, hair);
  if (y < 1.875) return stud(shaded, a, y, z, [0.527, 1.746, 0.168]);
  return mix(shaded, [255, 228 + 16 * smooth(y, 2.19, 2.9), 7], mark);
}
function ice(x, a, y, z, c, flesh) {
  const hair = mix([136, 184, 246], [189, 212, 255], smooth(y, 1.55, 3.1));
  // Preserve the shaped, multicolour visor. It extends out in front of
  // the bangs and wraps behind the bob. Neither panel should paint an ear.
  const brim = 2.312 - 0.109 * x * x;
  const panel = smooth(z, 0.062, 0.101) * smooth(y, brim - 0.005, brim + 0.003);
  if (panel > 0.001) {
    const lip = smooth(y - brim, 0.072, 0.005) * smooth(z, 0.2, 0.38);
    return mix(hair, mix(c, [31, 195, 222], lip), panel);
  }
  if (z < -0.39 && a < 0.65)
    return mix(
      hair,
      [9, 68, 227],
      smooth(Math.abs(y - 2.46), 0.118, 0.109) * smooth(a + 0.285 * (y - 2.46), 0.61, 0.596),
    );
  if (y < 2.318 && z > 0.215 && a < 0.505) {
    const fringe = 0.405 - 0.054 * (y - 1.93) - 0.105 * smooth(y, 1.86, 1.66);
    return mix(
      expression("Frost", x, y, flesh),
      hair,
      smooth(a, fringe - 0.006, fringe + 0.006),
    );
  }
  if (y < 1.683 && a < 0.247 && z > -0.281) return flesh;
  return hair;
}
function mint(p, x, a, y, z, c, flesh) {
  const [r, g] = c;
  const hair = mix([4, 153, 69], [38, 214, 125], smooth(y, 1.54, 2.97));
  const green = smooth(g - r, -12, 39);
  const front = p && y < 2.319 && y > 1.65 && a < 0.378;
  const face = front ? expression("Mint", x, y, flesh) : flesh;
  const edge = p ? green * smooth(y + 1.6 * Math.max(0, a - 0.321), 2.27, 2.29) : 0;
  const mask = Math.max(
    edge,
    smooth(y, 2.41, 2.45),
    sideburn(a, y, z, 0.29, 1.856, 0.03, 2.011, 0.14, -0.137),
  );
  const coat = mix(face, hair, mask);
  const tie = Math.abs(
    a + 1.12 * (y - 2.48) - 0.338 - 0.069 * z - 0.272 * (Math.hypot(z, 0.084) + z),
  );
  const stripe = smooth(tie, 0.043, 0.032) * smooth(y, 2.176, 2.195);
  // Paint the whole pendant, including the upper point resting on the ear.
  const ribbon = mix(coat, [255, 224, 14], stripe);
  if (y > 1.88 || a < 0.395 || z < 0.08) return ribbon;
  const dx = (a - 0.514) * 1.12,
    dy = y - 1.746;
  const angle = Math.acos(Math.cos(5 * Math.atan2(dx, dy))) / 5;
  const edgeRadius = 0.12 / (Math.cos(angle) + 1.49 * Math.sin(angle));
  const star =
    smooth(Math.hypot(dx, dy) - edgeRadius, 0.012, 0.001) *
    smooth(z, 0.086, 0.135) *
    smooth(z, 0.299 - dx * 0.6, 0.26 - dx * 0.6);
  return mix(ribbon, [255, 215 + 125 * dy, 12], star);
}
function dark(p, x, a, y, z, c, flesh) {
  const [r, , b] = c;
  const grape = mix([57, 21, 75], [141, 38, 177], smooth(y, 1.805, 2.86));
  const fringe = smooth(z, 0.537, 0.555) * smooth(x, 0.09, 0.06);
  const temple =
    smooth(b - r, -10, 14) *
    Math.max(smooth(y, 2.303, 2.338), smooth(x, 0.35, 0.414), smooth(x, -0.192, -0.25));
  const curl = smooth(2.04 + 1.53 * (x + 0.117) - y, 0.02, -0.015) * smooth(x, 0.042, -0.06);
  const lock = Math.max(fringe, temple, curl * smooth(y, 1.909, 1.938));
  const side = sideburn(a, y, z, 0.28, 1.857, 0.067, 2.009, 0.145, -0.157);
  const hair = Math.max(smooth(y, 2.397, 2.421), side, p ? lock : 0);
  const face =
    p && y > 1.704 && y < 2.41 && a < 0.427 ? expression("Vesper", x, y, flesh) : flesh;
  const coat = mix(face, grape, hair);
  const d = Math.abs(x - 0.046);
  const top = 2.127 - 0.109 * d * d;
  const bottom = 1.818 + 0.48 * (d - 0.115) ** 2 + 0.077 * smooth(d, 0.12, 0);
  const glass = y < top && y > bottom && z > 0.484 - 0.92 * d * d && d < 0.443;
  const lockEnd =
    x < 0 && y > 1.855 && (z > 0.553 - 0.71 * (x + 0.051) ** 2 || (x < -0.15 && z > 0.51));
  if (glass && !lockEnd) {
    const shine = smooth(Math.abs(x - 0.012), 0.177, 0.018);
    const frame = Math.max(smooth(y - top, -0.018, 0), smooth(d, 0.402, 0.439) * 0.6);
    const glassTone = mix([78, 9, 140], [216, 57, 255], shine);
    const rim = smooth(y - bottom, 0.021, 0);
    return mix(mix(glassTone, [230, 102, 255], frame), [61, 8, 96], rim);
  }
  const bar =
    smooth(a, 0.41, 0.446) *
    smooth(z, -0.029, 0.009) *
    smooth(z, 0.383, 0.335) *
    smooth(Math.abs(y - 2.045 - 0.089 * z), 0.044, 0.037) *
    smooth(a, 0.616, 0.585);
  const hinge = x > 0.397 && y > 1.856 && y < 2.123 && z > 0.169;
  const shade = mix(hinge || lockEnd ? grape : coat, [190, 56, 222], bar);
  if (y < 1.82) return stud(shade, a, y, z, [x < 0 ? 0.42 : 0.505, 1.7, 0.168], true);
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
  const seam = 2.224 + 0.395 * z - 0.061 * z * z + 0.026 * smooth(z, 0.16, 0.36);
  const dy = y - seam;
  const brown = mix(
    flesh,
    [121, 68, 22],
    sideburn(a, y, z, 0.137, 1.91, -0.064, 1.975, 0.142, -0.204),
  );
  const coat =
    p && y > 1.65 && y < 2.237 && a < 0.409 && z > 0.296
      ? expression("Nova", x, y, flesh)
      : brown;
  const mat = mix(coat, hair, Math.max(smooth(dy, -0.03, 0.03), braid));
  const stripe = smooth(Math.abs(dy), 0.13, 0.118) * (1 - braid);
  if (y < 1.86) return stud(mat, a, y, z, [x < 0 ? 0.433 : 0.509, 1.696, 0.102]);
  return mix(mat, [252, 238, 222], stripe);
}
function material(name, x, y, z, r, g, b) {
  const a = Math.abs(x),
    c = [r, g, b],
    flesh = skin(name, x, y, z);
  if (
    (y < 1.615 && Math.hypot(x, z) < 0.329) ||
    (y < 1.579 && a < 0.379 && (name === "Frost" || name === "Nova"))
  )
    return flesh;
  const front = z > 0.278;
  switch (name) {
    case "Ember":
      return flame(front, x, a, y, z, c, flesh);
    case "Volt":
      return bolt(front, x, a, y, z, c, flesh);
    case "Frost":
      return ice(x, a, y, z, c, flesh);
    case "Mint":
      return mint(front, x, a, y, z, c, flesh);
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
  if (info.channels !== 3 || info.width !== dimension || info.height !== dimension)
    throw Error("Expected a 2048x2048 RGB map");
  return data;
}
async function bake(name, source, body, out) {
  const { g, bones, texture, body: fit } = readMesh(join(source, name + "Human.glb"));
  polishNormals(g, fit);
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
    const maxX = Math.min(dimension - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const maxY = Math.min(dimension - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    const minX = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const dx = x - a[0],
          dy = y - a[1],
          i = (dx * f - dy * w) / det,
          k = (dy * u - dx * v) / det;
        if (i < -0.00001 || k < -0.00001 || i + k > 1.00001) continue;
        const idx = y * dimension + x;
        covered[idx] = 1;
        const interp = (h) => a[h] + i * (b[h] - a[h]) + k * (c[h] - a[h]);
        const t = 3 * idx;
        if (interp(5) < 0.5) {
          const cloth = refineJersey(
            name,
            interp(2),
            interp(3),
            interp(4),
            pixels[t],
            pixels[t + 1],
            pixels[t + 2],
          );
          if (cloth) for (let l = 0; l < 3; l++) pixels[t + l] = Math.round(cloth[l]);
          continue;
        }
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
          (rise - 0.36) * smooth(interp(3), 1.86, 2.32) * smooth(Math.max(...rgb), 44, 96);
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
if (values.body && out === resolve(values.body)) throw Error("Keep body maps separate");
await mkdir(out, { recursive: true });
for (const name of positionals.length ? positionals : Object.keys(faces)) {
  if (!Object.hasOwn(faces, name)) throw Error("Unknown player " + name);
  await bake(name, values.models ?? root, values.body, out);
}
