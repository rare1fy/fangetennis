import { expect, it, vi } from 'vitest';
import { screenFrame } from '../src/ui/backdrop';
import { Paint } from '../src/ui/paint';
import { drawScenery } from '../src/ui/scenery';

const image = { width: 1080, height: 1920 } as HTMLImageElement;

function render(w: number, h: number, cap: number, inset = 0) {
  const frame = screenFrame(w, h, 0, 0, inset);
  const drawImage = vi.fn();
  const p = new Paint({ drawImage } as unknown as CanvasRenderingContext2D, {}, null, 0, false, 0, frame);
  drawScenery(p, image, [[0, frame.top], [745, 533], [1600, frame.top + frame.height]], cap, 0.4);
  return { calls: drawImage.mock.calls, frame };
}

it.each([640, 800])('keeps native width and counter height on a 360 × %i phone', h => {
  const { calls, frame } = render(360, h, 247);
  expect(calls).toHaveLength(2);
  expect(calls[0].slice(1, 8)).toEqual([0, 0, 1080, 894, 0, frame.top, 900]);
  expect(calls[1].slice(1, 8)).toEqual([0, 894, 1080, 1026, 0, 533, 900]);
});

it.each([[728, 800, 247, 0], [1280, 720, 315, 0], [728, 800, 260, 36]])(
  'covers %i × %i using full side artwork, including asymmetric safe areas',
  (w, h, cap, inset) => {
    const { calls, frame } = render(w, h, cap, inset);
    expect(calls).toHaveLength(6);
    const [middle, left, right] = calls;
    for (const call of calls) {
      expect(call[3]).toBeGreaterThanOrEqual(image.width * .2);
      expect(call[1]).toBeGreaterThanOrEqual(0);
      expect(call[1] + call[3]).toBeLessThanOrEqual(image.width);
    }
    expect(left[5]).toBeLessThanOrEqual(frame.left + .001);
    expect(right[5] + right[7]).toBeGreaterThanOrEqual(frame.left + frame.width - .001);
    expect(left[7]).toBeLessThanOrEqual(cap * 1.2);
    expect(left[7]).toBe(right[7]);
    expect(middle[5] + middle[7] / 2).toBeCloseTo(450);
    expect(middle[5]).toBeLessThan(left[5] + left[7]);
    expect(middle[5] + middle[7]).toBeGreaterThan(right[5]);
  },
);
