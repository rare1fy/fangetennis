import { expect, it } from 'vitest';
import { bounceRatio, tapeHeight } from '../src/core/flight';
import { frameImpact, impactAge } from '../src/present/motion';

it('separates ultimate wind-up from the actual strike, including network hold time', () => {
  for (const stop of [0.08, 0.14, 0.16, 0.23]) {
    const b = { force: 4, cutIn: true, stop, to: 1, age: 0 };
    expect(impactAge(b, stop / 2)).toBeLessThan(0);
    expect(frameImpact(b, stop / 2, 'live', true).zoom).toBe(1);
    expect(impactAge(b, 0)).toBe(0);
    expect(frameImpact(b, 0, 'live', true).zoom).toBeCloseTo(1.045);
    expect(frameImpact(b, 0, 'live', false).zoom).toBe(1);
  }
  expect(impactAge({ force: 3, stop: 0.026, to: 0 }, 0.026)).toBe(0);
});

it('keeps both bounce points and carries momentum forward without a stop', () => {
  for (const carry of [0, 0.3, 0.62, 0.75]) {
    expect(bounceRatio(0, carry)).toBe(0);
    expect(bounceRatio(1, carry)).toBe(1);
    expect(bounceRatio(0.1, carry)).toBeGreaterThanOrEqual(0.1);
    for (let i = 1; i <= 120; i++)
      expect(bounceRatio(i / 120, carry)).toBeGreaterThan(bounceRatio((i - 1) / 120, carry));
  }
});

it('scales the ice rebound to the time left after impact at both ends', () => {
  for (const side of [-1, 1]) {
    const peaks = [];
    for (const duration of [0.55, 0.78, 1.1]) {
      const b = {
        x: 0,
        z: 8 * side,
        h: 1.2,
        sh: 1.2,
        sx: 0,
        sz: 8 * side,
        tx: 2,
        tz: -1.95 * side,
        to: 0,
        finisher: 2,
        duration,
      };
      const net = 8 / 9.95;
      expect(tapeHeight(b, 0, net)).toBeCloseTo(b.sh);
      expect(tapeHeight(b, net, net)).toBeCloseTo(1.08);
      expect(tapeHeight(b, 1, net)).toBeCloseTo(0);
      const arc = Array.from({ length: 101 }, (_, i) => tapeHeight(b, net + ((1 - net) * i) / 100, net));
      const peak = Math.max(...arc);
      peaks.push(peak);
      expect(peak).toBeGreaterThan(1.61);
      expect(peak).toBeLessThan(2.1);
      expect(arc.filter((h, i) => h > arc[i - 1] && h > arc[i + 1])).toHaveLength(1);
    }
    expect(peaks[0]).toBeLessThan(peaks[1]);
    expect(peaks[1]).toBeLessThan(peaks[2]);
  }
});
