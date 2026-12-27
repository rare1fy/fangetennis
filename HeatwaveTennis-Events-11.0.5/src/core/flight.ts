import { clamp } from './data';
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
  if (i === 26) return 0.78 * t + 0.458333 * ramp(t, 0.52);
  if (i === 27) return 0.9 * t + 0.2 * ramp(t, 0.5, 0.18);
  if (i === 28) return 0.65 * t + 0.35 * t * t;
  if (i === 10) return 0.87 * t + 0.26 * ramp(t, 0.5, 0.18);
  if (i === 20) return t * 0.42 + t * t * 0.58;
  if (i === 13) return 0.7 * t + 0.3 * t * t;
  return t;
}
function flightRatio(p, t, net) {
  const base = baseFlight(p, t, net);
  return (
    base +
    (p.netJet ? p.netJet * ramp(base, net + 0.04, 0.04) : 0) +
    (p.jet10 && p.finisher !== 1 ? p.jet10 * ramp(t, 0.51, 0.105) : 0) +
    (p.flashStep && p.finisher !== 1 ? 0.18 * ramp(t, 0.62, 0.1) : 0)
  );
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
    return start * t + (top - start) * ramp(t, ice, 0.125);
  }
  if (bolt) {
    const cut = p.apex ? 0.46 : clamp(net, 0.29, 0.67);
    const high = p.mix === 1 ? (p.united ? 2.24 : 2.08) : p.volleyId === 1 && !p.combo ? 2.22 : 2;
    return t + (high - 1) * ramp(t, cut, 0.093);
  }
  if (p.mix === 0) return t + 0.24 * ramp(t, 0.47);
  if (p.element === 5 && p.combo && !p.united && p.mix !== 4) return 0.99 * t + 0.265 * ramp(t, 0.52, 0.16);
  if (p.combo) return t;
  if (p.element === 5) return 0.97 * t + 0.255 * ramp(t, 0.52, 0.16);
  return p.element < 0 ? t : progress(t, p.skill);
}

export { easeFlight, ramp, progress, flightRatio, baseFlight };
