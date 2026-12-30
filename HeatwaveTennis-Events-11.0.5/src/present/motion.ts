import { bounceRatio, flightRatio, tapeHeight } from '../core/flight';
import type { CourtFrame } from './state';
import { clamp } from '../core/data';
import type { SwingState } from '../core/types';
export type Swing = SwingState;
export { clamp };
export { easeFlight } from '../core/flight';

// A stance foot keeps the same ankle and yaw in court coordinates until toe-off.
export interface FootPlant {
  index: number;
  x: number;
  z: number;
  yaw: number;
  landed: boolean;
}

// A single floor impulse. Direction is in world space, pointing into the spray.
export interface ShoeImpulse {
  x: number;
  z: number;
  strength: number;
  braking: boolean;
}

export const courtScales = [0.64, 0.66, 0.62, 0.58, 0.68, 0.66] as const;

export interface Stride {
  length?: number; // root travel between consecutive footfalls, in model units
  ground?: FootPlant;
  running?: boolean;
  step: number;
  brake: number;
  launch: number;
  lean: number;
  bodyLean?: number;
  brace?: number;
  sprint: number;
  shuffle: number;
  back: number;
  forward: number;
}

type Impact = { force?: number; to: number; stop?: number; age?: number; cutIn?: boolean };

// Ultimates wind up before contact. Perfect shots pause on contact.
// Keep the flash, squash and camera on the same beat as the strike sound.
export function impactAge(ball: Impact, hitstop: number) {
  return (ball.age || 0) + (ball.cutIn ? -hitstop : Math.max(0, (ball.stop || 0) - hitstop));
}

export function frameImpact(
  ball: Impact,
  hitstop: number,
  phase: string,
  motionOK: boolean,
) {
  const { force } = ball;
  const t = impactAge(ball, hitstop);
  const kick =
    motionOK && phase === 'live' && force && t >= 0 && t <= 0.26
      ? [0, 0, 4, 9, 15][force] * clamp(1 - t / [1, 0.08, 0.135, 0.175, 0.235][force], 0, 1) ** 2
      : 0;
  return {
    x: kick * 0.38 * Math.sin(52 * t + 0.7),
    y: (ball.to ? 1 : -1) * kick * Math.cos(45 * t),
    zoom: 1 + kick * 0.003,
  };
}

export function createFootwork() {
  const footwork = [0, 1].map(() => ({
    x: 0,
    z: 0,
    t: -1,
    step: 0,
    length: 1,
    gaitPhase: 0,
    gaitStride: 0,
    gaitSpeed: 0,
    gaitYaw: 0,
    gaitFast: 0,
    ground: { index: -1, x: 0, z: 0, yaw: 0, landed: false },
    lastSpeed: 0,
    run: 0,
    lean: 0,
    bodyLean: 0,
    brace: 0,
    wind: 0,
    forward: 0,
    brake: 0,
    launch: 0,
    sprint: 0,
    back: 0,
    shuffle: 0,
    anchorX: 0,
    anchorZ: 0,
    running: false,
    push: { x: 0, z: 0, strength: 0, braking: false },
    lastPush: -Infinity,
  }));
  return function moveCycle(
    side: number,
    a: number,
    b: number,
    time: number,
    phase = 'live',
    ball: { to: number; plant?: number } = { to: 0 },
    scale: number = courtScales[0],
  ) {
    const f = footwork[side],
      dt = time - f.t;
    f.ground.landed = false;
    f.push.strength = 0;
    if (f.t < 0 || dt < 0 || dt > 0.14 || phase !== 'live' || Math.hypot(a - f.x, b - f.z) > 2.1) {
      f.run = f.lean = f.wind = f.forward = f.brake = f.launch = f.sprint = f.back = f.shuffle = 0;
      f.bodyLean = f.brace = 0;
      f.step = f.lastSpeed = 0;
      f.gaitPhase = f.gaitStride = f.gaitSpeed = f.gaitYaw = f.gaitFast = 0;
      f.ground.index = -1;
      f.lastPush = -Infinity;
      f.anchorX = a;
      f.anchorZ = b;
      f.running = false;
    } else if (dt > 0) {
      const dx = a - f.x,
        dz = b - f.z,
        distance = Math.hypot(dx, dz);
      // Sample actual displacement, including network interpolation and buffs.
      const localSpeed = distance / (dt * scale);
      const speed = clamp(localSpeed / 11.5, 0, 1.2);
      const x = dx / Math.max(0.001, distance),
        z = (dz * (side ? 1 : -1)) / Math.max(0.001, distance);
      const reversal = f.lean * x + f.forward * z < -0.42;
      const ease = (h: number) => 1 - Math.exp(-dt * h);
      f.brake *= Math.exp(-dt * 19);
      f.launch *= Math.exp(-dt * 10);
      const stopped = localSpeed < 0.42 || (distance < 0.04 && localSpeed < f.lastSpeed * 0.23);
      if (f.running && (stopped || reversal)) {
        // On a cut the loaded shoe plants on the *old* outside edge.
        if (f.lastSpeed * scale > 4.1 && time - f.lastPush > 0.09) {
          const n = Math.max(0.01, Math.hypot(f.lean, f.forward));
          f.push.x = f.lean / n;
          f.push.z = (f.forward * (side ? 1 : -1)) / n;
          f.push.strength = Math.min(1, (f.lastSpeed * scale) / 8);
          f.push.braking = true;
          f.lastPush = time;
        }
        f.brake = Math.min(1, f.run);
        f.running = false;
        f.anchorX = a;
        f.anchorZ = b;
        f.ground.index = -1;
      }
      // A dead band on total displacement rejects idle network jitter without
      // ignoring a deliberate slow joystick move or delaying a full-speed start.
      const start =
        !f.running &&
        !stopped &&
        (Math.hypot(a - f.anchorX, b - f.anchorZ) > 0.045 || (reversal && distance > 0.04));
      if (start) {
        f.running = true;
        f.launch = Math.min(1, speed);
        if (localSpeed * scale > 4.1 && time - f.lastPush > 0.18) {
          f.push.x = -x;
          f.push.z = -z * (side ? 1 : -1);
          f.push.strength = f.launch * 0.72;
          f.push.braking = false;
          f.lastPush = time;
        }
      }
      const drive = f.running ? clamp(Math.sqrt(speed), 0.23, 1) : 0;
      f.run += (drive - f.run) * (start ? 0.64 : ease(drive > f.run ? 36 : 46));
      if (f.run < 0.015) f.run = 0;
      const response = ease(reversal ? 42 : f.running ? 24 : 38);
      f.lean += ((f.running ? x : 0) - f.lean) * response;
      f.forward += ((f.running ? z : 0) - f.forward) * response;
      // The feet can reverse in one frame, but the torso and carried
      // racket need a few frames to settle into a turn or an abrupt stop.
      f.bodyLean += (f.lean - f.bodyLean) * ease(f.brake > 0.1 ? 22 : 20);
      f.brace += (f.brake - f.brace) * ease(24);
      f.sprint += (clamp((speed - 0.44) / 0.67, 0, 1) * drive - f.sprint) * ease(17);
      f.shuffle += (clamp((Math.abs(x) - 0.45) * 2, 0, 1) * drive - f.shuffle) * ease(18);
      f.back += (clamp((-z - 0.25) * 1.45, 0, 1) * drive - f.back) * ease(18);
      if (f.running) {
        // Shorter steps when walking, a longer airborne phase on a dash.
        // Cap cadence, never distance, so even a boosted player plants at
        // the correct world speed. One footfall is pi radians.
        f.length = Math.max(0.43 + localSpeed * 0.126, localSpeed / 6.75);
        f.step += (Math.PI * distance) / (scale * f.length);
        // Vinyl feet are in metres before the 3.5 rig scale. Integrate distance,
        // not elapsed match time, so slow motion and hitstop preserve foot phase.
        const metres = distance / (scale * 3.5);
        const velocity = metres / dt;
        f.gaitSpeed += (velocity - f.gaitSpeed) * (start ? 1 : ease(21));
        const blend = clamp((f.gaitSpeed - 2.65) / 1.35, 0, 1);
        f.gaitFast += (blend * blend * (3 - 2 * blend) - f.gaitFast) * (start ? 1 : ease(16));
        const cadence = Math.min(7.15, 2.3 + .85 * f.gaitSpeed + .19 * Math.abs(x) + .22 * Math.max(0,-z));
        f.gaitStride = Math.max(.225, f.gaitSpeed / cadence, velocity / 7.4);
        f.gaitPhase += metres / (2 * f.gaitStride);
      }
      f.lastSpeed = localSpeed;
      const wind = phase === 'live' && ball.to === side ? clamp((ball.plant || 0) / 0.19, 0, 1) : 0;
      f.wind += (wind - f.wind) * ease(22);
    }
    f.t = time;
    f.x = a;
    f.z = b;
    return f;
  };
}
// Only the current player's hold advances their wind-up. The opponent cannot rewind it.
export function strokeAge(shot: Pick<Swing, 'ult' | 'hold' | 't'> | null, now: number, remaining: number) {
  if (!shot) return 99;
  const age = Math.max(0, now - shot.t);
  if (!shot.ult) return age;
  const hold = shot.hold || 0;
  return age + 0.17 * (hold ? clamp(1 - remaining / hold, 0, 1) : 1);
}

// Predict in simulation time, including shots that speed up after the net.
// A planted receiver waits for the bounce. A player at the net meets the
// flight before the bounce. Never anticipate from a hidden or decoy ball.
export function readReturn(state: CourtFrame, side: number, x: number, z: number) {
  const p = state.ball;
  if (
    state.phase !== 'live' ||
    p.to !== side ||
    p.hidden ||
    p.split ||
    !p.duration ||
    state.time - state.fall[side] < 0.56
  )
    return;
  const s = side ? -1 : 1;
  const zone = state.contactZone(side);
  const planted = !p.bounced && (zone.ready || p.plant > 0);
  const depth = planted ? s * p.tz : Math.abs(z) - 0.49;
  const reach = depth - s * p.z;
  if (!planted && reach < -1.38) return;
  let eta = 0,
    px = p.x,
    py = p.h,
    pz = p.z;
  if (p.bounced) {
    const span = p.bounceSpan ?? (p.drop ? 0.8 : 3.55);
    const duration = p.airTime || 0.52;
    if (span && reach / span > 0) {
      const q = clamp((p.age - (p.touchAge ?? p.age)) / duration, 0, 1);
      const target = bounceRatio(q, p.carry) + reach / span;
      if (target > 1) return;
      let lo = q, hi = 1;
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (bounceRatio(mid, p.carry) < target) lo = mid;
        else hi = mid;
      }
      eta = (hi - q) * duration;
      pz += s * reach;
    }
  } else if (p.finisher === 1) {
    const remaining = p.duration - p.age;
    eta = Math.max(0, remaining - (planted ? 0 : 0.024));
    if (p.mix === 3) {
      // The descending lightning hook swings back to the mark. Aim the
      // racket at its position on contact, before applying the drill clock.
      const left = Math.max(0, remaining - eta);
      px = p.tx + Math.sign(p.tx || 1) * 1.87 * Math.sin(Math.PI * left / 0.3);
    }
    py = planted ? 0.85 : Math.min(p.h, 2.1);
  } else {
    const span = Math.max(0.001, (p.tz - p.sz) * s);
    const now = p.age / p.duration;
    const net = Math.abs(p.sz) / span;
    const r = clamp(((p.z - p.sz) * s) / span, 0, 1);
    const next = clamp((depth - p.sz * s) / span, r, 1);
    let lo = now,
      hi = now + 0.27 / p.duration;
    if (flightRatio(p, hi, net) < next) return;
    for (let j = 0; j < 9; j++) {
      const mid = (lo + hi) * 0.5;
      if (flightRatio(p, mid, net) < next) lo = mid;
      else hi = mid;
    }
    eta = (hi - now) * p.duration;
    px += (p.tx - p.x) * ((next - r) / Math.max(0.0001, 1 - r));
    pz = p.sz + s * next * span;
    const arc = (p.h - p.sh * (1 - r)) / Math.max(0.001, r * (1 - r));
    py = p.drop && !p.combo ? tapeHeight(p, next, net) : (1 - next) * (p.sh + arc * next);
    if (!planted && next === 1) eta += Math.max(0, depth - s * p.tz) * 0.13;
  }
  if (state.slowPractice && !side && p.united) eta *= 2;
  if (eta > 0.25 || py > 2.72 || Math.abs(px - x) > 3.45) return;
  const gap = (x - px) * s;
  const high = py > 1.85;
  const volley = !p.bounced && !planted && Math.abs(pz) < 5.4;
  const stroke = high ? 'Smash' : volley ? 'Block' : gap > 0.08 ? 'Backhand' : 'Drive';
  // A reach that requires a dive for one player can be an ordinary
  // forehand for another. Match the live strike radius, including gifts.
  const dive = !planted && !high && Math.abs(gap) > (volley ? zone.volleyReach : zone.reach);
  return { x: px, y: Math.max(0.85, py), z: pz, eta, planted, stroke, gap, dive };
}
