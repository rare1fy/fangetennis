import { it, expect } from "vitest";
import * as T from "three";
import { vinylClips, vinylPose, vinylUpper } from "../src/present/Vinyl42.mjs";

it("retains the authored footwork, contact and grip orientation for all 60 combinations", () => {
  let clips = 0;
  for (let hero = 0; hero < 6; hero++) {
    const meta = vinylClips(hero);
    for (let k = 1; k <= 42; k++) {
      const { hit, duration } = meta[k];
      if (hit == null || k === 14) continue;
      for (const t of [
        0,
        hit * 0.65,
        hit,
        hit + (duration - hit) * 0.48,
        duration,
      ]) {
        const source = vinylPose(T, hero, k, t);
        for (let guest = 0; guest < 6; guest++) {
          if (guest === hero) continue;
          for (const united of [false, true]) {
            const pose = vinylUpper(T, { ...source }, hero, k, t, {
              fusion: hero,
              guest,
              united,
            });
            if (t === hit || t === 0 || t === duration) {
              expect(pose).toEqual(source);
              if (t === hit) clips++;
            } else {
              expect(pose.foot).toEqual(source.foot);
              expect(pose.footRot).toEqual(source.footRot);
              expect(pose.hip).toEqual(source.hip);
              expect(pose.grip).not.toEqual(source.grip);
              const axis = new T.Vector3(...pose.axis),
                normal = new T.Vector3(...pose.normal);
              expect(axis.length()).toBeCloseTo(1, 7);
              expect(normal.dot(axis)).toBeCloseTo(0, 7);
            }
          }
        }
      }
    }
  }
  expect(clips).toBe(18 * 60);
});

it("keeps service, ordinary drives and footwork untouched", () => {
  for (const k of [4, 6, 14, 41]) {
    const p = vinylPose(T, 0, k, 0.09);
    const input = k === 6 ? {} : { fusion: 0 };
    expect(vinylUpper(T, { ...p }, 0, k, 0.09, input)).toEqual(p);
  }
});
