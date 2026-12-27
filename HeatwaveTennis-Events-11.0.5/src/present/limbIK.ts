import type { Athlete } from './athletes';
import { Quaternion, Vector3 } from 'three';

const down = new Vector3(0, -1, 0);
const axis = new Vector3();
const direction = new Vector3();
const inv = new Quaternion();
const spread = new Quaternion();

// Two independent shortest arcs from world down introduce roll between
// bones when the hand passes overhead. Measure the upper arm swing from
// its spread rest pose, then aim the forearm in the parent's local frame.
export function armRotations(
  upper: Quaternion,
  fore: Quaternion,
  elbow: Vector3,
  wrist: Vector3,
  restAngle: number,
) {
  const half = restAngle * 0.5;
  spread.set(0, 0, Math.sin(half), Math.cos(half));
  axis.copy(down).applyQuaternion(spread);
  upper.setFromUnitVectors(axis, direction.copy(elbow).normalize()).multiply(spread);
  axis.subVectors(wrist, elbow).normalize().applyQuaternion(inv.copy(upper).invert());
  fore.setFromUnitVectors(down, axis);
}

const halfBind = new Quaternion();

// The shoulder cap is a sibling of the humerus. Follow half the swing
// relative to the fitted A pose. Interpolating from this reference keeps
// the cap on the outer arc when an overhead reach crosses the vertical.
export function supportShoulders(m: Athlete) {
  const angle = m.userData.body?.stance?.spread;
  if (!angle || !m.parts.DeltoidR) return;
  for (const side of ['R', 'L']) {
    const h = side === 'R' ? -angle / 2 : angle / 2;
    halfBind.set(0, 0, -Math.sin(h / 2), Math.cos(h / 2));
    m.parts['Deltoid' + side].quaternion
      .set(0, 0, Math.sin(h), Math.cos(h))
      .slerp(m.parts['Arm' + side].quaternion, 0.5)
      .multiply(halfBind);
  }
}

// Near the body, two valid IK branches can exchange places as the target
// crosses the shoulder. Follow the previous pose through that singularity.
// Each seat keeps its own history, including same-player mirror matches.
const joints = ['ArmR', 'ElbowR', 'WristR', 'ArmL', 'ElbowL', 'WristL'];
const radiansPerSecond = [33, 35, 19, 33, 35, 19];
export function createJointGuard() {
  const previous = joints.map(() => new Quaternion());
  const knees = [0, 0];
  const tip = new Vector3(),
    local = new Vector3(),
    roll = new Quaternion();
  const sides = ['R', 'L'];
  const x = new Vector3(1, 0, 0);
  return {
    legs(m: Athlete, dt: number) {
      if (!m.parts.DeltoidR || dt < 0) return;
      for (let i = 0; i < 2; i++) {
        const knee = m.parts['Knee' + sides[i]];
        const delta = knee.rotation.x - knees[i];
        const over = Math.abs(delta) - dt * 31;
        if (over <= 0) continue;
        const excess = Math.sign(delta) * over;
        knee.rotation.x -= excess;
        m.parts['Shoe' + sides[i]].quaternion.premultiply(roll.setFromAxisAngle(x, excess));
      }
    },
    arms(m: Athlete, dt: number, contact: number) {
      const p = m.parts;
      if (!p.DeltoidR) return;
      let moved = false;
      for (let i = 0; i < joints.length; i++) {
        const joint = p[joints[i]].quaternion;
        if (dt >= 0) {
          const angle = previous[i].angleTo(joint);
          const limit = radiansPerSecond[i] * dt;
          if (angle > limit) {
            if (i < 3 && !moved) {
              p.Racket.localToWorld(tip.set(0, -1, 0));
              moved = true;
            }
            joint.slerp(previous[i], 1 - limit / angle);
          }
        }
        previous[i].copy(joint);
      }
      knees[0] = p.KneeR.rotation.x;
      knees[1] = p.KneeL.rotation.x;
      if (!moved) return;
      // Keep the hand on the grip. Re-aim the strings in wrist space, then
      // let the lunge cover the remaining distance at the instant of impact.
      p.WristR.worldToLocal(local.copy(tip)).normalize();
      axis.copy(down).applyQuaternion(p.Racket.quaternion);
      p.Racket.quaternion.premultiply(roll.setFromUnitVectors(axis, local));
      if (contact > 0) {
        p.Racket.localToWorld(local.set(0, -1, 0));
        m.position.addScaledVector(tip.sub(local), contact);
      }
    },
  };
}
