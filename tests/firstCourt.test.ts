import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { createCourtControls } from '../src/core/controls';

function saved() {
  const data = new Map<string, string>();
  return { readStore: (k: string) => data.get(k), writeStore: (k: string, v: string) => data.set(k, v) };
}

it.each([0, 1, 2, 3, 4, 5])(
  'lets hero %i play the five feeds and start a match without lifting the thumb',
  (hero) => {
    const save = saved(),
      game = new Match(save);
    game.hero = hero;
    game.selectRules(7, 2);
    game.startSolo();
    const input = createCourtControls(game, () => {
      throw Error('Touch queued an aim');
    });
    input.touch('down', 757, 1440, 2);
    const stick = game.joy;
    const learned = new Set<number>();
    for (let frame = 0; frame < 1500 && game.lesson >= 0; frame++) {
      const p = game.ball;
      const track = game.phase === 'live' && !p.to && p.age > 0.29;
      const x = (track ? p.tx : 0) - game.x,
        z = (track ? Math.abs(p.tz) + 0.26 : 8) - game.z,
        r = Math.max(0.56, Math.hypot(x, z));
      input.touch('move', 757 + (x / r) * 57, 1440 + (z / r) * 57, 2);
      if (game.phase === 'point' && game.lastWin === 0) learned.add(game.lesson);
      game.frame(1 / 30, game.joy[2], game.joy[3]);
    }
    expect([...learned]).toEqual([0, 1, 2, 3, 4]);
    expect(game.lesson).toBe(-1);
    expect(game.mode).toBe('play');
    expect(game.target).toBe(7);
    expect(game.difficulty).toBe(2);
    expect(game.score).toEqual([0, 0]);
    expect(game.records[0]).toBe(0);
    expect(game.joy).toBe(stick);
    input.touch('move', 815, 1440, 2);
    expect(game.joy[2]).toBeCloseTo(1);
    input.touch('up', 815, 1440, 2);
    expect(game.joy).toBeNull();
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

it.each([
  [757, 1440],
  [683, 1440],
  [831, 1440],
  [757, 1366],
  [757, 1514],
  [330, 970],
])('steers from (%i, %i) immediately, even on the last frame of a planted return', (x, y) => {
  const game = new Match();
  game.startSolo();
  for (let i = 0; i < 190 && game.phase !== 'live'; i++) game.frame(1 / 30, 0, 0);
  game.x = game.ball.tx;
  game.z = game.ball.tz;
  game.ball.age = game.ball.duration - 1 / 60;
  expect(game.contactZone().ready).toBe(true);
  const sent: number[] = [];
  const input = createCourtControls(game, (u) => sent.push(u));
  input.touch('down', x, y, 3);
  input.touch('move', x - 58, y, 3);
  expect(game.joy[2]).toBe(-1);
  const before = game.x;
  game.frame(1 / 30, game.joy[2], game.joy[3]);
  expect(game.x).toBeLessThan(before);
  expect(game.ball.to).toBe(1);
  expect(game.ball.tactic).toBeUndefined();
  input.touch('move', x, y, 3);
  expect(game.joy[2]).toBe(0);
  input.touch('move', x + 58, y, 3);
  expect(game.joy[2]).toBe(1);
  input.touch('cancel', x + 58, y, 3);
  expect(game.joy).toBeNull();
  expect(sent).toEqual([]);
});

it('keeps a drag through a point and lets a second finger lift without stealing it', () => {
  const game = new Match();
  game.play();
  const input = createCourtControls(game, () => {});
  input.touch('down', 450, 1400, 1);
  input.touch('move', 480, 1400, 1);
  input.touch('down', 757, 1440, 2);
  input.touch('up', 757, 1440, 2);
  game.won(0);
  for (let i = 0; i < 60 && game.phase === 'point'; i++) game.frame(1 / 30, 0, 0);
  expect(game.phase).toBe('ready');
  input.touch('move', 392, 1400, 1);
  expect(game.joy[2]).toBe(-1);
  expect(game.aim[0]).toEqual([0, 0]);
});

it('treats dragging from a footer button as steering while preserving taps', () => {
  const game = new Match();
  game.play();
  const input = createCourtControls(game, () => {});
  const received: string[] = [];
  const ui = {
    controls: true,
    pointer(type: string) {
      received.push(type);
      return true;
    },
  };
  input.touch('down', 392, 1500, 1, ui);
  input.touch('up', 393, 1500, 1, ui);
  expect(game.joy).toBeNull();
  input.touch('down', 121, 1500, 2, ui);
  input.touch('move', 179, 1500, 2, ui);
  expect(game.joy[2]).toBe(1);
  input.touch('up', 179, 1500, 2, ui);
  expect(game.joy).toBeNull();
  expect(received).toEqual(['down', 'up', 'down', 'cancel']);
});
