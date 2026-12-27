import sharp from 'sharp';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { atlasFiles } from '../art-source/atlas.mjs';

const { source, dir, review, check, finish } = await atlasFiles('ranks');
const names = ['金牌', '银牌', '铜牌', '青铜新秀', '白银选手', '黄金精英', '铂金高手', '钻石大师', '热浪传奇'];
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
  assert.equal(boxes.length, height > 900 ? 6 : 3);
  return boxes
    .sort(
      (a, b) => Math.floor((a.ymin + a.ymax) / 1024) - Math.floor((b.ymin + b.ymax) / 1024) || a.xmin - b.xmin,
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

const layers = [];
for (let sheet = 0; sheet < 2; sheet++) {
  const {
    data,
    info: { width, height, channels },
  } = await sharp(source(sheet))
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(channels, 4);
  const pieces = extractTiles(data, width, height);
  for (let j = 0; j < pieces.length; j++) {
    const id = sheet * 3 + j,
      name = names[id];
    const tile = await pieces[j].resize(512, 512, { fit: 'contain', background: '#00000000' }).png().toBuffer();
    const png = await sharp(tile)
      .resize(468, 468)
      .extend({ left: 22, top: 22, right: 22, bottom: 22, background: '#00000000' })
      .png()
      .toBuffer();
    if (!check) await sharp(png).toFile(resolve(dir, id + 1 + '-' + name + '.png'));
    layers.push({
      input: await sharp(png).resize(256).png().toBuffer(),
      left: (id % 3) * 256,
      top: Math.floor(id / 3) * 256,
    });
  }
}
const atlas = await sharp({ create: { width: 768, height: 768, channels: 4, background: '#00000000' } })
  .composite(layers)
  .png()
  .toBuffer();
await finish(atlas);
if (!check) await sharp(atlas).flatten({ background: '#1157b5' }).png().toFile(resolve(review, '奖牌与六段位.png'));
