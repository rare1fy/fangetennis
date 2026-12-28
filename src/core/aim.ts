import { clamp } from './data';
import type { Match } from './match';

/** Local screen axes on both devices. Rotate only the lateral lane into world space. */
export function readAim([x = 0, z = 0]: number[] = []) {
  const length = Math.hypot(x, z);
  if (!Number.isFinite(length) || length < 0.18) return;
  const lane = Math.abs(x) >= length * 0.4 ? Math.sign(x) : 0;
  const depth = Math.abs(z) >= length * 0.55 ? Math.sign(z) : 0;
  const line = lane < 0 ? '左线' : lane > 0 ? '右线' : '';
  const shape = depth > 0 ? '挑高' : depth < 0 ? '前压' : '';
  return { lane, depth, line, shape, label: shape + line, strength: Math.min(1, length) };
}

export function cpuLevel(game: Match) {
  return game.training < 0 && game.lesson < 0 && !game.versus ? game.difficulty : 1;
}

// Read the receiver's stance at contact, never the direction of the thumb.
// The center stays automatic. Running through the ring cannot latch a line.
export function stanceAim(game: Match, side = 0) {
  if ((side && !game.versus) || game.lesson >= 0 || game.training >= 0) return;
  if (!(game.ball.plant >= 0.12)) return;
  const { vx, vz } = game.growth[side];
  if (Math.hypot(vx, vz) > 0.9) return;
  const ring = game.contactZone(side);
  if (!ring.ready) return;
  const x = (side ? ring.x - game.ai : game.x - ring.x) / ring.halfWidth;
  const z = ((side ? game.aiZ : game.z) - Math.abs(ring.z)) / ring.halfDepth;
  return readAim([Math.abs(x) > 0.4 ? Math.sign(x) : 0, Math.abs(z) > 0.45 ? Math.sign(z) : 0]);
}

function direct(game: Match, tx: number) {
  const p = game.ball;
  if (p.tx * tx < 0) p.spin *= -1;
  p.tx = tx;
}

function cpuReturn(game: Match, quality: number) {
  const p = game.ball;
  const level = cpuLevel(game);
  if (level === 0) {
    // Feed the player a playable ball, especially after chasing a wide return.
    const wing = Math.abs(game.x) > 3 ? Math.sign(game.x) : Math.sign(p.tx);
    direct(game, wing * Math.min(3.6, Math.abs(p.tx) * 0.77));
    if (!p.lift) p.tz = Math.max(6.2, p.tz);
    p.duration = Math.max(0.95, p.duration * 1.1);
    return;
  }
  if (!quality || p.lift || p.pass || p.skill === 16) return;
  // Attack the open side, or play behind a player sprinting back to centre.
  const vx = game.growth[0].vx;
  const crossed = game.x * vx < 0 && Math.abs(vx) > 4 && Math.abs(game.x) < 2.5;
  const open = -Math.sign(game.x || -p.tx || 1);
  const side = level === 2 && crossed ? -Math.sign(vx) : open;
  if (level === 2 || (quality === 2 && Math.abs(game.x) > 1.4)) {
    direct(game, side * (quality === 2 ? 5.58 : 4.6));
    p.duration = Math.max(0.48, p.duration * (level === 2 ? 0.77 : 0.92));
    if (level === 2 && game.z < 7.6) p.tz = 9.15;
  }
}

/** Resolve once per contact, after skill selection and before decoy destinations are built. */
export function resolveTactics(
  game: Match,
  who: number,
  quality: number,
  serve: boolean,
  crushed: boolean,
  aim: ReturnType<typeof readAim>,
) {
  const p = game.ball;
  game.aim[who] = [0, 0];
  if (crushed || p.reflected || p.finisher >= 0 || p.dest || p.mix === 5) return;
  const fixed = p.drop || p.combo || p.blade || p.camping;
  if (who && !game.versus) {
    if (!serve && !fixed) {
      cpuReturn(game, quality);
      if (game.activity === 'journey' && quality && p.finisher < 0 && !p.lift && !p.drop) {
        // Each stop teaches one counter. Stay in the normal flight model.
        const side = Math.sign(game.x || -p.tx || 1);
        switch (game.activitySlot) {
          case 0:
            if (game.turns % 4 === 2) direct(game, side * 3.1);
            break;
          case 1:
            if (game.turns % 4 === 2) {
              p.duration *= 0.92;
              p.tz = 9.05;
            }
            break;
          case 2:
            if (game.z < 6.7) {
              p.lift = true;
              p.pass = false;
              p.tz = 10.15;
              p.duration = Math.max(1.08, p.duration);
            }
            break;
          case 3:
            direct(game, -side * 4.82);
            break;
          case 4:
            if (game.x * game.growth[0].vx < 0) direct(game, side * 5.1);
            break;
          case 5:
            if (game.z > 8.5 && game.turns % 6 === 2) {
              p.tz = 4.12;
              p.duration = Math.max(0.79, p.duration);
            }
            break;
        }
      }
    }
    return;
  }
  if (!aim || !quality) return;
  const { lane, depth, line, label, strength } = aim;
  const wing = lane * (who ? -1 : 1);
  const side = wing || -Math.sign((who ? game.x : game.ai) || -p.tx || 1);
  if (serve || fixed) {
    if (!lane) return;
    direct(game, wing * (serve ? 2.9 + strength : Math.abs(p.tx)));
    p.tactic = line;
    return;
  }

  const perfect = quality === 2;
  const width = (perfect ? 4.68 : 3.36) + strength * 0.98;
  const sign = who ? 1 : -1;
  direct(game, side * width);
  p.tactic = label;
  if (depth > 0) {
    direct(game, side * width * 0.75);
    p.lift = true;
    p.pass = false;
    p.tz = sign * (perfect ? 10.45 : 9.65);
    p.duration = clamp(p.duration * 1.26, 1.05, 1.42);
    p.speed = Math.min(15, p.speed);
  } else if (depth < 0) {
    p.pass = true;
    p.lift = false;
    p.tz = sign * (perfect ? 9.32 : 8.55);
    p.duration = Math.max(0.48, p.duration * (perfect ? 0.84 : 0.95));
    p.speed = Math.min(27, p.speed * (perfect ? 1.16 : 1.06));
  }
}
