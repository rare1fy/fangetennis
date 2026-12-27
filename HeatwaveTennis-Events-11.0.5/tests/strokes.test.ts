import { looks } from '../tools/roster.mjs';
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { beforeAll, expect, test } from 'vitest';
import {
  athlete,
  clipspec,
  groundFeet,
  pose,
  rescuePose,
  sampleAthlete,
  type Athlete,
} from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { disposeScenes } from '../src/present/dispose';

beforeAll(() => installCast(readFileSync('src/assets/cast.txt', 'utf8')));

function at(m: Athlete, clip: string, u: number) {
  const frames = clipspec.find((c) => c[0] === clip)[1];
  sampleAthlete(m, clip, u, (u * frames) / 30);
  m.updateMatrixWorld(true);
  const p = m.parts;
  const point = (part: string) => new Vector3().setFromMatrixPosition(p[part].matrixWorld);
  return {
    strings: new Vector3(0, -1, 0).applyMatrix4(p.Racket.matrixWorld),
    free: point('WristL'),
    grip: point('WristR'),
    shoulder: point('ArmR'),
    knee: p.KneeR.rotation.x,
    foot: Math.min(point('ShoeL').y, point('ShoeR').y),
    pose: [m, ...Object.values(p)].flatMap((b) => b.matrixWorld.elements),
  };
}

// These are measurements on the installed mesh, independent of the IK
// controls. Cases include the long ears, ponytail, cuffs, and skirt hem.
function checkClearance(m: Athlete, clip: string, u: number) {
  m.updateMatrixWorld(true);
  const R = m.parts.Racket.matrixWorld;
  const strings = new Vector3(0, -1, 0).applyMatrix4(R);
  const e = R.elements;
  const bottom = strings.y - Math.hypot(0.408 * e[1], 0.486 * e[5], 0.046 * e[9]);
  const label = [m.userData.look, clip, u].join('/');
  expect(bottom, label).toBeGreaterThan(-0.004);
  const matrix = new Matrix4().copy(R).invert();
  const v = new Vector3();
  const { skinIndex } = m.skin.geometry.attributes;
  const checkHem = clip === 'Sprint' && m.userData.look >= 12;
  const free = m.parts.WristL.getWorldPosition(new Vector3());
  let low = Infinity,
    hemDistance = Infinity,
    inside = 0;
  for (let i = 0; i < m.skin.geometry.attributes.position.count; i++) {
    // The root tilts in a dive and rises during flight. The floor and
    // the racket both live in court space, not in the tilted skin frame.
    m.skin.getVertexPosition(i, v).applyMatrix4(m.skin.matrixWorld);
    low = Math.min(low, v.y);
    if (checkHem && m.skin.skeleton.bones[skinIndex.getX(i)] === m.parts.Pelvis) {
      hemDistance = Math.min(hemDistance, v.distanceTo(free));
    }
    v.applyMatrix4(matrix);
    if (Math.abs(v.z) < 0.04 && (v.x / 0.407) ** 2 + ((v.y + 1) / 0.485) ** 2 < 1) inside++;
  }
  expect(low, label).toBeGreaterThan(-0.003);
  expect(inside, label).toBe(0);
  if (checkHem) expect(hemDistance, label).toBeGreaterThan(0.2);
}

test('human shins stay over the shoe collar at rest and settle into a light ready stance', () => {
  const point = (m: Athlete, part: string) => m.parts[part].getWorldPosition(new Vector3());
  const degrees = 180 / Math.PI;
  for (const look of [...looks.keys()].filter((id) => id >= 12)) {
    const m = athlete(look % 6, look);
    for (const ready of [false, true]) {
      for (let frame = 0; frame < 24; frame++) {
        const t = (frame / 24) * (2 * Math.PI / 3.2);
        if (ready) sampleAthlete(m, 'Ready', frame / 24, t);
        else {
          pose(m, t);
          groundFeet(m);
        }
        m.updateMatrixWorld(true);
        const label = [look, ready ? 'Ready' : 'Standard', frame].join('/');
        const spread = point(m, 'ShoeL').x - point(m, 'ShoeR').x;
        expect(spread, label).toBeGreaterThan(ready ? 0.55 : 0.47);
        expect(spread, label).toBeLessThan(ready ? 0.73 : 0.59);
        for (const side of ['L', 'R']) {
          const hip = point(m, 'Hip' + side),
            knee = point(m, 'Knee' + side),
            ankle = point(m, 'Shoe' + side);
          const shin = ankle.clone().sub(knee);
          const bend = knee.sub(hip).angleTo(shin) * degrees;
          expect(bend, label).toBeGreaterThan(ready ? 20 : 8);
          expect(bend, label).toBeLessThan(ready ? 28 : 14);
          expect(-shin.z, label).toBeLessThan(ready ? 0.068 : 0.035);
          const shoe = m.parts['Shoe' + side];
          const up = new Vector3(0, 1, 0).transformDirection(shoe.matrixWorld);
          expect(up.y, label).toBeGreaterThan(0.9999);
        }
      }
    }
    disposeScenes(m);
  }
});

test.each([...looks.keys()] as number[])('look %i runs with opposite arms and a steady shuffle guard', (look) => {
  const m = athlete(look % 6, look);
  try {
    for (const clip of ['Sprint', 'Retreat', 'Shuffle']) {
      const frames = Array.from({ length: 36 }, (_, i) => {
        const { strings, free, grip } = at(m, clip, i / 36);
        const shoe = (side: string) => m.parts['Shoe' + side].getWorldPosition(new Vector3()).z;
        return { free, grip, lead: shoe('L') - shoe('R'), shaft: strings.sub(grip) };
      });
      const range = (values: number[]) => Math.max(...values) - Math.min(...values);
      const left = range(frames.map((f) => f.free.z));
      const right = range(frames.map((f) => f.grip.z));
      if (clip === 'Shuffle') {
        // Keep both hands in front of the jersey while side-stepping.
        expect(Math.max(left, right)).toBeLessThan(0.2);
        expect(Math.min(...frames.map((f) => Math.min(f.grip.z, f.free.z)))).toBeGreaterThan(0.25);
      } else {
        // Test actual hand travel against the lead shoe, independently of
        // which phase starts the clip and which way the player is running.
        const mean = (key: 'grip' | 'free') => frames.reduce((s, f) => s + f[key].z, 0) / frames.length;
        const a = mean('grip'),
          b = mean('free');
        const extended = frames.filter((f) => Math.abs(f.lead) > 0.27);
        expect(extended.length, clip).toBeGreaterThan(14);
        for (const { grip, free, lead } of extended) {
          expect((grip.z - a) * lead, clip).toBeGreaterThan(0);
          expect((free.z - b) * lead, clip).toBeLessThan(0);
        }
        expect(right, clip).toBeGreaterThan(0.2);
        expect(left, clip).toBeGreaterThan(right);
      }
      for (const { shaft } of frames) {
        expect(shaft.y, clip).toBeGreaterThan(0.24);
        expect(shaft.angleTo(frames[0].shaft), clip).toBeLessThan(0.24);
      }
    }
  } finally {
    disposeScenes(m);
  }
});

test.each([...looks.keys()] as number[])('look %i transfers weight, follows through, and lands', (look) => {
  const m = athlete(look % 6, look);
  try {
    const ready = at(m, 'Ready', 0),
      toss = at(m, 'Serve', 0.32),
      hit = at(m, 'Serve', 0.5),
      finish = at(m, 'Serve', 0.77);
    expect(toss.free.y - ready.free.y).toBeGreaterThan(0.86);
    expect(toss.knee - hit.knee).toBeGreaterThan(0.88);
    expect(toss.strings.z).toBeLessThan(-1.5);
    expect(hit.grip.y - hit.shoulder.y).toBeGreaterThan(0.4);
    expect(hit.strings.y - hit.grip.y).toBeGreaterThan(0.85);
    expect(hit.foot - toss.foot).toBeGreaterThan(0.36);
    expect(hit.foot - finish.foot).toBeGreaterThan(0.35);
    expect(finish.strings.x).toBeGreaterThan(0.95);
    expect(at(m, 'Smash', 0.5).strings.y - at(m, 'Smash', 0.69).strings.y).toBeGreaterThan(2.2);
    expect(at(m, 'Drive', 0.5).strings.x).toBeLessThan(-1);
    expect(at(m, 'Backhand', 0.5).strings.x).toBeGreaterThan(0.4);
    expect(at(m, 'Dive', 0.27).strings.x).toBeLessThan(-2);
    const down = at(m, 'Recover', 0.29),
      up = at(m, 'Recover', 1);
    expect(up.free.y - down.free.y).toBeGreaterThan(0.48);
    const apex = at(m, 'Jump', 1),
      descent = at(m, 'Land', 0);
    expect(apex.pose).toEqual(descent.pose);
    expect(apex.foot - at(m, 'Land', 1).foot).toBeGreaterThan(0.43);
    // Match against a deliberately narrow sample on both sides of contact.
    // A swing that eases to a stop exactly at the ball must fail this test.
    const speed = (name: string, t: number) =>
      at(m, name, t + 0.001).strings.distanceTo(at(m, name, t - 0.001).strings) / 0.002;
    const drive = speed('Drive', 0.5),
      volley = speed('Volley', 0.4),
      block = speed('Block', 0.4);
    expect(drive).toBeGreaterThan(16);
    expect(speed('Backhand', 0.5)).toBeGreaterThan(11);
    expect(speed('Serve', 0.5)).toBeGreaterThan(20);
    expect(volley).toBeLessThan(0.64 * drive);
    expect(block).toBeLessThan(0.69 * volley);
    for (const [name, u] of [
      ['Drive', 0.72],
      ['Backhand', 0.29],
      ['Serve', 0.18],
      ['Serve', 0.79],
      ['Smash', 0.74],
      ['Slice', 0.63],
      ['Power', 0.74],
      ['Dive', 0.27],
      ['Recover', 0.35],
      ['Sprint', 0.25],
      ['Sprint', 0.556],
      ['Sprint', 0.75],
    ] as const) {
      at(m, name, u);
      checkClearance(m, name, u);
    }
    // The live backhand rescue brings the racket across the ears on
    // return. The baked demonstration dives to the forehand side.
    for (const age of [0.15, 0.18]) {
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      pose(m, age);
      rescuePose(m, 'Dive', age, 1);
      groundFeet(m);
      checkClearance(m, 'Backhand rescue', age);
    }
  } finally {
    disposeScenes(m);
  }
});
