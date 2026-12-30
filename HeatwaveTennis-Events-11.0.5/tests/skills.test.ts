import { beforeAll } from 'vitest';
import { installCast } from '../src/present/cast';
import { readFileSync as readCast } from 'node:fs';
beforeAll(() => installCast(readCast('src/assets/cast.txt', 'utf8')));
import { names, pairs, clamp } from '../src/core/data';
import { easeFlight, flightRatio } from '../src/core/flight';

import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';
import * as rig from '../src/present/athletes';
import { strokeAge } from '../src/present/motion';
const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('skills-test', () => {
  const game = new Match();

  let seed = 79055;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const models = names.map((n, id) => rig.athlete(id));
  let poses = 0,
    cases = 0,
    flights = 0;
  game.versus = true;
  for (const pair of Object.keys(pairs))
    for (const u of [0, 1])
      for (const side of [0, 1]) {
        const [id, mix] = pair.split('').map(Number);
        for (const hz of [30, 60, 120]) {
          game.hero = side ? mix : id;
          game.rival = side ? id : mix;
          game.home();
          game.play();
          game.phase = 'live';
          game.time = 4;
          Object.assign(game.growth[side], {
            level: u + 1,
            perks: [mix],
            meter: 2,
            perfect: 1,
            united: hz === 60,
          });
          game.energy[side] = u ? 4 : 0;
          const front = !u && hz === 30;
          game.netRush = front;
          game.x = -1;
          game.ai = 1;
          game.z = game.aiZ = front ? 3 : 8;
          game.ball = {
            tx: 0,
            tz: 0,
            x: side ? game.ai : game.x,
            z: side ? -game.aiZ : game.z,
            h: 1.2,
            speed: 17,
            finisher: u && hz === 120 ? 2 : -1,
            element: -1,
            to: side,
          };
          game.fire(side, 2, 0.2);
          assert.equal(game.ball.combo, pair);
          assert.equal(+game.ball.united, u, pair + ' ' + side + ' ' + hz);
          const shot = game.swings[side],
            m = models[id];
          assert.equal(shot.hold, game.hitstop);
          if (u) {
            assert.equal(shot.hold, hz === 30 ? 0.23 : hz === 60 ? 0.14 : 0.08);
            assert.equal(game.ball.cutIn, true);
            assert.equal(game.focus.banner, hz === 120 ? 0.72 : 1.12);
          }
          let prev = -1,
            release = false;
          for (let f = 0; f <= Math.ceil((shot.hold + 0.6) * hz); f++) {
            const real = f / hz,
              remaining = Math.max(0, shot.hold - real),
              elapsed = Math.max(0, real - shot.hold);
            const age = strokeAge(shot, shot.t + elapsed, remaining);
            assert(age >= prev - 1e-9);
            prev = age;
            if (!remaining && !release) {
              assert(Math.abs(age - (u ? 0.17 : 0)) < 1 / hz + 1e-9);
              release = true;
            }
            const hit = u
              ? age < 0.17
                ? 0.1 + 0.4 * easeFlight(age / 0.17)
                : 0.5 + 0.5 * easeFlight((age - 0.17) / 0.35)
              : clamp(0.5 + age / 0.6, 0, 1);
            m.position.set(0, 0.025, 0);
            m.rotation.set(0, 0, 0);
            rig.pose(m, game.time + elapsed, 0, hit, true, game.forms[side], 0, 0);
            rig.netStroke(m, shot, age);
            rig.finishStroke(m, shot, age, 0, 0);
            m.parts.Racket.updateWorldMatrix(true, false);
            assert(m.parts.Racket.matrixWorld.elements.every(Number.isFinite));
            poses++;
          }
          if (pair === '24' && u) assert(Number.isFinite(game.ball.fakeDepth));
          for (const fast of [false, true]) {
            if (game.ball.iceCut) {
              game.ball.iceCut = fast ? 0.34 : 0.58;
              game.ball.iceFast = fast;
            }
            const net = Math.abs(game.ball.sz) / (Math.abs(game.ball.sz) + Math.abs(game.ball.tz));
            let prev = 0,
              speed = 0;
            for (let i = 1; i <= 500; i++) {
              const r = flightRatio(game.ball, i / 500, net),
                v = (r - prev) * 500;
              assert(v >= speed - 1e-7 && v > 0.5, pair + ': ' + v + ' vs ' + speed);
              prev = r;
              speed = v;
              if (r >= 1) break;
            }
            assert(prev > 0.9999);
            flights++;
          }
          cases++;
        }
      }
  for (const side of [0, 1])
    for (const hz of [30, 60, 120]) {
      game.hero = 1;
      game.rival = 2;
      game.play();
      game.phase = 'live';
      game.eventId = 2;
      game.time = 4;
      game.ball.z = side ? 9 : -9;
      game.ball.to = 1 - side;
      game.wards[side] = true;
      game.fire(1 - side, 1, 0, true);
      const p = game.ball;
      assert(p.frozen);
      let n = 0;
      while (game.phase === 'live' && p === game.ball && n < 4 * hz) {
        game.time += 1 / hz;
        game.advance(1 / hz, 0, 0);
        n++;
        assert(Math.abs(p.age - n / hz) < 1e-6);
      }
      assert(p.chill);
    }
  console.log({ cases, poses, flights, iceClocks: 6 });
});
