import * as T from "three";
import { Parts, copyShape, tau } from "./model";

let stone: T.BufferGeometry, frond: T.SphereGeometry;

export function rock(
  b: Parts,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle: number,
) {
  if (!stone) {
    const section = [
      [0, 0],
      [1, 0],
      [0.88, 0.77],
      [0.65, 0.97],
      [0.29, 1],
      [0, 1],
    ];
    const lathe = new T.LatheGeometry(
      section.map(([r, v]) => new T.Vector2(r, v)),
      7,
    );
    // Both ends meet the axis. Each segment has one collapsed triangle per
    // pole, which needn't be copied into every flat-shaded rock on the map.
    const indices = lathe.index!.array;
    const stride = 6 * (section.length - 1);
    const faces: number[] = [];
    for (let i = 0; i < indices.length; i += stride) {
      faces.push(...indices.subarray(i + 3, i + stride - 3));
    }
    stone = lathe.setIndex(faces).toNonIndexed();
  }
  const geo = copyShape(stone);
  const pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const X = pos.getX(k),
      Y = pos.getY(k),
      Z = pos.getZ(k);
    pos.setXYZ(k, (X + 0.17 * Y) * w, Y * h * (1 - 0.17 * X + 0.1 * Z), Z * d);
  }
  geo.computeVertexNormals();
  b.piece(geo, color, x, y, z, [0, angle, 0]);
}

const strata = [
  [0x492841, 0x773b3c, 0xca5830, 0xff9a31],
  [0x203256, 0x43517a, 0x7385a0, 0xa2da48],
  [0x3279d3, 0x50c3ff, 0x9ff9ff, 0xf6fdff],
  [0x765636, 0xb48142, 0xffdc8e, 0x8bd52d],
  [0x332760, 0x63409c, 0x8355bc, 0xae67f5],
  [0x6a4975, 0x9c7964, 0xffd592, 0x99de4a],
  [0x1b355b, 0x445678, 0xffbd4c, 0x58d8ba],
];

// Vary the coastline, beach shelf and clifftop independently. Rings share vertices
// to keep the waterline continuous, including the sloping spits at the front.
export function shore(i: number, a: number) {
  const x = Math.sin(a),
    z = Math.cos(a),
    phase = i * 2.4;
  const spur =
    Math.sin(3 * a + phase) * 0.07 +
    Math.cos(5 * a - phase) * 0.055 +
    Math.cos(9 * a + phase) * 0.037;
  const flat = Math.pow(Math.abs(x), 4) + Math.pow(Math.abs(z), 4);
  return (1 + spur) * (1 + 0.1 * (1 - flat));
}
function headland(b: Parts, i: number) {
  const [basalt, rock, sand, grass] = strata[i];
  const sections = [
    [0, -2],
    [189, -2],
    [184, 7],
    [175, 14],
    [167, 36],
    [163, 46],
    [158, 57],
    [146, 64],
    [137, 66],
    [106, 66],
    [73, 66],
    [31, 66],
    [0, 66],
  ];
  const n = 64,
    rings = sections.map(([rad, height], k) =>
      Array.from({ length: n }, (_, j) => {
        const a = (tau * j) / n,
          s = Math.sin(a),
          c = Math.cos(a);
        const beach = Math.pow(Math.max(0, Math.cos(2 * a + 0.8 + i * 1.2)), 3);
        const r =
          rad * (1 + (shore(i, a) - 1) * (k < 6 ? 1 : 0.55)) +
          (k === 1 || k === 2 ? beach * 17 : 0);
        const h =
          height +
          (k >= 3 && k <= 6
            ? 5 * Math.sin(a * 4 + i) + 2 * Math.sin(a * 11) - beach * 9
            : 0);
        return [s * r * 1.016, h, c * r * 0.97];
      }),
    );
  const colors = [
    basalt,
    sand,
    sand,
    rock,
    rock,
    i === 2 ? sand : grass,
    grass,
    grass,
    grass,
    grass,
    grass,
    grass,
  ];
  for (let k = 0; k < rings.length - 1; k++) {
    const geo = new T.BufferGeometry(),
      idx: number[] = [];
    geo.setAttribute(
      "position",
      new T.Float32BufferAttribute([...rings[k], ...rings[k + 1]].flat(), 3),
    );
    for (let j = 0; j < n; j++) {
      const t = (j + 1) % n;
      if (k > 0) idx.push(j, t, j + n);
      if (k < rings.length - 2) idx.push(j + n, t, t + n);
    }
    geo.setIndex(idx);
    geo.computeVertexNormals();
    b.piece(geo, colors[k], 0, 0, 0, undefined, k >= 6 ? -1 : 0);
  }
}
function shrub(
  b: Parts,
  x: number,
  z: number,
  r: number,
  c: number,
  high: number,
) {
  b.sphere(c, x, 65, z, r, r * 0.81, r * 0.88);
  b.sphere(high, x - r * 0.7, 68, z + r * 0.2, r * 0.7, r * 0.77, r * 0.65);
  b.sphere(high, x + r * 0.62, 65, z + r * 0.41, r * 0.7, r * 0.58, r * 0.64);
}
function palm(b: Parts, x: number, z: number, h: number, d: number, i: number) {
  const c = i === 4 ? 0x7135c9 : 0x1eae53,
    light = i === 4 ? 0xe483ff : 0x84e339;
  b.line(
    0x924623,
    [
      [x, 53, z],
      [x + d * h * 0.04, 66 + h * 0.5, z],
      [x + d * h * 0.31, 66 + h, z],
    ],
    6,
    5,
  );
  for (let j = 0; j < 7; j++) {
    b.local(x + d * h * 0.31, 66 + h, z, [0, (j * tau) / 7, 0], () => {
      const k = ((1 + 0.12 * Math.sin(4 * j)) * h) / 68;
      const geo = copyShape((frond ??= new T.SphereGeometry(1, 9, 5)));
      const p = geo.attributes.position;
      for (let u = 0; u < p.count; u++) {
        const v = p.getX(u) * 0.5 + 0.5;
        p.setXYZ(
          u,
          52 * v * k,
          (p.getY(u) * 5 + 42 * v - 62 * v * v) * k,
          p.getZ(u) * 12 * k,
        );
      }
      geo.computeVertexNormals();
      b.piece(geo, j % 2 ? c : light, 0, 0, 0);
    });
  }
  b.sphere(0xffaa21, x + d * h * 0.31, 63 + h, z + 6, 7);
  shrub(b, x, z, 15, c, light);
}
function fir(b: Parts, x: number, z: number, h: number) {
  b.disk(0x674164, x, 74, z, 5, 26, 7, 7);
  for (let n = 0; n < 3; n++) {
    const y = 65 + h * (0.35 + 0.206 * n),
      r = h * (0.33 - 0.05 * n);
    b.disk(0x264581, x, y, z, 1, h * 0.47, r, 9);
    b.disk(0xf0fcff, x, y + h * 0.09, z, 0.3, h * 0.42, r * 0.93, 9);
  }
}
function jetty(b: Parts, x: number, z: number, a: number) {
  b.local(x, 0, z, [0, a, 0], () => {
    for (let j = 0; j < 7; j++)
      b.box(j % 2 ? 0xf7b052 : 0xd58941, 0, 22, j * 12, 49, 7, 11, 0);
    for (const s of [-1, 1]) {
      for (const j of [0, 1]) {
        b.disk(0x603921, 23 * s, 18, 66 * j, 5.2, 36, 6, 9);
        b.disk(0xffdd84, 23 * s, 32, 66 * j, 5.6, 4, 6.1, 9);
      }
      b.line(
        0xfef6d7,
        [
          [23 * s, 33, 0],
          [23 * s, 27, 33],
          [23 * s, 33, 66],
        ],
        1.5,
        5,
      );
    }
  });
}
export function coast(b: Parts, i: number) {
  headland(b, i);
  const [dark, c, sand] = strata[i];
  for (let j = 0; j < 21; j++) {
    const a = ((j + 0.21 * i) * tau) / 21,
      x = Math.sin(a),
      z = Math.cos(a),
      w = 0.5 + 0.5 * Math.sin(j * 4.1 + i * 3.4);
    const r = shore(i, a) * 162;
    if (
      w < 0.32 ||
      (i === 3 && x > 0 && z > 0.62) ||
      (i === 0 && x < 0 && z > 0.3)
    )
      continue;
    rock(
      b,
      w > 0.8 ? dark : c,
      x * r,
      0,
      z * r * 0.96,
      24 + w * 13,
      19 + w * 52,
      22 + 7 * w,
      a + 0.32,
    );
    if (w > 0.72)
      rock(
        b,
        i === 2 ? sand : c,
        x * (r + 31),
        0,
        z * (r + 29),
        21,
        24,
        15,
        a - 0.5,
      );
  }
  switch (i) {
    case 0:
      palm(b, -133, -17, 69, -1, i);
      palm(b, -111, 32, 44, -1, i);
      palm(b, 124, -63, 54, 1, i);
      jetty(b, -88, 114, -0.45);
      break;
    case 1:
      palm(b, 139, 27, 46, 1, i);
      shrub(b, -142, 18, 18, 0x33bb6c, 0x92ec49);
      shrub(b, -116, 47, 14, 0x199454, 0x66e42b);
      break;
    case 2:
      fir(b, -135, -48, 98);
      fir(b, -125, 11, 65);
      fir(b, 125, -65, 77);
      fir(b, 137, -16, 51);
      for (const [x, z, size] of [
        [186, 93, 26],
        [152, 135, 14],
        [-185, 121, 17],
        [-142, 156, 12],
      ]) {
        b.disk(0x7fefff, x, 4, z, size, 12, size * 0.83, 6);
        b.disk(0xf3ffff, x, 11, z, size * 0.93, 3, size, 6);
      }
      break;
    case 3:
      shrub(b, 115, -85, 38, 0x00875e, 0x58ce2e);
      shrub(b, -147, -14, 22, 0x0f9654, 0x65da25);
      shrub(b, 137, -44, 26, 0x129c4d, 0x85e326);
      break;
    case 4:
      palm(b, -136, 11, 52, -1, i);
      palm(b, 136, -6, 55, 1, i);
      shrub(b, -99, 62, 16, 0x6827ac, 0xd074ff);
      break;
    default:
      for (const s of [-1, 1]) {
        shrub(b, s * 137, -29, 26, 0x1a8248, 0x3bbc46);
        shrub(b, s * 129, 15, 18, 0x139147, 0x8ad52c);
      }
  }
  if (i !== 2 && i !== 3)
    shrub(
      b,
      -83,
      93,
      13,
      i === 4 ? 0x7137b5 : 0x228a46,
      i === 4 ? 0xe185fa : 0x8adf27,
    );
}
