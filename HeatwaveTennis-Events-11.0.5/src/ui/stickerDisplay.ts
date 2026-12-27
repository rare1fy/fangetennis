import type { Match } from '../core/match';
import { tempo } from '../core/tempo';
import type { ScreenFrame } from './backdrop';
import { Paint } from './paint';
import { drawSticker } from './stickerArt';
import type { Images } from './types';

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const ink = '#081938';
const bubbleSide = new WeakMap<object, number>();

/** HUD-only reactions. No hit regions, timers or game state mutations. */
export function drawCourtStickers(
  g: CanvasRenderingContext2D,
  game: Match,
  images: Images,
  project: (x: number, z: number, h?: number) => number[],
  view: ScreenFrame,
) {
  const end = game.mode === 'end';
  if (!game.stickerBubbles.length || (!end && game.mode !== 'play')) return;
  if (!end && game.round === 0 && game.phase === 'ready' && game.delay > tempo.countdown) return;
  const motion = game.motionOK;
  const p = new Paint(g, images, null, game.time * 1000, motion, 0, view);
  for (const bubble of game.stickerBubbles) {
    const { side, age, duration, slot, id } = bubble;
    if (age < 0 || age >= duration || (end && slot < 3)) continue;
    // Project the head in the same world axes as court.ts. The far player has negative Z.
    const [headX, headY] = end
      ? [450, 565]
      : project(side ? game.ai : game.x, side ? -game.aiZ : game.z, 1.72);
    if (!Number.isFinite(headX + headY)) continue;
    const enter = Math.min(1, age / 0.24);
    const leave = clamp((duration - age) / 0.2, 0, 1);
    const bob = motion ? 5 * Math.sin(age * 6) : 0;
    const r = end ? 95 : side ? 72 : 81;
    // Preserve the middle lane for the score banner and countdown. Position the
    // emote to the side when the baseline player is too high for overhead space.
    const prefer = side ? -1 : 1;
    const right = view.left + view.width - r - 24;
    const left = view.left + r + 24;
    const offset = r + 83;
    const testX = headX + prefer * offset;
    // Keep the initial side through the animated camera pan unless it would
    // place the speech bubble directly over the player's head at a sideline.
    let dir = bubbleSide.get(bubble) ?? (testX < left || testX > right ? -prefer : prefer);
    if ((dir < 0 && headX < left + r + 41) || (dir > 0 && headX > right - r - 41)) dir = -dir;
    bubbleSide.set(bubble, dir);
    const x = end ? 450 + prefer * 312 : clamp(headX + dir * offset, left, right);
    const y = (end ? 418 : side ? clamp(headY - 113, 332, 465) : clamp(headY - 144, 937, 1225)) - bob;
    const angle = Math.atan2(headY - y, headX - x);
    const scale = motion ? (1 + (3 * enter - 1) * (1 - enter) ** 2) * (0.8 + 0.2 * leave) : 1;
    const accent = slot === 4 ? '#ffdb49' : side ? '#ff8076' : '#55e9ff';
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    g.globalAlpha *= Math.min(1, age / 0.06, leave);
    if (!end && game.phase === 'live' && game.ball && !game.ball.hidden) {
      const [bx, by] = project(game.ball.x, game.ball.z, game.ball.h);
      // Leave the ball visible even when a fast serve crosses a lingering reaction.
      g.globalAlpha *= clamp((Math.hypot(x - bx, y - by) - r - 35) / 42, 0, 1);
    }
    p.circle(0, 7, r + 5, '#04142a7a');
    p.circle(0, 0, r, accent, ink, 6);
    if (!end) {
      g.save();
      g.rotate(angle);
      p.shape(
        [
          [r - 12, -17],
          [r + 29, 0],
          [r - 12, 17],
        ],
        accent,
        ink,
        6,
      );
      p.circle(0, 0, r - 3, accent);
      g.restore();
    }
    p.circle(0, 0, r - 7, p.grad(0, -r, 0, r, side ? '#a33765' : '#226fc2', '#0c1d4c'));
    g.save();
    if (motion) g.rotate(dir * (0.15 * (1 - enter) + 0.038 * Math.sin(age * 8)));
    drawSticker(p, id, 0, -5, r * 1.88, age);
    g.restore();
    if (slot === 4 || end) {
      const label = (side ? '对手' : '') + (slot === 4 ? '连胜' : '获胜');
      const width = side ? 148 : 95;
      p.panel(-width / 2, r - 24, width, 43, 19, ink, accent, 4);
      p.ink(label, 0, r - 5, 29, slot === 4 ? '#ffed70' : '#fff', width - 13);
    }
    g.restore();
  }
}
