import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';

const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('keeps lifetime appearances and perfect returns per player across saves and season changes', () => {
  const old = new Match().fresh10();
  old.wins = [9, 0, 0, 0, 0, 3];
  old.games = [1, 0, 0, 0, 0, 7];
  old.start = 1;
  const values = new Map([
    ['tour10', JSON.stringify({ ...old, appearances: undefined, perfect: undefined })],
  ]);
  const store = {
    readStore: (key: string) => values.get(key),
    writeStore: (key: string, data: string) => values.set(key, data),
  };
  const game = new Match(store);
  assert.deepEqual(game.tour.games, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(game.tour.appearances, [9, 0, 0, 0, 0, 7]);
  assert.deepEqual(game.tour.perfect, [0, 0, 0, 0, 0, 0]);
  game.hero = 5;
  game.play();
  game.stat.perfect = 11;
  game.award10(false);
  game.stat.perfect = 6;
  game.award10(true);
  game.versus = true;
  game.award10(true);
  game.versus = false;
  game.demo10 = 2;
  game.award10(true);
  game.demo10 = -1;
  game.training = 9;
  game.award10(true);
  const restored = new Match(store);
  assert.deepEqual(restored.tour.appearances, [9, 0, 0, 0, 0, 9]);
  assert.deepEqual(restored.tour.perfect, [0, 0, 0, 0, 0, 17]);
  assert.deepEqual(restored.tour.wins, [9, 0, 0, 0, 0, 4]);
});
it('tour-test', () => {
  const game = new Match(undefined, undefined, true);

  let count = 0;
  for (const b of game.tour.bag) {
    b.q = 3;
    b.l = 20;
  }
  for (game.hero = 0; game.hero < 6; game.hero++)
    for (let r = game.hero * 4; r < game.hero * 4 + 4; r++)
      for (let s = 0; s < 8; s++)
        for (let id = 0; id < 13; id++)
          if (id !== 4) {
            game.tour.slots[game.hero] = [r, 24 + 3 * s, 25 + 3 * s, 26 + 3 * s];
            game.home();
            game.play();
            game.score = [6, 6];
            game.eventId = id;
            game.ready();
            game.phase = 'live';
            game.time = 5;
            assert.equal(game.eq10.three, s);
            assert.equal(game.eq10.r, r);
            assert.ok(game.zone10() <= 1.06);
            game.growth[0].combo10 = 2;
            game.growth[0].links = 1;
            game.ball.z = 9;
            game.ball.to = 0;
            game.fire(0, 2, 0.5);
            assert.equal(game.ball.r10, r);
            assert.ok(game.ball.boostPush <= 0.15);
            for (let f = 0; f < 120 && game.phase === 'live' && game.ball.to === 1; f++) {
              game.time += 1 / 60;
              game.advance(1 / 60, 0, 0);
              assert.ok(
                Number.isFinite(game.ball.x + game.ball.z + game.ball.h + game.ai + game.x + game.energy[0]),
              );
            }
            count++;
          }
  game.tour = game.fresh10();
  game.hero = 1;
  game.home();
  game.play();
  for (let i = 0; i < 6; i++) game.award10(true);
  assert.equal(game.tour.box.length, 4);
  assert.ok(game.tour.elo[1] > 1000);
  assert.equal(game.tour.wins[1], 6);
  game.box10(0);
  game.box10(1);
  assert.equal(game.tour.box[1].end, 0);
  game.tour.box[0].end = 1;
  game.tour.pity = 39;
  game.box10(0);
  assert.equal(game.tour.pity, 0);
  assert.ok(game.tour.bag.some((b) => b.q === 3));
  game.inspect10(0, 5);
  game.act10('buy');
  game.act10('equip');
  game.act10('up');
  assert.equal(game.tour.bag[5].l, 2);
  game.act10('reset');
  assert.equal(game.tour.bag[5].l, 1);
  console.log(count, 'shots + economy checks passed');
});
