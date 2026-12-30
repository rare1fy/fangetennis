import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { linesFor, playerBookKey } from '../src/core/playerBook';

function memory() {
  const map = new Map<string, string>();
  return {
    readStore: (k: string) => map.get(k) ?? null,
    writeStore: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}
function finish(g: Match, side: number) {
  g.score[side] = g.target - 1;
  g.score[1 - side] = Math.max(0,g.target - 3);
  g.won(side);
  g.won(side);
}
it('keeps old totals and attributes completed local matches exactly once per player and mode', () => {
  const data = memory();
  data.writeStore('sun8', '[24,12,70]');
  const g = new Match(data);
  expect(g.records).toEqual([24, 12, 70]);
  expect(linesFor(g.playerBook, 'all').every((r) => r.games === 0)).toBe(true);
  g.hero = 3;
  g.play();
  g.growth[0].casts = 4;
  Object.assign(g.stat, { perfect: 5, longest: 19, ult: 3, fused: 2, lobs: 1 });
  finish(g, 0);
  g.home();
  g.beginActivity('island', 0);
  g.growth[0].casts = 2;
  Object.assign(g.stat, { perfect: 2, longest: 25, ult: 2, fused: 1, lobs: 3 });
  finish(g, 1);
  g.home();
  g.hero = 1;
  g.beginActivity('island', 0);
  finish(g, 0);
  const again = new Match(data);
  expect(again.records).toEqual([27, 14, 77]);
  expect(again.recordsBest).toBe(25);
  expect(linesFor(again.playerBook, 'solo')[3]).toMatchObject({ games: 1, wins: 1, longest: 19, casts: 4 });
  expect(linesFor(again.playerBook, 'island')[3]).toMatchObject({ games: 1, wins: 0, longest: 25, casts: 2 });
  expect(linesFor(again.playerBook, 'island')[1]).toMatchObject({ games: 1, wins: 1 });
  expect(linesFor(again.playerBook, 'all')[3]).toEqual({
    games: 2,
    wins: 1,
    scored: 11,
    conceded: 10,
    perfect: 7,
    longest: 25,
    casts: 6,
    ult: 5,
    fused: 3,
    lobs: 4,
  });
});
it('does not count abandoned, practice, exhibition, network or circuit games', () => {
  const data = memory();
  const g = new Match(data);
  g.play();
  g.won(0);
  g.home();
  for (const flags of [{ demo10: 2 }, { training: 2 }, { versus: true }, { net: true }]) {
    const game = new Match(data);
    game.play();
    Object.assign(game, flags);
    finish(game, 0);
  }
  g.beginActivity('journey', 0);
  finish(g, 0);
  const again = new Match(data);
  expect(again.records).toEqual([0, 0, 0]);
  expect(linesFor(again.playerBook, 'all').every((r) => !r.games)).toBe(true);
});
it('ignores corrupt detail fields without resetting old totals', () => {
  const data = memory();
  data.writeStore('sun8', '[9,3,55]');
  data.writeStore(
    playerBookKey,
    JSON.stringify({ solo: [{ games: 2, wins: 9, perfect: -4, longest: '38' }] }),
  );
  const g = new Match(data);
  expect(g.records).toEqual([9, 3, 55]);
  expect(g.playerBook.solo).toHaveLength(6);
  expect(g.playerBook.solo[0]).toMatchObject({ games: 2, wins: 2, perfect: 0, longest: 0 });
});
