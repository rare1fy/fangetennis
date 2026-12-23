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
