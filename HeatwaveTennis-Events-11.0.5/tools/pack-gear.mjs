// Pack five imagegen-authored transparent PNG sheets. Keep the raster art and
// string alpha, isolate the six connected silhouettes, and add safe margins.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { atlasFiles } from '../art-source/atlas.mjs';

const { source, dir, review, check, finish } = await atlasFiles('gear');
const titles = [
  '香蕉风暴',
  '幻影戏法',
  '熔岩爆破',
  '磁力核心',
  '雷霆闪步',
  '极寒领域',
  '幸运小丑',
  '黑洞引力',
  '不死凤凰',
  '星辰复制',
];

const layers = [],
  full = [];
const rows = ['图标,画布,左留边,上留边,右留边,下留边,内部透明网孔'];
function interior(data) {
  // Each closed transparent island inside strings is an actual hole in the alpha channel.
  const n = 512 * 512,
    seen = new Uint8Array(n),
    q = new Int32Array(n);
  let holes = 0;
  for (let i = 0; i < n; i++) {
    if (seen[i] || data[i * 4 + 3]) continue;
    let head = 0,
      tail = 0;
    seen[i] = 1;
    q[tail++] = i;
    while (head < tail) {
      const u = q[head++];
      for (const v of [u + 1, u - 1, u + 512, u - 512]) {
        if (v < 0 || v >= n || seen[v] || data[v * 4 + 3]) continue;
        q[tail++] = v;
        seen[v] = 1;
      }
    }
    if (tail > 12 && tail < 800) holes++;
  }
  return holes;
}

function extractTiles(raw, width, height) {
  const n = width * height,
    mask = new Int32Array(n),
    q = new Int32Array(n);
  const boxes = [];
  let label = 0;
  for (let i = 0; i < n; i++) {
    if (mask[i] || raw[i * 4 + 3] < 30) continue;
    let head = 0,
      tail = 0;
    mask[i] = ++label;
    q[tail++] = i;
    let xmin = width,
      ymin = height,
      xmax = 0,
      ymax = 0;
    while (head < tail) {
      const u = q[head++],
        x = u % width,
        y = Math.floor(u / width);
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
      for (const v of [u + 1, u - 1, u + width, u - width]) {
        if (v < 0 || v >= n || mask[v] || raw[v * 4 + 3] < 30) continue;
        mask[v] = label;
        q[tail++] = v;
      }
    }
    if (tail > 10000) boxes.push({ xmin, xmax, ymin, ymax, label, count: tail });
  }
  assert.equal(boxes.length, 6);
  return boxes
    .sort(
      (a, b) =>
        Math.floor((a.ymin + a.ymax) / height) - Math.floor((b.ymin + b.ymax) / height) || a.xmin - b.xmin,
    )
    .map(({ xmin, xmax, ymin, ymax, label }) => {
      const w = xmax - xmin + 1,
        h = ymax - ymin + 1;
      const tile = Buffer.alloc(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y + ymin) * width + x + xmin,
            k = (y * w + x) * 4;
          if (mask[i] && mask[i] !== label) continue;
          for (let j = 0; j < 3; j++) tile[k + j] = raw[i * 4 + j];
          const alpha = raw[i * 4 + 3];
          tile[k + 3] = alpha < 62 ? 0 : alpha > 236 ? 255 : Math.round(((alpha - 62) * 255) / 174);
        }
      return sharp(tile, { raw: { width: w, height: h, channels: 4 } });
    });
}
for (let sheet = 0; sheet < 5; sheet++) {
  const {
    data,
    info: { width, height, channels },
  } = await sharp(source(sheet))
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(channels, 4);
  const pieces = extractTiles(data, width, height);
  for (let j = 0; j < 6; j++) {
    const id = sheet * 6 + j,
      s = Math.floor(id / 3),
      part = id % 3;
    const name = String(id).padStart(2, '0') + '-' + titles[s] + '-' + ['球拍', '护腕', '球鞋'][part];
    const { data: tile, info } = await pieces[j]
      .resize(408, 408, { fit: 'inside', kernel: 'lanczos3' })
      .png()
      .toBuffer({ resolveWithObject: true });
    const left = Math.floor((512 - info.width) / 2),
      top = Math.floor((512 - info.height) / 2);
    const png = await sharp({ create: { width: 512, height: 512, channels: 4, background: '#00000000' } })
      .composite([{ input: tile, left, top }])
      .png()
      .toBuffer();
    const holes = part === 0 ? interior(await sharp(png).raw().toBuffer()) : '';
    if (part === 0) assert(holes >= 30, name + ' has only ' + holes + ' open cells');
    rows.push([name, 512, left, top, 512 - left - info.width, 512 - top - info.height, holes].join(','));
    if (!check) await writeFile(resolve(dir, name + '.png'), png);
    layers.push({
      input: await sharp(png).resize(256).png().toBuffer(),
      left: (id % 6) * 256,
      top: Math.floor(id / 6) * 256,
    });
    if (!check) full.push({
      input: await sharp(png).resize(228).png().toBuffer(),
      left: (id % 6) * 228,
      top: Math.floor(id / 6) * 228,
    });
  }
}
if (!check) {
  await writeFile(resolve(review, '图标透明度验收.csv'), '\uFEFF' + rows.join('\r\n') + '\r\n');
  await sharp({ create: { width: 1368, height: 1140, channels: 4, background: '#36538b' } })
    .composite(full)
    .png()
    .toFile(resolve(review, '全部装备.png'));
}
const atlas = await sharp({ create: { width: 1536, height: 1280, channels: 4, background: '#00000000' } })
  .composite(layers)
  .png()
  .toBuffer();
await finish(atlas);
