import { parseRoom } from '../src/net/roomCode';
import { pairs, stats97, diveBase, wear, netArts } from '../src/core/data';

import { it, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';

import { createFootwork } from '../src/present/motion';
function gaitSampler() {
  const cycle = createFootwork();
  return (t: number, x: number, z: number) => cycle(0, x, z, t, 'live', { to: 0, plant: 0 });
}

const random = Math.random;
afterEach(() => {
  Math.random = random;
});
it('balance', () => {
  const game = new Match();

  let seed = 1234;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (game.hero = 0; game.hero < 6; game.hero++) {
    game.home();
    game.play();
    game.phase = 'live';
    game.ball.z = 9;
    game.fire(0, 1, 0);
    assert.equal(game.ball.element, -1);
    assert.equal(game.hitstop, 0);
    for (let n = 0; n < 3; n++) {
      game.home();
      game.play();
      game.phase = 'live';
      game.ball.z = n === 1 ? 4 : 9;
      game.hits[0] = 2;
      game.fire(0, n === 2 ? 2 : 1, 0);
      for (let f = 0; f < 350 && game.phase === 'live' && game.ball.to; f++) {
        game.time += 0.01;
        game.advance(0.01, 0, 0);
        assert.ok(Number.isFinite(game.ball.x + game.ball.z + game.ball.h));
      }
      assert.ok(!game.ball.to || game.phase === 'point');
    }
  }
  function distance(delta, point = false) {
    game.hero = 0;
    game.home();
    game.play();
    game.score = point ? [10, 9] : [0, delta];
    game.ready();
    game.phase = 'live';
    game.fire(1, 1, 0, true);
    game.advance(0.01, 1, 0);
    return game.x;
  }
  assert.ok(Math.abs(distance(4) / distance(3) - 1.1) < 0.001);
  assert.ok(Math.abs(distance(0, true) / distance(0) - 1.2 * 1.06) < 0.001);
  console.log('flight, normal pace, comeback and match point passed');
  game.hero = 0;
  game.home();
  game.play();
  game.phase = 'live';
  game.fire(1, 1, 0, true);
  game.x = game.ball.tx;
  game.z = game.ball.tz;
  for (let j = 0; j < 250 && game.ball.to === 0; j++) {
    game.time += 0.01;
    game.advance(0.01, 0, 0);
  }
  assert.equal(game.ball.to, 1);
  assert.equal(game.grade.quality, 2);
  assert.equal(game.grade.gained, 2);
  game.hero = 4;
  game.home();
  game.play();
  game.phase = 'live';
  game.energy[0] = 4;
  game.fire(0, 1, 0);
  for (let j = 0; j < 30; j++) {
    game.time += 0.01;
    game.advance(0.01, 0, 0);
  }
  assert.ok(game.ball.split);
  assert.ok(Number.isFinite(game.ball.read.aim));
  console.log('early placement and split prediction passed');
  game.hero = 0;
  game.home();
  game.play();
  assert.equal(game.rescueChance(0, 0), 0.1);
  assert.equal(game.rescueChance(0, 2), 0.18);
  game.score = [0, 4];
  game.rating = [35, 0];
  assert.ok(Math.abs(game.rescueChance(0, 0) - 0.38) < 1e-6);
  game.fire(0, 2, 0);
  assert.equal(game.rescue[0], 1);
  game.fire(0, 2, 0);
  assert.equal(game.rescue[0], 2);
  game.growth[0].perks = [];
  assert.ok(Math.abs(game.rescueChance(0, 0) - 0.54) < 1e-6);
  assert.equal(game.rescueChance(0, 2), 0.54);
  game.growth[0].perks = [2];
  assert.equal(game.rescueChance(0, 2), 0.69);
  game.ready();
  assert.equal(game.rescue[0], 0);
  game.phase = 'live';
  game.energy[0] = 0;
  game.ball.z = -9;
  game.fire(1, 1, 0);
  game.rescue[0] = 2;
  game.x = game.ball.tx + (game.ball.tx > 0 ? -2.26 : 2.26);
  game.z = game.ball.tz;
  game.ball.age = game.ball.duration;
  const restoreRand = Math.random;
  Math.random = () => 0;
  game.advance(0.001, 0, 0);
  Math.random = restoreRand;
  assert.equal(game.rescue[0], 0);
  assert.equal(game.ball.to, 1);
  assert.ok(game.calls[0].some((e) => e.name === '极限扑救'));
  console.log('dive chance, cap, reset and successful rescue passed');
  for (let who of [0, 1])
    for (let mentor = 0; mentor < 6; mentor++) {
      const character = (mentor + 1) % 6;
      game.hero = who ? (character + 4) % 6 : character;
      game.home();
      game.play();
      if (who) game.soloRival = character;
      const d = game.growth[who];
      for (let r = 1; r <= 9; r++) {
        game.ready();
        game.won(1 - who);
        assert.equal(d.level, r < 6 ? 0 : r < 9 ? 1 : 2);
      }
      assert.equal(d.perks.length, 1);
      assert.notEqual(d.perks[0], character);
      d.perks = [mentor];
      d.meter = 1;
      game.ready();
      game.phase = 'live';
      game.ball.z = who ? -9 : 9;
      game.fire(who, 2, 0.1);
      assert.equal(game.ball.guest, mentor);
      assert.equal(game.ball.combo, '' + character + mentor);

      let b = game.ball;
      for (let i = 0; i < 240 && game.ball === b && game.phase === 'live'; i++) {
        game.time += 0.012;
        game.advance(0.012, 0, 0);
        assert.ok(Number.isFinite(b.x + b.z + b.h));
      }
      assert.ok(game.ball !== b || game.phase === 'point');
    }
  game.home();
  game.hero = 0;
  game.play();
  game.phase = 'live';
  game.eventId = 1;
  for (let i = 0; i < 3; i++) {
    game.ball.z = 9;
    game.fire(0, 2, 0);
  }
  assert.equal(game.growth[0].flow, 6);
  const keep = game.growth[0];
  game.pauseGame();
  game.play(false);
  assert.equal(keep, game.growth[0]);
  game.ready();
  game.advance(0.1, 0, 0);
  assert.equal(keep.flow, 6);
  game.phase = 'live';
  game.fire(1, 1, 0, true);
  game.advance(0.025, 0, 0);
  assert.ok(keep.flow < 6);
  keep.flow = 0.01;
  game.advance(0.02, 0, 0);
  assert.equal(keep.flow, 0);
  game.play();
  assert.equal(game.growth[0].level, 0);
  assert.equal(game.growth[0].flow, 0);
  for (let side of [0, 1]) {
    game.play();
    game.eventId = 0;
    game.fire(side, 1, 0);
    assert.equal(game.energy[side], (side ? game.opponent() : game.hero) === 5 ? 2 * 0.9 : 2);
  }
  assert.equal(parseRoom(' １２３-４５６ '), '123456');
  assert.equal(parseRoom('http://192.168.1.107:8787/?join=654321'), '654321');
  game.hero = 5;
  game.home();
  game.play();
  assert.equal(game.delay, 4.35);
  game.score = [1, 0];
  game.ready();
  assert.equal(game.delay, 1.35);
  game.phase = 'live';
  game.energy[0] = 4;
  game.ball.finisher = 3;
  game.ball.z = 8;
  game.fire(0, 1, 0);
  assert.ok(!game.ball.reflected && game.energy[0] === 4);
  game.home();
  game.play();
  game.phase = 'live';
  game.energy[0] = 4;
  game.ball.finisher = 2;
  game.ball.reflected = true;
  game.fire(0, 2, 0);
  assert.ok(!game.ball.reflected);
  game.home();
  game.play();
  game.phase = 'live';
  game.x = -6;
  game.z = 10;
  game.energy[0] = 4;
  game.ball = {
    ...game.ball,
    x: 5,
    sx: 5,
    tx: 5,
    sz: -8,
    tz: 8,
    z: -8,
    age: 0.98,
    duration: 1,
    skill: 20,
    sh: 1,
    spin: 0,
    finisher: 0,
    element: 0,
    to: 0,
    travel: 0,
  };
  game.advance(0.03, 0, 0);
  assert.ok(game.ball.to === 0 && game.x === -6 && game.energy[0] === 4);
  console.log('room codes, first countdown, no teleport or automatic reflection passed');
  game.hero = 5;
  game.home();
  game.play();
  game.phase = 'live';
  game.energy[0] = 4;
  game.ball.finisher = 3;
  game.ball.z = 8;
  game.ai = 3;
  game.fire(0, 2, 0);
  assert.ok(game.ball.reflected && game.ball.tx < 0);
  assert.equal(game.ball.finisher, 3);
  game.turns = 3;
  assert.ok(!game.hot());
  game.turns++;
  assert.ok(game.hot());
  game.ready();
  assert.ok(!game.hot());
  game.hero = 1;
  game.home();
  game.play();
  game.phase = 'live';
  game.energy[0] = 4;
  game.fire(0, 1, 0);
  game.advance(0.4, 0, 0);
  assert.ok(game.ball.hidden);
  game.hero = 4;
  game.home();
  game.play();
  game.phase = 'live';
  game.energy[0] = 4;
  game.fire(0, 1, 0);
  game.advance(0.2, 0, 0);
  assert.ok(game.ball.split && Number.isFinite(game.ball.third));
  for (game.hero of [1, 2, 3, 4, 5]) {
    game.home();
    game.play();
    game.phase = 'live';
    game.energy[0] = 4;
    game.ball.finisher = 0;
    game.ball.element = 0;
    game.fire(0, 2, 0);
    assert.equal(game.growth[0].slow, 0.16);
    assert.ok(game.growth[0].burn > game.time);
  }
  console.log(
    '12 mentor paths, fire counters, mentors, flow, counter, heat, lightning and triple split passed',
  );
  game.versus = true;
  game.secondInput = [0, 0];
  game.rival = 0;
  for (game.hero = 0; game.hero < 6; game.hero++)
    for (const hz of [30, 60, 120]) {
      game.home();
      game.versus = true;
      game.rival = (game.hero + 1) % 6;
      game.play();
      game.phase = 'live';
      game.ball.z = 9;
      game.eventId = 1;
      game.turns = 14;
      game.energy[0] = 4;
      game.growth[0].perfect = 2;
      game.fire(0, 2, 0);
      const p = game.ball,
        dt = 1 / hz;
      let reveal = -1,
        stages = new Set();
      for (let i = 0; i < hz * 5 && game.phase === 'live'; i++) {
        game.ai = game.hero === 1 ? 0 : p.tx >= 0 ? -7 : 7;
        game.aiZ = 11.35;
        if (p.finisher === 4) stages.add(p.split ? (p.trimmed ? 2 : 3) : 1);
        game.time += dt;
        game.advance(dt, 0, 0);
        if (game.hero === 1 && !p.hidden && reveal < 0) {
          reveal = p.age;
          assert.ok(Math.abs(p.tx) > 3.8);
        }
        assert.equal(game.ball, p);
        assert.ok(Number.isFinite(p.h));
      }
      assert.equal(game.phase, 'point');
      assert.ok(p.bounced && p.age - p.touchAge >= 0.319);
      if (game.hero === 1) assert.ok(Math.abs(p.touchAge - reveal - 0.3) <= dt + 0.001);
      if (game.hero === 4) assert.equal(stages.size, 3);
    }
  console.log('6 ultimates x 3 tick rates: two bounces, lightning warning and staged illusions passed');
  for (game.hero = 0; game.hero < 6; game.hero++) {
    game.home();
    game.versus = true;
    game.rival = (game.hero + 1) % 6;
    game.play();
    game.phase = 'live';
    game.ball.z = 9;
    game.energy[0] = 4;
    game.growth[0].perfect = 2;
    game.fire(0, 2, 0);
    let p = game.ball;
    for (let n = 0; n < 320 && game.ball === p && !p.bounced; n++) {
      game.ai = game.hero === 1 ? 0 : p.tx >= 0 ? -7 : 7;
      game.aiZ = 11.35;
      game.time += 0.01;
      game.advance(0.01, 0, 0);
    }
    assert.ok(p.bounced);
    assert.equal(game.phase, 'live');
    for (let n = 0; n < 10; n++) {
      game.time += 0.01;
      game.advance(0.01, 0, 0);
    }
    assert.equal(game.ball, p);
    game.ai = p.x;
    game.aiZ = Math.abs(p.z);
    game.time += 0.01;
    game.advance(0.01, 0, 0);
    assert.notEqual(game.ball, p);
    assert.equal(game.ball.to, 0);
    assert.equal(game.phase, 'live');
  }
  console.log('late return after first bounce: all six finishers passed');
  for (let h = 0; h < 6; h++)
    for (let role of ['rival', 'mentor0', 'mentor1']) {
      let last = -1;
      for (let batch = 0; batch < 50; batch++) {
        const seen = new Set();
        for (let n = 0; n < 5; n++) {
          let i = game.drawBag('test' + role, h);
          assert.notEqual(i, last);
          assert.notEqual(i, h);
          seen.add(i);
          last = i;
        }
        assert.equal(seen.size, 5);
      }
    }
  for (let side of [0, 1]) {
    game.home();
    game.versus = true;
    game.hero = 2;
    game.rival = 2;
    game.play();
    game.phase = 'live';
    if (side) {
      game.netTime = 1;
      game.z = 3;
    } else {
      game.nearTime = 1;
      game.aiZ = 3;
    }
    game.ball.z = side ? -9 : 9;
    game.energy[side] = 4;
    game.fire(side, 2, 0);
    assert.ok(game.ball.camping && game.ball.lift && !game.ball.drop && Math.abs(game.ball.tz) > 10);
  }
  console.log('4500 draws and both frost lob directions passed');
  assert.equal(Object.keys(pairs).length, 30);
  assert.equal(new Set(Object.values(pairs).flatMap((row) => row.slice(0, 2))).size, 60);
  for (let r = 0; r < 2; r++) {
    game.hero = 0;
    game.home();
    game.play();
    for (let i = 1; i <= 8; i++) {
      game.ready();
      game.growth[0].earned = 7;
      game.won(0);
      assert.equal(game.growth[0].level, i < 5 ? 0 : i < 8 ? 1 : 2);
    }
  }
  for (let key of Object.keys(pairs))
    for (let u = 0; u < 2; u++)
      for (let side = 0; side < 2; side++) {
        game.home();
        game.versus = true;
        game.hero = side ? +key[1] : +key[0];
        game.rival = side ? +key[0] : +key[1];
        game.play();
        game.phase = 'live';
        let d = game.growth[side];
        d.level = u + 1;
        d.perks = [+key[1]];
        d.meter = 1;
        d.perfect = 2;
        game.energy[side] = 4 * u;
        game.ball.z = side ? -9 : 9;
        game.fire(side, 2, 0.2);
        const p = game.ball;
        assert.equal(p.combo, key);
        assert.equal(p.special, pairs[key][u]);
        assert.equal(p.united, !!u);
        assert.equal(d.meter, u);
        for (let j = 0; j < 300 && game.ball === p && game.phase === 'live'; j++) {
          game.time += 0.012;
          game.advance(0.012, 0, 0);
          assert.ok(Number.isFinite(p.h + p.x + p.z));
          if (p.split) assert.ok(Number.isFinite(p.ghost));
        }
        assert.ok(game.ball !== p || game.phase === 'point');
      }
  console.log('60 fusion moves x both sides and unlock windows passed');
  for (let mentor = 0; mentor < 5; mentor++)
    for (let ultId = 0; ultId < 5; ultId++) {
      game.home();
      game.versus = true;
      game.hero = 5;
      game.rival = ultId;
      game.play();
      game.phase = 'live';
      const d = game.growth[0];
      d.perks = [mentor];
      d.level = 2;
      d.meter = 2;
      game.ball.finisher = ultId;
      game.ball.z = 9;
      game.energy[0] = 4;
      game.fire(0, 2, 0);
      assert.equal(game.ball.finisher, ultId);
      assert.ok(game.ball.reflected && game.ball.debut);
      assert.equal(d.meter, 2);
      let incoming = game.ball;
      for (let f = 0; f < 220 && game.phase === 'live' && incoming === game.ball; f++) {
        game.time += 0.015;
        game.advance(0.015, 0, 0);
        assert.ok(Number.isFinite(incoming.x + incoming.z + incoming.h));
      }
      assert.ok(incoming !== game.ball || game.phase === 'point');
    }
  game.home();
  game.hero = 0;
  game.play();
  game.phase = 'live';
  const trainingD = game.growth[0];
  trainingD.perks = [1];
  trainingD.level = 2;
  function rallyTest(quality, full = false) {
    game.ball = { x: 0, z: 9, h: 1.2, finisher: -1, tx: 0, tz: 0, to: 0 };
    game.energy[0] = full ? 4 : 0;
    game.fire(0, quality, 0);
  }
  rallyTest(1);
  assert.equal(trainingD.meter, 1);
  rallyTest(2);
  assert.equal(game.ball.combo, '01');
  assert.equal(trainingD.meter, 0);
  rallyTest(2);
  assert.equal(trainingD.meter, 2);
  rallyTest(2, true);
  assert.ok(game.ball.debut);
  assert.equal(trainingD.meter, 2);
  rallyTest(1, true);
  assert.ok(game.ball.united && !game.ball.debut);
  rallyTest(1);
  assert.equal(game.ball.combo, '01');
  console.log('25 ultimate reflections, charge and debut checks passed');
  const engine9 = game.roomEngine([4, 5], 0);
  let finalFrame;
  for (let i = 0; i < 54000; i++) {
    const input = (k) => {
      let s = engine9.state(k),
        p = s.ball;
      let tx = p.to || p.hidden || p.split || p.age < 0.16 ? 0 : (p.forecast ?? p.tx),
        tz = p.to || p.hidden || p.split || p.age < 0.16 ? 8 : Math.abs(p.tz) + 0.55;
      const dx = tx - s.x,
        dz = tz - s.z,
        n = Math.max(1, Math.hypot(dx, dz));
      return [dx / n, dz / n];
    };
    engine9.step([input(0), input(1)]);
    const u = engine9.state(0),
      v = engine9.state(1);
    assert.equal(u.x, -v.ai);
    assert.equal(u.z, v.aiZ);
    assert.equal(u.ball.x, -v.ball.x);
    assert.equal(u.growth[0], v.growth[1]);
    assert.equal(u.turns, v.turns);
    if (u.done) {
      finalFrame = u;
      break;
    }
  }
  assert.ok(finalFrame);
  assert.ok(finalFrame.growth.every((d) => d.level === 2));
  console.log(
    '60Hz mirrored match passed',
    finalFrame.score,
    finalFrame.growth.map((d) => d.level),
  );

  // A 30 Hz star return used to cross r=1 after the bounce clock check.
  game.home();
  game.versus = true;
  game.hero = 1;
  game.rival = 5;
  game.play();
  game.phase = 'live';
  game.x = -6;
  game.z = 10;
  game.ball = {
    ...game.ball,
    x: 5,
    sx: 5,
    tx: 5,
    sz: -8,
    tz: 8,
    z: -8,
    age: 0,
    duration: 0.7333336558030152,
    skill: 35,
    sh: 1,
    spin: 0,
    finisher: -1,
    element: 5,
    to: 0,
    travel: 0,
    speed: 16,
    mix: -1,
  };
  for (let f = 0; f < 55 && game.phase === 'live'; f++) {
    game.time += 1 / 30;
    game.advance(1 / 30, 0, 0);
    assert.ok(Number.isFinite(game.ball.x + game.ball.z + game.ball.h));
    if (game.ball.bounced) assert.ok(Number.isFinite(game.ball.touchAge + game.ball.airTime));
  }
  assert.equal(game.phase, 'point');
  assert.equal(game.score[1], 1);
  for (game.hero = 0; game.hero < 6; game.hero++)
    for (const full of [false, true]) {
      game.home();
      game.versus = true;
      game.rival = (game.hero + 1) % 6;
      game.play();
      game.phase = 'live';
      game.turns = 40;
      game.ball.z = 3;
      game.energy[0] = full ? 4 : 0;
      game.growth[0].perfect = 2;
      game.fire(0, 2, 0);
      assert.ok(game.ball.duration >= (full ? 0.34 : 0.25));
    }
  console.log('Star return clock and late-rally flight limits passed');

  for (const side of [0, 1]) {
    game.home();
    game.versus = true;
    game.hero = side ? 0 : 4;
    game.rival = side ? 4 : 0;
    game.play();
    game.phase = 'live';
    game.eventId = 1;
    game.secondInput = [0, 0];
    game.hits[side] = 2;
    game.ball.z = side ? -9 : 9;
    game.fire(side, 1, 0);
    assert.equal(game.ball.skill, 9);
    assert.equal(game.ball.reveal, 0.49);
    assert.ok(Math.abs(game.ball.tx) >= 2.35 && Math.abs(game.ball.tx) <= 3.1);
    const place = (n) => {
      if (side) game.x = n;
      else game.ai = n;
    };
    place(0);
    game.time += 0.01;
    game.advance(0.01, 0, 0);
    const dir = Math.sign(game.ball.tx);
    for (const pos of [1.4, -1.18]) {
      place(dir * pos);
      game.time += 0.01;
      game.advance(0.01, 0, 0);
      assert.equal(game.growth[side].phantomUntil, 0);
    }
    place(-1.3 * dir);
    game.time += 0.01;
    game.advance(0.01, 0, 0);
    const end = game.time + 0.8;
    assert.equal(game.growth[side].phantomUntil, end);
    game.time += 0.01;
    game.advance(0.01, 0, 0);
    assert.equal(game.growth[side].phantomUntil, end);
    game.ready();
    assert.equal(game.growth[side].phantomUntil, 0);
    game.home();
    game.versus = true;
    game.hero = side ? 0 : 5;
    game.rival = side ? 5 : 0;
    game.play();
    game.phase = 'live';
    game.eventId = 1;
    for (const [speed, expected] of [
      [17.9, 1.8],
      [18, 2.05],
      [20, 1.8],
    ]) {
      game.energy[side] = 0;
      game.turns = 0;
      game.growth[side].perfect = 0;
      game.ball.z = side ? -9 : 9;
      game.ball.speed = speed;
      game.fire(side, 2, 0);
      assert.ok(Math.abs(game.energy[side] - expected) < 0.0001);
    }
    game.ready();
    assert.equal(game.growth[side].insight, false);
  }
  console.log('Phantom step, insight, limits and resets passed on both sides');

  // Compare the timing of the same stroke at different refresh rates.
  for (const hz of [30, 60, 120]) {
    const lengths = [];
    for (const power of [1, 3, 4]) {
      game.home();
      game.versus = false;
      game.hero = 3;
      game.play();
      game.phase = 'live';
      game.eventId = 1;
      game.ball.z = 9;
      game.ball.h = 1;
      game.energy[0] = power === 4 ? 4 : 0;
      game.fire(0, power === 1 ? 1 : 2, 0);
      assert.equal(game.ball.force, power);
      const hold = game.hitstop;
      assert.equal(game.matchDelta(0.01), power === 1 ? 0.01 : 0);
      if (power === 1) game.ball.age += 0.01;
      let elapsed = 0.01;
      const target = 0.36;
      for (let i = 0; i < 2 * hz && game.ball.age < target; i++) {
        const step = game.matchDelta(1 / hz);
        assert.ok(step >= 0 && step <= 1 / hz);
        elapsed += 1 / hz;
        game.ball.age += step;
      }
      assert.ok(game.ball.age >= target);
      assert.equal(game.hitstop, 0);
      assert.equal(game.matchDelta(1 / hz), 1 / hz);
      const slow = elapsed - hold - game.ball.age;
      if (power === 1) assert.ok(Math.abs(slow) < 0.0001);
      if (power === 3) assert.ok(slow > 0.009 && slow < 0.04);
      if (power === 4) assert.ok(hold === 0.38 && slow > 0.035 && slow < 0.09);
      lengths.push(elapsed);
    }
    assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2]);
  }
  console.log('Strike hold, slow motion and recovery passed at 30/60/120 Hz');

  for (game.hero = 0; game.hero < 6; game.hero++)
    for (const gradeTest of [0, 1, 2]) {
      game.home();
      game.play();
      game.phase = 'live';
      game.hits[0] = 2;
      game.ball.z = 9;
      game.ball.h = 1;
      game.ball.loaded = true;
      game.fire(0, gradeTest, 0);
      assert.equal(game.hitstop, gradeTest === 2 ? 0.052 : 0);
      if (gradeTest < 2) assert.equal(game.matchDelta(1 / 60), 1 / 60);
    }

  const gait = gaitSampler();
  for (let i = 0; i < 60; i++) assert.equal(gait(i / 60, 0.035 * (i % 2), 9).run, 0);
  let cycle;
  for (let i = 0; i < 50; i++) cycle = gait(1 + i / 60, i * 0.16, 9);
  assert.ok(cycle.run > 0.9);
  const plantedStep = cycle.step;
  for (let i = 50; i < 80; i++) cycle = gait(1 + i / 60, 49 * 0.16 + 0.02 * (i % 2), 9);
  assert.equal(cycle.step, plantedStep);
  assert.equal(cycle.run, 0);
  console.log('All six contact timings, idle jitter, sprint and planting passed');

  for (const side of [0, 1])
    for (let defender = 0; defender < 6; defender++)
      for (const hz of [30, 60, 120]) {
        game.home();
        game.versus = true;
        game.hero = side ? 0 : defender;
        game.rival = side ? defender : 0;
        game.play();
        game.phase = 'live';
        game.x = game.ai = 0;
        game.aiZ = game.z = 8;
        game.secondInput = [0, -1];
        game.ball.z = side ? -8 : 8;
        game.ball.finisher = 0;
        game.ball.element = 0;
        game.energy[side] = 4;
        game.eventId = 1;
        game.fire(side, 2, 0);
        assert.equal(game.ball.finisher, defender === 5 ? 0 : defender);
        const shove = game.growth[side].recoil;
        assert.ok(shove.guard);
        assert.equal(shove.power, defender === 2 ? 0.54 : 0.71);
        assert.equal(game.growth[side].slow, 0.16);
        for (let k = 0; k < Math.floor(hz * 0.09); k++) {
          game.time += 1 / hz;
          game.advance(1 / hz, 0, -1);
        }
        assert.ok((side ? game.aiZ : game.z) > 8.22);
        game.ready();
        assert.equal(game.growth[side].recoil, null);
      }
  for (const side of [0, 1])
    for (const level of [0, 1, 2]) {
      game.home();
      game.versus = true;
      game.hero = side ? 0 : 1;
      game.rival = side ? 1 : 0;
      game.play();
      game.phase = 'live';
      game.ball.z = side ? -8 : 8;
      game.ball.element = 0;
      game.ball.finisher = -1;
      game.ball.mix = 1;
      game.fire(side, level, 0);
      assert.equal(game.growth[side].push, 0.73 * [1.16, 1, 0.39][level]);
    }
  console.log('Fire knockback vs six blocking ultimates, front input and normal returns passed');

  assert.equal(stats97.length, 6);
  assert.equal(new Set(stats97.map((_, i) => diveBase(i))).size, 6);
  for (let id = 0; id < 6; id++) {
    assert.equal(
      stats97[id].reduce((x, y) => x + y, 0),
      390,
    );
    game.home();
    game.versus = true;
    game.hero = id;
    game.rival = (id + 1) % 6;
    game.play();
    game.phase = 'live';
    const base = game.rescueChance(0, id);
    if (id === 0) game.score[1] = 2;
    if (id === 1) game.ball.dashed = true;
    if (id === 2) game.ball.bounced = true;
    if (id === 3) game.ball.travel = 3;
    if (id === 4) game.growth[0].phantomUntil = game.time + 0.4;
    if (id === 5) game.growth[0].insight = true;
    assert.ok(Math.abs(game.rescueChance(0, id) - base - [0.14, 0.16, 0.04, 0.15, 0.21, 0.18][id]) < 1e-6);
  }
  assert.ok(wear(2, 28) < wear(4, 28) && wear(4, 8) === 0);
  for (const side of [0, 1]) {
    game.home();
    game.versus = true;
    game.hero = side ? 1 : 0;
    game.rival = side ? 0 : 1;
    game.play();
    game.phase = 'live';
    game.ball.z = side ? -8 : 8;
    game.ball.element = 0;
    game.ball.finisher = 0;
    game.ball.strength = 99;
    game.energy[side] = 4;
    game.fire(side, 2, 0);
    assert.ok(Math.abs(game.growth[side].push - 0.71 * 1.126) < 1e-6);
  }
  game.home();
  game.versus = true;
  game.hero = 1;
  game.rival = 3;
  game.play();
  game.phase = 'live';
  game.ball.z = game.z = 4.4;
  game.netRush = true;
  game.fire(0, 1, 0.05);
  assert.ok(game.ball.blade && game.calls[0].some((e) => e.name === netArts[1][0]));
  assert.equal(game.hitstop, 0);
  console.log('Five stats, six dive triggers, real power transfer and flash volley passed');

  for (const side of [0, 1])
    for (let id = 0; id < 6; id++) {
      game.home();
      game.versus = true;
      game.hero = side ? (id + 1) % 6 : id;
      game.rival = side ? id : (id + 1) % 6;
      game.play();
      game.phase = 'live';
      game.eventId = 0;
      game.time = 1;
      game.z = side ? 9 : 4.38;
      game.aiZ = side ? 4.38 : 9;
      game.ai = side ? 0 : -5;
      game.x = side ? 5 : 0;
      game.ball.z = side ? -4.32 : 4.32;
      game.ball.h = 1.26;
      game.ball.speed = 22;
      game.netRush = true;
      game.fire(side, 1, 0.18);
      const v = game.ball;
      assert.equal(v.volleyId, id);
      assert.equal(v.special, netArts[id][0]);
      assert.equal(v.blade, true);
      assert.equal(game.hitstop, 0);
      let seen = false;
      for (let j = 0; j < 180 && !v.bounced; j++) {
        if (side) game.x = 7.25;
        else game.ai = -7.25;
        game.time += 1 / 120;
        game.advance(1 / 120, 0, 0);
        assert.ok(Number.isFinite(v.h + v.x + v.z));
        seen = seen || v.split;
      }
      assert.ok(v.bounced);
      if (id === 1) assert.ok(v.zap);
      if (id === 2) assert.ok(v.drop && Math.abs(v.tz) < 3);
      if (id === 4) assert.ok(seen && !v.split);
      if (id === 3) {
        for (let i = 0; i < 22; i++) {
          game.time += 1 / 120;
          game.advance(1 / 120, 0, 0);
        }
        assert.ok(Math.abs(v.x) < Math.abs(v.tx) - 0.5);
      }
    }
  game.home();
  game.versus = true;
  game.hero = 2;
  game.rival = 0;
  game.play();
  game.phase = 'live';
  assert.equal(game.rescueChance(0, 2), 0.18);
  game.ball.bounced = true;
  assert.equal(game.rescueChance(0, 2), 0.22);
  game.ball.chill = true;
  assert.equal(game.rescueChance(0, 2), 0.28);
  const sampleGait = (hz) => {
    const fn = gaitSampler();
    let f;
    for (let i = 0; i <= hz; i++) f = fn(i / hz, (10.6 * i) / hz, 6);
    assert.ok(f.sprint > 0.58 && f.shuffle > 0.8);
    const angle = f.step;
    fn(1 + 1 / hz, 10.6, 6);
    assert.ok(f.brake > 0.75);
    for (let i = 2; i <= hz; i++) fn(1 + i / hz, 10.6, 6 + (6 * i) / hz);
    assert.ok(f.back > 0.53 && f.shuffle < 0.05);
    return angle;
  };
  const phases = [30, 60, 120].map(sampleGait);
  assert.ok(Math.max(...phases) - Math.min(...phases) < 0.75);
  console.log('Six signature volleys on both sides, ice rescue and directional steps at 30/60/120 Hz passed');
});
