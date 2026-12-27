// Run after skin-legacy + npm run models when rebuilding from original sources.
// node tools/legacy-faces.mjs [hunyuan3d-characters root] [rigged legacy directory]
// Bake the original character sheet's expressions in bind space. The high-poly
// and mobile exports have unrelated UV layouts. Use the exact pre-rig 10k mesh
// as a transfer cage and write only the last GLB buffer view (the albedo).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readMesh } from './mesh-io.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = resolve(process.argv[2] ?? join(root, '../hunyuan3d-characters'));
const target = resolve(process.argv[3] ?? join(root, 'TennisV8/models/legacy'));
const roster = [
  ['Ember', 'char01_red_striker'],
  ['Volt', 'char02_bolt_boy'],
  ['Frost', 'char03_blue_visor'],
  ['Mint', 'char04_green_buns'],
  ['Vesper', 'char05_purple_shades'],
  ['Nova', 'char06_yellow_ponytail'],
];

// Measured landmarks, in roster order. First six entries are the source
// crop (x,y), the sheet and cage centerlines, horizontal scale and depth
// threshold in metres. Each following row matches an anatomical feature
// (cage y, source y, mask half-width) from the brow to the chin. The cage
// uses front orthographic coordinates at 525 pixels/m around (0,1.42).
const specs = [
  [
    227,
    65,
    141,
    173,
    0.822,
    0.098,
    [92, 84, 74],
    [105, 93, 75],
    [147, 129, 74],
    [170, 149, 71],
    [179, 156, 62],
    [215, 186, 49],
    [226, 194, 30],
  ],
  [
    227,
    65,
    147,
    173,
    0.758,
    0.077,
    [54, 70, 84],
    [69, 83, 87],
    [110, 117, 84],
    [139, 139, 72],
    [148, 147, 68],
    [178, 175, 48],
    [191, 181, 39],
  ],
  [
    227,
    65,
    138,
    173,
    0.778,
    0.103,
    [94, 104, 81],
    [102, 111, 82],
    [137, 142, 79],
    [160, 163, 68],
    [169, 172, 59],
    [199, 196, 41],
    [210, 201, 25],
  ],
  [
    227,
    65,
    141,
    173,
    0.82,
    0.104,
    [63, 83, 74],
    [79, 96, 80],
    [132, 145, 82],
    [166, 168, 75],
    [182, 175, 66],
    [206, 201, 50],
    [218, 207, 32],
  ],
  [
    176,
    25,
    152,
    180,
    0.94,
    0.048,
    [44, 140, 58],
    [59, 151, 62],
    [83, 163, 69],
    [113, 199, 58],
    [126, 207, 48],
    [154, 231, 37],
    [164, 235, 22],
  ],
  [
    227,
    65,
    139,
    175,
    0.832,
    0.125,
    [68, 64, 83],
    [83, 76, 84],
    [115, 111, 81],
    [138, 132, 72],
    [147, 140, 62],
    [181, 169, 54],
    [196, 176, 34],
  ],
];
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
async function project(id, mesh, sheet, R = 2048) {
  const [x0, y0, xc, tx, f, minZ, ...rows] = specs[id];
  const { g, texture } = mesh,
    p = g.attributes.position.array,
    uv = g.attributes.uv.array,
    idx = g.index.array;
  const result = await sharp(texture).removeAlpha().resize(R, R).raw().toBuffer();
  const {
    data: sample,
    info: { width: sw },
  } = await sharp(sheet).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // Classify covered texels separately from unoccupied UV gutter.
  const mask = new Uint8Array(R * R),
    nearest = new Int32Array(R * R);
  let count = 0;
  const vertex = (i) => [
    uv[2 * i] * R - 0.5,
    uv[2 * i + 1] * R - 0.5,
    173 + p[3 * i] * 525,
    140 - (p[3 * i + 1] - 1.42) * 525,
    p[3 * i + 2],
  ];
  for (let i = 0; i < idx.length; i += 3) {
    const [ax, ay, au, av, az] = vertex(idx[i]),
      [bx, by, bu, bv, bz] = vertex(idx[i + 1]),
      [cx, cy, cu, cv, cz] = vertex(idx[i + 2]);
    const edge = rows.at(-1)[0],
      top = rows[0][0];
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      right = Math.min(R - 1, Math.floor(Math.max(ax, bx, cx)));
    const up = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      bottom = Math.min(R - 1, Math.floor(Math.max(ay, by, cy)));
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!det) continue;
    for (let y = up; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det,
          c = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / det,
          a = 1 - b - c;
        if (Math.min(a, b, c) < -1e-6) continue;
        const k = y * R + x;
        if (mask[k]) continue;
        mask[k] = 1;
        const v = a * av + b * bv + c * cv;
        if (v < top || v >= edge) continue;
        const u = a * au + b * bu + c * cu - tx,
          z = a * az + b * bz + c * cz;
        if (z < minZ || Math.abs(u) > 90) continue;
        let r = 1;
        while (rows[r][0] < v) r++;
        const [ya, ta, wa] = rows[r - 1],
          [yb, tb, wb] = rows[r],
          frac = (v - ya) / (yb - ya),
          half = wa + frac * (wb - wa);
        let alpha =
          smooth(top, top + 11, v) *
          smooth(edge, edge - 11, v) *
          smooth(half, half - 11, Math.abs(u)) *
          smooth(minZ, minZ + 0.02, z);
        // Clip the visor, swept bangs and the recessed left corner of the smile.
        if (id === 2) alpha *= smooth(0.275, 0.242, z);
        if (id === 4) alpha *= smooth(0.206, 0.171, z) * smooth(-13, -2, u + v * 0.81 - 63);
        if (!alpha) continue;
        let local = u * f;
        if (id === 4 && v > 120 && v < 158 && u < 0 && u > -32)
          local *= 1 - 0.6 * smooth(0.126, 0.11, z) * smooth(33, 30, Math.abs(u));

        const sx = x0 + xc + local,
          sy = y0 + ta + frac * (tb - ta);
        const X = Math.floor(sx),
          Y = Math.floor(sy),
          ix = sx - X,
          iy = sy - Y;
        for (let j = 0; j < 3; j++) {
          const q = 3 * (Y * sw + X) + j;
          let val =
            ((1 - ix) * sample[q] + ix * sample[q + 3]) * (1 - iy) +
            ((1 - ix) * sample[q + sw * 3] + ix * sample[q + sw * 3 + 3]) * iy;
          if (id === 0) {
            const temple = smooth(56, 66, Math.abs(u)) * smooth(123, 107, v) * smooth(98, 103, v);
            val += ([248, 159, 94][j] - val) * temple;
          }
          if (id === 5) {
            const blend = smooth(62, 70, Math.abs(u)) * smooth(151, 119, v);
            val += ([212, 134, 86][j] - val) * blend;
            const jaw = smooth(167, 179, v) * smooth(193, 183, v) * smooth(24, 31, Math.abs(u));
            val += ([213, 137, 89][j] - val) * jaw;
          }
          result[3 * k + j] = Math.round(val * alpha + (1 - alpha) * result[3 * k + j]);
        }
        mask[k] = 2;
        nearest[count++] = k;
      }
  }
  // Dilate into empty texels only, so mip filtering cannot pull the old
  // expression across an island seam or paint a neighbouring triangle.
  let start = 0;
  for (let r = 0; r < 8; r++) {
    const end = count;
    for (let s = start; s < end; s++) {
      const k = nearest[s];
      for (let j of [k + 1, k - 1, k - R, k + R])
        if (j >= 0 && j < mask.length && !mask[j] && Math.abs((k % R) - (j % R)) <= 1) {
          mask[j] = 2;
          nearest[count++] = j;
          for (let c = 0; c < 3; c++) result[j * 3 + c] = result[k * 3 + c];
        }
    }
    start = end;
  }
  return sharp(result, { raw: { width: R, height: R, channels: 3 } })
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
function patchAlbedo(bytes, jpeg) {
  const jsonEnd = 20 + bytes.readUInt32LE(12),
    bin = bytes.subarray(jsonEnd + 8);
  const doc = JSON.parse(bytes.toString('utf8', 20, jsonEnd));
  const view = doc.bufferViews.at(-1);
  if (
    doc.images?.length !== 1 ||
    doc.images[0].mimeType !== 'image/jpeg' ||
    doc.images[0].bufferView !== doc.bufferViews.length - 1 ||
    bin.length - view.byteOffset - view.byteLength > 3 ||
    view.byteOffset + view.byteLength > bin.length
  )
    throw Error('Expected embedded legacy JPEG after vertex and motion data');
  const updated = Buffer.concat([
    bin.subarray(0, view.byteOffset),
    jpeg,
    Buffer.alloc((4 - (jpeg.length % 4)) % 4),
  ]);
  view.byteLength = jpeg.length;
  doc.buffers[0].byteLength = updated.length;
  const json = Buffer.from(JSON.stringify(doc)),
    n = Math.ceil(json.length / 4) * 4;
  const out = Buffer.alloc(28 + n + updated.length, 32);
  bytes.copy(out, 0, 0, 20);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(n, 12);
  json.copy(out, 20);
  out.writeUInt32LE(updated.length, 20 + n);
  out.writeUInt32LE(0x004e4942, 24 + n);
  updated.copy(out, 28 + n);
  return out;
}

const outputs = [];
for (const [id, [name, dir]] of roster.entries()) {
  const path = join(target, name + '.glb');
  const mesh = readMesh(join(source, 'models', dir, 'opt_10k.glb'));
  const bound = readMesh(path);
  const a = mesh.g.attributes.uv.array,
    b = bound.g.attributes.uv.array;
  if (
    a.length !== b.length ||
    !a.every((x, i) => x === b[i]) ||
    mesh.g.index.count !== bound.g.index.count ||
    !mesh.g.index.array.every((x, i) => x === bound.g.index.array[i])
  )
    throw Error(name + ' has a different UV layout');
  const sheet = join(source, 'source_sheets', dir + '.jpg');
  const { width, height } = await sharp(sheet).metadata();
  if (width !== (id === 4 ? 1536 : 1774) || height !== (id === 4 ? 1024 : 887))
    throw Error(name + ' landmark dimensions changed');
  const texture = await project(id, mesh, sheet);
  outputs.push([path, patchAlbedo(readFileSync(path), texture)]);
  console.log(name, texture.length, 'bytes');
}
for (const [path, bytes] of outputs) writeFileSync(path, bytes);
