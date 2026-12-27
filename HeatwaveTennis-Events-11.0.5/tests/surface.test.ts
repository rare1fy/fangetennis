import { expect, it } from 'vitest';
import { courtBudget, resolution, viewport } from '../src/present/surface';
import { screenFrame } from '../src/ui/backdrop';

const phone = { width: 1170, height: 2532, safeTop: 145, safeBottom: 89 };

it('preserves native 3x pixels in the player showcase and HD court, without double-counting DPR', () => {
  for (const budget of [resolution.showcase, courtBudget('高清', false)]) {
    expect(viewport(phone, budget)).toEqual({ bufferW: 1170, bufferH: 2532, w: 1170, h: 2080, x: 0, y: 198 });
  }
  expect(viewport({ ...phone, width: 1440, height: 3200 }, resolution.showcase).w).toBe(1440);
  expect(viewport(phone, courtBudget('自动', false)).w).toBe(900);
  expect(viewport(phone, courtBudget('自动', true)).w).toBe(540);
  expect(viewport(phone, courtBudget('流畅', false)).w).toBe(540);
});

it('does not supersample small phones or exceed a low renderbuffer limit', () => {
  for (const budget of Object.values(resolution)) {
    const small = { width: 390, height: 844, safeTop: 88, safeBottom: 34 };
    expect(viewport(small, budget)).toMatchObject({ bufferW: 390, bufferH: 844 });
    expect(viewport(phone, budget, 2048).bufferH).toBeLessThanOrEqual(2048);
  }
});

it.each([
  [390, 844, 88, 34],
  [1170, 2532, 145, 89],
  [1440, 3200, 140, 84],
  [2048, 2732, 35, 25],
  [1920, 1080, 0, 0],
  [3840, 2160, 0, 0],
  [7680, 2160, 0, 0],
  [917, 1737, 137, 66],
])(
  'keeps controls within a framebuffer pixel of the actor at %i × %i',
  (width, height, safeTop, safeBottom) => {
    const screen = screenFrame(width, height, safeTop, safeBottom);
    for (const budget of Object.values(resolution)) {
      const v = viewport({ width, height, safeTop, safeBottom }, budget);
      expect(v.bufferW * v.bufferH).toBeLessThanOrEqual(budget.pixels);
      expect(Math.max(v.bufferW, v.bufferH)).toBeLessThanOrEqual(4096);
      expect(v.w).toBeLessThanOrEqual(budget.width);
      expect(v.x).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.x + v.w).toBeLessThanOrEqual(v.bufferW);
      expect(v.y + v.h).toBeLessThanOrEqual(v.bufferH);
      for (const [x, y] of [
        [0, 0],
        [450, 800],
        [714, 1505],
        [900, 1600],
      ]) {
        const dx = v.x + (x / 900) * v.w - ((x - screen.left) / screen.width) * v.bufferW;
        const dy = v.bufferH - v.y - (1 - y / 1600) * v.h - ((y - screen.top) / screen.height) * v.bufferH;
        expect(Math.abs(dx)).toBeLessThan(1);
        expect(Math.abs(dy)).toBeLessThan(1);
      }
    }
  },
);
