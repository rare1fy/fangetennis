import { coast, rock } from "./coast";
import {
  caldera,
  station,
  iceCave,
  farm,
  castle,
  temple,
} from "./architecture";
import * as T from "three";
import { Parts, bakeLight, tau, type Animation } from "./model";

const GOLD = 0xffcf02,
  MILK = 0xfffcfa;
const pitches = [
  0xff4630, 0xffbe00, 0x11a4fb, 0x54cd18, 0x933fea, 0xffb217, 0xfc5d52,
];

function court(b: Parts, i: number) {
  b.local(22, 66, 54, [0, 0.32, 0], () => {
    const w = 152,
      d = 153;
    b.box(0x24507d, 0, 0.4, 1, w + 7, 6, d + 7, 3);
    b.box(0xf8fcff, 0, 4, 0, w + 7, 7, d + 7, 3);
    b.box(pitches[i], 0, 7.2, 0, w - 4, 1.8, d - 4);
    for (const k of [-1, 1]) {
      b.box(MILK, k * 57, 8.35, 0, 3.6, 1, d);
      b.box(MILK, 0, 8.35, k * 48, 114, 1, 3.5);
      b.box(0xf9fbff, k * 77, 17, 0, 5.5, 22, 6, 1.2);
    }
    b.box(MILK, 0, 8.35, 0, 3.2, 1, 95);
    b.box(0x243866, 0, 19, 0, 151, 10, 2);
    b.box(0xffffff, 0, 26, 0, 161, 5, 5, 1.8);
  });
}

function volcano(b: Parts) {
  b.lathe(
    0x8a3436,
    [
      [110, 0],
      [112, 4],
      [111, 11],
      [90, 43],
      [76, 82],
      [66, 107],
      [53, 113],
      [38, 109],
      [37, 86],
      [0, 86],
    ],
    0,
    0,
    0,
    36,
  );
  const lava = new T.LatheGeometry(
    [
      [90, 48],
      [91, 54],
      [87, 65],
      [76, 88],
      [67, 108],
      [62, 115],
      [56, 119],
      [41, 118],
      [36, 115],
      [33, 107],
      [34, 98],
    ].map(([x, y]) => new T.Vector2(x, y)),
    96,
  );
  const pos = lava.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    let x = pos.getX(j),
      y = pos.getY(j),
      z = pos.getZ(j);
    const a = Math.atan2(z, x),
      drip =
        20 - 38 * Math.pow(0.5 + 0.5 * Math.cos(a * 7 + Math.cos(4 * a)), 2.2);
    const dy = drip * Math.max(0, (100 - y) / 52);
    const s = 1 - dy * 0.0046;
    pos.setXYZ(j, x * s, y + dy, z * s);
  }
  lava.computeVertexNormals();
  b.piece(lava, 0xff3d0c, 0, 0, 0);
  b.sphere(0xffb31b, 0, 108, 0, 35, 5, 35, undefined, 0.68);
  b.sphere(0xffed62, -8, 112, 2, 15, 2, 12, undefined, 0.85);
}
function ice(b: Parts) {
  const spike = (
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    angle: number,
  ) => {
    b.local(x, y, z, [0, 0.19, angle], () => {
      const shape = new T.LatheGeometry(
        [
          [r * 0.84, 0],
          [r, h * 0.69],
          [r * 0.92, h * 0.74],
          [0.05, h],
        ].map(([x, y]) => new T.Vector2(x, y)),
        6,
      ).toNonIndexed();
      shape.computeVertexNormals();
      b.piece(shape, 0x20d9ff, 0, 0, 0);
      b.line(
        0xeaffff,
        [
          [0, h * 0.13, r * 0.87],
          [0, h * 0.69, r + 1],
          [0, h * 0.74, r * 0.92],
          [0, h, 0],
        ],
        2,
        8,
        0.6,
      );
      b.line(
        0xeaffff,
        [
          [-r * 0.84, h * 0.7, r * 0.48],
          [0, h * 0.7, r + 1],
          [r * 0.84, h * 0.7, r * 0.48],
        ],
        1.65,
        6,
        0.58,
      );
    });
  };
  spike(-2, 0, -12, 61, 192, -0.02);
  spike(-61, 0, 24, 42, 132, 0.33);
  spike(69, 0, 26, 43, 107, -0.49);
}

function mill(b: Parts, rotor: Parts) {
  b.lathe(
    0xffdf92,
    [
      [57, 0],
      [60, 5],
      [56, 36],
      [37, 124],
      [0, 125],
    ],
    0,
    0,
    0,
    32,
  );
  b.lathe(
    0xdf602f,
    [
      [58, 101],
      [61, 107],
      [55, 119],
      [16, 162],
      [0, 166],
    ],
    0,
    0,
    0,
    32,
  );
  b.box(0x80371c, 0, 24, 55, 29, 50, 12, 5);
  b.sphere(0x80371c, 0, 43, 54, 14.5, 18, 7);
  b.sphere(0xffc849, 8, 26, 62, 3.8);
  b.disk(0x774421, 0, 107, 49, 8, 36, 8, 12, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    rotor.local(0, 0, 0, [0, 0, (i * tau) / 4], () => {
      rotor.relief(
        0xffedb9,
        [
          [-9, 3],
          [-23, 106],
          [23, 106],
          [9, 3],
        ],
        7,
        11,
        3,
        0,
        0,
        0,
      );
      rotor.box(0x42b945, 0, 106, 0, 52, 20, 20, 6);
      rotor.box(0x9e5626, 0, 61, 9, 6, 69, 3, 1);
    });
  }
  rotor.disk(0x8a4424, 0, 0, 4, 21, 20, 21, 26, [Math.PI / 2, 0, 0]);
  rotor.sphere(0xffd247, 0, 0, 16, 16, 16, 10);
}

function portal(b: Parts, swirl: Parts) {
  b.disk(0x5b2096, 0, 0, -11, 101, 33, 101, 48, [Math.PI / 2, 0, 0]);
  b.piece(new T.TorusGeometry(92, 14, 12, 54), 0xc246ff, 0, 0, 4);
  b.disk(0x4a1085, 0, 0, 2, 86, 11, 86, 48, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const arc: [number, number, number][] = [];
    for (let j = 0; j <= 18; j++) {
      const a = (i * tau) / 3 + j * 0.19,
        r = 7 + 4 * j;
      arc.push([Math.sin(a) * r, Math.cos(a) * r, 0]);
    }
    swirl.line(0x982aed, arc, 10, 23, 0.5);
    swirl.line(
      0xfba3ff,
      arc.slice(0, 17).map(([x, y, z]) => [x, y, z + 9]),
      3.5,
      23,
      0.46,
    );
  }
  swirl.sphere(0xfffffc, 0, 0, 6, 14, 14, 7);
  b.relief(
    GOLD,
    [
      [22, -23],
      [12, -32],
      [-5, -34],
      [-25, -24],
      [-32, -4],
      [-29, 15],
      [-16, 28],
      [0, 33],
      [17, 28],
      [2, 23],
      [-8, 9],
      [-8, -7],
      [2, -20],
    ],
    7,
    10,
    3,
    66,
    73,
    20,
    [0, 0, 0.68],
  );
}
function star(b: Parts) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i * tau) / 10,
      r = i % 2 ? 57 : 113;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
  b.relief(0xffc006, points, 13, 28, 10, 0, 0, 0, [0, 0.15, -0.13]);
  b.piece(
    new T.TorusGeometry(146, 5.5, 9, 60).scale(1, 0.37, 1),
    0xff9f00,
    0,
    0,
    5,
    [0.96, 0.39, 0.46],
  );
  b.sphere(0xfff6ac, 121, 78, 29.6, 11);
}

export function makeIsland(i: number, mat: T.Material, group = new T.Group()) {
  const b = new Parts(),
    updates: Animation[] = [];
  coast(b, i);
  court(b, i);
  const landmark = new T.Group();
  landmark.name = "Landmark";
  group.add(landmark);
  landmark.position.set(-16, 66, -90);
  const v = new Parts(),
    extra = new Parts();
  switch (i) {
    case 0:
      caldera(b);
      volcano(v);
      for (let j = 0; j < 4; j++) {
        const puff = new Parts();
        puff.sphere(j % 2 ? 0x865273 : 0xb37670, 0, 0, 0, 17, 15, 17);
        puff.sphere(0xe9ad8a, -9, 4, 2, 12, 11, 11);
        const ash = puff.mesh(mat);
        ash.name = "Puff" + j;
        landmark.add(ash);
        updates.push((t) => {
          const f = (t * 0.5 + j * 0.25) % 1;
          ash.position.set(46 * f * f - 3, 131 + 67 * f, -8 - 22 * f);
          ash.scale.setScalar(
            0.001 + Math.sin(f * Math.PI) * (0.75 + 0.86 * f),
          );
        });
      }
      landmark.position.z = -98;
      landmark.scale.set(0.94, 1, 0.72);
      break;
    case 1:
      station(b);
      landmark.position.x = 0;
      landmark.scale.setScalar(0.74);
      landmark.position.z = 7;
      v.relief(
        0xffdb00,
        [
          [-20, 169],
          [58, 169],
          [20, 110],
          [83, 110],
          [-35, -4],
          [-9, 78],
          [-88, 78],
        ],
        8,
        33,
        7,
        0,
        10,
        0,
        [-0.18, -0.14, 0],
      );
      updates.push((t) => (landmark.position.y = 92 + 3 * Math.sin(t * 2.5)));
      break;
    case 2:
      ice(v);
      iceCave(b);
      for (let j = 0; j < 3; j++) {
        const p = new Parts(),
          r = [18, 9, 11][j];
        p.disk(0x66cfee, 0, 3, 0, r, 11, 0.89 * r, 6);
        p.disk(0xeeffff, 0, 9, 0, r * 0.97, 3, r, 6);
        const g = p.mesh(mat);
        g.name = "Floe" + j;
        group.add(g);
        updates.push((t) => {
          const a = t * 1.3 + 2 * j;
          g.position.set(
            [93, 65, -75][j] + Math.cos(a) * 5,
            1.2 * Math.sin(a),
            175 + 13 * j + 5 * Math.sin(a),
          );
          g.rotation.z = 0.12 * Math.sin(a);
        });
      }
      landmark.position.z = -118;
      landmark.scale.set(0.91, 0.96, 0.84);
      break;
    case 3: {
      mill(v, extra);
      farm(b);
      landmark.position.set(-36, 66, -79);
      landmark.scale.setScalar(0.93);
      const blades = extra.mesh(mat);
      blades.name = "Blades";
      landmark.add(blades);
      blades.position.set(0, 107, 68);
      updates.push((t) => (blades.rotation.z = 0.72 - 0.54 * t));
      break;
    }
    case 4: {
      portal(v, extra);
      castle(b);
      landmark.scale.setScalar(0.74);
      landmark.position.set(-9, 51, -25);
      landmark.rotation.x = -0.35;
      landmark.position.y += 104;
      const spiral = extra.mesh(mat);
      spiral.name = "Swirl";
      landmark.add(spiral);
      spiral.position.z = 13;
      for (let k = 0; k < 3; k++) {
        const gem = new Parts();
        rock(gem, 0x9954e6, 0, 0, 0, 12, 21, 14, 0.4);
        gem.disk(0xffc443, 0, 7, 0, 13, 3, 14, 6);
        const crystal = gem.mesh(mat);
        crystal.name = "Crystal" + k;
        group.add(crystal);
        updates.push((t) => {
          const a = t * 0.68 + (tau * k) / 3;
          crystal.position.set(
            (k === 1 ? -1 : 1) * (107 + 21 * Math.sin(a)),
            186 + 29 * Math.sin(t * 1.36 + k),
            -66 + 32 * Math.cos(a),
          );
          crystal.rotation.y = a;
          crystal.rotation.z = 0.22;
        });
      }
      updates.push((t) => (spiral.rotation.z = -t * 0.68));
      break;
    }
    case 5:
    case 6:
      temple(b, i === 6);
      if (i === 6) {
        v.relief(
          0xffb900,
          [
            [-95, -43],
            [-114, 55],
            [-55, 17],
            [0, 94],
            [55, 17],
            [114, 55],
            [95, -43],
          ],
          7,
          31,
          8,
          0,
          0,
          0,
        );
        v.box(0xffef8e, 0, -34, 0, 203, 25, 60, 8);
        v.piece(new T.OctahedronGeometry(29), 0xf93d42, 0, 5, 19);
        for (const side of [-1, 1]) {
          v.sphere(0xffdf36, 115 * side, 60, 0, 15);
          v.sphere(0xfffac6, side * 65, 3, 21, 10);
        }
        v.sphere(0xffdf36, 0, 97, 0, 15);
      } else star(v);
      landmark.position.x = 0;
      landmark.position.z = -8;
      landmark.scale.setScalar(i === 6 ? 0.52 : 0.39);
      landmark.rotation.x = -0.36;
      updates.push((t) => {
        landmark.position.y = 254 + Math.sin(t * 2) * 5;
        landmark.rotation.y = 0.14 * Math.sin(t * 1.3);
      });
      break;
  }
  const podium = b.mesh(mat),
    symbol = v.mesh(mat);
  podium.name = "Court";
  symbol.name = "Symbol";
  group.add(podium);
  landmark.add(symbol);
  updates.forEach((fn) => fn(0));
  bakeLight(group);
  return { group, updates };
}
