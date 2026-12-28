import { navIcon } from "./profileArt";
import { lookTile } from "../present/looks";
import { stickerIcon } from "./stickerArt";
import { designFrame, drawBackdrop } from "./backdrop";
import { settle } from "./navigationMotion";
import type { Button, Images, Vec } from "./types";

export const white = "#ffffff",
  ice = "#a5daff",
  mint = "#5af7de",
  yellow = "#ffdf45",
  navy = "#0c1a38",
  lime = "#dcff50";
type Fill = string | CanvasGradient;
type Align = "left" | "center" | "right";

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

  private hitX = 0;
  private hitY = 0;
  get edge() {
    return this.view.edge ?? 0;
  }
  entry(delay = 0, duration = 245) {
    return this.motion ? settle(this.elapsed - delay, duration) : 0;
  }
  // Shift each group as one, including touch targets and pressed feedback.
  shiftY(dy: number, draw: () => void) {
    this.shift(0, dy, draw);
  }
  shift(dx: number, dy: number, draw: () => void) {
    if (!dx && !dy) return draw();
    const beforeX = this.hitX, beforeY = this.hitY;
    this.g.save();
    this.g.translate(dx, dy);
    this.hitX += dx;
    this.hitY += dy;
    try {
      draw();
    } finally {
      this.hitX = beforeX;
      this.hitY = beforeY;
      this.g.restore();
    }
  }
  hit(
    x: number,
    y: number,
    w: number,
    h: number,
    tap: () => void,
    swipeHero = false,
  ) {
    this.targets.push({ x: x + this.hitX, y: y + this.hitY, w, h, tap, swipeHero });
    return (
      !!this.down && inside(this.targets[this.targets.length - 1], ...this.down)
    );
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
  // For captions on a busy background. Don't make a static label look tappable.
  veil(x: number, y: number, w: number, h: number) {
    const wash = this.g.createLinearGradient(x, y, x + w, y);
    wash.addColorStop(0, "#061a4500");
    wash.addColorStop(0.23, "#061a4599");
    wash.addColorStop(0.5, "#061a45b0");
    wash.addColorStop(0.77, "#061a4599");
    wash.addColorStop(1, "#061a4500");
    this.rect(x, y, w, h, wash);
  }
  panel(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: Fill,
    stroke?: string,
    border = 3,
  ) {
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
    points.forEach(([x, y], i) =>
      i ? this.g.lineTo(x, y) : this.g.moveTo(x, y),
    );
    this.finish(fill, stroke, border);
  }
  circle(
    x: number,
    y: number,
    r: number,
    fill: Fill,
    stroke?: Fill,
    border = 3,
  ) {
    this.g.beginPath();
    this.g.arc(x, y, r, 0, Math.PI * 2);
    this.finish(fill, stroke, border);
  }
  finish(fill: Fill, stroke?: Fill, border = 3) {
    const g = this.g;
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.lineWidth = border;
      g.lineJoin = "round";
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
    align: Align = "center",
    weight = 800,
    outline?: string,
    italic = false,
  ) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    if (italic) g.transform(1, 0, -0.18, 1, 0, 0);
    g.textAlign = align;
    g.textBaseline = "middle";
    g.font =
      weight +
      " " +
      size +
      'px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    if (outline) {
      g.strokeStyle = outline;
      g.lineJoin = "round";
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
    align: Align = "center",
  ) {
    const g = this.g;
    g.save();
    g.textAlign = align;
    g.textBaseline = "middle";
    g.font =
      "900 " +
      size +
      'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
    g.lineJoin = "round";
    if (size >= 45 && align === "center") {
      g.translate(x, y);
      g.transform(1, 0, -0.09, 1, 0, 0);
      x = y = 0;
    }
    g.strokeStyle = "#061937";
    g.lineWidth = Math.max(3, size * 0.155);
    g.strokeText(String(s), x, y + size * 0.075, max);
    g.strokeText(String(s), x, y, max);
    g.fillStyle = color;
    g.fillText(String(s), x, y, max);
    g.restore();
  }
  box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: Fill,
    shade: Fill = "#123980",
    r = 25,
  ) {
    const d = Math.min(13, h * 0.13);
    this.panel(x, y + 7, w, h, r, "#031739", "#031739", 6);
    this.panel(x, y, w, h, r, shade, "#041838", 6);
    this.panel(
      x + 3,
      y + 3,
      w - 6,
      h - d - 3,
      r - 2,
      typeof fill === "string" && typeof shade === "string" && fill.length === 7
        ? this.grad(x, y, x + w * 0.3, y + h, fill, shade)
        : fill,
      "#8cdfff88",
      3,
    );
    this.g.save();
    this.g.clip();
    this.rect(x, y, w, Math.min(h * 0.12, 10), "#ffffff42");
    this.g.restore();
  }
  // Converging sides meet above screen centre. Keep the original rectangular touch target.
  keyFace(
    x: number,
    y: number,
    w: number,
    h: number,
    top: string,
    bottom: string,
    edge: string,
    pressed = false,
    outline = "#030e29",
    glint = false,
  ) {
    const g = this.g,
      depth = Math.min(16, h * 0.105) * (pressed ? 0.45 : 1),
      shadow = pressed ? 2 : 7;
    const r = Math.min(48, h * 0.3, w * 0.24);
    const taper = Math.min(w * 0.048, h * 0.053);
    const drift =
      Math.max(-1, Math.min(1, (450 - x - w / 2) / 270)) * taper * 0.96;
    const rim = Math.min(6, h * 0.055);
    function path(inset: number, offset: number, base: number) {
      const l = x + inset,
        rr = x + w - inset,
        t = y + inset + offset,
        b = y + h + offset - base - inset;
      const lt = l + taper + drift,
        rt = rr - taper + drift;
      const rad = Math.min(r - inset, (b - t) * 0.47);
      const k = rad / (b - t);
      g.beginPath();
      g.moveTo(lt + rad, t);
      g.lineTo(rt - rad, t);
      g.quadraticCurveTo(rt, t, rt + (rr - rt) * k, t + rad);
      g.lineTo(rr + (rt - rr) * k, b - rad);
      g.quadraticCurveTo(rr, b, rr - rad, b);
      g.lineTo(l + rad, b);
      g.quadraticCurveTo(l, b, l + (lt - l) * k, b - rad);
      g.lineTo(lt + (l - lt) * k, t + rad);
      g.quadraticCurveTo(lt, t, lt + rad, t);
    }
    g.save();
    path(0, shadow, 0);
    this.finish("#020c26", "#020c26", rim);
    path(0, 0, 0);
    this.finish(edge, outline, rim);
    path(rim * 0.82, 0, depth);
    this.finish(
      this.grad(x, y, x, y + h, top, bottom),
      "#ffffff91",
      rim * 0.72,
    );
    g.clip();
    this.shape(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h * 0.12],
        [x, y + h * 0.41],
      ],
      "#ffffff32",
    );
    // Cross the bevel before lettering is drawn, so the label never washes out.
    if (glint && this.motion && !pressed && this.elapsed > 140 && this.elapsed < 515) {
      const u = (this.elapsed - 140) / 375;
      const l = x - h + (w + 2 * h) * u;
      const light = this.grad(l - h * 0.47, y, l + h * 0.41, y + h * 0.43,
        "#ffffff00", "#ffffffa0", "#ffffff00");
      this.rect(x, y, w, h, light);
    }
    g.restore();
  }
  actionText(label: string, x: number, y: number, size: number, max: number) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.transform(1, 0, -0.15, 1, 0, 0);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font =
      "900 " +
      size +
      'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
    g.lineJoin = "round";
    g.strokeStyle = "#020b21";
    g.lineWidth = size * 0.176;
    g.strokeText(label, 0, size * 0.068, max);
    g.strokeText(label, 0, 0, max);
    g.strokeStyle = "#fff";
    g.lineWidth = size * 0.018;
    g.strokeText(label, 0, 0, max);
    g.fillStyle = "#fff";
    g.fillText(label, 0, 0, max);
    g.restore();
  }
  button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    tap: () => void,
    style:
      | "blue"
      | "purple"
      | "lime"
      | "gold"
      | "red"
      | "dark"
      | "aqua" = "blue",
    size = 38,
    icon = -1,
  ) {
    const pressed = this.hit(x, y, w, h, tap);
    const [a, b, c] = {
      aqua: ["#53fff1", "#05cace", "#01849f"],
      blue: ["#46caff", "#0674f4", "#053caa"],
      dark: ["#2664ca", "#1845a1", "#112976"],
      purple: ["#ac78ff", "#7031ed", "#411eaa"],
      lime: ["#a9f72b", "#4bc30a", "#208d00"],
      gold: ["#ffff56", "#ffce00", "#ef9200"],
      red: ["#ff6963", "#ed2448", "#ad0035"],
    }[style];
    y += pressed ? 7 : 0;
    h -= pressed ? 7 : 0;
    this.keyFace(x, y, w, h, a, b, c, pressed, undefined, style === "gold" && w >= 300);
    if (!label) return;
    const d = Math.min(16, h * 0.105),
      dark = "#041635",
      sz = Math.min(h * 0.69, w * 0.24),
      space = icon < 0 ? 0 : sz + 10;
    const tx = x + (w + space) / 2,
      ty = y + (h - d) / 2;
    if (icon === 102) navIcon(this, "rules", x + 21 + sz / 2, ty, sz);
    else if (icon === 101) stickerIcon(this.g, x + 21 + sz / 2, ty, sz);
    else if (icon === 100) {
      for (const dx of [0, sz * 0.37]) {
        const xx = x + 23 + dx,
          yy = ty,
          sw = sz * 0.55;
        this.shape(
          [
            [xx, yy - sw * 0.58],
            [xx + sw * 0.44, yy - sw * 0.58],
            [xx + sw * 0.91, yy],
            [xx + sw * 0.44, yy + sw * 0.58],
            [xx, yy + sw * 0.58],
            [xx + sw * 0.46, yy],
          ],
          dark,
        );
      }
    } else if (icon >= 0 && this.art.book)
      this.g.drawImage(
        this.art.book,
        (icon % 8) * 168,
        Math.floor(icon / 8) * 168,
        168,
        168,
        x + 18,
        ty - sz / 2,
        sz,
        sz,
      );
    this.actionText(label, tx, ty - 1, size, w - space - 38);
  }
  portrait(id: number, x: number, y: number, size: number, fill: Fill) {
    this.g.save();
    this.panel(x, y, size, size, 21, fill, "#060d26", 7);
    this.g.clip();
    this.head(id, x, y, size);
    this.g.restore();
  }
  image(id: string, x = 0, y = 0, w = 900, h = 1600) {
    const img = this.art[id];
    if (img) this.g.drawImage(img, x, y, w, h);
  }
  athlete(id: number, cx: number, feet: number, height: number) {
    const sheet = this.art[id < 3 ? "teamSun" : "teamSea"];
    if (!sheet || id < 0 || id > 5) return false;
    const w = (620 * height) / 845;
    this.g.drawImage(
      sheet,
      (id % 3) * 620,
      0,
      619,
      845,
      cx - w / 2,
      feet - height,
      w,
      height,
    );
    return true;
  }
  avatar(id: number, x: number, y: number, w: number) {
    if (this.athlete(id, x + w * 0.5, y + w * 0.96, w * 0.94)) return;
    const { image, x: sx, y: sy, size: span } = lookTile(id, this.art);
    if (image) this.g.drawImage(image, sx, sy, span, span, x, y, w, w);
  }
  face(id: number, x: number, y: number, size: number, color: Fill) {
    this.g.save();
    this.circle(x, y, size / 2, color, white, 4);
    this.g.clip();
    this.head(id, x - size / 2, y - size / 2, size);
    this.g.restore();
  }
  head(id: number, x: number, y: number, size: number) {
    if (this.art.vinylHeads && id >= 0 && id < 6) {
      this.g.drawImage(
        this.art.vinylHeads,
        id * 320,
        0,
        320,
        320,
        x,
        y,
        size,
        size,
      );
      return;
    }
    const { image, x: sx, y: sy, size: span } = lookTile(id, this.art, true);
    if (image) this.g.drawImage(image, sx, sy, span, span, x, y, size, size);
  }

  fillScreen(color: Fill) {
    const { left, top, width, height } = this.view;
    this.rect(left, top, width, height, color);
  }
  backplate(style: "court" | "book" | "night" = "court") {
    drawBackdrop(this, style);
  }
  backButton(tap: () => void) {
    this.button(32, 28, 110, 105, "", tap);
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
      "#050a1c",
      6,
    );
  }
  title(label: string, back: () => void, _text?: string) {
    this.backplate();
    this.shiftY(-this.edge - 33 * this.entry(), () => {
      this.backButton(back);
      this.ink(label, 450, 83, 74, white, 575);
    });
  }
}
export function inside(b: Button, x: number, y: number) {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}
