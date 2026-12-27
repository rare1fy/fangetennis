import type { Paint } from './paint';
import { mark } from './bookArt';

// First row is 1st, 2nd, 3rd. Rows two and three are the six player leagues.
export function rankIcon(p: Paint, index: number, x: number, y: number, size: number) {
  const atlas = p.art.ranks;
  if (atlas) {
    p.g.drawImage(
      atlas,
      (index % 3) * 256,
      Math.floor(index / 3) * 256,
      256,
      256,
      x - size / 2,
      y - size / 2,
      size,
      size,
    );
  } else if (index < 3) p.ink(index + 1, x, y, size * 0.56, '#fff', size * 0.8);
  else mark(p, 45, x, y, size);
}
