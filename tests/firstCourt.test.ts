import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { createShotControls } from '../src/core/controls';

function saved() {
  const data = new Map<string, string>();
  return { readStore: (k: string) => data.get(k), writeStore: (k: string, v: string) => data.set(k, v) };
}

it.each([0, 1, 2, 3, 4, 5])(
  'lets hero %i learn from five real feeds using movement, a planted flick and automatic contact',
  (hero) => {
    const save = saved(),
      game = new Match(save);
    game.hero = hero;
    game.selectRules(7, 2);
    game.startSolo();
    const input = createShotControls(game, () => {});
    const learned = new Set<number>();
    for (let frame = 0; frame < 1500 && game.lesson >= 0; frame++) {
      const p = game.ball;
      const track = game.phase === 'live' && !p.to && p.age > 0.29;
      const x = (track ? p.tx : 0) - game.x,
        z = (track ? Math.abs(p.tz) + 0.26 : 8) - game.z,
        r = Math.max(0.56, Math.hypot(x, z));
      if (game.lesson === 4 && track && game.contactZone().ready && !game.aim[0][0]) {
        expect(input.touch('down', 400, 800, 2, 50)).toBe(true);
        expect(input.touch('up', 480, 810, 2, 170)).toBe(true);
        expect(game.aim[0][0]).toBeGreaterThan(0.5);
      }
      if (game.phase === 'point' && game.lastWin === 0) learned.add(game.lesson);
      game.frame(1 / 30, x / r, z / r);
    }
    expect([...learned]).toEqual([0, 1, 2, 3, 4]);
    expect(game.lesson).toBe(-1);
    expect(game.mode).toBe('play');
    expect(game.target).toBe(7);
    expect(game.difficulty).toBe(2);
    expect(game.score).toEqual([0, 0]);
    expect(game.records[0]).toBe(0);
    const again = new Match(save);
    again.startSolo();
    expect(again.lesson).toBe(-1);
    expect(again.target).toBe(7);
    expect(again.difficulty).toBe(2);
  },
);
it('repeats missed feeds and allows skipping, pausing and replaying', () => {
  const game = new Match();
  game.startSolo();
  for (let i = 0; i < 400; i++) game.frame(1 / 30, 1, 0);
  expect(game.lesson).toBe(0);
  expect(game.lessonMisses).toBeGreaterThan(0);
  expect(game.score).toEqual([0, 0]);
  game.pauseGame();
  game.play(false);
  expect(game.lesson).toBe(0);
  game.finishLesson();
  expect(game.lesson).toBe(-1);
  game.home();
  game.startSolo(true);
  expect(game.lesson).toBe(0);
});
it.each([5, 7, 11])('uses the correct last point at %i and releases the selected line exactly once', (n) => {
  const game = new Match();
  const room = game.roomEngine([0, 3], 0, n);
  const side = 1 - game.ball.to;
  expect(room.aim(side, 1, 0, game.round, game.turns + 1)).toBe(false);
  expect(room.aim(1 - side, 1, 0, game.round, game.turns)).toBe(false);
  expect(room.aim(side, 0.65, 0, game.round, game.turns)).toBe(true);
  expect(room.state(side).aim).toEqual([0.65, 0]);
  room.reserve(side, true);
  expect(room.state(side).holdPower).toBe(true);
  expect(room.state(1 - side).holdPower).toBe(false);
  for (let i = 0; i < 420 && game.phase === 'ready'; i++)
    room.step([
      [0, 0],
      [0, 0],
    ]);
  expect(game.aim[side]).toEqual([0, 0]);
  game.score = [n - 1, n - 1];
  game.ready();
  game.won(0);
  expect(game.finalPoint).toBe(n === 5);
  if (n !== 5) {
    game.ready();
    game.won(0);
    expect(game.finalPoint).toBe(true);
  }
});

it('keeps a planted flick when a network snapshot replaces the incoming ball', () => {
  const game = new Match();
  game.startSolo();
  for (let i = 0; i < 190 && game.phase !== 'live'; i++) game.frame(1 / 30, 0, 0);
  const p = game.ball;
  game.x = p.tx;
  game.z = p.tz;
  p.age = 0.35;
  const delivered: number[] = [];
  const input = createShotControls(game, (x) => delivered.push(x));
  expect(input.touch('down', 330, 970, 3, 80)).toBe(true);
  game.ball = { ...p };
  input.touch('up', 265, 970, 3, 203);
  expect(delivered[0]).toBeLessThan(-0.5);
});
