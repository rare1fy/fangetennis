import { afterEach, expect, it, vi } from 'vitest';
import { createPlatform } from '../src/platform';
import { chestSeconds } from '../src/core/islandTour';

vi.mock('../src/platform/mini', () => ({
  mini: {
    createCanvas: () => ({}),
    getWindowInfo: () => ({windowWidth:360, windowHeight:640, pixelRatio:2}),
    onShow: vi.fn(), onHide: vi.fn(), onWindowResize: vi.fn(),
    onTouchStart: vi.fn(), onTouchEnd: vi.fn(), onTouchMove: vi.fn(), onTouchCancel: vi.fn(),
  },
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const epoch = 1_800_000_000_000;
it.each([3600,86400])('continues the in-game frame clock across a %i-second wall clock correction', seconds => {
  const date = vi.spyOn(Date, 'now').mockReturnValue(epoch);
  const platform = createPlatform();
  expect(platform.now()).toBe(0);
  date.mockReturnValue(epoch+1473);
  const entered = platform.now();
  expect(entered).toBe(1473);
  // A downward correction cannot close the sheet guard early or keep it locked for hours.
  const corrected = epoch+1473-seconds*1000;
  date.mockReturnValue(corrected);
  expect(platform.now()).toBe(entered);
  expect(platform.now()).toBe(entered);
  date.mockReturnValue(corrected+241);
  expect(platform.now()-entered).toBe(241);
  expect(chestSeconds({items:[1], readyAt: corrected+10241})).toBe(10);
  platform.dispose();
});

it('uses the same elapsed milliseconds for frame callbacks and direct reads after a correction', () => {
  const date = vi.spyOn(Date, 'now').mockReturnValue(epoch);
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(456789000); return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const platform = createPlatform();
  const observed:number[] = [];
  for (const ms of [16,32,49,48,64,65,990]) {
    date.mockReturnValue(epoch+ms);
    platform.raf(at=>observed.push(at));
    expect(platform.now()).toBe(observed[observed.length-1]);
  }
  expect(observed).toEqual([16,32,49,49,65,66,991]);
  platform.dispose();
});
