import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { athlete, sampleAthlete, clipspec } from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { disposeScenes } from '../src/present/dispose';
import { createRallyPose } from '../src/present/rallyPose';

beforeAll(() => installCast(readFileSync('src/assets/cast.txt', 'utf8')));

it.each([0, 1, 2, 3, 4, 5])(
  'keeps human %i on one IK branch through body shots, dives and descending volleys',
  (id) => {
    const m = athlete(id, id + 12);
    const joints = [
      'ArmR',
      'ElbowR',
      'WristR',
      'ArmL',
      'ElbowL',
      'WristL',
      'KneeR',
      'KneeL',
      'DeltoidR',
      'DeltoidL',
    ];
    const before = joints.map(() => new Quaternion());
    const max = joints.map(() => 0);
    let count = 0,
      root = 0,
      error = 0;
    const last = new Vector3(),
      tip = new Vector3(),
      impact = new Vector3();
    try {
      for (const side of [0, 1]) {
        const sign = side ? -1 : 1;
        for (const [depth, x] of [
          [9, 0],
          [9, 0.5],
          [9, -0.5],
          [9, 0.9],
          [9, 1.8],
          [9, -1.8],
          [9, -2.3],
          [9, 2.3],
          [4.5, 0],
          [4.5, 1.4],
        ]) {
          const g = new Match(),
            pose = createRallyPose();
          g.versus = true;
          g.hero = g.rival = id;
          g.play();
          g.time = 3;
          g.eventId = -1;
          g.phase = 'live';
          g.z = g.aiZ = depth;
          g.rescueChance = () => 1;
          g.ball = { x: 0, z: -9 * sign, h: 1.8, to: side, tx: 0, tz: 0 };
          g.fire(1 - side, 1, 0, true);
          const incoming = g.ball;
          Object.assign(incoming, { tx: sign * x, tz: 9 * sign, duration: 1, spin: 0 });
          let met = false;
          for (let f = 0; f < 84; f++) {
            pose(m, g, side, id);
            if (g.ball !== incoming && !met) {
              met = true;
              count++;
              impact.set(g.ball.sx, g.ball.sh, g.ball.sz);
              m.parts.Racket.localToWorld(tip.set(0, -1, 0));
              error = Math.max(error, tip.distanceTo(impact));
            }
            if (f > 0) root = Math.max(root, m.position.distanceTo(last));
            last.copy(m.position);
            for (let i = 0; i < joints.length; i++) {
              const q = m.parts[joints[i]].quaternion;
              if (f > 0) max[i] = Math.max(max[i], before[i].angleTo(q));
              before[i].copy(q);
            }
            g.time += 1 / 60;
            g.advance(1 / 60, 0, 0);
          }
        }
      }
      expect(count).toBe(20);
      expect(error).toBeLessThan(0.001);
      expect(root).toBeLessThan(0.35);
      for (let i = 0; i < max.length; i++) expect(max[i], joints[i]).toBeLessThan(0.62);
    } finally {
      disposeScenes(m);
    }
  },
);

it('keeps the six victory, loss and guard silhouettes distinct at rest', () => {
  for (const clip of ['Ready', 'Victory', 'Defeat']) {
    const silhouettes = new Set<string>();
    for (let id = 0; id < 6; id++) {
      const m = athlete(id, id + 12);
      const frames = clipspec.find(([name]) => name === clip)[1];
      sampleAthlete(m, clip, 0.25, frames / 120);
      const hands = ['WristR', 'WristL'].map((k) => m.parts[k].getWorldPosition(new Vector3()));
      silhouettes.add(hands.flatMap((v) => v.toArray().map((x) => Math.round(x * 10))).join(','));
      disposeScenes(m);
    }
    expect(silhouettes.size, clip).toBe(6);
  }
});
