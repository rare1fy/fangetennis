import { expect, it } from 'vitest';
import { drift, period, screenFrame, tileSize } from '../src/ui/backdrop';

it.each([
  [390, 844, 0, 0],
  [1170, 2532, 145, 89],
  [360, 800, 82, 34],
  [480, 1056, 0, 0],
  [768, 1024, 32, 24],
  [900, 1600, 0, 0],
])('fills %i × %i and keeps the 900 × 1600 controls centered in the usable area', (w, h, t, b) => {
  const frame = screenFrame(w, h, t, b),
    scale = Math.min(w / 900, (h - t - b) / 1600);
  expect(frame.width * scale).toBeCloseTo(w);
  expect(frame.height * scale).toBeCloseTo(h);
  expect((450 - frame.left) * scale).toBeCloseTo(w / 2);
  expect((800 - frame.top) * scale).toBeCloseTo((h + t - b) / 2);
  expect(-frame.top * scale).toBeGreaterThanOrEqual(t - 0.001);
  expect((1600 - frame.top) * scale).toBeLessThanOrEqual(h - b + 0.001);
});
it('moves one whole tile every cycle without a phase jump on wrap', () => {
  for (let n = 1; n <= 10; n++) {
    const time = n * period;
    expect(drift(time - 16, true) - tileSize).toBeCloseTo(-drift(time + 16, true));
    expect(drift(time + 3200, true)).toBeCloseTo(tileSize / 4);
    expect(drift(time + 3200, false)).toBe(0);
  }
});
