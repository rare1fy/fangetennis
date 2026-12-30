import { clamp } from './data';
import type { Ball } from './types';
function easeFlight(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}
// Integral of a smooth velocity transition. No stop, teleport or speed step at the net.
function ramp(t, cut, w = 0.085) {
  const x = t - cut;
  if (x <= -w) return 0;
  if (x >= w) return x;
  const u = (x + w) / (2 * w);
  return w * u * u * u * (2 - u);
}
function progress(t, i) {
  if (i === 26) return 0.91 * t + 0.1875 * ramp(t, 0.52);
  if (i === 27) return 0.9 * t + 0.2 * ramp(t, 0.5, 0.18);
  if (i === 28) return 0.87 * t + 0.13 * t * t;
  if (i === 10) return 0.87 * t + 0.26 * ramp(t, 0.5, 0.18);
  if (i === 20) return 0.86 * t + 0.28 * ramp(t, 0.5, 0.19);
  if (i === 13) return 0.88 * t + 0.12 * t * t;
  return t;
}
export function gearFlight(p: Ball, r: number, net: number) {
  if (!p.gearJet) return r;
  return r + p.gearJet * ramp(r, net + 0.065, 0.065);
}
function flightRatio(p, t, net) {
  let r = baseFlight(p, t, net);
  if (p.finisher !== 1) {
    if (p.jet10) r += p.jet10 * ramp(t, 0.51, 0.105);
    if (p.flashStep) r += 0.18 * ramp(t, 0.62, 0.1);
  }
  // Both court and equipment boosts start at the physical net. Trajectory
  // prediction and simulation must include the same boosts, exactly once.
  if (p.netJet) {
    // A fast fusion traverses more court per frame. Give the charged tape
    // enough runway to build speed instead of adding another impulse at once.
    const width = p.combo || p.iceCut ? 0.095 : 0.04;
    r += p.netJet * ramp(r, net + width, width);
  }
  return gearFlight(p, r, net);
}
// Spread the impulse over the flight and a smooth second surge. Solve for
// the surge gain so the original first-bounce time and aim stay intact.
function surge(t, landing, start, build, cut, width) {
  const left = landing - cut;
  const gain = (1 - landing * (start + build * landing)) / left;
  return t * (start + build * t) + gain * ramp(t, cut, Math.min(width, left));
}
function baseFlight(p, t, net) {
  if (p.finisher === 1) return t;
  const ice = p.iceCut,
    bolt = p.mix === 1 || p.element === 1;
  if (p.drop && !p.combo) {
    return t;
  }
  if (ice) {
    // Change the timing of the acceleration, never brake an airborne shot.
    const start = p.iceFast ? 1 : 0.86,
      top = bolt ? 2.16 : p.iceFast ? 1.3 : 1.76;
    const landing = ice + (1 - start * ice) / top;
    return surge(t, landing, p.iceFast ? 1 : 0.95, bolt ? 0.08 : 0.035, ice, 0.19);
  }
  if (bolt) {
    const cut = p.apex ? 0.46 : clamp(net, 0.29, 0.67);
    const high = p.mix === 1 ? (p.united ? 2.24 : 2.08) : p.volleyId === 1 && !p.combo ? 2.22 : 2;
    return surge(t, cut + (1 - cut) / high, 1, 0.09, cut, 0.18);
  }
  if (p.mix === 0) return surge(t, 0.47 + 0.53 / 1.24, 1, 0.05, 0.47, 0.17);
  if (p.element === 5 && p.combo && !p.united && p.mix !== 4)
    return surge(t, 0.52 + (1 - 0.99 * 0.52) / 1.255, 0.99, 0.045, 0.52, 0.18);
  if (p.combo) {
    // Give a sweeping hook its push earlier, leave an extra beat before
    // a phantom reveals, and let weak-side tracking build after lock-on.
    const cut = p.mix === 3 || p.element === 3 ? 0.34 : p.mix === 4 || p.element === 4 ? 0.61 : 0.48;
    return surge(t, 1, p.united ? 0.94 : 0.95, 0.025, cut, 0.19);
  }
  if (p.element === 5) return 0.97 * t + 0.255 * ramp(t, 0.52, 0.16);
  return p.element < 0 ? t : progress(t, p.skill);
}

// Both the return animation and the simulation need the short second arc.
// At impact the vertical impulse is proportional to the incoming pace. Its
// contribution to height is limited by the time left to land on the target.
export function tapeHeight(p: Ball, r: number, net: number) {
  const cross = clamp(net, 0.001, 0.999);
  const tape = 1.08;
  const duration = p.duration!;
  if (r < cross) {
    const u = r / cross;
    const rise = Math.min(5.8, 1.2 + 7.4 * duration * cross);
    return p.sh! * (1 - u) + tape * u + rise * u * (1 - u);
  }
  const u = clamp((r - cross) / (1 - cross), 0, 1);
  const speed = Math.hypot(p.tz - p.sz!, p.tx - p.sx!) / duration;
  const remaining = duration * (1 - cross);
  const impulse = (p.finisher === 2 ? 1 : 0.56) * (10 + 1.12 * speed);
  const lift = Math.min(p.finisher === 2 ? 4.7 : 2.5, impulse * remaining);
  return (1 - u) * (tape + (tape + lift) * u);
}

export function bounceRatio(q: number, carry = 0) {
  return q + carry * q * (1 - q) ** 3;
}

export { easeFlight, ramp, progress, flightRatio, baseFlight };
