import { lookTile } from '../present/looks';
import { designFrame, drawBackdrop } from './backdrop';
import type { Button, Images, Vec } from './types';

export const white = '#ffffff',
  ice = '#a5daff',
  mint = '#5af7de',
  yellow = '#ffdf45',
  navy = '#0c1a38',
  lime = '#dcff50';
type Fill = string | CanvasGradient;
type Align = 'left' | 'center' | 'right';

/** All coordinates are in the same 900 × 1600 space as the court overlay. */
export class Paint {
  readonly targets: Button[] = [];
  constructor(
    readonly g: CanvasRenderingContext2D,
    readonly art: Images,
    readonly down: Vec | null,
    readonly now = 0,
    readonly motion = true,
    readonly elapsed = 0,
    readonly view = designFrame,
  ) {}

  hit(x: number, y: number, w: number, h: number, tap: () => void) {
    this.targets.push({ x, y, w, h, tap });
    return !!this.down && inside(this.targets[this.targets.length - 1], ...this.down);
  }
  grad(x: number, y: number, x2: number, y2: number, ...stops: string[]) {
    const fill = this.g.createLinearGradient(x, y, x2, y2);
    stops.forEach((c, i) => fill.addColorStop(i / (stops.length - 1), c));
    return fill;
  }
  rect(x: number, y: number, w: number, h: number, color: Fill) {
    this.g.fillStyle = color;
    this.g.fillRect(x, y, w, h);
  }
  panel(x: number, y: number, w: number, h: number, r: number, fill: Fill, stroke?: string, border = 3) {
    const g = this.g;
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    this.finish(fill, stroke, border);
  }
  shape(points: Vec[], fill: Fill, stroke?: string, border = 3) {
    this.g.beginPath();
    points.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.finish(fill, stroke, border);
  }
  circle(x: number, y: number, r: number, fill: Fill, stroke?: string, border = 3) {
    this.g.beginPath();
    this.g.arc(x, y, r, 0, Math.PI * 2);
    this.finish(fill, stroke, border);
  }
  finish(fill: Fill, stroke?: string, border = 3) {
    const g = this.g;
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.lineWidth = border;
      g.lineJoin = 'round';
      g.strokeStyle = stroke;
      g.stroke();
    }
  }
  text(
    s: string | number,
    x: number,
    y: number,
    size: number,
    color: Fill = white,
    max = 870,
    align: Align = 'center',
    weight = 800,
    outline?: string,
    italic = false,
  ) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    if (italic) g.transform(1, 0, -0.18, 1, 0, 0);
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.font = weight + ' ' + size + 'px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    if (outline) {
      g.strokeStyle = outline;
      g.lineJoin = 'round';
      g.lineWidth = Math.max(3, size * 0.14);
      g.strokeText(String(s), 0, 0, max);
    }
    g.fillStyle = color;
    g.fillText(String(s), 0, 0, max);
    g.restore();
  }

  ink(
    s: string | number,
    x: number,
    y: number,
    size: number,
    color: Fill = white,
    max = 870,
    align: Align = 'center',
  ) {
    const g = this.g;
    g.save();
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.font = '900 ' + size + 'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
    g.lineJoin = 'round';
    g.strokeStyle = '#04091a';
    g.lineWidth = Math.max(3, size * 0.18);
    g.strokeText(String(s), x, y + size * 0.075, max);
    g.strokeText(String(s), x, y, max);
    g.fillStyle = color;
    g.fillText(String(s), x, y, max);
    g.restore();
  }
  box(x: number, y: number, w: number, h: number, fill: Fill, shade: Fill = '#123980', r = 25) {
    const d = Math.min(13, h * 0.13);
    this.panel(x, y + 6, w, h, r, '#050a1c', '#050a1c', 6);
    this.panel(x, y, w, h, r, shade, '#050a1c', 6);
    this.panel(x + 3, y + 3, w - 6, h - d - 3, r - 2, fill);
    this.g.save();
    this.g.clip();
    this.rect(x, y, w, Math.min(h * 0.35, 16), '#ffffff38');
    this.g.restore();
  }
  button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    tap: () => void,
    style: 'blue' | 'purple' | 'lime' | 'gold' | 'red' | 'dark' = 'blue',
    size = 38,
  ) {
    const pressed = this.hit(x, y, w, h, tap);
    const [a, b, c] = {
      blue: ['#37beff', '#0077ef', '#003eb5'],
      dark: ['#2664ca', '#1845a1', '#112976'],
      purple: ['#ac78ff', '#7031ed', '#411eaa'],
      lime: ['#a9f72b', '#4bc30a', '#208d00'],
      gold: ['#ffe734', '#ffc000', '#f38400'],
      red: ['#ff6963', '#ed2448', '#ad0035'],
    }[style];
    y += pressed ? 7 : 0;
    h -= pressed ? 7 : 0;
    this.box(x, y, w, h, this.grad(x, y, x, y + h * 0.87, a, b), c, Math.min(26, h * 0.23));
    if (w >= 189 && h >= 70) {
      this.g.save();
      this.g.clip();
      this.shape(
        [
          [x + 4, y + 12],
          [x + w - 5, y + 12],
          [x + w - 5, y + h * 0.27],
          [x + 6, y + h * 0.47],
        ],
        '#ffffff17',
      );
      if (!pressed && this.motion && this.now && (style === 'gold' || style === 'lime') && w >= 310) {
        const u = ((this.now + Math.round(x) * 3) % 3580) / 970;
        if (u <= 1) {
          const v = x - 80 + (w + 240) * u;
          for (const offset of [0, 58]) {
            const n = v + offset,
              width = offset ? 11 : 42;
            this.shape(
              [
                [n, y],
                [n + width, y],
                [n + width - 73, y + h],
                [n - 73, y + h],
              ],
              '#fffcd752',
            );
          }
        }
      }
      this.g.restore();
    }
    if (pressed) this.panel(x + 4, y + 4, w - 8, h - 9, 20, '#09103028');
    if (label) this.ink(label, x + w * 0.5, y + h * 0.5 - 4, size, white, w - 28);
  }
  portrait(id: number, x: number, y: number, size: number, fill: Fill) {
    this.g.save();
    this.panel(x, y, size, size, 21, fill, '#060d26', 7);
    this.g.clip();
    this.head(id, x, y, size);
    this.g.restore();
  }
  image(id: string, x = 0, y = 0, w = 900, h = 1600) {
    const img = this.art[id];
    if (img) this.g.drawImage(img, x, y, w, h);
  }
  avatar(id: number, x: number, y: number, w: number) {
    const { image, x: sx, y: sy, size: span } = lookTile(id, this.art);
    if (image) this.g.drawImage(image, sx, sy, span, span, x, y, w, w);
  }
  face(id: number, x: number, y: number, size: number, color: string) {
    this.g.save();
    this.circle(x, y, size / 2, color, white, 4);
    this.g.clip();
    this.head(id, x - size / 2, y - size / 2, size);
    this.g.restore();
  }
  head(id: number, x: number, y: number, size: number) {
    const { image, x: sx, y: sy, size: span } = lookTile(id, this.art, true);
    if (image) this.g.drawImage(image, sx, sy, span, span, x, y, size, size);
  }

  fillScreen(color: Fill) {
    const { left, top, width, height } = this.view;
    this.rect(left, top, width, height, color);
  }
  backplate(style: 'court' | 'book' | 'night' = 'court') {
    drawBackdrop(this, style);
  }
  backButton(tap: () => void) {
    this.button(32, 28, 110, 105, '', tap);
    this.shape(
      [
        [47, 76],
        [87, 42],
        [87, 60],
        [121, 60],
        [121, 91],
        [87, 91],
        [87, 109],
      ],
      white,
      '#050a1c',
      6,
    );
  }
  title(label: string, back: () => void, _text?: string) {
    this.backplate();
    this.backButton(back);
    this.ink(label, 450, 83, 74, white, 575);
  }
}
export function inside(b: Button, x: number, y: number) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}
