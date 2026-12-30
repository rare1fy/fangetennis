import type { Ball } from './types';

// Gameplay, the mirrored camera and the corner prompt share the same point clock.
export const crowdTurns = 4;
export const slipTime = 0.48;
export const peelFall = 0.95;
export const tideHalf = 5;
export const tideWarning = 1.5;
export const tideCenter = 1.65;
export const tideEdge = 4;
export const tideBoost = 0.18;

export const tideOpen = (time: number) => time % tideHalf < tideHalf - tideWarning;
// During the lull, indicate the NEXT lane before its boost is live.
export const tideMiddle = (time: number) => Math.floor((time + tideWarning) / tideHalf) % 2 === 1;
export function inWave(time: number, x: number) {
  return tideOpen(time) && (tideMiddle(time) ? Math.abs(x) < tideCenter : Math.abs(x) > tideEdge);
}

// Sample only at contact. Even at the turn of the vortex there is a visible bend.
export function vortexWind(time: number) {
  const gust = Math.sin(time * 1.5);
  return (gust < 0 ? -1 : 1) * (1.72 + 0.48 * Math.abs(gust));
}

// Ease the lateral displacement at both ends. Near the sideline spend the
// remaining room progressively, avoiding a hard stop against the x limit.
export function windPosition(x: number, r: number, strength: number, vortex: boolean) {
  const a = Math.PI * r;
  const offset = strength * Math.sin(a) ** 2 * (vortex ? .82 - 1.62 * Math.cos(a) : 1);
  const side = Math.sign(offset), room = 7.65 - side * x;
  if (room <= 0) return side * 7.65;
  const bend = Math.abs(offset) - .45 * room;
  if (bend <= 0) return Math.min(7.65, Math.max(-7.65, x + offset));
  return x + side * (.45 * room + bend / (1 + bend / (.55 * room)));
}

// Leave at least 0.30 s before the ordinary landing, reveal earlier on fast shots.
// Suppress the bird while a skill already hides or duplicates the ball.
export function gullSpan(p: Ball) {
  if (
    !p.duration ||
    p.hidden ||
    p.split ||
    p.bounced ||
    p.finisher >= 0 ||
    p.decoy ||
    p.dest ||
    p.fakeTarget != null
  )
    return 0;
  return Math.max(
    0,
    Math.min(0.76, p.duration - 0.3, p.duration * (p.element === 1 || p.mix === 1 ? 0.42 : 0.65)),
  );
}
