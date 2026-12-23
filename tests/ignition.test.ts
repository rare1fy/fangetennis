import { events } from '../src/core/data';
import { flightRatio } from '../src/core/flight';

import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';

const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('ignition-test', () => {
  const game = new Match();

  game.versus = true;
  for (game.hero = 0; game.hero < 6; game.hero++) {
    game.rival = (game.hero + 1) % 6;
    game.home();
    game.play();
    for (const [a, b, t] of [
      [0, 0, 0],
      [6, 5, 0],
      [6, 6, 1],
      [8, 9, 1],
      [9, 9, 2],
      [10, 9, 2],
      [10, 10, 3],
      [11, 10, 3],
      [14, 14, 3],
    ]) {
      game.score = [a, b];
      game.energy = [4, 0];
      game.ready();
      assert.equal(game.ignition(), t);
      if (t === 3) {
        assert.deepEqual(game.energy, [1, 1]);
        assert.equal(game.eventId, 4);
      } else assert.ok(game.eventId >= 0 && game.eventId !== 4 && game.eventId < events.length);
    }
    game.play();
    assert.equal(game.ignition(), 0);
    assert.ok(game.eventId >= 0 && game.eventId !== 4 && game.eventId < events.length);
    game.score = [6, 6];
    game.ready();
    game.phase = 'live';
    game.growth[1].scars = 0.215;
    for (let i = 1; i <= 5; i++) {
      game.energy = [0, 0];
      Object.assign(game.ball, { x: 0, z: 9, h: 1.2, speed: 17, finisher: -1, element: -1, mix: -1, to: 0 });
      game.fire(0, 2, 0);
      assert.equal(game.growth[0].links, i);
      if (i === 2) {
        if (game.hero === 1) assert.ok(game.ball.flashStep);
        if (game.hero === 2 || game.hero === 3) assert.ok(Math.abs(game.ball.sliceX) >= 0.65);
        if (game.hero === 5) assert.ok(game.growth[0].starUntil > game.time);
      }
      if (game.hero === 0 && i === 3) assert.ok(game.ball.shatter);
      if (i === 5) assert.ok(game.ball.blaze);
    }
    game.fire(0, 1, 0);
    assert.equal(game.growth[0].links, 0);
  }
  for (const flashStep of [false, true])
    for (const iceCut of [0, 0.34, 0.58])
      for (const apex of [false, true]) {
        let lastRatio = 0,
          speed = 0;
        for (let i = 1; i <= 1000; i++) {
          const r = flightRatio(
            { flashStep, iceCut, iceFast: iceCut === 0.34, apex, element: 1, finisher: -1 },
            i * 0.001,
            0.5,
          );
          assert.ok(r - lastRatio >= speed - 1e-9);
          speed = r - lastRatio;
          lastRatio = r;
        }
      }
  console.log('Ignition stages, deuce, new match, chain rewards, acceleration curves passed');
});
