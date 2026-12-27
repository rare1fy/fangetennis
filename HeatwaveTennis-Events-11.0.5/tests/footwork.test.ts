import { beforeAll } from 'vitest';
import { installCast } from '../src/present/cast';
import { readFileSync as readCast } from 'node:fs';
beforeAll(() => installCast(readCast('src/assets/cast.txt', 'utf8')));
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Match } from '../src/core/match';
import {
  athlete,
  sampleAthlete,
  courtStride,
  groundFeet,
  prepare,
  stridePose,
} from '../src/present/athletes';
import { disposeScenes } from '../src/present/dispose';
import { clamp, courtScales, createFootwork } from '../src/present/motion';

// Get real unboosted movement from the simulation. Replay it on both ends
// without a strike interrupting the segment being measured.
function courtSpeed(id: number) {
  const game = new Match();
  game.hero = id;
  game.versus = true;
  game.play();
  game.time = 3;
  game.eventId = -1;
  game.phase = 'live';
  game.fire(1, 1, 0, true);
  game.ball.tx = 0;
  game.advance(1 / 60, 1, 0);
  return 60 * game.x;
}

test.each([30, 60, 120])('loaded feet resist court drift at %i Hz', (hz) => {
  const axes = [
    [1, 0],
    [0, 1],
    [0, -1],
    [0.8, 0.6],
  ];
  for (let id = 0; id < 6; id++) {
    const m = athlete(id),
      scale = courtScales[id],
      v = courtSpeed(id);
    m.scale.setScalar(scale);
    // Track the actual skinned sole vertices, independently of the solver's
    // internal contact flag. A stationary pair of legs would give a ratio of 1.
    sampleAthlete(m, 'Ready', 0, 0);
    m.updateMatrixWorld(true);
    const pos = m.skin.geometry.attributes.position;
    const soles = [-1, 1].map((sign) => {
      let best = Infinity,
        index = -1;
      const centre = new Vector3(sign * 0.195 * scale, 0, 0.0825 * scale),
        p = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        const distance = m.skin
          .getVertexPosition(i, p)
          .applyMatrix4(m.skin.matrixWorld)
          .distanceToSquared(centre);
        if (distance < best) {
          best = distance;
          index = i;
        }
      }
      return index;
    });
    for (const [dx, dz] of axes)
      for (const side of [0, 1]) {
        const sign = side ? 1 : -1,
          move = createFootwork(),
          offset = 1 / hz;
        const last = [new Vector3(), new Vector3()],
          point = new Vector3();
        let samples = 0,
          drift = 0,
          landings = 0,
          airborne = 0;
        // Sample three seconds to avoid aliasing the faster classic run at 30 Hz.
        for (let f = 0; f <= 3 * hz; f++) {
          const t = f * offset,
            x = (t - 0.5) * dx * v,
            z = (-6.5 + (t - 0.5) * dz * v) * sign;
          const cycle = move(side, x, z, t, 'live', { to: 0 }, scale);
          m.position.set(x, 0.025, z);
          m.rotation.set(
            0,
            (side ? 0 : Math.PI) + sign * (clamp(-x * 0.052, -0.4, 0.4) + cycle.bodyLean * 0.31),
            0,
          );
          stridePose(m, t, cycle, !!side, cycle.run, 1, 'Drive');
          prepare(m, !!side, cycle.run, 1);
          courtStride(m, cycle, side, cycle.run, 1);
          groundFeet(m);
          m.updateMatrixWorld(true);
          if (cycle.ground.landed) landings++;
          for (let i = 0; i < 2; i++) {
            m.skin.getVertexPosition(soles[i], point).applyMatrix4(m.skin.matrixWorld);
            if (t > 0.25 && point.y < 0.038 && last[i].y < 0.038) {
              drift += Math.hypot(point.x - last[i].x, point.z - last[i].z);
              samples++;
            }
            last[i].copy(point);
          }
          if (last[0].y > 0.042 && last[1].y > 0.042) airborne++;
        }
        const label = [id, side, dx, dz].join('/');
        expect(samples, label).toBeGreaterThan(hz * (3 - 0.25) * 0.09);
        expect(drift / (v * offset * samples), label).toBeLessThan(0.22);
        expect(airborne, label).toBeGreaterThan(hz * 3 * 0.12);
        expect(airborne, label).toBeLessThan(hz * 3 * 0.75);
        expect(landings, label).toBeGreaterThanOrEqual(12);
        expect(landings, label).toBeLessThanOrEqual(24);
      }
    disposeScenes(m);
  }
});

test.each([30, 60, 120])('turn promptly, brake in place and suppress duplicate steps at %i Hz', (hz) => {
  const move = createFootwork();
  let f = 0,
    x = 0;
  const frame = (speed: number) => move(0, (x += speed / hz), 9, f++ / hz);
  frame(0);
  expect(frame(7).run).toBeGreaterThan(0);
  for (let n = 0; n < Math.ceil(0.4 * hz); n++) frame(7);
  const turning = frame(-7);
  expect(turning.brake).toBeGreaterThan(0.5);
  for (let n = 0; n < Math.ceil(0.075 * hz); n++) frame(-7);
  expect(turning.lean).toBeLessThan(-0.5);
  const step = turning.step;
  const stopped = frame(0);
  expect(stopped.brake).toBeGreaterThan(0.5);
  for (let n = 0; n < Math.ceil(0.2 * hz); n++) frame(0);
  expect(stopped.run).toBe(0);
  expect(stopped.step).toBe(step);
  expect(stopped.ground.index).toBe(-1);
  expect(move(0, x + 4, 9, f / hz).step).toBe(0);
});
