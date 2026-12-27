import type { Match } from './match';

export const playerBookKey = 'tennis.player-records.1';
export type Scope = 'all' | 'solo' | 'island';

const blank = () => ({
  games: 0,
  wins: 0,
  scored: 0,
  conceded: 0,
  longest: 0,
  perfect: 0,
  casts: 0,
  ult: 0,
  fused: 0,
  lobs: 0,
});
export type PlayerLine = ReturnType<typeof blank>;
const keys = Object.keys(blank()) as (keyof PlayerLine)[];

function line(data?: Partial<PlayerLine>): PlayerLine {
  const out = blank();
  for (const key of keys) {
    const n = data?.[key];
    if (Number.isSafeInteger(n) && n >= 0) out[key] = n;
  }
  if (!out.games) return blank();
  out.wins = Math.min(out.games, out.wins);
  return out;
}

// Older saves did not retain all the per-player counters. Keep their totals in sun8 only.
export function bookFrom(data?: Partial<Record<'solo' | 'island', PlayerLine[]>>) {
  const rows = (key: 'solo' | 'island') => Array.from({ length: 6 }, (_, i) => line(data?.[key]?.[i]));
  return { solo: rows('solo'), island: rows('island') };
}
export type PlayerBook = ReturnType<typeof bookFrom>;

function add(to: PlayerLine, value: PlayerLine) {
  for (const k of keys) {
    to[k] = k === 'longest' ? Math.max(to[k], value[k]) : Math.min(Number.MAX_SAFE_INTEGER, to[k] + value[k]);
  }
  return to;
}
export function linesFor(book: PlayerBook, filter: Scope): PlayerLine[] {
  if (filter !== 'all') return book[filter];
  return book.solo.map((solo, i) => add({ ...solo }, book.island[i]));
}
export function recordPlayer(game: Match) {
  const { activity, hero, stat, score } = game;
  if (
    (activity !== 'solo' && activity !== 'island') ||
    game.net ||
    game.versus ||
    game.training >= 0 ||
    game.demo10 >= 0 ||
    game.lesson >= 0 ||
    !game.finalPoint
  )
    return false;
  const row = game.playerBook[activity][hero];
  if (!row) return false;
  add(
    row,
    line({
      games: 1,
      wins: Number(score[0] > score[1]),
      scored: score[0],
      conceded: score[1],
      longest: stat.longest,
      perfect: stat.perfect,
      casts: game.growth[0]?.casts ?? 0,
      ult: stat.ult,
      fused: stat.fused,
      lobs: stat.lobs,
    }),
  );
  return true;
}
