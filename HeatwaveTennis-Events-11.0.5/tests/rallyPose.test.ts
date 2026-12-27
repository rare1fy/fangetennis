import { looks } from '../tools/roster.mjs';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { beforeAll, expect, test } from 'vitest';
import { Match } from '../src/core/match';
import { tempo } from '../src/core/tempo';
import { athlete, type Athlete } from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { disposeScenes } from '../src/present/dispose';
import { createRallyPose } from '../src/present/rallyPose';

beforeAll(() => installCast(readFileSync('src/assets/cast.txt', 'utf8')));
const centre = (m: Athlete) => m.parts.Racket.localToWorld(new Vector3(0, -1, 0));
const launch = (g: Match) => new Vector3(g.ball.sx, g.ball.sh, g.ball.sz);

function setup(look: number, side: number) {
  const id = look % 6,
    m = athlete(id, look),
    game = new Match();
  game.versus = true;
  game.hero = game.rival = id;
  game.firstServe = side;
  game.play();
  game.time = 3;
  game.eventId = -1;
  game.delay = tempo.toss + 0.09;
  const pose = createRallyPose();
  const frame = () => pose(m, game, side, id);
  function tick() {
    game.time += 1 / 120;
    game.advance(1 / 120, 0, 0);
  }
  return { m, game, frame, tick };
}

test('both human receivers use the same light crouch in live play as in the model room', () => {
  for (const side of [0, 1]) {
    const { game, m, frame } = setup(12, side);
    game.phase = 'live';
    game.ball = { x: 0, h: 1, z: 0, to: side, tx: 0, tz: 0 };
    for (let i = 0; i < 60; i++) {
      game.time += 1 / 30;
      expect(frame().action).toBe('Ready');
      for (const knee of [m.parts.KneeL, m.parts.KneeR]) {
        const degrees = (knee.rotation.x * 180) / Math.PI;
        expect(degrees).toBeGreaterThan(20);
        expect(degrees).toBeLessThan(28);
      }
    }
    // Brake after a lateral chase. Returning to the lighter stance must
    // not snap either knee on the frame the footwork solver disengages.
    let last: number[] | undefined;
    for (let i = 0; i < 70; i++) {
      game.time += 1 / 60;
      game[side ? 'ai' : 'x'] = Math.min(28, i) * 0.1;
      frame();
      if (i < 43) continue;
      const angles = [m.parts.KneeL.rotation.x, m.parts.KneeR.rotation.x];
      if (last) expect(Math.max(...angles.map((v, k) => Math.abs(v - last[k])))).toBeLessThan(0.075);
      last = angles;
    }
    disposeScenes(m);
  }
});

test('lateral chases blend from a side-step to a running arm swing as the body turns', () => {
  for (const side of [0, 1]) {
    const { game, m, frame } = setup(14, side);
    game.phase = 'live';
    game.ball = { x: 0, h: 1, z: 0, to: 1 - side, tx: 0, tz: 0 };
    const localZ = (key: string) => m.worldToLocal(m.parts[key].getWorldPosition(new Vector3())).z;
    const travel = (speed: number) => {
      game.time += 1;
      const samples: number[] = [];
      for (let i = 0; i < 60; i++) {
        game.time += 1 / 60;
        game[side ? 'ai' : 'x'] = ((i - 30) * speed) / 60;
        frame();
        if (i > 15) samples.push(localZ('WristR'));
      }
      return Math.max(...samples) - Math.min(...samples);
    };
    expect(travel(2)).toBeLessThan(0.16);
    expect(travel(7)).toBeGreaterThan(0.2);
    expect(travel(-7)).toBeGreaterThan(0.2);
    // Reverse at full speed and stop. Neither transition should whip the
    // racket head a court unit across the player's body in a single frame.
    game.time += 1;
    let last: Vector3,
      sweep = 0;
    for (let i = 0; i < 75; i++) {
      game.time += 1 / 60;
      game[side ? 'ai' : 'x'] = (Math.max(0, 32 - Math.abs(i - 32)) * 7) / 60;
      frame();
      const p = centre(m);
      if (last) sweep = Math.max(sweep, p.distanceTo(last));
      last = p;
    }
    expect(sweep).toBeLessThan(0.7);
    disposeScenes(m);
  }
});

test('all playable looks hold the ball clear of the face, connect and land from either end', () => {
  for (const look of [...looks.keys()] as number[])
    for (const side of [0, 1]) {
      const { m, game, frame, tick } = setup(look, side);
      const actions = new Set<string>(),
        events: string[] = [];
      let last: Vector3, root: Vector3;
      let handError = 0,
        impact = Infinity,
        maxStep = 0,
        sweep = 0,
        clearance = Infinity;
      for (let f = 0; f < 130; f++) {
        const q = frame(),
          p = centre(m);
        actions.add(q.action);
        if (q.landing) events.push(q.landing);
        if (last) {
          maxStep = Math.max(maxStep, root.distanceTo(m.position));
          sweep = Math.max(sweep, last.distanceTo(p));
        }
        if (game.phase === 'ready' && game.delay >= tempo.toss) {
          const grip = m.parts.WristL.getWorldPosition(new Vector3());
          const target = new Vector3(game.ball.x, game.ball.h - 0.06, game.ball.z);
          handError = Math.max(handError, grip.distanceTo(target));
          const head = m.parts.Head.getWorldPosition(new Vector3());
          clearance = Math.min(clearance, Math.abs(head.x - game.ball.x));
        }
        if (game.phase === 'live' && game.ball.age === 0) impact = p.distanceTo(launch(game));
        last = p;
        root = m.position.clone();
        tick();
      }
      const label = [look, side].join('/');
      expect(clearance, label).toBeGreaterThan(0.5);
      expect(handError, label).toBeLessThan(0.015);
      expect(impact, label).toBeLessThan(0.001);
      expect(maxStep, label).toBeLessThan(0.17);
      expect(sweep, label).toBeLessThan(0.49);
      expect([...actions], label).toEqual(['Hold', 'Toss', 'Serve', 'Ready']);
      expect(events, label).toEqual(['jump']);
      disposeScenes(m);
    }
});

test.each([
  [9, -0.5, 1.8, 'Backhand'],
  [9, 0.5, 1.8, 'Drive'],
  [4.5, 1.46, 0.85, 'Block'],
  [4.5, 0, 0.85, 'Volley'],
  [4.5, 1.4, 1.8, 'Smash'],
  [9, -2.3, 1.8, 'Dive'],
  [9, -2.3, 1.8, 'Miss'],
] as const)('tracks a flight to depth %s and x %s from height %s through %s', (depth, tx, h, kind) => {
  const { m, game, frame, tick } = setup(0, 0);
  game.phase = 'live';
  game.z = depth;
  game.rescueChance = () => (kind === 'Miss' ? 0 : 1);
  game.ball = { x: 0, z: -9, h, to: 0, tx: 0, tz: 0 };
  game.fire(1, 1, 0, true);
  const incoming = game.ball;
  Object.assign(incoming, { tx, tz: 9, duration: 1, spin: 0 });
  const actions = new Set<string>(),
    events: string[] = [];
  let root: Vector3,
    last: Vector3,
    maxStep = 0,
    sweep = 0,
    contact = '';
  for (let f = 0; f < 198; f++) {
    const q = frame(),
      tip = centre(m);
    if (q.landing) events.push(q.landing);
    actions.add(q.action);
    if (root) {
      maxStep = Math.max(maxStep, m.position.distanceTo(root));
      sweep = Math.max(sweep, tip.distanceTo(last));
    }
    if (game.ball !== incoming && game.ball.age === 0) {
      expect(tip.distanceTo(launch(game))).toBeLessThan(0.001);
      contact = q.action;
    }
    root = m.position.clone();
    last = tip;
    tick();
  }
  expect(maxStep).toBeLessThan(0.23);
  expect(sweep).toBeLessThan(0.46);
  expect(contact).toBe(kind === 'Miss' ? '' : kind);
  if (kind === 'Miss') expect(actions.has('Defeat')).toBe(true);
  if (kind === 'Dive' || kind === 'Miss') expect(events).toEqual(['dive']);
  if (kind === 'Smash') expect(events).toEqual(['jump']);
  disposeScenes(m);
});

test('uses the same charge and impact in both views of the authoritative room', () => {
  const host = new Match(),
    room = host.roomEngine([0, 0], 0);
  host.eventId = -1;
  host.phase = 'live';
  host.fire(0, 1, 0, true);
  Object.assign(host.ball, { tx: -0.55, tz: -9, duration: 1, spin: 0 });
  const viewer = new Match(),
    session = { started: false, done: false };
  viewer.net = true;
  const a = athlete(0),
    b = athlete(0),
    near = createRallyPose(),
    far = createRallyPose();
  const states = new Set<string>();
  for (let f = 0; f < 60; f++) {
    room.step([
      [0, 0],
      [0, 0],
    ]);
    viewer.receiveLan(room.state(1), session);
    const q = near(a, viewer, 0, 0),
      r = far(b, host, 1, 0);
    expect(q.action).toEqual(r.action);
    states.add(q.action);
  }
  expect(states.has('Charge')).toBe(true);
  expect(viewer.grade.quality).toBe(2);
  expect(centre(a).distanceTo(launch(viewer))).toBeLessThan(0.001);
  expect(centre(b).distanceTo(launch(host))).toBeLessThan(0.001);
  disposeScenes(a, b);
});

test('uses the striker’s hold for the power stroke and distinguishes knockdown recovery from a dive', () => {
  const { game, m, frame } = setup(12, 0);
  game.phase = 'live';
  game.ball = { x: 0.5, z: 8.55, h: 1.1, to: 0, tx: 0, tz: 9, bounced: true };
  game.fire(0, 1, 0.5);
  const shot = game.swings[0];
  Object.assign(shot, { kind: 3, ult: true, volleyId: -1, hold: 0.1 });
  game.hitstop = 0.1;
  const loaded = frame();
  expect(loaded.action).toBe('Power');
  expect(loaded.hit).toBeLessThan(0.5);
  game.hitstop = 0;
  expect(frame().hit).toBe(0.5);
  expect(centre(m).distanceTo(launch(game))).toBeLessThan(0.001);
  game.time += 0.65;
  shot.ult = false;
  shot.t = game.fall[0] = game.time;
  const actions = new Set<string>(),
    events: string[] = [];
  for (let f = 0; f < 60; f++) {
    const q = frame();
    actions.add(q.action);
    if (q.landing) events.push(q.landing);
    expect(frame().landing).toBeUndefined();
    game.time += 1 / 60;
  }
  expect([...actions]).toEqual(['Recover', 'Ready']);
  expect(events).toEqual(['fall']);
  game.won(0);
  expect(frame().action).toBe('Victory');
  disposeScenes(m);
});
