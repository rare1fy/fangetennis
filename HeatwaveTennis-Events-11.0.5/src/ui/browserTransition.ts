import { Paint } from './paint';
import { drawSweep, sweepDuration } from './navigationMotion';
import type { Images } from './types';

/**
 * A single cached sprite moves independently of the game's WebGL frame
 * rate. It has no input surface and never reads back the game framebuffer.
 */
export function browserTransition(display: HTMLElement, art: Images) {
  if (typeof display.animate !== 'function' || !display.parentNode) return;
  const sheet = document.createElement('canvas');
  sheet.width = 720;
  sheet.height = 1600;
  const g = sheet.getContext('2d');
  if (!g) return;
  const brush = new Paint(g, art, null);
  sheet.setAttribute('aria-hidden', 'true');
  sheet.style.cssText = 'pointer-events:none;position:fixed;top:-25%;left:0;width:auto;height:150%;' +
    'transform-origin:80% 50%;z-index:1;will-change:transform,opacity';
  let flight: Animation | undefined, reveal: Animation | undefined;
  let painted = 0, slow = false, waiting = 0;
  function clear() {
    if (waiting) cancelAnimationFrame(waiting);
    waiting = 0;
    if (flight) {
      flight.onfinish = null;
      flight.cancel();
      flight = undefined;
      sheet.remove();
    }
    reveal?.cancel();
    reveal = undefined;
  }
  function play(direction: number, motion: boolean, gap: number) {
    clear();
    if (!direction) return true;
    slow = gap > 70;
    try {
      // Fade in the new page itself. Keep the reduced variant stationary.
      reveal = display.animate([{ opacity: motion ? 0.52 : 0.83 }, { opacity: 1 }],
        { duration: motion ? 310 : 135, easing: 'ease-out' });
      if (!motion) return true;
      if (painted !== direction) {
        g.clearRect(0, 0, sheet.width, sheet.height);
        g.save();
        g.translate(576, 800);
        drawSweep(brush, -800, 1600, direction);
        g.restore();
        painted = direction;
      }
      const pose = (x: number, y: number, opacity: number, offset: number) => ({
        transform: 'translate3d(calc(' + (direction > 0 ? x : 100 - x) +
          'vw - 80%),' + y + '%,0) scaleX(' + direction + ')',
        opacity, offset,
      });
      display.parentNode!.appendChild(sheet);
      flight = sheet.animate([
        pose(12, 10, 1, 0), pose(41, 2, 1, 0.25), pose(72, -5, 1, 0.52),
        pose(98, -9, 0.95, 0.75), pose(124, -11, 0, 1),
      ], { duration: sweepDuration(direction), fill: 'both' });
      flight.onfinish = clear;
      // On a slow GPU, submitting the new WebGL scene can occupy the whole
      // animation interval. Present the first pose, let the render queue drain,
      // then start the compositor clock. A new tap cancels this wait.
      flight.pause();
      reveal.pause();
      let last = performance.now(), age = 0, ready = 0;
      const start = () => {
        waiting = 0;
        if (!flight || !reveal) return;
        const now = performance.now();
        const dt = now - last;
        last = now;
        if (dt > 70) slow = true;
        ready = dt < 48 ? ready + 1 : 0;
        age += Math.min(dt, 54);
        if (age >= sweepDuration(direction)) {
          reveal.finish();
          flight.finish();
          return;
        }
        flight.currentTime = age;
        reveal.currentTime = Math.min(age, 310);
        if (ready >= 3) {
          flight.play();
          if (age < 310) reveal.play();
        } else waiting = requestAnimationFrame(start);
      };
      waiting = requestAnimationFrame(start);
      return true;
    } catch {
      clear();
      sheet.remove();
      return false;
    }
  }
  function yieldFrame(gap: number) {
    if (waiting) return true;
    if (!flight || flight.playState !== 'running') return false;
    // Let the compositor present the flight instead of queuing expensive
    // idle WebGL draws behind it. Input and matches always render immediately.
    if (gap > 70) slow = true;
    return slow;
  }
  return { play, clear, yieldFrame };
}
