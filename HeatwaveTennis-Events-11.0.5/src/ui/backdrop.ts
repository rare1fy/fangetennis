import type { Paint } from './paint';
import type { Images } from './types';
import { layoutMetrics } from '../platform/layout';

export type ScreenFrame = {
  left: number;
  top: number;
  width: number;
  height: number;
  edge?: number;
};
export const designFrame: ScreenFrame = {
  left: 0,
  top: 0,
  width: 900,
  height: 1600,
};
type MakeCanvas = (width: number, height: number) => HTMLCanvasElement;

// Safe areas position the controls. The background spans the entire physical canvas.
export function screenFrame(w: number, h: number, safeTop: number, safeBottom: number, left = 0, right = 0): ScreenFrame {
  const { scale, x, y, edge } = layoutMetrics(w, h, safeTop, safeBottom, left, right);
  return {
    width: w / scale,
    height: h / scale,
    left: -x / scale,
    top: -y / scale,
    edge,
  };
}
export const tileSize = 416,
  period = 12800;
export function drift(now: number, motion: boolean) {
  return motion ? ((now % period) / period) * tileSize : 0;
}

function makeTile(make: MakeCanvas) {
  const tile = make(tileSize, tileSize);
  const c = tile.getContext('2d')!;
  c.lineCap = 'round';
  c.strokeStyle = c.fillStyle = '#fff';
  for (const [x, y, isRacket] of [
    [80, 91, 0],
    [289, 91, 1],
    [125, 299, 1],
    [333, 299, 0],
  ]) {
    c.save();
    c.translate(x, y);
    c.rotate(0.66);
    if (isRacket) {
      c.translate(0, -16);
      c.beginPath();
      c.ellipse(0, 0, 34, 45, 0, 0, Math.PI * 2);
      c.lineWidth = 9;
      c.stroke();
      c.save();
      c.clip();
      c.beginPath();
      for (let k = -2; k <= 2; k++) {
        c.moveTo(k * 16, -46);
        c.lineTo(k * 16, 46);
        c.moveTo(-35, k * 16);
        c.lineTo(35, k * 16);
      }
      c.lineWidth = 6;
      c.stroke();
      c.restore();
      c.beginPath();
      c.moveTo(0, 47);
      c.lineTo(0, 70);
      c.lineWidth = 12;
      c.stroke();
      c.beginPath();
      c.moveTo(0, 60);
      c.lineTo(0, 81);
      c.lineWidth = 20;
      c.stroke();
    } else {
      c.beginPath();
      c.arc(0, 0, 42, 0, 2 * Math.PI);
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = 7;
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.arc(sign * 51, 0, 36, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.restore();
  }
  return tile;
}

// The shipped title and buttons have continuous inked outlines. Key just the exterior
// blue pixels once at load time, preserving enclosed blue details and all lettering.
function controls(club: CanvasImageSource, make: MakeCanvas) {
  const w = 900,
    h = 1600,
    layer = make(w, h),
    c = layer.getContext('2d')!;
  c.drawImage(club, 0, 0, w, h);
  c.clearRect(0, 635, w, 642);
  const key = (top: number, height: number) => {
    const frame = c.getImageData(0, top, w, height);
    const px = frame.data,
      n = w * height,
      queue = new Int32Array(n);
    let end = 0;
    function visit(i: number) {
      const p = i * 4;
      if (!px[p + 3] || (px[p + 2] < 137 && px[p + 1] < 103 && px[p] < 82)) return;
      px[p + 3] = 0;
      queue[end++] = i;
    }
    for (let j = 0; j < w; j++) {
      visit(j);
      visit(n - 1 - j);
    }
    for (let j = 0; j < n; j += w) {
      visit(j);
      visit(j + w - 1);
    }
    for (let j = 0; j < end; j++) {
      const i = queue[j];
      if (i % w) visit(i - 1);
      if ((i + 1) % w) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < n - w) visit(i + w);
    }
    c.putImageData(frame, 0, top);
  };
  key(0, 635);
  key(1277, 323);
  return layer;
}
export function prepareBackdrop(images: Images, make: MakeCanvas) {
  const horizon = make(900, 750),
    ctx = horizon.getContext('2d')!;
  // This strip starts below the last printed racket. Alpha feathers it into the
  // live sky and foreground so the palms stay stationary as the pattern travels.
  ctx.drawImage(images.blue, 0, -850, 900, 1600);
  ctx.globalCompositeOperation = 'destination-in';
  const alpha = ctx.createLinearGradient(0, 0, 0, 750);
  alpha.addColorStop(0, '#ffffff00');
  alpha.addColorStop(0.052, 'white');
  alpha.addColorStop(0.59, 'white');
  alpha.addColorStop(0.99, '#ffffff00');
  ctx.fillStyle = alpha;
  ctx.fillRect(0, 0, 900, 750);
  images.horizon = horizon;
  images.pattern = makeTile(make);
  images.club = controls(images.club, make);
  if (!images.looks) return;
  // The change-player tile originally had two faces painted into its backdrop.
  const tile = (images.club as HTMLCanvasElement).getContext('2d')!;
  const wash = tile.createLinearGradient(0, 1296, 0, 1392);
  wash.addColorStop(0, '#008aff');
  wash.addColorStop(1, '#0067d6');
  tile.fillStyle = wash;
  tile.fillRect(151, 1297, 155, 94);
}
export function drawBackdrop(p: Paint, style: 'court' | 'book' | 'night') {
  const { left, top, width, height } = p.view,
    g = p.g;
  if (p.art.island) {
    p.image('island', left, top, width, height);
    if (style === 'night') p.fillScreen('#251560be');
    else p.fillScreen(gSky());
    return;
  }
  function gSky() {
    return p.grad(0, 0, 0, 1600, '#00367e44', '#005ab080', '#0046a89e');
  }
  const bottom = top + height,
    right = left + width;
  const sky = g.createLinearGradient(0, top, 0, bottom);
  const colors =
    style === 'night'
      ? ['#411184', '#7622c6', '#ce70fa', '#8131cc', '#3f127c']
      : style === 'book'
        ? ['#0564dc', '#138dfa', '#29b3ff', '#157deb', '#014dc3']
        : ['#0069ee', '#0baaff', '#52e4ff', '#129bfc', '#0065f3'];
  const middle = style === 'court' ? (975 - top) / height : 0.5;
  for (const [j, t] of [0, middle * 0.54, middle, middle + (1 - middle) * 0.44, 1].entries())
    sky.addColorStop(t, colors[j]);
  p.fillScreen(sky);
  if (style === 'court') {
    const bloom = g.createRadialGradient(450, 785, 12, 450, 785, 675);
    bloom.addColorStop(0, '#83ffffa3');
    bloom.addColorStop(1, '#5afcff00');
    p.fillScreen(bloom);
  }
  if (p.art.pattern) {
    const shift = drift(p.now, p.motion);
    const x0 = Math.floor((left + shift) / tileSize) * tileSize - shift;
    const y0 = Math.floor((top - shift) / tileSize) * tileSize + shift;
    g.save();
    g.globalAlpha = style === 'court' ? 0.197 : 0.126;
    for (let y = y0; y < bottom; y += tileSize) {
      for (let x = x0; x < right; x += tileSize) p.image('pattern', x, y, tileSize, tileSize);
    }
    g.restore();
  }
  if (style === 'court' && p.art.horizon) p.image('horizon', left, 850, width, 750);
}
