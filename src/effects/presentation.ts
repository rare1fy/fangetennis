import { clamp, fxColors, names, ult } from '../core/data';
import { tempo } from '../core/tempo';
import type { Match } from '../core/match';
import type { Images } from '../ui/types';
import { Paint, white, yellow } from '../ui/paint';
import { lookTile } from '../present/looks';
import type { ScreenFrame } from '../ui/backdrop';

export function showingUltimate(s: Match) {
  const f = s.focus;
  return !!(s.phase === 'live' && s.ball.cutIn && f?.ult && f.elapsed >= 0 && f.elapsed < f.banner);
}
const smooth = (x: number) => {
  const a = clamp(x, 0, 1);
  return a * a * (3 - 2 * a);
};
const punch = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;

// Paint on the opposite baseline from the hitter. A full-height opening is
// followed by a long readable hold, then a peel towards the edge of the HUD.
export function ultimateCard(s: Match, g: CanvasRenderingContext2D, images: Images, view: ScreenFrame) {
  if (!showingUltimate(s)) return;
  const f = s.focus,
    id = f.id,
    who = f.who;
  const clock = f.elapsed,
    t = clock / f.banner;
  const color = fxColors[id],
    title = s.ball.special || f.name || ult[id][0];
  const p = new Paint(g, images, null, 0, s.motionOK, clock * 1000, view);
  const { image, x, y, size: span } = lookTile(id, images, true);
  if (!s.motionOK || !image) {
    p.panel(200, who ? 1172 : 268, 500, 82, 20, '#071230f5', color, 5);
    p.ink(names[id] + ' · ' + title, 450, who ? 1211 : 307, 44, white, 462);
    return;
  }
  const start = punch(t / 0.145),
    exit = smooth((t - 0.83) / 0.17);
  const y0 = who ? 1205 : 320;
  const width = Math.max(600, 450 - view.left + 42);
  g.save();
  g.translate(450, y0 + (who ? 25 : -65) * exit);
  g.transform(1, -0.049, 0, 1, 0, 0);
  g.globalAlpha = clamp(Math.min(1, t * 28, (1 - t) * 15), 0, 1);
  g.scale(1, (who ? 0.83 : 1) * (0.065 + 0.935 * start - 0.93 * exit));
  // Bevels, a two-colour keyline, and changing direction on a counter.
  p.rect(-width, -115, 2 * width, 238, '#040820c9');
  p.rect(-width, -110, 2 * width, 220, p.grad(-width, 0, width, 0, color, white, color));
  p.rect(-width, -102, 2 * width, 204, '#080e2e');
  g.save();
  g.beginPath();
  g.rect(-width, -95, width * 2, 190);
  g.clip();
  p.rect(-width, -95, width * 2, 190, p.grad(-455, 0, 365, 0, '#15194f', color, '#282052', '#080e27'));
  for (let j = 0; j < 23; j++) {
    const px = ((j * 167 + clock * (who ? -1 : 1) * 566 + 2000) % 1390) - 700;
    p.rect(px, ((j * 87) % 184) - 92, 60 + (j % 5) * 28, 2 + (j % 4), j % 3 ? '#ffffff50' : color);
  }
  // A portrait from the selected outfit, cropped on the atlas cell, never
  // a slice of the neighbouring character. Leave eyes and headband visible.
  g.save();
  p.shape(
    [
      [-width, -95],
      [-29, -95],
      [-141, 95],
      [-width, 95],
    ],
    '#ffffff0e',
  );
  g.clip();
  const human = image === images.looks;
  const scale = human ? 415 : 394;
  const center = -255 - 190 * (1 - start) + 32 * t;
  g.translate(center, human ? -31 : -18);
  g.rotate(0.048);
  g.drawImage(image, x, y, span, span, -scale * 0.5, -scale * 0.5, scale, scale);
  g.restore();
  p.shape(
    [
      [-60, -95],
      [-23, -95],
      [-127, 95],
      [-174, 95],
    ],
    '#fff9bf',
  );
  p.shape(
    [
      [-29, -95],
      [width, -95],
      [width, 95],
      [-148, 95],
    ],
    p.grad(0, -95, 36, 95, '#111a46', '#0a0e2c', '#15133a'),
  );
  for (const d of [0, 17, 34])
    p.shape(
      [
        [-28 + d, -95],
        [-20 + d, -95],
        [-136 + d, 95],
        [-144 + d, 95],
      ],
      color,
    );
  const sweep = -204 + Math.min(1, (t - 0.14) * 2.5) * 860;
  p.shape(
    [
      [sweep, -95],
      [sweep + 68, -95],
      [sweep - 32, 95],
      [sweep - 108, 95],
    ],
    '#ffffff12',
  );
  g.translate(166 + (1 - start) * 230 + exit * 130, 0);
  const tag = s.ball.united ? '双星合拍' : who ? '对方必杀' : '我方必杀';
  p.ink(names[id] + '  ·  ' + tag, 0, -50, 33, color, 394);
  g.transform(1, 0, -0.12, 1, 0, 0);
  p.ink(title, 0, 26, 76 + 6 * Math.sin(Math.PI * punch((t - 0.04) / 0.3)), white, 430);
  g.restore();
  const meter = 404 * (1 - t);
  p.rect(406 - meter, 98, meter, 6, '#fffed8');
  g.restore();
}

// Peripheral streaks point back at the actual racket, leaving the flight path
// and aiming mark clear. Time uses the real clock even while physics slows.
export function actionPulse(s: Match, g: CanvasRenderingContext2D, view: ScreenFrame, x: number, y: number) {
  if (!s.motionOK || !showingUltimate(s)) return;
  const f = s.focus,
    a = f.elapsed;
  const duration = f.banner === tempo.replyBanner ? tempo.replySlow : tempo.slow;
  const u = clamp(a / (duration + 0.09), 0, 1);
  if (u === 1) return;
  const strength = (1 - smooth(u)) * 0.73;
  g.save();
  const shade = g.createRadialGradient(x, y, 90, x, y, 1210);
  shade.addColorStop(0, '#08112700');
  shade.addColorStop(0.62, '#060b2459');
  shade.addColorStop(1, '#04041bd9');
  g.fillStyle = shade;
  g.globalAlpha = strength;
  g.fillRect(view.left, view.top, view.width, view.height);
  for (let j = 0; j < 28; j++) {
    const left = j % 2 === 0;
    const px = view.left + (left ? -7 : view.width + 7),
      py = view.top + (((j * 37) % 57) / 56) * view.height;
    const r = (0.05 + ((j * 17) % 11) * 0.011) * (0.7 + u);
    g.beginPath();
    g.moveTo(px, py - 2 - (j % 6) * 2);
    g.lineTo(px + (x - px) * r, py + (y - py) * r);
    g.lineTo(px, py + 2);
    g.closePath();
    g.fillStyle = j % 3 ? '#fffbe496' : fxColors[f.id];
    g.fill();
  }
  g.restore();
}

export function pointCard(s: Match, g: CanvasRenderingContext2D, view: ScreenFrame) {
  const drill = s.training >= 9,
    own = s.lastWin === 0;
  const duration = drill ? tempo.practice : s.finalPoint ? tempo.finalPoint : tempo.point;
  const elapsed = Math.max(0, duration - s.delay);
  const p = new Paint(g, {}, null, 0, s.motionOK, elapsed * 1000, view);
  const [a, b] = s.score;
  const label = drill
    ? own
      ? '救回!'
      : '漏接!'
    : s.finalPoint
      ? own
        ? '拿下比赛!'
        : '对方获胜'
      : a === b && a >= s.finishLine
        ? '平分!'
        : !s.turns
          ? own
            ? '我方 ACE!'
            : '对方 ACE!'
          : own
            ? '我方得分!'
            : '对方得分!';
  const pop = s.motionOK ? punch(elapsed / 0.22) : 1,
    end = s.motionOK ? smooth(1 - s.delay / 0.205) : 0;
  const ink = own ? '#1560d5' : '#c3294c',
    accent = own ? '#70f0ff' : '#ffaa78';
  g.save();
  g.translate(450, 722 - 27 * (1 - pop) + 14 * end);
  g.globalAlpha *= 1 - end;
  const z = 0.83 + 0.17 * pop + (s.motionOK ? 0.066 * Math.sin(Math.PI * pop) : 0);
  g.scale(z, z);
  g.rotate(-0.046);
  const w = drill ? 224 : 319;
  p.shape(
    [
      [-w - 21, -53],
      [w + 14, -53],
      [w - 18, 75],
      [-w - 54, 75],
    ],
    '#03091cbb',
  );
  p.shape(
    [
      [-w - 20, -68],
      [w + 20, -68],
      [w - 12, 58],
      [-w - 52, 58],
    ],
    p.grad(-w, 0, w, 0, ink, '#101d46', ink),
    '#060d28',
    9,
  );
  p.shape(
    [
      [-w - 19, -64],
      [w + 18, -64],
      [w + 14, -54],
      [-w - 21, -54],
    ],
    accent,
  );
  p.ink(label, -10, -6, drill ? 78 : 74, own ? yellow : white, 2 * w - 45);
  if (!drill) {
    const count = s.turns >= 1 ? '  ·  ' + s.turns + ' 拍' : '';
    p.panel(-187, 65, 374, 72, 17, '#071733ed', accent, 4);
    p.ink(a + '  :  ' + b + count, 0, 99, 43, white, 344);
  }
  g.restore();
}
