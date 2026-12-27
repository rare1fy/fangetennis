import { clamp } from './data';
import { tourStroke } from './tourAI';
import type { Match } from './match';

export function cpuLevel(game: Match) {
  return game.training < 0 && game.lesson < 0 && !game.versus ? game.difficulty : 1;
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
  if (level === 1 || !quality || p.lift || p.pass || p.skill === 16) return;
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
export function resolveTactics(game: Match, who: number, quality: number, serve: boolean, crushed: boolean) {
  const p = game.ball;
  game.aim[who] = [0, 0];
  if (who && game.tourAI) {
    tourStroke(game, quality, serve, crushed);
    return;
  }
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
}
