import type { Match } from './match';
import { clamp } from './data';

export type CourtKind = 'lava' | 'boost' | 'ice' | 'wind' | 'phantom' | 'star';
export const lavaPenalty = 0.35;
export const lavaDuration = 1.2;
export const slideDuration = 0.5;
export const starGoal = 2;
const rotation: readonly CourtKind[] = ['lava', 'boost', 'ice', 'wind', 'phantom', 'star'];
const sets: readonly (readonly CourtKind[])[] = [
  ...rotation.map(kind => [kind]),
  ['lava', 'boost'], ['boost', 'phantom'], ['ice', 'wind'], rotation.slice(0, 5),
];
const text: Record<CourtKind, [string, string, string]> = {
  lava: ['熔岩预警', '踩中熔岩跑速降低35%，持续1.2秒', '避火回击'],
  boost: ['闪电带', '穿过黄带，跑速提升两秒', '穿过黄带'],
  ice: ['冰晶滑道', '绕开冰面再回击，滑行时可反向刹车', '避冰回击'],
  wind: ['风铃横风', '看风向，跟随落点环接球', '接住风球'],
  phantom: ['幻影分身', '认准高光，接住真球', '接住真球'],
  star: ['星辉收集', '每分最多一颗，集齐两颗提速三秒', '收集星星'],
};
export const courtLabel = (kind: CourtKind) => text[kind][0];
export const courtHint = (kind: CourtKind) => text[kind][1];

export function courtKinds(slot: number): readonly CourtKind[] {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 100) return [];
  // Move 16, 23 and 33 away from permanent targets, waves and banana peels.
  if ([15, 22, 32].includes(slot)) return [];
  // Short matches finish in three to five points. Put the final island's
  // star pair within its first three rallies instead of an unreachable sixth.
  if (slot === 92) return ['wind', 'phantom'];
  if (slot === 95) return ['star', 'boost', 'star', 'ice', 'wind'];
  if (slot === 98) return ['boost', 'wind', 'ice'];
  return [14, 24, 31].includes(slot) || [2, 5, 8, 9].includes(slot % 10)
    ? sets[Math.floor(slot / 10)] : [];
}

export function courtGoal(slot: number, length: number) {
  const kinds = courtKinds(slot);
  if (!kinds.length) return null;
  const min = length < 3 || slot % 10 < 5 ? 1 : 2;
  // Either success counts. A pair alternates by point, never both at once.
  const action = kinds.length <= 2 ? kinds.map(kind=>text[kind][2]).join('或') : '完成场内挑战';
  return { key: 'court', min, action, label: action + ' ×' + min, fallbackMin: 2 };
}

export interface CourtZone {
  kind: CourtKind;
  x: number;
  z: number;
  rx: number;
  rz: number;
  born: number;
  at: number;
  until: number;
  dir: number;
}
export interface CourtState {
  kinds: readonly CourtKind[];
  zone: CourtZone | null;
  successes: number;
  opportunities: number;
  stars: number;
  effect: CourtKind | null;
  effectUntil: number;
  feedback: string;
  feedbackKind: CourtKind | null;
  feedbackUntil: number;
  used: boolean;
  slide: number;
  slideZ: number;
}
export function createCourt(kinds: readonly CourtKind[]): CourtState | null {
  return kinds.length ? {
    kinds, zone: null, successes: 0, opportunities: 0, stars: 0, effect: null,
    effectUntil: 0, feedback: '', feedbackKind: null, feedbackUntil: 0, used: false, slide: 0, slideZ: 0,
  } : null;
}

function clearEffect(c: CourtState) {
  c.effect = null;
  c.effectUntil = c.slide = c.slideZ = 0;
}
export function resetCourtPoint(c: CourtState) {
  clearEffect(c);
  c.zone = null;
  c.used = false;
  c.feedback = '';
  c.feedbackKind = null;
  c.feedbackUntil = 0;
}

const hazard = (kind: CourtKind) => kind === 'lava' || kind === 'ice';
const air = (kind: CourtKind) => kind === 'wind' || kind === 'phantom';
const deciding = (g: Match) => g.ace || (g.quick && Math.max(...g.score) >= g.finishLine);

function unsafe(g: Match, kind?: CourtKind) {
  const d = g.growth[0], p = g.ball;
  // Scars last the whole match. After the hit settles, keep pickups available
  // in the tour without ever layering a ground hazard on the lasting slowdown.
  const pickup = g.tourAI && (kind === 'boost' || kind === 'star');
  return p.finisher >= 0 || p.combo || p.hidden || p.split || p.fakeTarget != null ||
    p.frozen || p.drop || p.blade || d.push > 0 || d.sidePush || d.slide10 > g.time ||
    d.burn > g.time || (d.scars > 0 && (!pickup || g.time - d.heatAt < 1)) || g.stagger[0] > g.time ||
    g.time - g.dive[0] < 1 || g.time - g.fall[0] < 1;
}

function resolve(g: Match, success: boolean, feedback: string) {
  const c = g.court;
  c.opportunities++;
  if (success) c.successes++;
  c.feedbackKind = c.zone.kind;
  c.zone = null;
  c.feedback = feedback;
  // A win alone doesn't show whether the second avoidance counted. Reuse the
  // successful contact cue, leaving active warnings, slide controls and timers intact.
  if (success && g.activity === 'island' && !(g.islands.m1.stars[g.activitySlot] & 4) &&
      (hazard(c.feedbackKind) || air(c.feedbackKind))) {
    const goal = courtGoal(g.activitySlot, g.target);
    if (goal && goal.min > 1 && c.successes <= goal.min) {
      const name = c.kinds.length > 1 ? '场地' :
        c.feedbackKind === 'ice' ? '避冰' : c.feedbackKind === 'lava' ? '避火' :
        c.feedbackKind === 'wind' ? '接风球' : '识破';
      c.feedback = name + (c.successes === goal.min ? '达标' : ' ' + c.successes + '/' + goal.min);
    }
  }
  c.feedbackUntil = g.time + 0.9;
}

export function finishCourtPoint(g: Match) {
  const c = g.court, z = c.zone;
  if (z && g.time >= z.at && (air(z.kind) || (!hazard(z.kind) && g.time >= z.born + 0.45) || !g.ball.to)) {
    resolve(g, false, z.kind === 'phantom' ? '追错幻影' : z.kind === 'wind' ? '漏接风球' :
      hazard(z.kind) ? '未能回击' : z.kind === 'star' ? '错过星星' : '错过黄带');
  }
  c.zone = null;
  clearEffect(c);
}

// Called after the shot is complete, before any movement or forecast is shown.
export function courtShot(g: Match, who: number, serve: boolean) {
  const c = g.court, p = g.ball, z = c.zone, now = g.time;
  if (z && !who && !serve && (air(z.kind) || hazard(z.kind)) && now >= z.at) {
    if (now < z.until)
      resolve(g, true, { lava: '避火成功', ice: '避冰成功', wind: '接住风球', phantom: '看穿幻影' }[z.kind]);
    else resolve(g, false, '错过时机');
  }
  // Keep the telegraphed hazard relevant through the inbound ball. Never
  // add a second zone to compensate for a slow or unusually high lob.
  if (z && who && hazard(z.kind) && now < z.until)
    z.until = Math.max(z.until, now + p.duration + 0.32);
  if (c.used || g.eventId === 5) return;
  const kind = c.kinds[g.round % c.kinds.length];
  if (g.target > 3 && deciding(g) && (hazard(kind) || air(kind))) return;
  if (air(kind)) {
    if (!who || p.finisher >= 0 || p.combo || p.hidden || p.dest || p.drop || p.blade ||
        p.duration < 0.55 || p.mix === 5 || p.forecast != null && p.forecast !== p.tx) return;
    let dir = 0;
    if (kind === 'wind') {
      if (p.fakeTarget != null || p.element === 4 || p.gearArc) return;
      if (g.eventId === 3) dir = g.round % 2 ? 1 : -1;
      else if (g.eventId === 6) dir = Math.sign(p.wind10);
      else {
        dir = g.round % 2 ? 1 : -1;
        p.tx = clamp(p.tx + 0.45 * dir, -5.75, 5.75);
        if (p.forecast != null) p.forecast = p.tx;
        p.gearArc = 0.75 * dir;
      }
    } else if (p.fakeTarget == null && p.element !== 4) {
      // Reuse the ordinary decoy path and reveal. No false-read skill proc.
      p.gearPhantom = true;
      p.fakeTarget = -Math.sign(p.tx || 1) * 3.7;
      p.reveal = 0.32;
    }
    c.zone = { kind, x: p.tx, z: p.tz, rx: 0, rz: 0, born: now, at: now, until: now + p.duration + 0.65, dir };
  } else {
    if (who || g.eventId === 7 || g.eventId === 10 || unsafe(g, kind)) return;
    const sign = Math.abs(g.x) > 1 ? -Math.sign(g.x) : g.round % 2 ? -1 : 1;
    const x = clamp(g.x + sign * (hazard(kind) ? 1.68 : 1.9), -5.4, 5.4);
    const depth = clamp(g.z - 0.55, 3.2, 9.2);
    const at = now + (hazard(kind) ? 0.62 : 0);
    c.zone = {
      kind, x, z: depth, rx: kind === 'boost' ? 0.72 : hazard(kind) ? 1.18 : 0.96,
      rz: kind === 'boost' ? 1.55 : hazard(kind) ? 1.02 : 0.86, born: now, at, until: at + (hazard(kind) ? 2.25 : 2.8), dir: 0,
    };
  }
  c.used = true;
}

export function insideCourtZone(z: CourtZone, x: number, depth: number) {
  return ((x - z.x) / z.rx) ** 2 + ((depth - z.z) / z.rz) ** 2 <= 1;
}

export function stepCourt(g: Match, dt: number, dx: number, dz = 0) {
  const c = g.court, z = c.zone, now = g.time;
  if (c.effect && (now >= c.effectUntil || (hazard(c.effect) && unsafe(g)))) clearEffect(c);
  if (c.effect === 'ice') {
    // Slide along the actual entry vector. A deliberate counter-steer
    // cancels momentum, even when entering from the baseline or the net.
    const drift = Math.hypot(c.slide, c.slideZ);
    if (dx * c.slide + dz * c.slideZ < -0.16 * drift) {
      clearEffect(c);
      c.feedback = '刹车成功';
      c.feedbackUntil = now + 0.55;
    } else {
      const left = (c.effectUntil - now) / slideDuration;
      const step = dt * Math.min(1, left + 0.5 * dt / slideDuration);
      g.x = clamp(g.x + c.slide * step, -7.25, 7.25);
      g.z = clamp(g.z + c.slideZ * step, 1.65, 11.4);
    }
  }
  if (!z) return;
  if (air(z.kind)) {
    if (now >= z.until) resolve(g, false, '错过时机');
    return;
  }
  if (hazard(z.kind) && unsafe(g)) {
    c.zone = null;
    return;
  }
  if (now >= z.until) {
    resolve(g, false, hazard(z.kind) ? '未能回击' : z.kind === 'star' ? '错过星星' : '错过黄带');
    return;
  }
  touchCourt(g);
}

// Also check the end of a movement slice so entering the ellipse and
// contacting the ball on the same frame cannot award an avoidance.
export function touchCourt(g: Match) {
  const c = g.court, z = c.zone, now = g.time;
  if (!z || air(z.kind) || now < z.at || now >= z.until || !insideCourtZone(z, g.x, g.z)) return;
  c.effect = z.kind;
  if (z.kind === 'lava') {
    c.effectUntil = now + lavaDuration;
    g.playCue('reveal', 0);
    resolve(g, false, '踩中熔岩 · 跑速降低35%');
  } else if (z.kind === 'ice') {
    const { vx, vz } = g.growth[0];
    const speed = Math.hypot(vx, vz);
    // Standing still at activation slips towards the net, never at random.
    c.slide = speed > 0.35 ? 5.8 * vx / speed : 0;
    c.slideZ = speed > 0.35 ? 5.8 * vz / speed : -4;
    c.effectUntil = now + slideDuration;
    g.playCue('skate');
    resolve(g, false, '滑行 · 反向刹车');
  } else if (z.kind === 'boost') {
    c.effectUntil = now + 2;
    g.playCue('boost');
    resolve(g, true, '闪电加速');
  } else {
    c.stars = (c.stars + 1) % starGoal;
    g.playCue(c.stars ? 'target' : 'boost');
    if (!c.stars) c.effectUntil = now + 3;
    else clearEffect(c);
    resolve(g, true, c.stars ? '收集星星 ' + c.stars + '/' + starGoal : '集齐两星 · 加速');
  }
}
