import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';

const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('heat-test', () => {
  const game = new Match();

  game.versus = true;
  game.hero = 1;
  game.rival = 0;
  game.home();
  game.play();
  const heat = { element: 0, finisher: -1, mix: -1 },
    ult = { ...heat, finisher: 0 },
    mentor = { element: 1, finisher: -1, mix: 0 },
    team = { ...mentor, united: true };
  for (const side of [0, 1]) {
    game.play();
    let d = game.growth[side];
    for (const p of [heat, ult, mentor, team]) game.takeHeat(d, p, 2, true);
    game.takeHeat(d, { ...heat, emberServe: true }, 0, false);
    assert.equal(d.scars, 0);
    game.takeHeat(d, ult, 1, true);
    assert.equal(d.scars, 0.015);
    game.takeHeat(d, { heat: true, element: -1, finisher: -1, mix: -1 }, 1, false);
    assert.equal(d.scars, 0.022);
    game.takeHeat(d, heat, 1, false);
    assert.equal(d.scars, 0.0225);
    game.ready();
    assert.equal(d.scars, 0.0225);
    assert.equal(d.addedHeat, 0);
    for (let i = 0; i < 20; i++) {
      game.takeHeat(d, ult, 1, false);
      game.ready();
    }
    assert.equal(d.scars, 0.25);
    game.play();
    d = game.growth[side];
    game.takeHeat(d, mentor, 1, false);
    assert.equal(d.scars, 0.015);
    for (let i = 0; i < 10; i++) {
      game.takeHeat(d, team, 1, false);
      game.ready();
    }
    assert.equal(d.scars, 0.125);
    game.play();
    assert.equal(game.growth[side].scars, 0);
  }
  const stride = (loss) => {
    game.hero = 2;
    game.versus = true;
    game.play();
    game.time = 3;
    game.phase = 'live';
    game.fire(1, 1, 0, true);
    game.growth[0].scars = loss;
    game.advance(1 / 60, 1, 0);
    return game.x;
  };
  const base = stride(0);
  for (const loss of [0.125, 0.25]) assert(Math.abs(stride(loss) / base - (1 - loss)) < 1e-6);
  assert.equal(game.rallyLoad(5), 0);
  assert.equal(game.rallyLoad(20), 1);
  assert(game.rallyLoad(10) < game.rallyLoad(15));
  const room = game.roomEngine([0, 1], 0);
  for (let i = 0; i < 30; i++)
    room.step([
      [0, 0],
      [0, 0],
    ]);
  assert.deepEqual(
    room.state(0).growth.map((d) => d.scars),
    room
      .state(1)
      .growth.map((d) => d.scars)
      .reverse(),
  );
  console.log(
    'Heat caps, match reset, measured run speed, guard, perfect, serve, rally load and mirrored state OK',
  );
});
