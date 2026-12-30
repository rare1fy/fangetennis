import type { Paint } from '../ui/paint';
import { gearTier } from './gear';
export const gradeColors = ['#a7ff86', '#8bfbff', '#f0a6ff'];
const palettes = [
  ['#e8ffb2', '#71f284', '#22b570', '#057965', '#064746'],
  ['#cafbff', '#19dfff', '#1483f9', '#244ac4', '#0c2379'],
  ['#ffe5ff', '#fa97ff', '#a949fc', '#6b24c2', '#431083'],
  ['#d4e5fe', '#7aaddf', '#286bb4', '#153a70', '#092048'],
];
function star(p: Paint, x: number, y: number, r: number) {
  p.shape(
    [
      [x, y - r],
      [x + r * 0.24, y - r * 0.24],
      [x + r * 0.75, y],
      [x + r * 0.24, y + r * 0.24],
      [x, y + r],
      [x - r * 0.24, y + r * 0.24],
      [x - r * 0.75, y],
      [x - r * 0.24, y - r * 0.24],
    ],
    '#fff7fd',
  );
}

/** Inventory, player picker and chest rewards share the exact same renderer.
 * The optional source tile is used for full-resolution 512px PNG exports. */
export function gearIcon(
  p: Paint,
  id: number,
  x: number,
  y: number,
  size: number,
  source?: CanvasImageSource,
) {
  const g = p.g;
  const tier = gearTier(id),
    row = palettes[tier] || palettes[3];
  g.save();
  g.translate(x, y);
  g.scale(size / 128, size / 128);
  p.panel(2.5, 6, 123, 119.5, 23, row[4], '#031434', 4);
  p.panel(2.5, 2.5, 123, 118, 23, p.grad(0, 0, 0, 120, row[0], row[1], row[3], row[1]), '#051435', 4);
  p.panel(6.5, 6, 115, 111, 19, p.grad(0, 0, 0, 112, row[2], row[1], row[2], row[3]), '#f7ffff8a', 1.2);
  p.panel(10, 9.5, 108, 104, 16, p.grad(20, 4, 40, 112, row[3], row[2], row[3], row[4]), row[4], 2);
  g.save();
  g.clip();
  if (tier >= 1) {
    const t = p.motion && tier === 2 ? (p.now * 0.00029 + (id % 10) * 0.131) % 1 : 0.36;
    const x = tier === 2 ? t * 360 - 80 : 82;
    p.rect(
      9,
      9,
      110,
      107,
      p.grad(x - 64, 18, x, 59, '#ffffff00', '#ffffff1c', '#ffffff66', '#ffffff16', '#ffffff00'),
    );
    p.shape(
      [
        [8, 9],
        [72, 8],
        [9, 75],
      ],
      '#e5ffff14',
    );
  }
  if (tier === 2) {
    const b = p.motion ? Math.sin(p.now * 0.0045 + id * 0.67) : 0.4;
    star(p, 24, 28, 7 + b * 1.2);
    star(p, 37, 20, 3.5);
    star(p, 101, 93, 7 - b * 1.2);
  }
  g.restore();
  p.panel(10.5, 10, 107, 103, 15, '#ffffff00', '#ffffff4a', 1);
  if (id >= 0 && (source || p.art.gear)) {
    // Artwork already includes 10.16% transparent space on each side.
    const icon = id % 30,
      side = id % 3 === 0 ? 119 : id % 3 === 1 ? 104 : 116;
    const dx = (128 - side) * 0.5,
      dy = (123 - side) * 0.5;
    if (source) g.drawImage(source, dx, dy, side, side);
    else g.drawImage(p.art.gear, (icon % 6) * 256, Math.floor(icon / 6) * 256, 256, 256, dx, dy, side, side);
  } else if (id < 0) {
    p.ink('＋', 64, 55, 62, '#bcdbff');
  }
  g.restore();
}
