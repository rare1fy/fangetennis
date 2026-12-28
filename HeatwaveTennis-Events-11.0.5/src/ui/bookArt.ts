import type { Paint } from './paint';
import type { Page } from './types';
import { settle } from './navigationMotion';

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
  const t=p.motion?p.elapsed:1500;
  const pulse=Math.sin(Math.min(1,t/740)*Math.PI);
  const radius=r*(.96+.04*pulse);
  const light=g.createRadialGradient(x,y,0,x,y,radius);
  light.addColorStop(0,'#fffad98b');light.addColorStop(.51,tint);light.addColorStop(1,'#baeaff00');
  p.rect(x-radius,y-radius,radius*2,radius*2,light);
  for(let i=0;i<4;i++){
    const scale=Math.max(0,Math.cos(t*.0027+i*2.4));
    if(scale>.05)spark(p,x+[-.63,.72,-.39,.56][i]*r,y+[-.23,.1,.46,-.51][i]*r,scale*(12+pulse*7),i%2?'#fff5a1':'#e7fdff');
  }
}

export function panelHeader(p: Paint, title: string, symbol: number, back: () => void, live = false) {
  if (live) p.fillScreen('#031436b0');
  else p.backplate();
  p.shiftY(-p.edge - 34 * p.entry(), () => {
    p.backButton(back);
    const w = title.length * 71;
    mark(p, symbol, 445 - w / 2, 84, 94);
    p.ink(title, 505, 82, 72, '#fff', w + 18);
  });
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
  p.box(x, y, w, h, '#175cba', '#092252', 31);
  if (headline) {
    p.panel(x + 1, y + 1, w - 2, 96, 30, '#092753', ink, 4);
    p.rect(x + 4, y + 50, w - 8, 43, '#092753');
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
  p.button(42, 1408 + p.edge, 291, 132, left, onLeft, exit ? 'red' : 'blue', 48);
  p.button(364, 1408 + p.edge, 494, 132, right, onRight, 'gold', 64);
}

/** Register the mask above the page, then consume clicks inside the dialog. */
export function modal(p: Paint, state: PanelState, y: number, h: number, draw: (close: () => void) => void) {
  const close = () => {
    state.popup = null;
  };
  p.targets.length = 0;
  p.hit(0, -p.edge, 900, 1600 + 2 * p.edge, close);
  const age = p.now - state.popupAt;
  const t = phase(p, age, 165);
  p.g.save();
  p.g.globalAlpha = 0.38 + 0.62 * t;
  p.fillScreen('#010820c5');
  p.g.globalAlpha = 0.72 + 0.28 * t;
  p.shiftY(p.motion ? 42 * settle(age) : 0, () => {
    p.hit(56, y, 788, h, () => {});
    draw(close);
  });
  p.g.restore();
}

export function showPopup(p: Paint, state: PanelState, value: PanelState['popup']) {
  state.popup = value;
  state.popupAt = p.now;
}
