import { clamp } from '../core/data';
import type { Match } from '../core/match';
import type { Ball } from '../core/types';
import type { ScreenFrame } from '../ui/backdrop';

type Brush = CanvasRenderingContext2D;
const easeOut = (n: number) => 1 - (1 - clamp(n, 0, 1)) ** 3;

function glint(g: Brush, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + r * 0.09, y, x + r * 0.78, y);
  g.quadraticCurveTo(x + r * 0.09, y, x, y + r);
  g.quadraticCurveTo(x - r * 0.09, y, x - r * 0.78, y);
  g.quadraticCurveTo(x - r * 0.09, y, x, y - r);
  g.fill();
}

// Both the launch angle and the approaching marker would give away a decoy.
export function visibleLane(p: Ball) {
  // During hitstop the first flight step hasn't populated split / forecast yet.
  if (!p.age && (p.gearPhantom || p.element === 4 || p.mix === 4 || p.finisher === 3 || p.finisher === 4))
    return false;
  return (
    !p.hidden &&
    !p.split &&
    !p.warn &&
    (p.mix !== 5 || p.locked != null) &&
    (p.forecast == null || p.forecast === p.tx)
  );
}

// Stay outside the existing 3D ring. Never hint which split lane is real,
// or identify a false landing spot before the simulation locks it.
export function approach(s: Match, g: Brush, x: number, y: number, scale: number, ready: boolean) {
  const p = s.ball;
  if (ready || p.bounced || p.to || !visibleLane(p)) return;
  const remaining = p.duration - p.age;
  if (!(remaining > 0 && remaining < 0.6)) return;
  const close = s.motionOK ? easeOut(1 - remaining / 0.6) : 1;
  const width = scale * 2.29 + 6 + (1 - close) * 49;
  g.save();
  g.translate(x, y);
  g.globalAlpha = 0.68 + 0.2 * close;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (let sign = -1; sign <= 1; sign += 2) {
    // Avoid drawing over a receiver running into position.
    if ((s.x - p.tx) * sign > 1 && Math.abs(s.z - p.tz) < 1.5) continue;
    const a = width * sign;
    g.beginPath();
    g.moveTo(a + sign * 18, -19);
    g.lineTo(a, 0);
    g.lineTo(a + sign * 18, 19);
    g.strokeStyle = '#102d54';
    g.lineWidth = 15;
    g.stroke();
    g.strokeStyle = '#ffdc3d';
    g.lineWidth = 8;
    g.stroke();
  }
  g.restore();
}

// A single pulse below the matching scoreboard meter, not one per snapshot.
export function energyCue() {
  const levels = [0, 0],
    since = [-1, -1];
  let last = -1,
    round = -1;
  return (s: Match, g: Brush, view: ScreenFrame) => {
    // A long render frame is not a new point. Only reset on an actual
    // discontinuity (round boundary or clock rewind) or leaving the rally.
    const live = s.phase === 'live' && s.training < 0 && s.lesson < 0;
    const continuous = live && s.round === round && s.time >= last;
    last = s.time;
    round = s.round;
    for (let i = 0; i < 2; i++) {
      const value = s.energy[i];
      if (!continuous || value < 4) since[i] = -1;
      else if (levels[i] < 4) since[i] = s.time;
      levels[i] = value;
      const t = (s.time - since[i]) / 0.76;
      if (since[i] < 0 || t >= 1) continue;
      const u = s.motionOK ? easeOut(t) : 1;
      g.save();
      g.translate(i ? 540 : 360, 166 - (view.edge ?? 0));
      g.globalAlpha = s.motionOK ? 1 - t ** 4 : 1;
      const r = 34 + 43 * u;
      for (let sign = -1; sign <= 1; sign += 2) {
        g.beginPath();
        g.moveTo(0, -2);
        g.lineTo(sign * r, -2);
        g.lineTo(sign * r * 0.6, 10);
        g.lineTo(sign * r * 0.69, 15);
        g.lineTo(0, 6);
        g.fillStyle = i ? '#ff854e' : '#4df5ff';
        g.fill();
        g.strokeStyle = '#10254f';
        g.lineWidth = 3;
        g.stroke();
      }
      g.fillStyle = '#ffdc28';
      g.beginPath();
      g.moveTo(-8, -3);
      g.lineTo(17, -3);
      g.lineTo(1, 13);
      g.lineTo(12, 13);
      g.lineTo(-12, 35 + 6 * u);
      g.lineTo(-5, 18);
      g.lineTo(-17, 18);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffdb';
      if (s.motionOK) glint(g, (i ? -1 : 1) * (r - 11), 4, 18 * Math.sin(t * Math.PI));
      g.restore();
    }
  };
}
