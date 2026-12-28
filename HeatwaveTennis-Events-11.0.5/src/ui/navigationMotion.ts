import type { Paint } from './paint';
import type { Page } from './types';

// Normalized remaining travel, with one small recoil and a finite settle time.
export function settle(ms: number, duration = 245) {
  if (ms <= 0) return 1;
  if (ms >= duration) return 0;
  const u = 1 - ms / duration;
  return u * u * (2.55 * u - 1.55);
}

export function sweepDirection(from: Page, to: Page, back: boolean) {
  // The player and their shadow travel between these two views without a cut.
  if (from === to || (from === 'pick' && to === 'base') || (from === 'base' && to === 'pick')) return 0;
  return back ? -1 : 1;
}

export const sweepDuration = (direction: number) => direction > 0 ? 450 : 380;

// Canvas-only hosts can spend a whole transition compiling the destination's
// first frame. Keep consecutive positions visible without delaying game time.
export function sweepStep(age: number, gap: number) {
  return gap > 1000 ? Infinity : age + Math.min(100, Math.max(0, gap));
}

/** Shared artwork for the browser compositor and the native canvas fallback. */
export function drawSweep(p: Paint, top: number, height: number, direction: number) {
  const { g } = p;
  const paint = direction > 0 ? '#00deff' : '#3fffd8';
  g.save();
  g.transform(1, 0, -0.15, 1, 0, 0);
  p.rect(-440, top, 445, height, p.grad(-440, 0, 5, 0, '#004add00', '#064cb795', '#00b9ffcf'));
  p.rect(-91, top, 8, height, '#ffffff91');
  p.rect(-66, top, 54, height, paint + 'dd');
  p.rect(-12, top, 12, height, '#fff');
  p.rect(9, top, 5, height, paint);
  g.restore();

  g.save();
  g.rotate(-0.34);
  p.shape([[-377, 8], [-8, -42], [3, 41]], p.grad(-377, 0, 0, 0, '#e0ff0000', '#efff4cbd', '#fffde0'));
  for (let i = 0; i < 5; i++) {
    const dy = (i % 2 ? -1 : 1) * (46 + i * 13);
    const end = -16 - (i * 53) % 121;
    p.shape([[end - 107, dy], [end, dy - 3], [end, dy + 3]], i % 2 ? '#fff' : '#ffff7a');
  }
  p.circle(0, 0, 48, '#fff', '#062463', 5);
  if (p.art.islandUI) g.drawImage(p.art.islandUI, 400, 1050, 90, 90, -47, -47, 94, 94);
  else {
    p.circle(0, 0, 44, '#cbef28');
    g.clip();
    for (const y of [-63, 63]) p.circle(0, y, 48, '#00000000', '#fff', 7);
  }
  g.restore();
}

export function courtSweep(p: Paint, direction: number, age = p.elapsed) {
  const duration = sweepDuration(direction);
  if (!direction || !p.motion || age >= duration) return;
  const { g, view } = p;
  const u = age / duration;
  const x = view.width * (0.12 + 1.12 * u);
  const y = view.height * (0.65 - 0.32 * u - 0.05 * Math.sin(u * Math.PI));
  g.save();
  g.translate(direction > 0 ? view.left : view.left + view.width, view.top);
  g.scale(direction, 1);
  g.translate(x, y);
  g.globalAlpha = Math.min(1, (1 - u) * 3.5);
  drawSweep(p, -y, view.height, direction);
  g.restore();
}

export function tapPulse(p: Paint, x: number, y: number, age: number, held: boolean) {
  if (!p.motion || age < 0 || age >= 240) return;
  const g = p.g;
  const u = age / 240;
  const rise = 1 - (1 - u) ** 3;
  const size = held ? 23 + 28 * rise : 27 + 56 * rise;
  g.save();
  g.translate(x, y);
  g.globalAlpha = (1 - u) ** 1.6;
  p.circle(0, 0, size, '#fffac423', '#fff', 7 - 5 * u);
  if (!held) {
    g.rotate(0.24 * rise);
    for (let i = 0; i < 8; i++) {
      const length = (i % 2 ? 16 : 33) * (1 - u);
      const d = size + rise * (i % 2 ? 19 : 7);
      p.shape([[d, -5], [d + length, 0], [d, 5]], i % 2 ? '#fff' : '#ffef74');
      g.rotate(Math.PI / 4);
    }
  }
  g.restore();
}
