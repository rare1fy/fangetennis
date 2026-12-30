import { expect, it } from 'vitest';
import { pairs } from '../src/core/data';
import { flightRatio, ramp } from '../src/core/flight';

it('builds speed smoothly on every ordered fusion without changing the vertical strike clock', () => {
  for (const combo of Object.keys(pairs)) {
    const [element, mix] = combo.split('').map(Number);
    for (const united of [false, true]) {
      for (const iceCut of combo.includes('2') ? [0.29, 0.34, 0.58, 0.64] : [0]) {
        const finisher = united ? element : -1;
        const shot = { element, mix, combo, united, finisher, iceCut, iceFast: iceCut < 0.5 };
        for (const net of [0.25, 0.35, 0.5, 0.65, 0.75]) {
          const label = JSON.stringify({ ...shot, net });
          const steps = 500;
          let r = 0, speed = 0, first = 0, smallestStep = Infinity, largestStep = 0;
          for (let i = 1; i <= steps && r < 1; i++) {
            const next = flightRatio(shot, i / steps, net);
            const v = (next - r) * steps;
            if (i === 1) first = v;
            else {
              smallestStep = Math.min(smallestStep, v - speed);
              largestStep = Math.max(largestStep, v - speed);
            }
            speed = v;
            r = next;
          }
          expect(r, label).toBeGreaterThanOrEqual(1 - 1e-10);
          expect(first, label).toBeGreaterThanOrEqual(0.94);
          expect(smallestStep, label).toBeGreaterThan(-1e-9);
          expect(largestStep * steps, label).toBeLessThan(5.1);
          if (finisher === 1) expect(speed, label).toBeCloseTo(1, 8);
          else expect(speed, label).toBeGreaterThan(first + 0.08);
        }
      }
    }
  }
});

it('applies the charged net and equipment once at the crossing after the pre-net boosts', () => {
  const net = 0.76;
  const shot = { element: -1, finisher: -1, jet10: 0.18, flashStep: true };
  const boosted = { ...shot, netJet: 0.36, gearJet: 0.38 };
  for (const t of [0.58, 0.7, 0.72, 0.79]) {
    const base = flightRatio(shot, t, net);
    const court = base + 0.36 * ramp(base, net + 0.04, 0.04);
    expect(flightRatio(boosted, t, net)).toBeCloseTo(court + 0.38 * ramp(court, net + 0.065, 0.065), 9);
  }
  expect(flightRatio(boosted, 0.72, net)).toBeGreaterThan(flightRatio(shot, 0.72, net));
});
