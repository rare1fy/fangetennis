import * as T from 'three';
import { tempo } from '../core/tempo';
import type { CourtFrame } from './state';

// A point starts a wave by the winner's side. Phase depends on the seat,
// never on the random number generator used by the match.
export function applause(state: CourtFrame, x: number, z: number, seed: number, excited: boolean) {
  if (!state.motionOK) return 0;
  const point = state.phase === 'point';
  if (!point && !excited) return 0;
  const elapsed = (state.finalPoint ? tempo.finalPoint : tempo.point) - state.delay;
  const travel = 0.014 * (15 + z * (state.lastWin ? 1 : -1)) + Math.abs(x) * 0.009;
  const t = point ? elapsed - travel : state.time;
  if (t < 0) return 0;
  const lift = point ? Math.min(1, t * 7, Math.max(0, state.delay * 5)) : 0.53;
  return lift * (0.76 + 0.24 * Math.sin(t * 15 + seed));
}

export function grandstand(scene: T.Scene, seats: number[][], pick: (colors: number[]) => number) {
  const jerseys = [0x22bdaa, 0xf9584c, 0xffbd27, 0x3284cf, 0x854cbc, 0xf7eec7];
  const skin = [0xffcc94, 0xd98e66, 0xffdbb0];
  const material = new T.MeshStandardMaterial({ roughness: 0.82 });
  // Faces, visors and mittens only cover a few pixels. Keep curved heads
  // but use fewer triangles for these small details, with no per-seat draws.
  const bodies = new T.InstancedMesh(new T.SphereGeometry(1, 8, 5), material, seats.length * 3);
  const features = new T.InstancedMesh(new T.SphereGeometry(1, 5, 3), material, seats.length * 5);
  for (const group of [bodies, features]) {
    group.frustumCulled = false;
    group.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.instanceColor = new T.InstancedBufferAttribute(new Float32Array(group.count * 3), 3)
      .setUsage(T.DynamicDrawUsage);
    scene.add(group);
  }
  // Sample once in stadium order. Packing visible seats must never change
  // their outfits, wave phases or the random sequence for the rest of the court.
  const outfits = seats.map(() => [pick(jerseys), pick(skin), pick(jerseys)]);
  const color = new T.Color();
  const visible = new Uint32Array(seats.length);
  const view = new T.Matrix4(), previous = new T.Matrix4(), frustum = new T.Frustum();
  // Conservative bound for a seated fan, including both raised hands.
  const fan = new T.Sphere(new T.Vector3(), 1.13);
  let count = -1, culled = false, hasHands = false;
  function select(camera?: T.Camera) {
    if (camera) {
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (culled && previous.equals(view)) return false;
      frustum.setFromProjectionMatrix(previous.copy(view));
    } else if (!culled && count >= 0) return false;
    culled = !!camera;
    let n = 0, changed = false;
    for (let i = 0; i < seats.length; ++i) {
      if (camera) {
        const seat = seats[i];
        fan.center.set(seat[0], seat[1] + 1.2, seat[2]);
        if (!frustum.intersectsSphere(fan)) continue;
      }
      if (visible[n] !== i) changed = true;
      visible[n++] = i;
    }
    changed ||= n !== count;
    count = n;
    return changed;
  }
  function upload(attribute: T.InstancedBufferAttribute, instances: number) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, instances * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  const mat = new T.Matrix4();
  // The majority of parts are axis aligned. Avoid building 1600 Object3D
  // transforms and decomposing their quaternions on each animation tick.
  function part(
    group: T.InstancedMesh,
    i: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    sin = 0,
    cos = 1,
  ) {
    mat.set(w * cos, 0, d * sin, x, 0, h, 0, y, -w * sin, 0, d * cos, z, 0, 0, 0, 1);
    group.setMatrixAt(i, mat);
  }
  let last = -1, coarse = false;
  function update(state: CourtFrame, compact: boolean, camera?: T.Camera) {
    // In compact view spectators occupy about 10 px. Retain the full crowd
    // and the old colours and timing, with fewer rings on those tiny spheres.
    if (compact !== coarse) {
      coarse = compact;
      bodies.geometry.dispose();
      features.geometry.dispose();
      bodies.geometry = compact ? new T.SphereGeometry(1, 6, 4) : new T.SphereGeometry(1, 8, 5);
      features.geometry = compact ? new T.SphereGeometry(1, 4, 3) : new T.SphereGeometry(1, 5, 3);
    }
    const excited = state.ace || state.hot();
    const hands = state.motionOK && !compact && (state.phase === 'point' || excited);
    // A camera cut can reveal new seats even on a paused animation tick.
    const repack = select(camera) || hands !== hasHands;
    if (!repack && state.time >= last && state.time - last < (compact ? 0.083 : 0.033)) return;
    last = state.time;
    hasHands = hands;
    bodies.count = count * 3;
    features.count = count * (hands ? 5 : 3);
    if (!count) return;
    for (let slot = 0; slot < count; ++slot) {
      const i = visible[slot];
      const [x, y, z, j] = seats[i];
      const dx = state.ball.x - x,
        dz = state.ball.z - z;
      const inverse = 1 / Math.max(0.1, Math.sqrt(dx * dx + dz * dz));
      const a = dx * inverse,
        b = dz * inverse;
      const seed = j * 7.2 + y * 5 + i * 0.013;
      const cheers = applause(state, x, z, seed, excited);
      const bob = state.motionOK ? 0.054 * Math.sin(state.time * 3.2 + seed) : 0;
      const h = y + 1.22 + bob + 0.36 * cheers;
      const body = slot * 3,
        face = slot * 3;
      if (repack) {
        const outfit = outfits[i];
        for (let k = 0; k < 3; k++) bodies.setColorAt(body + k, color.setHex(outfit[k]));
        features.setColorAt(face, color.setHex(0x151634));
        features.setColorAt(face + 1, color);
        features.setColorAt(face + 2, color.setHex(0xfffaf7));
        if (hands) {
          features.setColorAt(bodies.count + slot * 2, color.setHex(outfit[1]));
          features.setColorAt(bodies.count + slot * 2 + 1, color);
        }
      }
      part(bodies, body, x, h - 0.49, z, 0.36, 0.43, 0.35);
      part(bodies, body + 1, x, h, z, 0.398, 0.413, 0.397);
      part(bodies, body + 2, x, h + 0.24, z, 0.43, 0.236, 0.43);
      for (let k = 0; k < 2; k++) {
        const sign = k * 2 - 1;
        part(
          features,
          face + k,
          x + a * 0.37 + b * sign * 0.13,
          h + 0.015,
          z + b * 0.37 - a * sign * 0.13,
          0.049,
          0.08,
          0.05,
        );
        if (hands) {
          const side = sign * (0.42 + 0.06 * Math.sin(seed + state.time * 12));
          part(
            features,
            bodies.count + slot * 2 + k,
            x + a * 0.21 + b * side,
            h - 0.43 + 0.76 * cheers,
            z + b * 0.21 - a * side,
            0.112,
            0.145,
            0.112,
          );
        }
      }
      part(features, face + 2, x + a * 0.29, h + 0.195, z + b * 0.29, 0.36, 0.053, 0.25, a, b);
    }
    upload(bodies.instanceMatrix, bodies.count);
    upload(features.instanceMatrix, features.count);
    if (repack) {
      upload(bodies.instanceColor, bodies.count);
      upload(features.instanceColor, features.count);
    }
  }
  return { material, update };
}
