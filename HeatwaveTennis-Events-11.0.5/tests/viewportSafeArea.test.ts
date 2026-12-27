import { describe, expect, it, vi } from 'vitest';
import { layoutMetrics } from '../src/platform/layout';
import { viewport, resolution } from '../src/present/surface';
import { screenFrame } from '../src/ui/backdrop';
import { Paint } from '../src/ui/paint';

describe('safe controls and court projection', () => {
  it.each([
    [375, 667, 0, 32, 0, 20],
    [450, 800, 0, 0, 0, 0],
    [1080, 1922, 0, 0, 0, 0],
    [360, 820, 0, 0, 0, 0],
    [390, 844, 0, 88, 0, 34],
    [1170, 2532, 48, 141, 12, 102],
    [1024, 1366, 37, 32, 0, 21],
  ])('aligns a %i × %i display with the four safe edges', (w, h, left, top, right, bottom) => {
    const f = screenFrame(w, h, top, bottom, left, right);
    const a = layoutMetrics(w, h, top, bottom, left, right);
    expect(a.edge).toBeLessThanOrEqual(135);
    expect(a.scale * (0 - f.left)).toBeGreaterThanOrEqual(left - 0.001);
    expect(a.scale * (900 - f.left)).toBeLessThanOrEqual(w - right + 0.001);
    expect(a.scale * (-a.edge - f.top)).toBeGreaterThanOrEqual(top - 0.001);
    expect(a.scale * (1600 + a.edge - f.top)).toBeLessThanOrEqual(h - bottom + 0.001);
    const v = viewport(
      { width: w, height: h, safeTop: top, safeBottom: bottom, safeLeft: left, safeRight: right },
      resolution.auto,
    );
    expect(Math.abs(v.x - ((0 - f.left) * v.bufferW) / f.width)).toBeLessThan(1);
    expect(Math.abs(v.bufferH - v.y - v.h + (f.top * v.bufferH) / f.height)).toBeLessThan(1);
  });

  it('moves press feedback and hit boxes together and restores the group offset', () => {
    const g = { save: vi.fn(), restore: vi.fn(), translate: vi.fn() } as unknown as CanvasRenderingContext2D;
    const p = new Paint(g, {}, [85, -60], 0, false, 0, screenFrame(360, 820, 0, 0));
    expect(p.edge).toBe(135);
    p.shiftY(-p.edge, () => expect(p.hit(32, 28, 110, 105, () => {})).toBe(true));
    p.shiftY(p.edge, () => p.hit(25, 1400, 318, 150, () => {}));
    p.hit(80, 800, 110, 110, () => {});
    expect(p.targets.map(({ y }) => y)).toEqual([-107, 1535, 800]);
    expect(g.restore).toHaveBeenCalledTimes(2);
  });

  it('reserves the mini game capsule once and keeps touch coordinates aligned after resize', async () => {
    const events: Record<string, (event: unknown) => void> = {};
    const host = {
      createCanvas: () => ({}),
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 3,
        statusBarHeight: 47,
        safeArea: { top: 47, bottom: 810, left: 12, right: 386 },
      }),
      getMenuButtonBoundingClientRect: vi.fn(() => ({ bottom: 88 })),
    };
    const on = (event: string) => (cb: (value: unknown) => void) => {
      events[event] = cb;
    };
    for (const event of [
      'TouchStart',
      'TouchMove',
      'TouchEnd',
      'TouchCancel',
      'Hide',
      'Show',
      'WindowResize',
    ])
      Object.assign(host, { ['on' + event]: on(event) });
    vi.stubGlobal('wx', host);
    vi.resetModules();
    try {
      const { createPlatform } = await import('../src/platform');
      const platform = createPlatform(),
        resize = vi.fn(),
        pointer = vi.fn();
      platform.onResize(resize);
      platform.onPointer(pointer);
      expect(resize).toHaveBeenLastCalledWith(1170, 2532, 264, 102, 36, 12);
      const a = layoutMetrics(1170, 2532, 264, 102, 36, 12);
      const tap = (x: number, y: number) =>
        events.TouchStart({
          changedTouches: [{ identifier: 1, clientX: x, clientY: y }],
        });
      tap(325, 72);
      expect(pointer).not.toHaveBeenCalled();
      tap((a.x + 84 * a.scale) / 3, (a.y + (45 - a.edge) * a.scale) / 3);
      expect(pointer.mock.calls[0][1]).toBeCloseTo(84);
      expect(pointer.mock.calls[0][2]).toBeCloseTo(45 - a.edge);
      host.getMenuButtonBoundingClientRect.mockImplementation(() => {
        throw Error('not ready');
      });
      events.WindowResize({});
      expect(pointer.mock.calls[1][0]).toBe('cancel');
      expect(resize).toHaveBeenLastCalledWith(1170, 2532, 261, 102, 36, 12);
      platform.dispose();
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
