import type { Match } from './match';
export const stickerKey = 'tennis.stickers.1';
export const collectionEnd = 81;
export function baseSticker(id: number) {
  if (id < 48) return id;
  // Keep the original character where known. Old servers only understand a 6x8 sheet.
  if (id < 60) return (id % 2 ? 36 : 0) + Math.floor((id - 48) / 2);
  return 42 + ((id - 60) % 6);
}
export function validSlots(v: unknown, owned?: readonly number[]): v is number[] {
  return (
    Array.isArray(v) &&
    v.length === 5 &&
    Array.from(v).every(
      (x) => Number.isInteger(x) && (x === -1 || (x >= 0 && (owned ? x < collectionEnd && owned.includes(x) : x < 48))),
    )
  );
}
export type StickerBubble = {
  side: number;
  id: number;
  slot: number;
  age: number;
  duration: number;
};
export function restoreStickers(g: Match) {
  try {
    const data = JSON.parse(g.store?.readStore(stickerKey) || '{}');
    if (Array.isArray(data?.slots) && data.slots.length === 5 &&
        data.slots.every((id: number) => Number.isInteger(id) && id >= -1 && id < collectionEnd)) {
      g.stickerSlots = data.slots.map((id: number) =>
        Number.isInteger(id) && g.islands.m1.stickers.includes(id) ? id : -1);
    }
    if (Number.isSafeInteger(data?.wins) && data.wins >= 0) g.stickerWins = data.wins;
    if (typeof data?.hide === 'boolean') g.hideRivalStickers = data.hide;
  } catch {}
}
export function saveStickers(g: Match) {
  try {
    g.store?.writeStore(
      stickerKey,
      JSON.stringify({
        slots: g.stickerSlots,
        wins: g.stickerWins,
        hide: g.hideRivalStickers,
      }),
    );
  } catch {
    g.disk10 = false;
  }
}

// Slot indices match the picker. AI choices are pure so cosmetic changes never
// consume the game's random stream or influence serve and event selection.
const aiRows = [
  [0, 6, 1, 7, 4],
  [1, 4, 6, 7, 5],
  [7, 5, 6, 0, 4],
  [0, 4, 6, 7, 5],
  [5, 4, 6, 7, 0],
  [1, 0, 6, 7, 4],
];
export class StickerSequence {
  private entry = [false, false];
  private first = [false, false];
  private point = [false, false];
  private settled = false;
  private emit(g: Match, side: number, slot: number, duration: number, delay = 0) {
    if (side && g.hideRivalStickers) return;
    const rival = g.opponent();
    // Do not invent reactions on behalf of a human on a legacy room server.
    if (side && g.net && !g.rivalStickers) return;
    let id = !side
      ? g.stickerSlots[slot]
      : (g.rivalStickers?.[slot] ?? (aiRows[rival]?.[slot] ?? 0) * 6 + rival);
    if (side && !g.rivalStickers && id === g.stickerSlots[slot]) {
      id = [7, 0, 1, 0, 7][slot] * 6 + rival;
      if (id === g.stickerSlots[slot]) id = 6 * 6 + rival;
    }
    if (!(id >= 0 && (side ? id < 48 : id < collectionEnd && g.islands.m1.stickers.includes(id))))
      return;
    g.stickerBubbles.push({ id, side, slot, age: -delay, duration });
  }
  observe(g: Match, done = false) {
    if (this.settled || g.drilling || g.lesson >= 0 || g.training >= 0) return;
    if ((g.finalPoint || done) && g.lastWin >= 0) {
      this.settled = true;
      const side = g.lastWin;
      const countsForStreak = g.demo10 < 0;
      const streak = countsForStreak && (side ? g.rivalWins : g.stickerWins) >= 1;
      if (countsForStreak) {
        g.stickerWins = side ? 0 : Math.min(g.stickerWins + 1, Number.MAX_SAFE_INTEGER);
        saveStickers(g);
      }
      g.stickerBubbles = [];
      this.emit(g, side, 3, 1.3);
      if (streak) this.emit(g, side, 4, 1.65, 1.46);
      return;
    }
    if (g.phase === 'ready' && g.round === 0) {
      for (let i = 0; i < 2; i++)
        if (!this.entry[i] && g.delay <= (i ? 1.85 : 2.45)) {
          this.entry[i] = true;
          this.emit(g, i, 0, 1.4);
        }
    }
    if (g.phase === 'point' && g.lastWin >= 0) {
      const i = g.lastWin;
      if (!this.first[i] && g.score[i] === 1) {
        this.first[i] = true;
        this.emit(g, i, 1, 1.2);
      }
    }
    if (g.phase === 'ready' && g.matchPoint()) {
      const i = g.score[0] > g.score[1] ? 0 : 1;
      if (!this.point[i]) {
        this.point[i] = true;
        this.emit(g, i, 2, 1.18);
      }
    }
  }
  tick(g: Match, dt: number) {
    if (g.mode !== 'play' && g.mode !== 'end') return;
    if (g.stickerBubbles.length) {
      for (const b of g.stickerBubbles) b.age += dt;
      g.stickerBubbles = g.stickerBubbles.filter(
        (b) => b.age < b.duration && !(b.side && g.hideRivalStickers),
      );
    }
    if (g.mode === 'play') this.observe(g);
  }
}
