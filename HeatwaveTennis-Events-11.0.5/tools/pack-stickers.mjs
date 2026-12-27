// Convert two supplied 6 x 4 source sheets into a uniform runtime atlas.
// Use the transparent gutters rather than hard-cutting painted edges.
import sharp from 'sharp';
import { join } from 'node:path';
const layers = [],
  tile = 224;
for (const [page, file] of process.argv.slice(2).entries()) {
  const {
    data,
    info: { width: w, height: h, channels },
  } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  if (channels !== 4) throw new Error('RGBA required');
  const cell = Array.from({ length: 24 }, () => []),
    seen = new Uint8Array(w * h);
  const visit = (i, q) => {
    if (i >= 0 && i < seen.length && !seen[i] && data[i * 4 + 3] >= 65) {
      q.push(i);
      seen[i] = 1;
    }
  };
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || data[i * 4 + 3] < 65) continue;
    const q = [];
    visit(i, q);
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    for (let j = 0; j < q.length; j++) {
      const n = q[j],
        x = n % w,
        y = Math.floor(n / w);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      if (x) visit(n - 1, q);
      if (x < w - 1) visit(n + 1, q);
      visit(n - w, q);
      visit(n + w, q);
    }
    if (q.length < 35) continue;
    const col = Math.floor(((x0 + x1) * 3) / w),
      row = Math.floor(((y0 + y1) * 2) / h);
    if (x1 - x0 < (1.4 * w) / 6) cell[row * 6 + col].push(q);
    else {
      // White die cuts can touch. Find a minimum alpha seam for each joined pair.
      let rest = q;
      const start = Math.round((x0 * 6) / w),
        end = Math.round(((x1 + 1) * 6) / w);
      for (let k = start + 1; k < end; k++) {
        const mid = Math.floor((w * k) / 6),
          back = [],
          limit = 62;
        let prev = new Float64Array(limit * 2 + 1);
        for (let y = y0; y <= y1; y++) {
          const next = prev.slice(),
            indices = new Int16Array(prev.length);
          for (let j = 0; j < prev.length; j++) {
            const offset = 4 * (y * w + mid + j - limit);
            let from = j;
            for (let a = Math.max(j - 2, 0); a <= Math.min(prev.length - 1, j + 2); a++) {
              if (prev[a] + Math.abs(a - j) < prev[from] + Math.abs(from - j)) from = a;
            }
            indices[j] = from;
            next[j] =
              prev[from] +
              Math.abs(j - from) +
              0.03 * Math.abs(j - limit) +
              data[offset + 3] * (1 + (255 - data[offset + 1]) / 14);
          }
          back.push(indices);
          prev = next;
        }
        let a = prev.indexOf(Math.min(...prev));
        const seam = [];
        for (let y = y1; y >= y0; y--) {
          seam[y] = mid + a - limit;
          a = back[y - y0][a];
        }
        const left = [],
          right = [];
        for (const n of rest) (n % w < seam[Math.floor(n / w)] ? left : right).push(n);
        cell[row * 6 + k - 1].push(left);
        rest = right;
      }
      cell[row * 6 + end - 1].push(rest);
    }
  }
  for (let id = 0; id < 24; id++) {
    const points = cell[id].flat();
    if (points.length < 12000) continue;
    let l = w,
      r = 0,
      t = h,
      b = 0;
    for (const n of points) {
      l = Math.min(l, n % w);
      r = Math.max(r, n % w);
      t = Math.min(t, Math.floor(n / w));
      b = Math.max(b, Math.floor(n / w));
    }
    const width = r - l + 1,
      height = b - t + 1;
    const buf = Buffer.alloc(width * height * 4);
    for (const n of points) {
      const j = (Math.floor(n / w) - t) * width + (n % w) - l;
      data.copy(buf, 4 * j, n * 4, n * 4 + 4);
    }
    const input = await sharp(buf, { raw: { width, height, channels: 4 } })
      .resize(tile - 6, tile - 6, { fit: 'contain', background: '#00000000' })
      .extend({ top: 3, bottom: 3, left: 3, right: 3, background: '#00000000' })
      .png()
      .toBuffer();
    layers.push({ input, left: (id % 6) * tile, top: (Math.floor(id / 6) + page * 4) * tile });
  }
}
if (layers.length !== 48) throw Error('Expected 48 emotes, found ' + layers.length);
await sharp({ create: { width: 6 * tile, height: 8 * tile, channels: 4, background: '#00000000' } })
  .composite(layers)
  .png()
  .toFile(join('src', 'assets', 'stickers.png'));
