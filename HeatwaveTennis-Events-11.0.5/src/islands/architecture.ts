import * as T from 'three';
import { Parts, tau } from './model';
import { rock } from './coast';

const gold = 0xffb215,
  cream = 0xfff7d9,
  ink = 0x243361;

export function caldera(b: Parts) {
  for (const [x, z, w, h] of [
    [-95, -89, 50, 63],
    [67, -100, 54, 67],
    [82, -66, 40, 49],
    [-84, -47, 36, 45],
    [137, -24, 21, 28],
  ]) {
    rock(b, 0x733641, x, 55, z, w, h, w * 0.77, 0.37);
  }
  for (const sign of [-1, 1]) {
    const pts: [number, number, number][] =
      sign === 1
        ? [
            [20, 176, -57],
            [27, 151, -41],
            [26, 123, -30],
            [40, 83, -22],
            [63, 71, -40],
            [101, 70, -29],
            [117, 70, -9],
            [146, 69, 1],
            [170, 50, 9],
            [176, 22, 18],
            [194, 4, 27],
          ]
        : [
            [-42, 176, -56],
            [-54, 150, -44],
            [-60, 130, -39],
            [-60, 109, -34],
            [-70, 76, -28],
            [-73, 68, 16],
            [-96, 69, 43],
            [-91, 69, 63],
            [-121, 66, 74],
            [-143, 47, 86],
            [-165, 23, 94],
            [-190, 4, 100],
          ];
    const end = pts[pts.length - 1];
    b.sphere(0xff7a18, end[0], 5, end[2], 22, 8, 15);
    b.sphere(0xffde75, end[0] + 7, 8, end[2] + 4, 12, 5, 9);
    b.line(0xff4209, pts, 11, 24, 0.64);
    b.line(
      0xffdb27,
      pts.map(([x, y, z]) => [x + sign * (y < 65 ? 8 : 0), y + (y < 65 ? 6 : 9), z + (y < 65 ? 5 : 3)]),
      4.8,
      24,
      0.86,
    );
  }
}

export function station(b: Parts) {
  for (const s of [-1, 1]) {
    rock(b, 0x344d6e, s * 79, 54, -89, 51, 82, 54, 0.23);
    const x = s * 122,
      z = -53;
    b.disk(ink, x, 108, z, 13, 96, 33, 8);
    for (let n = 0; n < 3; n++) {
      b.disk(n === 1 ? 0x8ceeff : gold, x, 81 + n * 32, z, 33 - n * 6.5, 8, 36 - n * 6.5, 8);
    }
    b.disk(0x174371, x, 163, z, 8, 31, 12, 9);
    for (let k = 0; k < 3; k++) b.disk(gold, x, 159 + 9 * k, z, 19, 4, 20, 10);
    b.sphere(0x36dfff, x, 190, z, 17);
    b.sphere(0xebffff, x - 5, 198, z + 10, 7, 7, 7, undefined, 0.9);
    b.box(ink, x * 0.86, 75, 2, 50, 22, 15, 3);
    for (let j = -1; j < 2; j++) b.box(0xffdf32, x * 0.86 + j * 12, 77, 11, 8, 11, 4);
  }
  b.disk(0x22345f, 0, 133, -100, 72, 160, 95, 9);
  b.disk(0x48638c, 0, 204, -100, 78, 28, 81, 9);
  b.disk(gold, 0, 220, -100, 72, 10, 79, 9);
  b.disk(0x26365d, 0, 226, -100, 59, 7, 61, 9);
  b.disk(0x8bfaff, 0, 231, -100, 44, 6, 48, 12);
  for (const s of [-1, 1]) {
    b.box(0x0e2441, s * 56, 147, -39, 16, 109, 21, 3);
    b.box(gold, s * 56, 152, -26, 6, 95, 5);
  }
  b.box(ink, 0, 82, -15, 109, 25, 26, 5);
  for (let i = -3; i <= 3; i++) b.box(gold, i * 13, 84, 0, 7, 13, 4);
}

export function iceCave(b: Parts) {
  // The entrance is a deep recess with a faceted hood and short icicles.
  b.local(-16, 66, -43, [-0.28, -0.03, 0], () => {
    b.relief(
      0x2e92ed,
      [
        [-75, -4],
        [-70, 56],
        [-30, 96],
        [6, 104],
        [48, 91],
        [77, 47],
        [80, -4],
      ],
      7,
      42,
      4,
      0,
      0,
      -10,
    );
    b.relief(
      0x173479,
      [
        [-52, -5],
        [-46, 40],
        [-20, 68],
        [14, 75],
        [46, 39],
        [54, -5],
      ],
      7,
      5,
      3,
      0,
      0,
      16,
    );
    b.relief(
      0x2862ba,
      [
        [-45, 0],
        [-25, 22],
        [-13, 19],
        [8, 41],
        [44, 0],
      ],
      5,
      2,
      1,
      0,
      0,
      24,
    );
    b.line(
      0x95f8ff,
      [
        [-62, 0, 20],
        [-58, 52, 20],
        [-19, 88, 20],
        [19, 88, 20],
        [57, 51, 20],
        [66, 0, 20],
      ],
      10,
      14,
    );
    b.line(
      0xfcffff,
      [
        [-58, 56, 22],
        [-30, 88, 22],
        [4, 99, 22],
        [40, 83, 22],
        [57, 57, 22],
      ],
      8,
      16,
    );
    for (let k = -2; k <= 2; k++)
      b.disk(0xc3ffff, k * 16, 68 - 5 * Math.abs(k), 27, 6, 17 + (k % 2 === 0 ? 10 : 0), 0.2, 6);
  });
  for (const s of [-1, 1]) {
    rock(b, 0x73d6ff, s * 84, 62, -31, 33, 57, 34, s * 0.2);
    b.sphere(0xf8ffff, s * 81, 113, -24, 26, 11, 25);
  }
}

export function farm(b: Parts) {
  b.local(89, 65, -68, [0, -0.37, 0], () => {
    b.box(0xf39540, 0, 24, 0, 70, 52, 57, 4);
    b.relief(
      0xffe49e,
      [
        [-37, 44],
        [0, 80],
        [37, 44],
      ],
      3,
      54,
      2,
      0,
      0,
      0,
    );
    for (const s of [-1, 1]) {
      b.box(0xd44324, s * 21, 63, 0, 64, 9, 72, 3, [0, 0, -s * 0.74]);
      b.box(cream, s * 24, 22, 30, 13, 20, 3);
      b.box(ink, s * 24, 22, 32, 9, 15, 2);
    }
    b.box(0x78371f, 0, 15, 30, 21, 32, 4);
    b.box(0xbf5429, 19, 74, -7, 13, 31, 14, 2);
  });
  for (let i = 0; i < 4; i++) {
    b.box(0xf4d290, -139 + i * 18, 83, 48 + i * 11, 6, 37, 8);
  }
  for (const y of [83, 94]) b.box(0xffeeaa, -112, y, 67, 76, 6, 5, 0, [0, -0.55, 0]);
  for (let k = 0; k < 24; k++) {
    const x = k < 15 ? -134 + (k % 5) * 13 : 106 + (k % 3) * 13,
      z = k < 15 ? -5 + Math.floor(k / 5) * 15 + (k % 5) * 3 : 3 + Math.floor((k - 15) / 3) * 14;
    b.sphere(0x239e3f, x, 67, z, 10, 9, 10);
    b.sphere([0xff683a, 0xffcf18, 0xfffddb, 0xff6d95][k % 4], x - 1, 78 + Math.sin(k) * 3, z, 6);
  }
  b.line(
    0x64dffa,
    [
      [64, 66, 127],
      [83, 66, 136],
      [84, 51, 150],
      [82, 14, 160],
      [86, 3, 175],
    ],
    17,
    12,
    0.4,
  );
  b.line(
    0xebffff,
    [
      [64, 81, 127],
      [84, 82, 137],
      [83, 61, 164],
      [84, 23, 176],
      [87, 5, 185],
    ],
    3.7,
    10,
    0.86,
  );
  b.sphere(0xdbffff, 88, 4, 170, 30, 9, 24);
}

export function castle(b: Parts) {
  const tower = (x: number, z: number, h: number, r: number) => {
    b.disk(0x463494, x, 66 + h * 0.48, z, r * 0.85, h, r, 10);
    b.disk(0xb662e9, x, 66 + h * 0.96, z, r * 1.14, 13, r * 0.92, 10);
    b.disk(gold, x, 66 + h + 2, z, r * 1.23, 6, r * 1.1, 10);
    b.disk(0x8a3adb, x, 66 + h + r * 1.12, z, 0.8, r * 2.24, r * 1.29, 10);
    b.sphere(gold, x, 66 + h + r * 2.2, z, 6);
    b.box(0xffd75e, x, 66 + h * 0.61, z + r * 0.92, r * 0.34, h * 0.26, 4, 2);
    b.disk(0xeebaff, x, 66 + h * 0.22, z, r * 1.03, 6, r * 1.03, 10);
  };
  b.box(0x483486, -4, 117, -100, 220, 104, 44, 6);
  tower(-90, -105, 117, 29);
  tower(84, -122, 90, 28);
  tower(-120, -48, 72, 23);
  tower(104, -41, 67, 24);
  for (const s of [-1, 1]) {
    b.box(0x7e63d4, 89 * s, 86, -28, 28, 38, 24, 4);
    b.box(0xf6bd4c, 89 * s, 105, -28, 32, 8, 28, 3);
  }
  b.box(0x53258e, -11, 72, -46, 147, 20, 70, 4);
  b.box(0xc692f1, -11, 81, -39, 133, 5, 57, 2);
}

function flag(b: Parts, x: number, z: number, y: number, s: number, color: number) {
  b.disk(0xffbd24, x, y - 47, z, 2.8, 104, 4, 8);
  b.sphere(0xffcc2a, x, y + 7, z, 6);
  b.relief(
    color,
    [
      [0, 0],
      [41 * s, -2],
      [28 * s, -17],
      [41 * s, -34],
      [0, -32],
    ],
    2,
    3,
    1,
    x,
    y,
    z,
  );
  b.box(cream, x + s * 9, y - 16, z + 3, 4, 29, 2);
}

export function temple(b: Parts, champion: boolean) {
  const color = champion ? 0xfc413e : 0x3951ce;
  b.disk(champion ? 0x122951 : 0x8f641f, 0, 81, -86, 101, 39, 113, 20);
  b.disk(gold, 0, 101, -86, 107, 10, 109, 20);
  b.disk(cream, 0, 109, -86, 98, 8, 104, 20);
  b.disk(0x673551, 0, 159, -120, 76, 104, 87, 18);
  for (let k = 0; k < 4; k++) {
    const x = [-85, -66, 66, 85][k],
      z = Math.abs(x) === 85 ? -83 : -40;
    b.disk(cream, x, 156, z, 10, 103, 12, 14);
    for (const y of [113, 198]) {
      b.disk(gold, x, y, z, 15, 11, 15, 14);
    }
  }
  b.disk(gold, 0, 208, -91, 104, 14, 104, 28);
  b.disk(cream, 0, 215, -91, 98, 10, 103, 28);
  b.piece(new T.SphereGeometry(1, 24, 10, 0, tau, 0, Math.PI / 2).scale(94, 63, 94), color, 0, 220, -91);
  for (let k = 0; k < 9; k++) {
    const a = (tau * k) / 9;
    const arc: [number, number, number][] = [];
    for (let j = 0; j <= 9; j++) {
      const t = (j * tau) / 36;
      arc.push([
        95 * Math.sin(a) * Math.cos(t),
        220 + 64 * Math.sin(t),
        -91 + 95 * Math.cos(a) * Math.cos(t),
      ]);
    }
    b.line(gold, arc, 2.5, 9);
  }
  for (const s of [-1, 1]) {
    b.box(cream, 124 * s, 94, -55, 34, 70, 39, 4);
    b.box(gold, 124 * s, 129, -55, 40, 11, 45, 4);
    flag(b, 124 * s, -55, 202, s, color);
  }
  // Gilded two-handled cup nested in the entrance.
  b.local(0, 92, -13, [-0.27, 0, 0], () => {
    b.lathe(
      0xffb303,
      [
        [0, 0],
        [30, 0],
        [30, 10],
        [12, 15],
        [9, 32],
        [22, 37],
        [35, 56],
        [40, 81],
        [42, 91],
        [0, 91],
      ],
      0,
      0,
      0,
      24,
    );
    b.disk(0xffed7c, 0, 91, 0, 45, 8, 45, 24);
    for (const s of [-1, 1])
      b.line(
        gold,
        [
          [s * 32, 76, 0],
          [s * 56, 77, 0],
          [s * 51, 52, 0],
          [s * 24, 40, 0],
        ],
        6,
        12,
      );
    b.sphere(0xfff4bf, -20, 70, 32, 4, 12, 4);
  });
}
