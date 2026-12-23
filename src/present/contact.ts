import { armRotations } from './limbIK';
import { isHuman } from './squad';
import { tempo } from '../core/tempo';
import * as T from 'three';
import type { Athlete } from './athletes';
import type { CourtFrame } from './state';
import { clamp } from './motion';

/** A short correction at impact. Preserve the character's preparation and
 * follow-through, but meet the simulated ball with the centre of the strings.
 * All distances here are in the shoulder joint's local coordinate system. */
export function createContactPose() {
  const axis = new T.Vector3(0, -1, 0);
  const target = new T.Vector3(),
    wrist = new T.Vector3(),
    elbow = new T.Vector3();
  const along = new T.Vector3(),
    bend = new T.Vector3(),
    z = new T.Vector3();
  const baseElbow = new T.Vector3(),
    baseWrist = new T.Vector3(),
    tip = new T.Vector3();
  const zeroRoll = new T.Quaternion();
  const armQ = new T.Quaternion(),
    elbowQ = new T.Quaternion(),
    racketQ = new T.Quaternion();
  return (
    model: Athlete,
    state: CourtFrame,
    side: number,
    swingAge: number,
    approach: number,
    planted = true,
    planned?: { x: number; y: number; z: number },
    jumpHeight = 0,
  ) => {
    const shot = state.swings[side],
      b = state.ball;
    const human = isHuman(model.userData.look);
    const spread = model.userData.body?.stance?.spread ?? 0;
    const incoming = b.to === side;
    const tossing = state.phase === 'ready';
    const serving = !incoming && (tossing || !!shot?.serve);
    const s = side ? 1 : -1;
    if (tossing && !incoming) {
      // The left palm holds the ball until release. Solve in chest space,
      // then let the ball leave the hand instead of chasing it to the apex.
      const release = tempo.toss - state.delay;
      const weight = 1 - T.MathUtils.smoothstep(release, 0, 0.11);
      if (weight > 0) {
        const { ArmL: arm, ElbowL: fore, WristL: palm } = model.parts;
        const a = fore.position.length(),
          l = palm.position.length();
        model.parts.Spine.rotation.z -= 0.055 * weight;
        target.set(b.x, b.h - 0.06, b.z);
        arm.parent.worldToLocal(target);
        target.sub(arm.position);
        const d = clamp(target.length(), Math.abs(a - l) + 0.001, a + l - 0.001);
        along.copy(target).normalize();
        target.copy(along).multiplyScalar(d);
        const reach = (d * d + a * a - l * l) / (2 * d);
        bend.set(0.75, -0.64, -0.5);
        bend.addScaledVector(along, -bend.dot(along)).normalize();
        elbow
          .copy(along)
          .multiplyScalar(reach)
          .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - reach * reach)));
        if (human) {
          armRotations(armQ, elbowQ, elbow, target, spread);
        } else {
          armQ.setFromUnitVectors(axis, along.copy(elbow).normalize());
          elbowQ.setFromUnitVectors(axis, along.subVectors(target, elbow).normalize());
          elbowQ.premultiply(zeroRoll.copy(armQ).invert());
        }
        arm.quaternion.slerp(armQ, weight);
        fore.quaternion.slerp(elbowQ, weight);
      }
    }
    if (!serving && (state.phase !== 'live' || (!incoming && !shot))) return;
    const t = serving
      ? tossing
        ? -state.delay
        : swingAge
      : incoming
        ? -approach
        : swingAge - (shot.ult ? 0.17 : 0);
    const before = serving ? 0.18 : 0.17,
      after = serving ? 0.18 : 0.24;
    if (t < -before || t > after) return;
    const footwork = 1 - T.MathUtils.smoothstep(Math.abs(t), 0.012, t < 0 ? before : after);
    const blend = 1 - T.MathUtils.smoothstep(Math.abs(t), 0.012, t < 0 ? 0.105 : 0.15);
    const { ArmR: arm, ElbowR: forearm, WristR: hand, Racket: racket } = model.parts;

    if (tossing) target.set(-s * 0.9, 2.86, b.z);
    else if (incoming && planned) target.set(planned.x, planned.y, planned.z);
    else if (incoming)
      target.set(
        planted ? b.tx : b.x,
        planted ? 0.85 : clamp(b.h, 0.85, 2.45),
        planted ? b.tz : model.position.z + s * 0.49,
      );
    else target.set(b.sx ?? b.x, Math.max(0.75, b.sh ?? b.h), b.sz ?? b.z);
    const a = forearm.position.length(),
      bLen = hand.position.length();
    const maxLength = 1 + a + bLen - 0.005,
      radius = maxLength * model.scale.x;
    const delta = target.x - model.position.x;
    if (serving) {
      // Add only the extra height that this particular rig needs beyond
      // the authored jump. The toss and live serve share a contact frame.
      const lift = 1 - T.MathUtils.smoothstep(Math.abs(t), 0, 0.18);
      arm.getWorldPosition(wrist);
      const peak = target.y - (wrist.y - jumpHeight) - radius * 0.86;
      model.position.y += Math.max(0, peak - jumpHeight) * lift;
      model.position.x -= s * 0.37 * lift;
    } else {
      // Keep the feet close to the game position on body shots. Let the
      // torso clear the ball rather than translating an entire half metre.
      const shift = clamp(1 - Math.abs(delta) / 0.85, 0, 1) * footwork;
      model.position.x += s * shift * 0.16;
      model.parts.Spine.rotation.z -= 0.16 * shift;
    }
    // Only lunge for the portion the arm cannot reach. The outgoing
    // shot's launch position stays fixed even while the ball travels.
    arm.getWorldPosition(wrist);
    along.subVectors(target, wrist);
    if (along.y > radius * 0.93) {
      const rise = (along.y - radius * 0.93) * footwork;
      model.position.y += rise;
      along.y -= rise;
    }
    const horizontal = Math.hypot(along.x, along.z);
    const reachXZ = Math.sqrt(Math.max(0, radius * radius - Math.min(Math.abs(along.y), radius * 0.93) ** 2));
    const step = Math.min(1.84, Math.max(0, horizontal - reachXZ)) * footwork;
    if (step > 0) {
      model.position.x += (along.x * step) / horizontal;
      model.position.z += (along.z * step) / horizontal;
    }
    if (blend <= 0) return;
    // Blend in shoulder space, then solve the whole chain to that point.
    // Slerping each joint independently can send the strings the long way
    // round when one elbow crosses the antipode during the follow-through.
    arm.parent.worldToLocal(target);
    target.sub(arm.position);
    const restElbow = baseElbow.copy(axis).multiplyScalar(a).applyQuaternion(arm.quaternion);
    elbowQ.copy(arm.quaternion).multiply(forearm.quaternion);
    baseWrist.copy(axis).multiplyScalar(bLen).applyQuaternion(elbowQ).add(restElbow);
    racketQ.copy(elbowQ).multiply(hand.quaternion).multiply(racket.quaternion);
    tip.copy(axis).applyQuaternion(racketQ);
    target.lerp(z.copy(baseWrist).add(tip), 1 - blend);
    const distance = clamp(target.length(), Math.max(0.15, 1.004 - a - bLen), maxLength);
    if (target.lengthSq() < 1e-8) target.set(0, 0, 1);
    along.copy(target).normalize();
    target.copy(along).multiplyScalar(distance);
    const span = clamp(
      T.MathUtils.lerp(baseWrist.length(), (a + bLen) * 0.86, blend),
      Math.max(Math.abs(a - bLen), Math.abs(distance - 1)) + 0.001,
      Math.min(a + bLen, 1 + distance) - 0.001,
    );
    const reach = (distance * distance + span * span - 1) / (2 * distance);
    bend
      .set(-1, -0.18, 0.34)
      .multiplyScalar(0.44 * blend)
      .add(baseWrist);
    bend.addScaledVector(along, -along.dot(bend)).normalize();
    wrist
      .copy(along)
      .multiplyScalar(reach)
      .addScaledVector(bend, Math.sqrt(Math.max(0, span * span - reach * reach)));
    along.copy(wrist).normalize();
    const upper = (span * span + a * a - bLen * bLen) / (2 * span);
    bend
      .set(-0.63, -0.54, -0.8)
      .multiplyScalar(0.22 * blend)
      .add(restElbow);
    bend.addScaledVector(along, -along.dot(bend)).normalize();
    elbow
      .copy(along)
      .multiplyScalar(upper)
      .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - upper * upper)));
    if (human) {
      armRotations(arm.quaternion, forearm.quaternion, elbow, wrist, -spread);
      elbowQ.copy(arm.quaternion).multiply(forearm.quaternion);
    } else {
      arm.quaternion.setFromUnitVectors(axis, along.copy(elbow).normalize());
      elbowQ.setFromUnitVectors(axis, along.subVectors(wrist, elbow).normalize());
      forearm.quaternion.copy(arm.quaternion).invert().multiply(elbowQ);
    }

    // Preserve the authored pronation. Rotate only as much as the new
    // string direction requires and keep the grip attached to the palm.
    armQ.setFromUnitVectors(tip, along.subVectors(target, wrist).normalize());
    racketQ.premultiply(armQ);
    elbowQ.invert().multiply(racketQ);
    hand.quaternion.rotateTowards(elbowQ, 0.48 * blend);
    racket.quaternion.copy(hand.quaternion).invert().multiply(elbowQ);
  };
}
