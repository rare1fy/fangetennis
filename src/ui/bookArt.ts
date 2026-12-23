import type { Paint } from './paint';
import type { Page } from './types';

/** The state belongs to a single UI, never to the simulation or another local match. */
export function createPanelState(open?: (page: Page) => void, resume?: () => void) {
  return {
    open,
    resume,
    event: 1,
    popup: null as 'tips' | 'exit' | number | null,
    popupAt: 0,
    changes: {} as Record<string, { value: number; from: number; time: number }>,
  };
}
export type PanelState = ReturnType<typeof createPanelState>;
export const ink = '#0a1234',
  gold = '#ffdf23',
  paper = '#ecfaff',
  cyan = '#75ebff';
export const fields = ['#ea4549', '#8740db', '#1583ec', '#10a39e', '#be41ca', '#3776ee'];

// Deterministic CJK layout also works in mini-game canvases without measureText.
export function units(text: string) {
  let width = 0;
  for (const c of text)
    width += c === ' ' ? 0.31 : c === '.' ? 0.28 : c === '%' ? 0.9 : c.charCodeAt(0) < 128 ? 0.61 : 1;
  return width;
}

// book.png contains 8 columns of 168px cells, rasterized from the game's vector designs.
// Cells 0..11 are the standard menu symbols, 36..41 are the six player talents.
const shotSlots: Record<number, number> = {
  6: 12,
  9: 13,
  10: 14,
  11: 15,
  12: 16,
  13: 17,
  14: 18,
  15: 19,
  16: 20,
  17: 21,
  18: 22,
  19: 23,
  20: 24,
  21: 25,
  22: 26,
  23: 27,
  25: 28,
  26: 29,
  27: 30,
  28: 31,
  29: 32,
  30: 33,
  32: 34,
  35: 35,
};
const eventSlots = [14, 47, 12, 48, 5, 49, 25, 50, 51, 52, 21, 53, 28];
export const shotMark = (id: number) => shotSlots[id] ?? 0;
export const eventMark = (id: number) => eventSlots[id] ?? 0;

export function mark(p: Paint, index: number, x: number, y: number, size: number) {
  const atlas = p.art.book;
  if (atlas)
    p.g.drawImage(
      atlas,
      (index % 8) * 168,
      Math.floor(index / 8) * 168,
      168,
      168,
      x - size / 2,
      y - size / 2,
      size,
      size,
    );
}

export function phase(p: Paint, ms: number, duration = 280) {
  return p.motion ? Math.max(0, Math.min(1, ms / duration)) : 1;
}
export function changes(p: Paint, state: PanelState, key: string, value: number, ms = 275) {
  if (!state) return { t: 1, at: value, pop: 0 };
  let c = state.changes[key];
  if (!c || c.value !== value) {
    c = state.changes[key] = { value, from: c?.value ?? value, time: p.now };
  }
  const t = phase(p, p.now - c.time, ms);
  return { t, at: value + (c.from - value) * (1 - t) ** 3, pop: t >= 1 ? 0 : Math.sin(t * Math.PI) };
}
export function spark(p: Paint, x: number, y: number, r: number, color = '#fff') {
  p.shape(
    [
      [x, y - r],
      [x + r * 0.22, y - r * 0.22],
      [x + r, y],
      [x + r * 0.22, y + r * 0.22],
      [x, y + r],
      [x - r * 0.22, y + r * 0.22],
      [x - r, y],
      [x - r * 0.22, y - r * 0.22],
    ],
    color,
  );
}

export function rays(p: Paint, x: number, y: number, r: number, tint = '#ffffff18') {
  const g = p.g;
  g.save();
  g.translate(x, y);
  if (p.motion) g.rotate(p.now * 0.00013);
  g.beginPath();
  for (let i = 0; i < 15; i++) {
    g.moveTo(0, 0);
    g.lineTo(r, -r * 0.096);
    g.lineTo(r, r * 0.096);
    g.closePath();
    g.rotate((2 * Math.PI) / 15);
  }
  g.fillStyle = tint;
  g.fill();
  g.restore();
}

export function panelHeader(p: Paint, title: string, symbol: number, back: () => void, live = false) {
  if (live) p.fillScreen('#031436b0');
  else p.backplate();
  p.backButton(back);
  const w = title.length * 71;
  mark(p, symbol, 445 - w / 2, 84, 94);
  p.ink(title, 505, 82, 72, '#fff', w + 18);
}

export function framedHead(
  p: Paint,
  id: number,
  color: string,
  x: number,
  y: number,
  size: number,
  selected = false,
) {
  const r = size * 0.17,
    b = selected ? 8 : 4;
  p.g.save();
  p.panel(x - size / 2, y - size / 2 + 5, size, size, r, ink, ink, 4);
  p.panel(x - size / 2, y - size / 2, size, size, r, color, selected ? gold : ink, b);
  p.g.clip();
  p.head(id, x - size / 2, y - size / 2, size);
  p.g.restore();
}

export function shell(p: Paint, x: number, y: number, w: number, h: number, headline?: string) {
  p.box(x, y, w, h, '#165bd4', '#1047a9', 31);
  if (headline) {
    p.panel(x + 1, y + 1, w - 2, 96, 30, '#193579', ink, 4);
    p.rect(x + 4, y + 50, w - 8, 43, '#193579');
    p.rect(x + 2, y + 92, w - 4, 4, ink);
    p.ink(headline, x + w / 2, y + 46, 43, '#fff', w - 42);
  }
}

export function footer(
  p: Paint,
  left: string,
  onLeft: () => void,
  right: string,
  onRight: () => void,
  exit = false,
) {
  p.button(42, 1408, 291, 132, left, onLeft, exit ? 'red' : 'blue', 48);
  p.button(364, 1408, 494, 132, right, onRight, 'gold', 64);
}

/** Register the mask above the page, then consume clicks inside the dialog. */
export function modal(p: Paint, state: PanelState, y: number, h: number, draw: (close: () => void) => void) {
  const close = () => {
    state.popup = null;
  };
  p.targets.length = 0;
  p.hit(0, 0, 900, 1600, close);
  p.hit(56, y, 788, h, () => {});
  const t = phase(p, p.now - state.popupAt, 205);
  p.g.save();
  p.g.globalAlpha = 0.75 + 0.25 * t;
  p.fillScreen('#010820c5');
  p.g.translate(0, 48 * (1 - t) ** 3);
  draw(close);
  p.g.restore();
}

export function showPopup(p: Paint, state: PanelState, value: PanelState['popup']) {
  state.popup = value;
  state.popupAt = p.now;
}
