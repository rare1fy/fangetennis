import { expect, it } from 'vitest';
import { Match } from '../src/core/match';

function saved() {
  const data = new Map<string, string>();
  return { readStore: (k: string) => data.get(k), writeStore: (k: string, v: string) => data.set(k, v) };
}

it.each([0, 1, 2, 3, 4, 5].flatMap((hero) => [false, true].map((only) => ({ hero, only }))))(
  'lets hero $hero learn from five real feeds and follows the right exit (standalone $only)',
  ({ hero, only }) => {
    const save = saved(),
      game = new Match(save);
    game.hero = hero;
    game.selectRules(7, 2);
    const rival = game.soloRival;
    game.startSolo(only);
    const learned = new Set<number>();
    for (let frame = 0; frame < 1500 && game.lesson >= 0; frame++) {
      const p = game.ball;
      const track = game.phase === 'live' && !p.to && p.age > 0.29;
      const x = (track ? p.tx : 0) - game.x,
        z = (track ? Math.abs(p.tz) + 0.26 : 8) - game.z,
        r = Math.max(0.56, Math.hypot(x, z));
      if (game.phase === 'point' && game.lastWin === 0) {
        learned.add(game.lesson);
        if (game.lesson === 3) expect(game.grade?.quality).toBe(2);
        if (game.lesson === 4) expect(game.lessonReason).toContain(only ? '返回练习场' : '进入正式比赛');
      }
      game.frame(1 / 30, x / r, z / r);
    }
    expect([...learned]).toEqual([0, 1, 2, 3, 4]);
    expect(game.lesson).toBe(-1);
    expect(game.mode).toBe(only ? 'home' : 'play');
    expect(game.lessonPractice).toBe(false);
    if (only) {
      expect(game.soloRival).toBe(rival);
      expect(game.draws['tennis91:rival' + hero]).toBeUndefined();
      expect(save.readStore('tennis91:rival' + hero)).toBeUndefined();
    } else {
      expect(game.target).toBe(7);
      expect(game.difficulty).toBe(2);
    }
    expect(game.score).toEqual([0, 0]);
    expect(game.records[0]).toBe(0);
    const again = new Match(save);
    again.startSolo();
    expect(again.lesson).toBe(-1);
    expect(again.target).toBe(7);
    expect(again.difficulty).toBe(2);
  },
);
it('does not count an abandoned lesson as guided and reads existing guide flags', () => {
  const store = saved();
  const game = new Match(store);
  game.selectRules(5, 0);
  game.startSolo(true);
  game.pauseGame();
  game.play(false);
  expect(game.lessonPractice).toBe(true);
  game.home();
  expect(new Match(store).guided).toBe(false);
  store.writeStore('tennis.rules.2', '[11,2,true]');
  const legacy = new Match(store);
  expect(legacy.guided).toBe(true);
  legacy.startSolo(true);
  legacy.finishLesson();
  expect(legacy.mode).toBe('home');
  expect(store.readStore('tennis.rules.classic')).toBe('[5,0,true]');
  const replay = new Match(store);
  replay.startSolo();
  expect([replay.target, replay.difficulty, replay.lesson]).toEqual([5, 0, -1]);
});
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
it.each([5, 7, 11])(
  'uses the correct last point at %i and rejects legacy direction and reserve commands',
  (n) => {
    const game = new Match();
    const room = game.roomEngine([0, 3], 0, n);
    const side = 1 - game.ball.to;
    expect(room.aim(side, 1, 0, game.round, game.turns + 1)).toBe(false);
    expect(room.aim(1 - side, 1, 0, game.round, game.turns)).toBe(false);
    expect(room.aim(side, 0.65, 0, game.round, game.turns)).toBe(false);
    expect(room.state(side).aim).toEqual([0, 0]);
    room.reserve(side, true);
    expect(room.state(side).holdPower).toBe(false);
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
  },
);

it('keeps the thumb steering after a snapshot at the contact zone', () => {
  const game = new Match();
  game.play();
  while (game.phase !== 'live') game.frame(1 / 30, 0, 0);
  game.x = game.ball.tx;
  game.z = game.ball.tz;
  game.ball.age = 0.35;
  game.joy = [330, 970, 0, 0, 3];
  game.steer(265, 970);
  game.ball = { ...game.ball };
  game.steer(235, 970);
  expect(game.joy[2]).toBe(-1);
  expect(game.aim[0]).toEqual([0, 0]);
});
