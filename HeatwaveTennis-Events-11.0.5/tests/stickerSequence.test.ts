import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { saveStickers, stickerKey, validSlots } from '../src/core/stickers';

function storage() {
  const entries = new Map<string, string>();
  return {
    readStore: (k: string) => entries.get(k) ?? null,
    writeStore(k: string, v: string) {
      entries.set(k, v);
    },
  };
}

function game() {
  const g = new Match(storage());
  g.stickerSlots = [43, 28, 12, 36, 17];
  g.islands.m1.stickers = g.stickerSlots.slice();
  g.play();
  return g;
}

const visible = (g: Match) => g.stickerBubbles.filter((b) => b.age >= 0).map((b) => [b.side, b.slot, b.id]);

it('staggers entry and preserves the reaction clock through pause and reduced motion', () => {
  const g = game();
  g.motionOK = false;
  g.rivalStickers = [9, 8, 7, 6, 5];
  const tick = (delay: number) => {
    g.delay = delay;
    g.stickerSequence.tick(g, 0.01);
  };
  tick(2.5);
  expect(visible(g)).toEqual([]);
  tick(2.4);
  expect(visible(g)).toEqual([[0, 0, 43]]);
  tick(1.8);
  tick(1.75);
  expect(visible(g)).toEqual([
    [0, 0, 43],
    [1, 0, 9],
  ]);
  g.pauseGame();
  const before = g.stickerBubbles.map((b) => b.age);
  g.stickerSequence.tick(g, 8);
  expect(g.stickerBubbles.map((b) => b.age)).toEqual(before);
  g.play(false);
  g.stickerSequence.tick(g, 1.5);
  expect(visible(g)).toEqual([]);
});

it('shows first point once per player, using the opponent character for AI', () => {
  const g = game();
  g.phase = 'live';
  g.won(0);
  g.stickerSequence.tick(g, 0.01);
  expect(visible(g)).toEqual([[0, 1, 28]]);
  g.stickerSequence.tick(g, 1.4);
  g.phase = 'live';
  g.won(1);
  expect(visible(g)).toEqual([[1, 1, expect.any(Number)]]);
  expect(g.stickerBubbles[0].id % 6).toBe(g.opponent());
  g.stickerSequence.tick(g, 1.4);
  g.phase = 'live';
  g.won(0);
  expect(visible(g)).toEqual([]);
});

it('excludes deuce from match point, and reacts only once per side even after a tie', () => {
  const g = game();
  g.round = 8;
  g.target = 5;
  g.rivalStickers = [2, 4, 6, 8, 10];
  for (const score of [
    [4, 4],
    [5, 4],
    [5, 5],
    [6, 5],
    [6, 6],
    [6, 7],
  ]) {
    g.score = score;
    g.stickerSequence.observe(g);
  }
  expect(visible(g)).toEqual([
    [0, 2, 12],
    [1, 2, 6],
  ]);
});

function finish(g: Match, side: number) {
  g.phase = 'live';
  g.score[side] = g.finishLine;
  g.won(side);
  expect(g.finalPoint).toBe(true);
}

it('orders win then streak on consecutive matches and persists the loss reset', () => {
  const g = game();
  finish(g, 0);
  expect(g.stickerWins).toBe(1);
  expect(g.stickerBubbles.map((b) => b.slot)).toEqual([3]);
  g.islands.m1.stickers = g.stickerSlots.slice();
  g.play();
  finish(g, 0);
  expect(g.stickerWins).toBe(2);
  expect(visible(g)).toEqual([[0, 3, 36]]);
  g.mode = 'end';
  g.stickerSequence.tick(g, 1.5);
  expect(visible(g)).toEqual([[0, 4, 17]]);
  g.stickerSequence.tick(g, 2);
  expect(visible(g)).toEqual([]);
  expect(new Match(g.store).stickerWins).toBe(2);
  g.islands.m1.stickers = g.stickerSlots.slice();
  g.play();
  finish(g, 1);
  expect(new Match(g.store).stickerWins).toBe(0);
});

it('does not double count a room result on reconnect or repeated final packets', () => {
  const host = new Match();
  const room = host.roomEngine([1, 4], 0);
  const guest = new Match(storage());
  const state = { started: false, done: false };
  guest.receiveLan(room.state(1), state);
  room.forfeit(0);
  guest.receiveLan(room.state(1), state);
  guest.receiveLan(room.state(1), state);
  expect(guest.stickerWins).toBe(1);
  expect(guest.stickerBubbles).toEqual([]);
});

it('suppresses opponent reactions without suppressing a loss or replaying hidden events', () => {
  const g = game();
  g.stickerWins = 3;
  g.hideRivalStickers = true;
  g.delay = 1.6;
  g.stickerSequence.tick(g, 0.01);
  expect(visible(g)).toEqual([[0, 0, 43]]);
  g.hideRivalStickers = false;
  g.stickerSequence.tick(g, 0.1);
  expect(visible(g)).toEqual([[0, 0, 43]]);
  g.hideRivalStickers = true;
  finish(g, 1);
  expect(visible(g)).toEqual([]);
  expect(g.stickerWins).toBe(0);
});

it('excludes practice, lessons, drills and event trials from the streak counter', () => {
  for (const mode of ['practice', 'lesson', 'drill', 'event']) {
    const g = game();
    g.stickerWins = 1;
    if (mode === 'practice') g.training = 1;
    if (mode === 'lesson') g.lesson = 0;
    if (mode === 'drill') g.activity = 'drill';
    if (mode === 'event') g.demo10 = 0;
    g.lastWin = 0;
    g.finalPoint = true;
    g.stickerSequence.observe(g);
    expect(g.stickerWins).toBe(1);
    expect(g.stickerBubbles.map((b) => b.slot)).toEqual(mode === 'event' ? [3] : []);
  }
});

it('saves all five slots, streak and privacy, and rejects corrupted or out-of-range data', () => {
  const disk = storage();
  const original = new Match(disk);
  original.stickerSlots = [0, 47, 2, 2, 39];
  original.islands.m1.stickers = [0, 47, 2, 39];
  original.saveIsland();
  original.stickerWins = 6;
  original.hideRivalStickers = true;
  saveStickers(original);
  const restored = new Match(disk);
  expect(restored.stickerSlots).toEqual(original.stickerSlots);
  expect(restored.stickerWins).toBe(6);
  expect(restored.hideRivalStickers).toBe(true);
  const defaults = new Match();
  for (const slots of [
    null,
    {},
    [],
    Array(5),
    [0, 1, 2, 3, 81],
    [1, 1, 1, -2, 1],
    [0, '3', 4, 5, 7],
    [0, 1, 1, 2, 3.5],
  ]) {
    expect(validSlots(slots)).toBe(false);
    disk.writeStore(stickerKey, JSON.stringify({ slots, wins: -1, hide: 'false' }));
    const g = new Match(disk);
    expect(g.stickerSlots).toEqual(defaults.stickerSlots);
    expect(g.stickerWins).toBe(0);
    expect(g.hideRivalStickers).toBe(false);
  }
  disk.writeStore(stickerKey, '{');
  expect(new Match(disk).stickerSlots).toEqual(defaults.stickerSlots);
});
