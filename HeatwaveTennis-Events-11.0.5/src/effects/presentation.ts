import { clamp, fxColors, names, ult } from '../core/data';
import { tempo } from '../core/tempo';
import type { Match } from '../core/match';
import type { Images } from '../ui/types';
import { Paint, white, yellow } from '../ui/paint';
import { lookTile } from '../present/looks';
import type { ScreenFrame } from '../ui/backdrop';

type CutIn = {
  phase: Match['phase'];
  motionOK: boolean;
  focus: { id: number; elapsed: number; banner: number; who?: number; ult?: boolean; name?: string } | null;
  ball: { cutIn?: boolean; special?: string; united?: boolean };
};

export function showingUltimate(s: CutIn) {
  const f = s.focus;
  return !!(s.phase === 'live' && s.ball.cutIn && f?.ult && f.elapsed >= 0 && f.elapsed < f.banner);
}
const smooth = (x: number) => {
  const a = clamp(x, 0, 1);
  return a * a * (3 - 2 * a);
};
const punch = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;

const bannerCenter = (who?: number) => who ? 1205 : 320;

// Sample the base and knob separately as the banner crosses a held thumb.
// Keep the direction arc and touch geometry unchanged.
export function stickBaseOpacity(s: CutIn, y: number) {
  if (!s.focus || !showingUltimate(s)) return 1;
  const { who, elapsed, banner } = s.focus;
  const distance = Math.abs(y - bannerCenter(who));
  const overlap = smooth((224 - distance) / 74);
  return 1 - 0.84 * overlap * smooth(Math.min(elapsed, banner - elapsed) / 0.09);
}

// Paint on the opposite baseline from the hitter. A full-height opening is
// followed by a long readable hold, then a peel towards the edge of the HUD.
export function ultimateCard(s: CutIn, g: CanvasRenderingContext2D, images: Images, view: ScreenFrame) {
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
  const y0 = bannerCenter(who);
  const width = Math.max(600, 450 - view.left + 42);
  g.save();
  g.translate(450, y0 + (who ? 25 : -65) * exit);
  g.transform(1, -0.049, 0, 1, 0, 0);
  g.globalAlpha = clamp(Math.min(1, t * 28, (1 - t) * 15), 0, 1);
  const reveal = (who ? 0.83 : 1) * (0.065 + 0.935 * start - 0.93 * exit);
  g.scale(1, reveal);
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
  const human = image === images.vinylHeads || image === images.looks;
  // The diagonal window opens vertically. Keep the face at its natural aspect
  // inside it, including the shallower opponent banner. Both scales stay strictly positive.
  g.scale(1, 1 / reveal);
  const scale = (human ? 415 : 394) * (who ? 0.90 : 1);
  const center = -255 - 190 * (1 - start) + 32 * t;
  g.translate(center, (human ? -31 : -18) - (who ? 10 : 0));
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
export function actionPulse(s: CutIn, g: CanvasRenderingContext2D, view: ScreenFrame, x: number, y: number) {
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

export function contactFlash(
  g: CanvasRenderingContext2D, view: ScreenFrame, ox: number, oy: number, c: string, v: number,
) {
  g.save();
  const shade = g.createRadialGradient(ox, oy, 125, ox, oy, 1230);
  shade.addColorStop(0, '#060b2300');
  shade.addColorStop(1, '#080d2ac9');
  g.globalAlpha = v;
  g.fillStyle = shade;
  g.fillRect(view.left, view.top, view.width, view.height);
  g.translate(ox, oy);
  g.globalCompositeOperation = 'lighter';
  // The contact flash peaks at racquet extension, then falls away before the bounce.
  g.globalAlpha = 0.45 * Math.pow(v, 7);
  const flare = g.createRadialGradient(0, 0, 0, 0, 0, 78);
  flare.addColorStop(0, 'white');
  flare.addColorStop(0.22, c + 'bd');
  flare.addColorStop(1, c + '00');
  g.fillStyle = flare;
  g.fillRect(-114, -114, 228, 228);
  g.rotate(-0.24);
  g.scale(1, 0.058);
  g.scale(2, 1);
  g.fillRect(-114, -114, 228, 228);
  g.restore();
}

// Skia builds separate raster pipelines for the thin opening, translucent
// portrait and expanded banner. Submit those combinations before live play.
// The throwaway canvas never touches the HUD or the match state.
export function prepareCutIn(images: Images, view: ScreenFrame) {
  if (typeof document === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
  try {
    const surface = new OffscreenCanvas(720, 418);
    const context = surface.getContext('2d');
    if (!context || !surface.transferToImageBitmap) return;
    // Paint and this renderer use only the common subset of the two 2D contexts.
    const g = context as unknown as CanvasRenderingContext2D;
    g.scale(.8, .8);
    for (const elapsed of [.007, .031, .12]) {
      const cue: CutIn = {
        phase: 'live', motionOK: true, ball: {cutIn: true},
        focus: {id: 0, who: 0, ult: true, elapsed, banner: tempo.banner},
      };
      actionPulse(cue, g, view, 440, 140);
      contactFlash(g, view, 440, 140, fxColors[0], .49);
      ultimateCard(cue, g, images, view);
      surface.transferToImageBitmap().close();
    }
  } catch {
    // Context allocation and bitmap transfer can be unavailable in a WebView.
  }
}

export function pointCard(s: Match, g: CanvasRenderingContext2D, view: ScreenFrame) {
  const drill = s.training >= 9,
    own = s.lastWin === 0;
  const duration = drill ? tempo.practice : s.finalPoint ? tempo.finalPoint : tempo.point;
  const elapsed = Math.max(0, duration - s.delay);
  const p = new Paint(g, {}, null, 0, s.motionOK, elapsed * 1000, view);
  const label = drill ? (own ? '救回!' : '漏接!') : own ? '我方得分!' : '对方得分!';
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
  // A rising fan of gold on a win. On a miss the red shards fall away
  // beneath the strip. Keep both bursts short of the next serve.
  if (s.motionOK && elapsed < 0.62) {
    const t = elapsed / 0.62;
    const n = s.qualityMode === '流畅' ? 3 : 6;
    g.save();
    for (let i = 0; i < n; i++) {
      const u = clamp((t - i * 0.025) / 0.86, 0, 1);
      const d = punch(u);
      const side = i % 2 ? -1 : 1;
      const rise = (i % 3) * 33 + 46;
      g.globalAlpha = 1 - u * u;
      const x = side * (w * (0.27 + 0.21 * (i % 3)) + 84 * d);
      const y = own ? -44 - rise * d + u * u * 34 : 48 + rise * u * u + 37 * d;
      g.save();
      g.translate(x, y);
      g.rotate((own ? 0.56 : -0.48) * side);
      const h = (own ? -1 : 1) * (51 - 43 * u);
      p.shape(
        [[0, h], [12, 0], [0, -h * 0.7], [-8, 0]],
        i % 3 ? accent : own ? yellow : '#ff5662',
        '#071b4d',
        3,
      );
      p.shape([[0, h * 0.85], [6, 1], [0, -h * 0.35]], white);
      g.restore();
    }
    g.restore();
  }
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
  if (s.motionOK && elapsed < 0.43) {
    g.save();
    g.clip();
    const x = (2 * smooth(elapsed / 0.43) - 1) * (w + 80) * (own ? 1 : -1);
    p.rect(x - 60, -66, 120, 14, p.grad(x - 60, 0, x + 60, 0, '#fff0', white, '#fff0'));
    g.restore();
  }
  // Keep a contrasting edge on the settled card, even if the burst is skipped.
  p.shape(
    [[-w - 45, 47], [w - 14, 47], [w - 16, 54], [-w - 47, 54]],
    own ? '#fff07a' : '#ffc6a8',
  );
  p.ink(label, -10, -6, drill ? 78 : 74, own ? yellow : white, 2 * w - 45);
  g.restore();
}
