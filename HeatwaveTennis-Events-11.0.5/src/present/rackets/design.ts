import * as T from 'three';
import { Parts, tau } from '../../islands/model';

// All dimensions in millimetres relative to the Vinyl42 grip pivot.
// +Y points along the shaft. Front and back dressing share the same silhouette.
type Vec = [number, number, number];
const gold = 0xffbe08,
  sun = 0xffed6a,
  red = 0xf31636,
  black = 0x27243f,
  cream = 0xfff6d9,
  sky = 0x45ecff;
const grips = [
  0x64ce21, 0xbc5dfc, 0xf42129, 0x1654ec, 0x353047, 0xded9ff, 0xe21259, 0x45296d, 0xdb1337, 0x9c73ec,
];
const accents = [0x7a3b23, 0x72f7e5, 0x342640, 0xebefff, gold, 0x45b6fd, gold, 0xa08dd9, gold, gold];

function arc(a: number, rx = 98, ry = 129): Vec {
  return [rx * Math.sin(a), 310 + ry * Math.cos(a), 0];
}
function rim(b: Parts, c: number, start = 0, end = tau, w = 10, v = 1, segments = 48, rx = 98, ry = 129) {
  const curve = new T.CatmullRomCurve3(
    Array.from(
      { length: segments + 1 },
      (_, k) => new T.Vector3(...arc(start + ((end - start) * k) / segments, rx, ry)),
    ),
  );
  const geo = new T.TubeGeometry(curve, segments, w, 10);
  b.piece(geo.scale(1, 1, v), c, 0, 0, 0);
}
// Swept ornament with a variable radial profile. The profile is normal to the
// curve in the XY plane and may taper to a point at either end.
function plume(b: Parts, c: number, p: number[][], thickness: number, z = 0, n = 13) {
  const path = new T.CatmullRomCurve3(p.map(([x, y]) => new T.Vector3(x, y, 0)));
  const width = new T.CatmullRomCurve3(p.map(([, , r], i) => new T.Vector3(10 * i, r, 0)));
  const pos = [],
    idx = [],
    m = 10;
  for (let k = 0; k <= n; k++) {
    const u = k / n,
      center = path.getPoint(u),
      dir = path.getTangent(u);
    const r = Math.max(0.04, width.getPoint(u).y);
    for (let j = 0; j < m; j++) {
      const a = (tau * j) / m,
        w = r * Math.cos(a);
      pos.push(center.x + dir.y * w, center.y - dir.x * w, z + Math.sin(a) * Math.min(thickness, r * 1.13));
      if (k) {
        const a = (k - 1) * m + j,
          d = (k - 1) * m + ((j + 1) % m);
        idx.push(a, a + m, d, d, a + m, d + m);
      }
    }
  }
  for (let j = 1; j < m - 1; j++) idx.push(0, j, j + 1, n * m, n * m + j + 1, n * m + j);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.piece(g, c, 0, 0, 0);
}
function sides(b: Parts, fn: () => void) {
  fn();
  b.local(0, 0, 0, [0, Math.PI, 0], fn);
}
function rod(b: Parts, c: number, from: Vec, to: Vec, r: number, t = r, n = 10) {
  const a = new T.Vector3(...from),
    d = new T.Vector3(...to).sub(a);
  const geo = new T.CylinderGeometry(t, r, d.length(), n);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
  b.piece(geo.applyQuaternion(q), c, ...(a.addScaledVector(d, 0.5).toArray() as Vec));
}
function gem(
  b: Parts,
  c: number,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  a = 0,
  count = 4,
  z = 0,
) {
  const g = new T.OctahedronGeometry(1);
  if (count === 4) {
    g.scale(w, h, depth);
    b.piece(g, c, x, y, z, [0, 0, a]);
    return;
  }
  const ring = Array.from({ length: count }, (_, j) => [
    Math.sin((j * tau) / count) * w,
    Math.cos((j * tau) / count) * h,
    0,
  ]);
  const pos = [];
  for (let j = 0; j < count; j++) {
    const p = ring[j],
      q = ring[(j + 1) % count];
    pos.push(...q, ...p, 0, 0, depth, ...p, ...q, 0, 0, -depth);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  b.piece(g, c, x, y, z, [0, 0, a]);
}

function grip(b: Parts, i: number, tide = false) {
  const c = tide ? 0x133978 : grips[i],
    a = tide ? gold : accents[i];
  b.lathe(
    c,
    [
      [0, -57],
      [11, -57],
      [12.9, -55],
      [12.9, 104],
      [11, 106],
      [0, 106],
    ],
    0,
    0,
    0,
    18,
  );
  const wrap: Vec[] = [];
  for (let j = 0; j <= 86; j++) {
    const phase = j * 0.59;
    wrap.push([13.12 * Math.sin(phase), -46 + (130 * j) / 86, 13.12 * Math.cos(phase)]);
  }
  b.line(i === 6 ? 0x006a48 : new T.Color(c).multiplyScalar(0.58).getHex(), wrap, 0.67, 115);
  b.lathe(
    a,
    [
      [0, -58],
      [14, -58],
      [16, -56],
      [16, -50],
      [14, -48],
      [0, -48],
    ],
    0,
    0,
    0,
    18,
  );
  b.disk(c, 0, -58, 0, 10, 2, 9, 14);
  b.lathe(
    a,
    [
      [0, 84],
      [12, 84],
      [14, 86],
      [14, 95],
      [12, 97],
      [0, 97],
    ],
    0,
    0,
    0,
    18,
  );
  b.disk(i === 3 ? red : i === 7 ? sky : cream, 0, 91, 0, 14.4, 4, 14.4, 16);
  if (tide) return;
  for (const s of [-1, 1]) {
    const d = [0x64931c, 0x66309e, black, black, black, 0x2365c6, 0x087752, black, 0xcc192b, 0x996cce][i];
    rod(b, d, [0, 101, 0], [s * 48, 199, 0], 7, 9, 12);
  }
}

function strings(b: Parts, i: number) {
  const pos = [],
    idx = [];
  for (let k = -7; k <= 7; k++) {
    const u = k / 8,
      v = Math.sqrt(1 - u * u);
    for (let j = 0; j < 2; j++) {
      const a = [u * 98, 310 - v * 129, -0.56],
        d = [u * 98, 310 + v * 129, -0.56];
      if (j) {
        a[0] = -v * 98;
        d[0] = v * 98;
        a[1] = d[1] = 310 + 129 * u;
        a[2] = d[2] = 0.56;
      }
      const off = pos.length / 3;
      const w = 1.16;
      for (const p of [a, d])
        pos.push(p[0] - (1 - j) * w, p[1] - j * w, p[2], p[0] + (1 - j) * w, p[1] + j * w, p[2]);
      idx.push(off, off + 1, off + 2, off + 2, off + 1, off + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.piece(g, i === 7 ? 0xbfb4ff : 0xdaf2ff, 0, 0, 0, undefined, 0.69);
}

function banana(b: Parts) {
  for (const s of [-1, 1]) {
    const points = [
      [0, 174, 6],
      [56 * s, 199, 21],
      [92 * s, 262, 24],
      [99 * s, 336, 22],
      [71 * s, 400, 16],
      [26 * s, 438, 10],
      [0, 441, 8],
    ];
    plume(b, 0xffba05, points, 17, 0, 26);
    for (const z of [-1, 1]) {
      plume(
        b,
        0xffed56,
        [
          [s * 52, 207, 0.2],
          [s * 90, 269, 3.6],
          [s * 95, 335, 3],
          [s * 74, 392, 0.1],
        ],
        2.6,
        16 * z,
      );
    }
    plume(
      b,
      0xe79015,
      [
        [0, 118, 8],
        [s * 22, 161, 18],
        [s * 52, 181, 20],
        [s * 86, 161, 14],
        [s * 94, 132, 0.3],
      ],
      20,
    );
    for (const z of [-1, 1]) {
      plume(
        b,
        cream,
        [
          [0, 122, 4],
          [s * 23, 163, 15],
          [s * 53, 179, 16],
          [s * 82, 158, 10],
          [s * 94, 132, 0.2],
        ],
        8,
        16 * z,
      );
    }
  }
  rod(b, 0x714124, [0, 430, 0], [3, 458, 0], 10, 12, 10);
  b.disk(0x9c5636, 3, 459, 0, 16, 8, 14, 12);
  plume(
    b,
    0x40ab22,
    [
      [0, 438, 4],
      [-26, 448, 14],
      [-54, 448, 0.1],
    ],
    8,
    3,
  );
  plume(
    b,
    0x73c823,
    [
      [7, 438, 6],
      [31, 437, 11],
      [57, 423, 0.1],
    ],
    6,
    4,
  );
  plume(
    b,
    0x3aa526,
    [
      [0, 124, 3],
      [27, 129, 10],
      [45, 144, 0.1],
    ],
    7,
  );
}

function specter(b: Parts) {
  rim(b, 0x9c3be0, 0, tau, 12);
  for (const s of [-1, 1]) {
    rim(b, 0x6ef4e1, s * 1.32, s * 1.91, 13, 1, 9);
    plume(
      b,
      0xe9d4ff,
      [
        [s * 25, 127, 0.1],
        [s * 28, 158, 11],
        [s * 55, 177, 17],
        [s * 80, 184, 18],
        [s * 98, 214, 12],
        [s * 96, 229, 0.5],
      ],
      13,
    );
    b.sphere(0xfdf9ff, s * 82, 199, 0, 19);
    b.sphere(0xfdf7ff, s * 50, 436, 0, 19);
  }
  b.sphere(0xf9efff, 0, 447, 0, 42, 36, 25);
  b.sphere(0xf9efff, 29, 435, 0, 28, 17, 21);
  b.sphere(0xf9efff, -29, 435, 0, 28, 17, 21);
  sides(b, () => {
    b.sphere(black, -16, 451, 23, 6.6, 9, 4);
    b.line(
      black,
      [
        [9, 450, 24],
        [17, 454, 24],
        [23, 450, 22],
      ],
      3.5,
      6,
    );
    b.sphere(0x88254d, 1, 436, 24, 8, 7, 3);
    b.sphere(0xff6494, 0, 433, 26, 6, 3, 2);
  });
}

function volcanic(b: Parts) {
  rim(b, 0xff4f09, 0, tau, 12);
  for (let j = 0; j < 14; j++) {
    const a = (j * tau) / 14,
      da = tau / 14;
    const g = new T.TubeGeometry(
      new T.CatmullRomCurve3(
        [arc(a + 0.013), arc(a + da * 0.51, 101, 132), arc(a + da - 0.013)].map((p) => new T.Vector3(...p)),
      ),
      3,
      16,
      6,
    );
    const f = g.toNonIndexed();
    f.computeVertexNormals();
    b.piece(f, j % 3 === 1 ? 0x483956 : 0x30253e, 0, 0, 0);
    rim(b, 0xffb70c, a - 0.025, a + 0.025, 12.7, 0.99, 3);
  }
  const blaze = [
    [-48, 196, 0.5],
    [-102, 238, 18],
    [-135, 300, 21],
    [-113, 351, 21],
    [-119, 386, 0.2],
  ];
  plume(b, 0xfa2110, blaze, 17);
  plume(
    b,
    0xf81f18,
    [
      [-112, 269, 0.2],
      [-97, 336, 24],
      [-74, 388, 22],
      [-91, 430, 0.1],
    ],
    16,
  );
  plume(
    b,
    0xff4420,
    [
      [-105, 222, 0],
      [-131, 245, 15],
      [-149, 293, 0.2],
    ],
    12,
  );
  sides(b, () => {
    // Hot seams also read when the back of the racket faces the camera.
    b.sphere(0xff6210, 0, 157, 5, 20, 27, 10);
    b.sphere(0xffcd0e, 1, 154, 14, 12, 17, 3);
  });
  for (const z of [-1, 1])
    plume(
      b,
      0xffbc16,
      [
        [-62, 206, 0.1],
        [-107, 259, 11],
        [-119, 299, 9],
        [-90, 341, 9],
        [-80, 378, 0.2],
      ],
      6,
      z * 16,
    );
}
function magnet(b: Parts) {
  for (const s of [-1, 1]) {
    rim(b, s > 0 ? 0x0953ff : 0xff1735, s * 0.53, s * Math.PI, 17, 0.83, 28);
    rim(b, 0xdce7ff, s * 0.33, s * 0.65, 19, 0.9, 8);
    rim(b, 0x72768a, s * 2.48, s * 2.68, 18, 1, 5);
    b.box(0xfff7eb, s * 36, 430, 0, 10, 32, 29, 3, [0, 0, -s * 0.32]);
  }
  // The electric bridge is an inlaid trim on every quality. Animated arcs are separate.
  const wire: Vec[] = [
    [-39, 431, 0],
    [-28, 445, 0],
    [-12, 437, 0],
    [1, 450, 0],
    [15, 437, 0],
    [26, 444, 0],
    [38, 430, 0],
  ];
  for (let i = 1; i < wire.length; i++) rod(b, sky, wire[i - 1], wire[i], 5);
  b.sphere(0x838da7, 0, 157, 0, 29, 28, 15);
  sides(b, () => {
    b.sphere(0x124ed1, 0, 157, 12, 20, 20, 6);
    b.sphere(0x40faff, 0, 157, 17, 14, 14, 4);
    b.sphere(0xf4ffff, 0, 157, 20, 7, 7, 3);
  });
}
function bolt(b: Parts, x: number, y: number, size: number, angle: number) {
  b.local(x, y, 0, [0, 0, angle], () => {
    const pts = [
      [-6, 52],
      [25, 56],
      [5, 11],
      [27, 16],
      [-17, -56],
      [-6, -8],
      [-24, -13],
    ].map(([a, b]) => [a * size, b * size]);
    b.relief(gold, pts, 3, 22 * size, 4 * size, 0, 0, 0);
    for (const s of [-1, 1])
      b.line(
        sun,
        [
          [17 * size, 55 * size, 15 * s * size],
          [-2 * size, 52 * size, 15 * s * size],
          [-18 * size, -4 * size, 15 * s * size],
        ],
        2.3 * size,
        4,
      );
  });
}
function thunder(b: Parts) {
  rim(b, black, 0, tau, 13);
  for (const s of [-1, 1]) {
    bolt(b, s * 99, 305, 1.17, s * 0.22);
    bolt(b, s * 58, 405, 0.83, s * 0.63);
  }
  bolt(b, 0, 161, 0.76, -0.15);
}

function frost(b: Parts) {
  rim(b, 0x2d89fe, 0, tau, 13);
  for (const z of [-1, 1]) {
    b.local(0, 0, 10 * z, [0, 0, 0], () => rim(b, 0xe4fbff, 0, tau, 6));
  }
  for (const s of [-1, 1]) {
    for (const [x, y, w, h, a] of [
      [57, 427, 20, 42, 0.52],
      [96, 393, 15, 28, 0.98],
      [117, 285, 25, 69, 0.48],
      [105, 243, 18, 49, 1.08],
      [87, 220, 13, 39, 1.37],
    ]) {
      gem(b, 0x11baff, x * s, y, w, h, 15, -a * s, 5);
      gem(b, 0x85f9ff, x * s - 5 * s, y + 2, w * 0.64, h * 0.88, 13, -a * s, 4, 5);
    }
  }
  b.sphere(0x1050a6, 0, 171, 0, 41, 41, 15);
  sides(b, () => {
    for (let k = 0; k < 6; k++)
      b.local(0, 171, 16, [0, 0, (k * tau) / 6], () => {
        rod(b, 0xfcffff, [0, 0, 0], [0, 38, 0], 5);
        for (const s of [-1, 1]) rod(b, 0xebffff, [0, 19, 0], [s * 12, 29, 0], 4);
      });
  });
}
function clown(b: Parts) {
  rim(b, 0x8b0442, 0, tau, 11);
  for (let j = 0; j < 20; j++) {
    const a = (tau * j) / 20;
    rim(b, [0xef1257, 0xffeee9, 0x008a59, 0xffeee9][j % 4], a + 0.009, a + tau / 20 - 0.009, 16, 1, 6);
  }
  for (const s of [-1, 1]) {
    plume(
      b,
      s < 0 ? 0x009960 : 0xee0f58,
      [
        [0, 432, 19],
        [s * 32, 457, 23],
        [s * 74, 463, 22],
        [s * 96, 440, 13],
        [s * 101, 422, 6],
      ],
      19,
    );
    b.sphere(gold, s * 104, 418, 0, 18);
    b.sphere(gold, s * 68, 205, 0, 14);
    b.local(s * 22, 171, 0, [0.1, 0.04, s * 0.27], () => {
      b.box(0xfff0e9, 0, 0, 0, 44, 44, 38, 7);
      sides(b, () => {
        for (const n of [-1, 1]) b.sphere(black, 9 * n, 9 * n, 19, 4.4, 4.4, 2);
        if (s > 0) b.sphere(black, 0, 0, 19, 4.4, 4.4, 2);
      });
    });
  }
  rim(b, gold, -0.41, 0.41, 14, 1, 9);
}
function gravity(b: Parts) {
  rim(b, 0x311b59, 0, tau, 10);
  for (let j = 0; j < 10; j++) {
    const a = (j * tau) / 10;
    rim(b, j % 2 ? 0x582886 : 0x8551e2, a + 0.026, a + 0.6, 14, 0.85, 5);
  }
  for (const a of [-1.91, -0.59, 0.61, 1.93]) {
    const [x, y] = arc(a, 117, 147);
    b.sphere(0x9d82ee, x, y, 0, 19);
    b.sphere(0x261342, x, y, 0, 17, 17, 22);
  }
  // A true tilted orbit, threading the back and front of the frame.
  b.local(0, 310, 0, [0, 0, -0.39], () => {
    b.piece(new T.TorusGeometry(145, 10, 8, 56).scale(1, 0.28, 0.34), 0x367dfc, 0, 0, 0, [0.68, 0, 0]);
    b.piece(new T.TorusGeometry(145, 6, 8, 56).scale(1, 0.28, 0.44), sky, 0, 2, 1, [0.68, 0, 0]);
  });
  b.sphere(0xc4b9f6, 0, 168, 0, 34, 34, 15);
  sides(b, () => {
    b.sphere(0x5f0db0, 0, 168, 13, 27, 27, 8);
    const p: Vec[] = Array.from({ length: 29 }, (_, k) => {
      const a = 0.295 * k;
      return [k * 0.85 * Math.sin(a), 168 + k * 0.85 * Math.cos(a), 21];
    });
    b.line(0xfa6cff, p, 3.5, 27);
  });
}
function phoenix(b: Parts) {
  rim(b, 0xe91338, 0, tau, 11);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const a = 2.72 - j * 0.32;
      const xy = (a: number, ext: number, r: number) => {
        const [x, y] = arc(a, 98 + ext, 129 + ext * 0.63);
        return [x * s, y, r];
      };
      const p = [
        xy(a + 0.28, -6, 4),
        xy(a, 12, 15),
        xy(a - 0.17, 31, 14),
        xy(a - 0.33, 42, 9),
        xy(a - 0.57, 44, 0.2),
      ];
      plume(b, j % 2 ? 0xffbc0d : 0xff940b, p, 11, 0, 12);
      for (const z of [-1, 1]) {
        plume(
          b,
          0xffed6b,
          [xy(a + 0.22, -4, 0.1), xy(a, 11, 5), xy(a - 0.17, 30, 6), xy(a - 0.35, 42, 0.4)],
          4,
          z * 10,
          8,
        );
      }
    }
    plume(
      b,
      0xf61439,
      [
        [0, 174, 9],
        [s * 36, 185, 15],
        [s * 74, 211, 13],
        [s * 81, 241, 0.2],
      ],
      15,
    );
  }
  gem(b, gold, 0, 157, 35, 51, 28);
  sides(b, () => {
    gem(b, 0xe3183f, 0, 157, 19, 30, 14, 0, 4, 19);
    b.sphere(gold, 0, 199, 11, 19, 20, 13);
    b.sphere(black, 6, 204, 22, 4, 4, 3);
    plume(
      b,
      0xf12034,
      [
        [-4, 211, 3],
        [-17, 216, 8],
        [-35, 228, 0.1],
      ],
      6,
      10,
    );
    plume(
      b,
      0xff9b06,
      [
        [10, 201, 7],
        [24, 196, 6],
        [32, 190, 0.01],
      ],
      5,
      13,
    );
  });
}
function stars(b: Parts) {
  rim(b, 0xbfb2ff, 0, tau, 14);
  for (let j = 0; j < 5; j++) {
    const a = (j * tau) / 5;
    rim(b, j % 2 ? 0x30e6fc : 0xfc91fa, a + 0.1, a + 1.15, 14.7, 0.98, 12);
    const [x, y] = arc(a);
    b.local(x, y, 0, [0, 0, -a], () => {
      gem(b, 0xffba00, 0, 4, 32, 43, 23, 0, 4);
      gem(b, 0xffee54, -5, 3, 22, 35, 16, 0, 4, 8);
    });
  }
  gem(b, 0xcad5f9, 0, 163, 44, 53, 18);
  sides(b, () => {
    gem(b, 0x83b9ff, 0, 163, 34, 43, 21, 0, 4, 9);
    b.relief(
      0xffb6fd,
      [
        [0, 0],
        [0, 38],
        [28, 0],
      ],
      2,
      3,
      1,
      0,
      163,
      20,
    );
    b.sphere(0xffffff, 0, 164, 30, 4);
  });
}
const themes = [banana, specter, volcanic, magnet, thunder, frost, clown, gravity, phoenix, stars];
function tideFrame(b: Parts) {
  rim(b, 0x1263c6, 0, tau, 17);
  sides(b, () => {
    b.local(0, 0, 9, [0, 0, 0], () => rim(b, 0x0cdfff, 0, tau, 12));
    b.local(0, 0, 18, [0, 0, 0], () => rim(b, 0xa4ffff, -1.22, 1.22, 4, 1, 22));
    gem(b, gold, 0, 439, 26, 28, 13, 0, 4, 16);
    gem(b, 0x1873da, 0, 439, 16, 18, 10, 0, 4, 23);
  });
  for (const sign of [-1, 1]) {
    b.local(0, 0, 0, [0, sign < 0 ? Math.PI : 0, 0], () => {
      plume(b, 0x10bcfc, [[48,194,5],[106,237,17],[134,294,10],[129,319,0]], 12);
      plume(b, 0x87faff, [[72,205,0],[116,233,10],[147,272,0]], 7);
      plume(b, gold, [[0,111,12],[44,143,10],[65,184,12],[80,216,9]], 13);
      gem(b, gold, 78, 212, 18, 34, 23, -.46);
      gem(b, sun, 78, 214, 9, 22, 25, -.46);
    });
  }
  rod(b, gold, [0,94,0], [0,185,0], 16, 9);
  sides(b, () => {
    gem(b, gold, 0, 188, 25, 40, 17, 0, 4, 15);
    gem(b, sun, 0, 188, 12, 31, 14, 0, 4, 22);
  });
  sides(b, () => gem(b, 0x21effc, 0, 119, 13, 18, 11, 0, 4, 12));
}
function islandFinish(b: Parts, skin: string) {
  if (skin === 'skin-0') {
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        plume(
          b,
          j === 2 ? sun : gold,
          [
            [s * 16, 132, 6],
            [s * 35, 143 + j * 9, 11],
            [s * (60 + 8 * j), 151 + j * 18, 0.1],
          ],
          10,
        );
      }
    gem(b, gold, 0, 145, 22, 34, 23);
  } else if (skin === 'skin-1') {
    gem(b, 0x17e9ff, 0, 446, 26, 54, 22);
    gem(b, 0xc3f8ff, -4, 453, 15, 40, 16, 0, 4, 10);
    for (const s of [-1, 1]) {
      plume(
        b,
        0x8c3eff,
        [
          [42 * s, 188, 0.1],
          [113 * s, 236, 12],
          [153 * s, 289, 13],
          [127 * s, 342, 1],
        ],
        9,
      );
    }
  } else if (skin === 'skin-2') {
    rim(b, 0x28942b, 0, tau, 16);
    sides(b, () => b.local(0, 0, 13, [0, 0, 0], () => rim(b, gold, 0, tau, 5)));
    for (let j = 0; j < 4; j++)
      b.local(0, 435, 0, [0, 0, (j * tau) / 4], () => {
        for (const side of [-1, 1]) {
          b.sphere(j % 2 ? 0x50d215 : 0x92ed1e, side * 10, 26, 0, 16, 27, 14, [0, 0, -side * 0.32]);
        }
      });
    for (const s of [-1, 1]) {
      for (const y of [270, 320]) b.sphere(0x89ef1b, 115 * s, y, 0, 15, 34, 10, [0, 0, -s * 0.68]);
    }
    gem(b, gold, 0, 154, 27, 30, 21);
  } else if (skin === 'skin-3') {
    rim(b, 0x1139d7, 0, tau, 17);
    sides(b, () => b.local(0, 0, 13, [0, 0, 0], () => rim(b, gold, 0, tau, 5)));
    b.piece(new T.TorusGeometry(149, 6, 8, 56), gold, 0, 310, 0, [1.3, 0, 0.1]);
    b.sphere(gold, 124, 277, 0, 24);
    for (let j = 0; j < 5; j++)
      b.local(0, 435, 0, [0, 0, (j * tau) / 5], () => gem(b, j % 2 ? gold : sun, 0, 19, 20, 36, 18));
    gem(b, gold, 0, 145, 31, 40, 18);
    sides(b, () => gem(b, 0x007bff, 0, 145, 20, 25, 13, 0, 4, 9));
  }
}
export function racketModel(theme: number, skin?: string) {
  const b = new Parts();
  grip(b, theme, skin === 'racket-tide');
  strings(b, theme);
  if (skin === 'racket-tide') tideFrame(b);
  else if (skin !== 'skin-2' && skin !== 'skin-3') themes[theme](b);
  if (skin) islandFinish(b, skin);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute vec4 tint;varying vec4 base;varying vec3 n;
   void main(){base=tint;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec4 base;varying vec3 n;void main(){
     vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
     vec3 L=normalize(vec3(-.45,.65,.81));
     float h=max(0.,dot(N,normalize(L+vec3(0.,0.,1.))));
     float edge=pow(1.-clamp(N.z,0.,1.),2.8);
     vec3 c=base.rgb*mix(vec3(.55,.54,.77),vec3(1.14,1.08,1.02),smoothstep(-.46,.85,dot(N,L)));
     c+=vec3(.24)*pow(h,21.)+vec3(.64)*pow(h,118.);
     c=mix(c,c*vec3(.42,.54,.72),edge);
     c+=.28*vec3(.43,.87,1.)*pow(max(0.,dot(N,normalize(vec3(.44,.35,-.1)))),6.);
     gl_FragColor=vec4(mix(c,base.rgb,base.a),1.);
   }`,
  });
  const mesh = b.mesh(mat);
  mesh.geometry.scale(0.001, 0.001, 0.001);
  mesh.name = skin ? 'IslandRacket_' + skin : 'GearRacket_' + theme;
  mesh.castShadow = true;
  return mesh;
}
