import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';

const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('test', () => {
  const game = new Match();

  for (let sk = 9; sk < 14; sk++) {
    game.training = sk;
    game.hero = 0;
    game.play();
    for (let j = 0; j < 110; j++) {
      game.frame(0.016, 0, 0);
      if (game.phase === 'live' && game.ball.to === 0) {
        assert(game.ball.skill === sk);
        assert(isFinite(game.ball.x + game.ball.z + game.ball.h));
        if (game.ball.split) assert(isFinite(game.ball.ghost));
      }
    }
    assert(game.mode === 'play');
    console.log('practice', sk, game.ball.skill);
  }
  game.home();
  for (game.hero = 0; game.hero < 6; game.hero++) {
    game.home();
    game.play();
    for (let j = 0; j < 20000 && game.mode !== 'end'; j++) {
      assert(game.mode === 'play');
      game.keys.ArrowRight = Number(game.hero % 2 && game.x < game.ball.tx - 0.15);
      game.keys.ArrowLeft = Number(game.hero % 2 && game.x > game.ball.tx + 0.15);
      game.frame(0.032, Number(game.keys.ArrowRight) - Number(game.keys.ArrowLeft), 0);
    }
    console.log(game.hero, game.score, game.hits, game.stage);
    assert(game.stage === 0 && game.mode === 'end');
  }
  game.hero = 0;
  game.play();
  game.score = [10, 10];
  game.stage = 3;
  game.won(0);
  assert(game.mode !== 'end');
  game.ready();
  game.won(0);
  assert(game.finalPoint);
  assert.equal(game.phase, 'point');
  for (let i = 0; i < 87; ++i) game.frame(1 / 60, 0, 0);
  assert(game.mode === 'end');
});
