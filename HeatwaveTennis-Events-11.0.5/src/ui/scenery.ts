import type { Paint } from './paint';

// Source and destination heights use the same 900 × 1600 design grid.
// Keep posts, palms and props close to native width. Give the extra span
// to the open water or flat shelves, preserving their vertical anchors.
export function drawScenery(
  p: Paint, src: HTMLImageElement, bands: number[][], cap: number, overlap: number,
) {
  const { left, width } = p.view;
  const span = Math.max(450 - left, left + width - 450);
  const w = src.width, h = src.height;
  const side = cap * Math.min(1.2, 1 + (span - 450) / 1300);
  const sw = w * cap / 900;
  const x = 450 - span;
  for (let i = 1; i < bands.length; i++) {
    const [a, y] = bands[i - 1], [b, z] = bands[i];
    const sy = h * a / 1600, sh = h * (b - a) / 1600;
    const dh = z - y + overlap;
    if (span <= 450) {
      p.g.drawImage(src, 0, sy, w, sh, 0, y, 900, dh);
      continue;
    }
    const inner = 2 * (span - side);
    // Underlap the caps by one design pixel to avoid fractional-zoom seams.
    const bleed = (w - 2 * sw) / inner;
    p.g.drawImage(src, sw - bleed, sy, w - 2 * sw + 2 * bleed, sh, x + side - 1, y, inner + 2, dh);
    p.g.drawImage(src, 0, sy, sw, sh, x, y, side, dh);
    p.g.drawImage(src, w - sw, sy, sw, sh, 900 - x - side, y, side, dh);
  }
}
