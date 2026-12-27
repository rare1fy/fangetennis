import * as T from 'three';
import { strokePaths, strokeKey } from './tennisStroke';
import type { Athlete } from './athletes';
import { armRotations, supportShoulders } from './limbIK';
import { isHuman } from './squad';
import { clamp, type Stride, type Swing } from './motion';

const sides = ['R', 'L'] as const;
type Side = (typeof sides)[number];
const { sin, cos, PI } = Math;
const tau = PI * 2;
const smooth = (t: number) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const neutral = new T.Quaternion();
const axisX = new T.Vector3(1, 0, 0);
const unitDown = new T.Vector3(0, -1, 0);
const hand = new T.Vector3(),
  elbow = new T.Vector3(),
  bend = new T.Vector3();
const ax = new T.Vector3(),
  ay = new T.Vector3(),
  az = new T.Vector3();
const q = new T.Quaternion(),
  frame = new T.Matrix4();
const sole = new T.Matrix4(),
  frameShoe = new T.Matrix4();

// Q-style Hunyuan players have the same joint names as the mascots, with
// individually measured rest lengths. Stroke keys use mascot proportions.
type Body = {
  stance?: { spread: number };
  upperArm: number;
  forearm: number;
  thigh: number;
  shin: number;
  shoulderHeight: number;
  pelvisHeight: number;
  sole: { center: number[]; radius: number[] };
};
const measurements = (m: Athlete): Body | undefined => m.userData.body;
const armSpan = 0.86,
  legSpan = 0.61;

// Work in shoulder space. The elbow pole is behind and outside the jersey.
// Keeping the forearm and racket as absolute directions avoids compounding wrist
// twists when the arm swings through the midline on a backhand.
function paw(m: Athlete, side: Side, x: number, y: number, z: number, flare = 0.75) {
  const p = m.parts,
    upper = p['Arm' + side],
    fore = p['Elbow' + side],
    wrist = p['Wrist' + side];
  const sign = side === 'R' ? -1 : 1;
  const body = measurements(m);
  const a = body?.upperArm ?? 0.43,
    b = body?.forearm ?? 0.43;
  const scale = (a + b) / armSpan;
  const human = isHuman(m.userData.look);
  hand
    .set(x, y, z)
    .clampLength(human ? 0.512 : 0.21, 0.856)
    .multiplyScalar(scale);
  const d = hand.length();
  const pivot = (d * d + a * a - b * b) / (2 * d);
  ay.copy(hand).normalize();
  bend.set(sign * flare, -0.69, -1);
  bend.addScaledVector(ay, -ay.dot(bend)).normalize();
  elbow
    .copy(ay)
    .multiplyScalar(pivot)
    .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - pivot * pivot)));
  if (human) {
    armRotations(upper.quaternion, fore.quaternion, elbow, hand, sign * (body?.stance?.spread ?? 0));
  } else {
    upper.quaternion.setFromUnitVectors(unitDown, elbow.normalize());
    elbow.multiplyScalar(a);
    fore.quaternion
      .copy(upper.quaternion)
      .invert()
      .multiply(q.setFromUnitVectors(unitDown, hand.sub(elbow).normalize()));
  }
  wrist.rotation.set(-0.065, sign * 0.07, sign * 0.04);
}

// Direction from grip to strings, and the roll of the string bed about that direction.
function face(m: Athlete, x: number, y: number, z: number, roll = 0) {
  const p = m.parts;
  ay.set(-x, -y, -z).normalize();
  az.set(0, -0.29, 1);
  ax.crossVectors(ay, az);
  if (ax.lengthSq() < 0.02) ax.crossVectors(ay, az.set(0, 1, 0));
  ax.normalize();
  az.crossVectors(ax, ay);
  q.copy(p.ArmR.quaternion).multiply(p.ElbowR.quaternion).multiply(p.WristR.quaternion).invert();
  p.Racket.quaternion.setFromRotationMatrix(frame.makeBasis(ax, ay, az)).premultiply(q);
  p.Racket.rotateY(roll);
}

// Analytic two-link leg. Aim for an ankle position first, then counter-rotate
// the shoe so the foot stays flat in stance and rolls over the toe at takeoff.
function ankle(
  m: Athlete,
  side: Side,
  x: number,
  drop: number,
  z: number,
  tip = 0,
  toe = side === 'R' ? -0.13 : 0.13,
  courtUnits = false,
) {
  const p = m.parts,
    hip = p['Hip' + side],
    knee = p['Knee' + side],
    shoe = p['Shoe' + side];
  const body = measurements(m);
  const a = body?.thigh ?? 0.31,
    b = body?.shin ?? 0.3;
  const scale = (a + b) / legSpan;
  if (body && !courtUnits) {
    x *= scale;
    z *= scale;
    drop *= scale;
  }
  const human = isHuman(m.userData.look);
  if (human) {
    // Keep each horizontal foot target, including the planted foot. Adjust
    // hip clearance instead of driving short shins through the shoe collar.
    const reach = Math.hypot(x, drop, z);
    const stretch = courtUnits ? reach : mix(reach, a + b, 0.38);
    const span = clamp(stretch, (a + b) * 0.66, (a + b) * 0.997);
    drop = Math.sqrt(Math.max(0.015 * scale * scale, span * span - x * x - z * z));
  }
  const length = clamp(Math.hypot(x, drop, z), 0.26 * scale, 0.6097 * scale);
  const flex = Math.acos(clamp((length * length - a * a - b * b) / (2 * a * b), -1, 1));
  const pitch = -Math.atan2(z, Math.hypot(x, drop)) - Math.atan2(b * sin(flex), a + b * cos(flex));
  hip.rotation.set(pitch, 0, Math.atan2(x, drop), 'ZXY');
  knee.rotation.set(flex, 0, 0);
  q.copy(hip.quaternion).multiply(knee.quaternion).invert();
  shoe.rotation.set(tip, toe, 0, 'YXZ');
  shoe.quaternion.premultiply(q);
}

// Cache a shoe's support points in ankle space. UV seams and normalized
// integer weights on imported skins must not affect the result.
type Foot = { sole: number[]; cuff: number[] };
const shoePoints = new WeakMap<T.BufferGeometry, Record<Side, Foot>>();
function supportPoints(m: Athlete) {
  const skin = m.skin;
  if (!skin?.geometry || !skin.skeleton) return;
  const geometry = skin.geometry;
  const known = shoePoints.get(geometry);
  if (known) return known;
  const { position, skinWeight, skinIndex } = geometry.attributes;
  if (!position || !skinWeight || !skinIndex) return;
  const points: Record<Side, Foot> = {
    R: { sole: [], cuff: [] },
    L: { sole: [], cuff: [] },
  };
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    for (let k = 0; k < 4; k++) {
      if (skinWeight.getComponent(i, k) < 0.5) continue;
      const joint = skinIndex.getComponent(i, k);
      const name = skin.skeleton.bones[joint].name;
      // A protruding toe painted across the shin and shoe can become
      // the support point during dorsiflexion. Cache the two weighted
      // bind positions for such vertices instead of treating them as rigid.
      if (name === 'KneeR' || name === 'KneeL') {
        const side = name === 'KneeR' ? 'R' : 'L';
        const weight = skinWeight.getComponent(i, k);
        point
          .fromBufferAttribute(position, i)
          .applyMatrix4(skin.bindMatrix)
          .applyMatrix4(skin.skeleton.boneInverses[joint]);
        if (point.z < 0.205 || point.y > 0) continue;
        for (let j = 0; j < 4; j++) {
          const shoeJoint = skinIndex.getComponent(i, j),
            part = skinWeight.getComponent(i, j);
          if (!part || part + weight < 0.999 || skin.skeleton.bones[shoeJoint].name !== 'Shoe' + side)
            continue;
          const target = points[side].cuff;
          target.push(point.x * weight, point.y * weight, point.z * weight, weight);
          point
            .fromBufferAttribute(position, i)
            .applyMatrix4(skin.bindMatrix)
            .applyMatrix4(skin.skeleton.boneInverses[shoeJoint]);
          target.push(point.x * part, point.y * part, point.z * part, part);
          break;
        }
        continue;
      }
      if (name !== 'ShoeR' && name !== 'ShoeL') continue;
      point
        .fromBufferAttribute(position, i)
        .applyMatrix4(skin.bindMatrix)
        .applyMatrix4(skin.skeleton.boneInverses[joint]);
      points[name === 'ShoeR' ? 'R' : 'L'].sole.push(point.x, point.y, point.z);
    }
  }
  shoePoints.set(geometry, points);
  return points;
}

// Deliberate jumps and world-space travel remain on the actor root.
export function groundFeet(m: Athlete) {
  const p = m.parts;
  if (isHuman(m.userData.look)) {
    // Impact accents can stack with braking, landing and a lateral slide.
    // Keep the final knee in its hinge range and preserve shoe orientation.
    for (const side of sides) {
      const knee = p['Knee' + side];
      const excess = knee.rotation.x - clamp(knee.rotation.x, 0, 1.84);
      if (excess) {
        knee.rotation.x -= excess;
        p['Shoe' + side].quaternion.premultiply(q.setFromAxisAngle(axisX, excess));
      }
    }
  }
  const body = measurements(m);
  supportShoulders(m);
  const feet = body || Number.isInteger(m.userData.look) ? supportPoints(m) : undefined;
  p.Base.updateMatrix();
  p.Pelvis.updateMatrix();
  frame.makeRotationFromQuaternion(m.quaternion).multiply(p.Base.matrix).multiply(p.Pelvis.matrix);
  let low = Infinity;
  for (const side of sides) {
    const hip = p['Hip' + side],
      knee = p['Knee' + side],
      shoe = p['Shoe' + side];
    hip.updateMatrix();
    knee.updateMatrix();
    shoe.updateMatrix();
    sole.copy(frame).multiply(hip.matrix).multiply(knee.matrix);
    const cuff = feet?.[side].cuff;
    if (cuff?.length) {
      const a = sole.elements;
      const b = frameShoe.copy(sole).multiply(shoe.matrix).elements;
      for (let i = 0; i < cuff.length; i += 8) {
        const y =
          a[1] * cuff[i] +
          a[5] * cuff[i + 1] +
          a[9] * cuff[i + 2] +
          a[13] * cuff[i + 3] +
          b[1] * cuff[i + 4] +
          b[5] * cuff[i + 5] +
          b[9] * cuff[i + 6] +
          b[13] * cuff[i + 7];
        low = Math.min(low, y);
      }
    }
    const e = sole.multiply(shoe.matrix).elements;
    const pts = feet?.[side].sole;
    if (pts?.length) {
      for (let i = 0; i < pts.length; i += 3) {
        low = Math.min(low, e[13] + e[1] * pts[i] + e[5] * pts[i + 1] + e[9] * pts[i + 2]);
      }
      continue;
    }
    if (body) {
      const { center, radius } = body.sole;
      low = Math.min(
        low,
        e[13] +
          (side === 'R' ? -1 : 1) * center[0] * e[1] +
          center[1] * e[5] +
          center[2] * e[9] -
          Math.hypot(radius[0] * e[1], radius[1] * e[5], radius[2] * e[9]),
      );
      continue;
    }
    low = Math.min(
      low,
      e[13] - 0.108 * e[5] + 0.0825 * e[9] - Math.hypot(0.177 * e[1], 0.052 * e[5], 0.2275 * e[9]),
      e[13] - 0.008 * e[5] + 0.067 * e[9] - Math.hypot(0.17 * e[1], 0.14 * e[5], 0.22 * e[9]),
    );
  }
  m.position.y -= low * m.scale.y;
}

function envelope(t: number, start: number, peak: number, hold: number, end: number) {
  return smooth((t - start) / (peak - start)) * (1 - smooth((t - hold) / (end - hold)));
}
const flair = [1.11, 1.05, 0.86, 1.08, 1, 0.95];
const spring = [0.92, 0.8, 1.1, 1.43, 1, 0.65];
const tilt = [-0.08, 0.07, 0.095, -0.104, 0.11, -0.035];
const lag = [0.95, 0.7, 1.14, 1.45, 0.79, 0.64];
// Resting guard, racket cant and free hand. Fade into the stroke before
// its first key, so every player still meets the same incoming ball.
const guards = [
  [-0.07, 0.05, -0.13, 0.11, -0.04],
  [-0.15, -0.09, -0.16, 0.18, -0.12],
  [0.05, 0.11, 0.12, -0.05, 0.15],
  [-0.12, 0.08, -0.09, 0.24, 0.03],
  [0.02, -0.04, 0.14, 0.08, 0.14],
  [-0.04, -0.12, 0.06, -0.06, -0.07],
];
// Extra half-width beyond the standard 0.40 waist at each human kit's hem.
const hem = [0, 0.07, 0.21, 0.14, 0, 0.09];

export function pose(
  m: Athlete,
  t: number,
  run = 0,
  hit = 0,
  withBat = true,
  stroke = 'Drive',
  step = t * PI * 3.125,
  lateral = 0,
  forward = 1,
) {
  const p = m.parts,
    id = m.userData.number,
    h = withBat ? clamp(hit, 0, 1) : 0;
  const serve = stroke === 'Serve',
    smash = stroke === 'Smash',
    overhead = serve || smash;
  const back = stroke === 'Backhand',
    block = stroke === 'Block',
    net = stroke === 'Volley' || block;
  const slice = stroke === 'Slice',
    lob = stroke === 'Lob',
    sign = back ? -1 : 1;
  const beat = envelope(h, 0, 0.245, 0.716, 1);
  const wind = envelope(h, 0, 0.289, 0.319, 0.51),
    strike = envelope(h, 0.334, 0.48, 0.514, 0.68);
  const follow = envelope(h, 0.493, 0.69, 0.758, 1),
    coil = wind - follow;
  const drive = envelope(h, 0.276, 0.448, 0.507, 0.665);
  const extension = overhead ? envelope(h, 0.309, 0.464, 0.526, 0.666) : 0;
  const landing = overhead ? envelope(h, 0.627, 0.775, 0.791, 0.994) : 0;
  const guide = overhead ? envelope(h, 0.056, 0.23, 0.356, 0.572) : 0;
  const pace = Math.min(1, run) * (1 - beat),
    wave = sin(step) * pace;
  const breath = sin(3.2 * t + 0.76 * id) * (1 - pace) * (1 - beat);
  const stance = withBat ? 1 : 0;
  const weight = sin(3.2 * t + id * 0.76 + 0.65) * stance * (1 - pace) * (1 - beat);
  // Lower body starts the uncoil. Shoulders follow, then the forearm and
  // strings, with the head tracking the ball until it has left the strings.
  const width = net ? (block ? 0.21 : 0.42) : slice ? 0.65 : lob ? 0.57 : overhead ? 0.82 : 0.94;
  const uncoil = (start: number, end: number) =>
    sign *
    width *
    flair[id] *
    (-0.93 * smooth(h / 0.296) +
      1.85 * smooth((h - start) / (end - start)) -
      0.92 * smooth((h - 0.748) / 0.252));
  const torso = uncoil(0.261, 0.616),
    shoulders = uncoil(0.345, 0.704);
  const lead = 0.54 * torso + 0.46 * shoulders;
  // Positive step sine brings the LEFT shoe forward. Turn the right
  // shoulder into that stride, reversing the pair when backpedalling.
  const counter = 0.12 * wave * forward + 0.04 * breath;
  const twist = lead + counter;
  const dip =
    wind * (overhead ? 0.118 : lob ? 0.117 : net ? 0.097 : 0.081) +
    strike * (overhead ? -0.039 : net ? 0.074 : slice || lob ? 0.071 : 0.034) +
    follow * (net ? 0.052 : 0.024) +
    0.087 * landing;
  const blink = Math.max(0.07, smooth(Math.abs(((t + id * 0.29) % 3.52) - 2.95) / 0.094));
  p.Racket.visible = withBat;
  const body = measurements(m);
  const spineHeight = body
    ? body.shoulderHeight - body.pelvisHeight - p.Chest.position.y - p.ArmR.position.y
    : 0.18;
  const legScale = body ? (body.thigh + body.shin) / legSpan : 1;
  const shift = sign * (-0.093 * wind + 0.063 * drive + 0.082 * follow);
  const lunge = (net ? 0.145 : overhead ? 0.098 : 0.069) * envelope(h, 0.268, 0.511, 0.728, 1);
  p.Pelvis.position.set(
    (shift + 0.023 * weight) * legScale + 0.025 * wave,
    body?.pelvisHeight ?? 0.79,
    legScale * (lunge - 0.045 * wind),
  );
  p.Spine.position.set(0, spineHeight + 0.011 * breath, 0);
  const bank = sign * (0.091 * wind - 0.113 * follow) + (overhead ? 0.17 * guide - 0.047 * extension : 0);
  const lean =
    0.091 * stance +
    0.185 * pace +
    (net ? 0.189 : 0.088) * wind +
    (slice || lob ? 0.136 : net ? 0.169 : 0.064) * strike +
    (overhead ? 0.234 : 0.12) * follow +
    0.123 * landing -
    0.213 * guide -
    0.206 * extension;
  p.Spine.rotation.set(
    lean,
    0.54 * (torso + counter),
    bank * 0.61 - 0.095 * lateral * pace + 0.022 * breath,
    'YXZ',
  );
  p.Chest.rotation.set(
    0.045 * stance + 0.046 * pace - 0.128 * guide - 0.106 * extension + 0.091 * follow,
    0.46 * (shoulders + counter),
    bank * 0.39 + 0.014 * breath,
    'YXZ',
  );
  p.Head.rotation.set(
    -0.101 * stance - 0.165 * pace - 0.267 * guide - 0.15 * extension - 0.071 * landing + 0.041 * breath,
    -0.79 * twist + 0.04 * breath - 0.095 * sign * strike,
    tilt[id] * (0.49 + 0.35 * breath) - 0.61 * bank,
    'YXZ',
  );

  // Soft tissue trails the centre of gravity: secondary lobes move later
  // than their roots and floppy ears trail further than the bear's ears.
  const bounce = cos(step * 2 - 0.66) * pace;
  const trail = lag[id] * (0.105 * bounce - 0.24 * wind + 0.13 * strike + 0.12 * follow + 0.036 * breath);
  const wag = sin(6.4 * t + id) * 0.21 * (1 - pace) + 0.35 * wave;
  // A short shin seen between shorts and high tops reads as a fold if
  // the idle pose uses the same deep bend as an approaching groundstroke.
  // Keep the relaxed ankle under the hip, releasing it on wind-up or travel.
  const relaxed = isHuman(m.userData.look) ? (1 - beat) * (1 - smooth(run / 0.65)) : 0;
  p.Tail.rotation.set(0.075 * breath - 0.12 * pace + 0.55 * trail, -0.46 * lead + wag, -0.15 * wave);
  p.TailMid.rotation.set(trail, 0.68 * wag - 0.17 * coil, 0.12 * trail);
  p.TailTip.rotation.set(0.87 * trail - 0.05 * breath, 0.51 * wag + 0.19 * coil, 0.12 * wave);
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1,
      swing = j * wave;
    p['Eye' + k].scale.set(1, blink, 1);
    p['Ear' + k].rotation.set(
      -0.17 * pace + 0.62 * trail,
      -0.089 * twist + 0.052 * wave,
      j * (0.51 * trail + 0.045 * breath),
    );
    p['EarTip' + k].rotation.set(-0.21 * pace + 0.82 * trail + 0.08 * wave, 0.061 * twist, j * 0.57 * trail);
    // Keep the stance foot anchored through the weight transfer. The
    // back leg rolls onto the toe before it follows the body into court.
    const front = j === sign;
    const stride = envelope(h, 0.087, 0.345, 0.718, 1);
    const roll = envelope(h, 0.294, 0.535, 0.675, 0.927);
    const trailing = front ? 0 : roll;
    const rise = overhead ? envelope(h, 0.392, 0.543, 0.616, 0.797) : 0;
    const frontStep = net ? 0.249 : overhead ? 0.149 : 0.105;
    const z = front ? frontStep * stride : -0.097 * stride - (overhead ? 0.222 : 0.065) * trailing;
    const x =
      j * (0.066 + (0.076 - 0.062 * relaxed) * stance + (net ? 0.059 : 0.022) * beat - 0.059 * extension) -
      p.Pelvis.position.x / legScale;
    const lift =
      (front ? 0.044 * envelope(h, 0.097, 0.211, 0.229, 0.33) : 0.043 * roll + 0.095 * rise) +
      0.105 * Math.max(0, j * cos(step)) * pace;
    const targetZ = z - p.Pelvis.position.z / legScale + 0.156 * swing;
    let drop = 0.589 - 0.043 * stance - dip - lift - 0.009 * breath;
    if (relaxed) {
      // Solve for reach, not height: lateral weight shifts should not
      // repeatedly buckle one knee and lock the opposite one straight.
      const reach = legSpan - 0.005 - 0.001 * breath;
      drop = mix(drop, Math.sqrt(Math.max(0.079, reach * reach - x * x - targetZ * targetZ)), relaxed);
    }
    ankle(
      m,
      k,
      x,
      Math.min(drop, Math.sqrt(Math.max(0.079, 0.607 ** 2 - x * x - targetZ * targetZ))),
      targetZ,
      0.27 * rise + 0.262 * trailing + 0.144 * strike * (front ? 0 : 1),
      j * 0.13 + sign * 0.144 * wind,
    );
  }
  if (!withBat) {
    paw(m, 'R', -0.254, -0.79 + 0.029 * breath, 0);
    paw(m, 'L', 0.237, -0.776 - 0.048 * breath, 0);
    return;
  }
  const key = strokeKey(stroke, h);
  const idle = (1 - beat) * (1 - pace);
  const [gripX, gripY, cant, freeX, freeY] = guards[id];
  // The free arm sweeps back to the hip, then up and inward. Carry the
  // heavier racket on a shorter arc. Hands trail the shoulder turn and
  // return to a high, quiet guard as travel becomes lateral. Blend the
  // targets before solving either elbow so wind-up can take over smoothly.
  const pump = sin(step - 0.09) * (forward < 0 ? 0.6 * forward : forward),
    rise = pump * pump,
    guard = 1 - Math.abs(forward),
    balance = lateral * (0.105 - 0.045 * sin(step)),
    clearance = isHuman(m.userData.look) ? hem[id] : 0,
    flare = mix(0.75, 0.39 + clearance, pace);
  paw(
    m,
    'R',
    mix(key[1], -0.185 + 0.095 * pump - 0.25 * clearance, pace) + idle * gripX,
    mix(key[2], -0.195 + 0.16 * pump + 0.04 * rise - balance, pace) + 0.035 * breath + idle * gripY,
    mix(key[3], 0.52 + 0.105 * pump + 0.045 * guard, pace),
    flare,
  );
  // Flex toward the strings, release through contact, then decelerate on
  // the opposite side. The racket socket compensates for local wrist roll.
  p.WristR.rotation.x += 0.156 * wind - 0.129 * strike - 0.198 * follow;
  p.WristR.rotation.y += sign * (0.149 * wind - 0.241 * follow);
  p.WristR.rotation.z += 0.116 * coil;
  const ahead = Math.max(0, forward);
  face(
    m,
    mix(key[4], -0.67 - 0.04 * ahead, pace) + idle * cant,
    mix(key[5], 0.74 - 0.055 * ahead - 0.045 * pump, pace) + 0.042 * breath,
    mix(key[6], 0.34 - 0.16 * ahead - 0.075 * pump, pace),
    key[7],
  );
  paw(
    m,
    'L',
    mix(key[8], 0.22 + 0.14 * pump - 0.105 * rise + clearance * smooth(0.55 + pump), pace) + idle * freeX,
    mix(key[9], -0.21 - 0.28 * pump + 0.04 * rise + balance, pace) - 0.048 * breath + idle * freeY,
    mix(key[10], 0.445 - 0.185 * pump - 0.04 * rise + 0.085 * guard, pace),
    flare,
  );
  p.WristL.rotation.x += 0.23 * guide - 0.123 * follow;
  p.WristL.rotation.z -= 0.211 * guide;
}

export function prepare(m: Athlete, front: boolean, run: number, hit: number) {
  const p = m.parts,
    ready = Math.max(0, 1 - run * 1.35) * (1 - sin(PI * hit)) ** 2;
  if (front) p.Head.rotation.x -= 0.22;
  if (ready < 0.001) return;
  p.Spine.rotation.x += 0.071 * ready;
  p.ArmL.rotation.z += 0.16 * ready;
  p.Racket.rotation.y += ready * (front ? 0.13 : -0.17);
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    if (isHuman(m.userData.look)) {
      const hip = p['Hip' + k],
        knee = p['Knee' + k],
        shoe = p['Shoe' + k];
      // Retain the original sole orientation in pelvis space while
      // opening the stance. Euler subtraction tips the boot on its edge.
      q.copy(hip.quaternion).multiply(knee.quaternion).multiply(shoe.quaternion);
      hip.rotation.x -= 0.103 * ready;
      hip.rotation.z += 0.092 * j * ready;
      knee.rotation.x += 0.206 * ready;
      shoe.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert().multiply(q);
      continue;
    }
    p['Hip' + k].rotation.x -= 0.081 * ready;
    p['Hip' + k].rotation.z += 0.12 * j * ready;
    p['Knee' + k].rotation.x += 0.16 * ready;
    p['Shoe' + k].rotation.x -= 0.079 * ready;
    p['Shoe' + k].rotation.z -= 0.12 * j * ready;
  }
}

export function splitStep(m: Athlete, u: number) {
  const p = m.parts;
  const load = envelope(u, 0, 0.099, 0.117, 0.212);
  const air = clamp((u - 0.167) / 0.451, 0, 1),
    hop = 4 * air * (1 - air);
  const plant = envelope(u, 0.493, 0.693, 0.734, 1);
  const split = envelope(u, 0.144, 0.449, 0.696, 1);
  // Knees preload before push-off and compress after first contact. Let
  // the shoes separate in flight, so the heels cannot slide apart on land.
  m.position.y += m.scale.y * 0.151 * hop;
  p.Spine.rotation.x += 0.136 * plant + 0.108 * load - 0.076 * hop;
  p.ArmL.rotation.z += 0.241 * split;
  p.ArmR.rotation.z -= 0.082 * plant;
  p.Tail.rotation.x += 0.18 * (plant - hop);
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    p['Hip' + k].rotation.z += j * 0.116 * split;
    p['Shoe' + k].rotation.z -= j * 0.116 * split;
    const bend = 0.224 * load - 0.161 * hop + 0.319 * plant;
    p['Hip' + k].rotation.x -= 0.47 * bend;
    p['Knee' + k].rotation.x += bend;
    p['Shoe' + k].rotation.x += 0.176 * hop - 0.53 * bend;
  }
}

const strideWeight = (hit: number) => (1 - sin(hit * PI)) ** 2;
const strideTurn = (lean: number, sprint: number, stride: number) => lean * (0.11 + 0.67 * sprint) * stride;

// A sideline chase starts as a shuffle but becomes a forward run as
// the player turns. Project travel onto the same facing the feet will use.
export function stridePose(
  m: Athlete,
  t: number,
  c: Stride,
  front: boolean,
  run: number,
  hit: number,
  stroke: string,
) {
  const sign = front ? 1 : -1;
  const lateral = (c.bodyLean ?? c.lean) * sign;
  const yaw = m.rotation.y + strideTurn(lateral, c.sprint, Math.min(1, run) * strideWeight(hit));
  const forward = c.lean * sin(yaw) + sign * c.forward * cos(yaw);
  pose(m, t, run, hit, true, stroke, c.step, lateral, forward);
}

export function courtStride(m: Athlete, c: Stride, side: boolean | number, run: number, hit: number) {
  const p = m.parts,
    ground = c.ground;
  const weight = strideWeight(hit);
  const stride = Math.min(1, run) * weight,
    brace = (c.brace ?? c.brake) * weight,
    stop = c.brake * weight;
  if (stride < 0.005 && stop < 0.005) {
    if (ground) ground.index = -1;
    return;
  }
  const sign = side ? 1 : -1,
    left = (c.bodyLean ?? c.lean) * sign,
    rush = c.sprint,
    back = c.back;
  const turn = strideTurn(left, rush, stride);
  m.rotation.y += turn;
  p.Spine.rotation.x += stride * (0.11 * rush + 0.16 * c.launch - 0.33 * back) - 0.29 * brace;
  p.Spine.rotation.z -= left * (0.19 * stride + 0.24 * brace);
  p.Head.rotation.x -= 0.08 * stride * (rush - 1.7 * back);
  p.Head.rotation.y -= 0.83 * turn;
  p.Tail.rotation.y += left * (0.37 * stride + 0.49 * stop);

  // Turn court travel into local directions with the actual yaw (including
  // facing the opponent), so fore/aft, lateral and diagonal use one solver.
  const yaw = m.rotation.y,
    cs = cos(yaw),
    sn = sin(yaw),
    size = m.scale.x;
  const norm = Math.max(0.001, Math.hypot(c.lean, c.forward));
  const across = (c.lean * cs - c.forward * sign * sn) / norm;
  const along = (c.lean * sn + c.forward * sign * cs) / norm;
  const length = c.length ?? 1.52 + 0.47 * rush;
  const body = measurements(m);
  const legScale = body ? (body.thigh + body.shin) / legSpan : 1;
  // Short legs cannot reach an entire step at court speed. Limit stance
  // distance to the leg span and let the body travel in flight between feet.
  const sideways = across * across * (1 - 0.95 * rush);
  const footprint = isHuman(m.userData.look)
    ? (0.32 - 0.12 * sideways) * Math.sqrt(legScale)
    : (0.34 - 0.145 * sideways) * Math.sqrt(legScale);
  // Live sprints cover more ground per step than the in-place clip. Even
  // the quickest runner needs a loading phase before releasing the toe.
  const minSupport = ground && isHuman(m.userData.look) ? 0.23 : 0;
  const stance = clamp(footprint / length, minSupport, 0.42);
  const cursor = c.step / PI,
    index = Math.round(cursor);
  const phase = cursor - index;
  const supporting = Math.abs(phase) <= stance && c.running && stride > 0.2 && weight > 0.7;
  if (ground && !supporting) ground.index = -1;
  const drive = c.running ? smooth(weight) : stride;
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    const active = (index % 2 === 0 ? -1 : 1) === j;
    const r = active ? phase : phase >= 0 ? phase - 1 : phase + 1;
    const over = Math.max(0, Math.abs(r) - stance) * length;
    const air = Math.max(0, Math.abs(r) - stance) / (1 - stance);
    // Sweep back linearly while planted, roll off the toe, then fold
    // the knee and bring the other foot through above the court.
    const human = isHuman(m.userData.look);
    const ease = human ? (0.067 - 0.033 * sideways) * legScale : 0.12;
    const travel =
      -Math.sign(r) *
      (Math.min(Math.abs(r), stance) * length + over / (1 + over / ease)) *
      cos((air * PI) / 2) *
      drive;
    const spread =
      (0.151 - 0.061 * stride + (human ? 0.048 : 0.103) * sideways * drive + 0.04 * stop) *
      Math.sqrt(legScale);
    const hip = p['Hip' + k];
    // Keep the shoes in separate lanes during a lateral pass.
    let x = j * spread + across * travel;
    x += j * Math.max(0, -0.018 - j * x) * smooth(air / 0.31) - p.Pelvis.position.x;
    let z = along * travel + 0.073 * stop;
    let toe = j * 0.13;
    if (ground && active && supporting) {
      if (ground.index !== index) {
        ground.index = index;
        const localX = x + hip.position.x + p.Pelvis.position.x;
        ground.x = m.position.x + size * (localX * cs + z * sn);
        ground.z = m.position.z + size * (z * cs - localX * sn);
        ground.yaw = yaw + toe;
        ground.landed = true;
      }
      const dx = (ground.x - m.position.x) / size,
        dz = (ground.z - m.position.z) / size;
      x = dx * cs - dz * sn - hip.position.x - p.Pelvis.position.x;
      z = dx * sn + dz * cs;
      toe = ground.yaw - yaw;
    }
    // Transfer the pelvis over the loaded shoe at the edge of the stride.
    // Subtract the same travel from the ankle target to hold its world pin.
    if (human && active && supporting && ground) {
      const reach = Math.hypot(x, z);
      const portion = clamp(reach - 0.19 * legScale, 0, 0.255 * legScale) / Math.max(0.001, reach);
      p.Pelvis.position.x += x * portion;
      p.Pelvis.position.z += z * portion;
      x *= 1 - portion;
      z *= 1 - portion;
    }
    const lift = sin((air * PI) / 2) * Math.min(1, stride * 1.85);
    // Short shins need a slightly taller stance to keep the instep from
    // folding under the ankle at the end of a support phase.
    const drop = human
      ? (0.568 - 0.04 * stride - 0.039 * stop - (0.175 + 0.065 * rush) * lift) * legScale
      : (0.538 - 0.048 * stride - 0.039 * stop - (0.17 + 0.078 * rush) * lift) * legScale;
    // When a leg extends on a wide shuffle, lower the hips before solving
    // the knee instead of clamping its entire vector and moving the shoe.
    // A near-straight leg amplifies a few millimetres of horizontal travel
    // into a sudden snap at the knee. Keep some flex through push-off.
    const span = (human ? 0.591 : 0.608) * legScale;
    const limit = Math.sqrt(Math.max(0.05, span * span - x * x - z * z));
    // Roll off the trailing toe, then let the toes rise ahead of the body.
    // In retreat this depends on leg position, not the phase of a forward run.
    // A locked court step keeps the whole sole on the surface, even when
    // the heel in the free-running clip has already begun to rise.
    const heelRelease = ground && active && supporting ? 0 : smooth((-z / legScale - 0.18) / 0.2);
    const tip = human
      ? lift * (0.15 + 0.06 * rush - 1.03 * z - 0.08 * sideways) + 0.145 * heelRelease * (1 - lift)
      : lift * (0.46 + 0.2 * rush + Math.sign(r) * 0.31 * sin(air * PI));
    // Ease back to the resting leg only below the foot-lock threshold.
    // Otherwise the final braking frame pops from a wide step to guard.
    const settle = human ? 1 - smooth((stride + stop) / 0.2) : 0;
    if (settle) {
      oldHip.copy(hip.quaternion);
      oldKnee.copy(p['Knee' + k].quaternion);
      oldShoe.copy(p['Shoe' + k].quaternion);
    }
    ankle(m, k, x, Math.min(limit, drop), z, tip, toe, true);
    if (human) {
      // Preserve planted soles. During flight, the boot follows the shin
      // once it reaches the edge of its available ankle articulation.
      const boot = p['Shoe' + k];
      const rotation = 2 * Math.acos(Math.min(1, Math.abs(boot.quaternion.w)));
      if (rotation > 0.67) boot.quaternion.slerp(neutral, (1 - 0.67 / rotation) * smooth(air / 0.24));
      if (settle) {
        hip.quaternion.slerp(oldHip, settle);
        p['Knee' + k].quaternion.slerp(oldKnee, settle);
        boot.quaternion.slerp(oldShoe, settle);
      }
    }
    p['Arm' + k].rotation.z += j * 0.32 * brace;
  }
  const flight = smooth((Math.abs(phase) - stance) / (0.5 - stance));
  m.position.y += size * (0.11 + 0.105 * rush) * flight * stride;
}

// Contact is age 0 for both overhead actions. In court the contact solver
// refines this arc to match the actual toss height. Return the world lift so
// it can apply only the remaining correction.
export function jumpPose(m: Athlete, kind: 'Serve' | 'Smash', age: number) {
  const serve = kind === 'Serve';
  const t = clamp(age < 0 ? age / (serve ? 0.18 : 0.145) : age / (serve ? 0.18 : 0.16), -1, 1);
  const lift = (1 - t * t) * (serve ? 0.46 : 0.56) * m.scale.y;
  m.position.y += lift;
  return lift;
}

const oldHip = new T.Quaternion(),
  oldKnee = new T.Quaternion(),
  oldShoe = new T.Quaternion();
const rescueKeys = ['ArmR', 'ElbowR', 'WristR', 'Racket', 'ArmL', 'ElbowL', 'WristL'];
const rescueStarts = rescueKeys.map(() => new T.Quaternion());

// Full-body push, contact, brace and recovery. Court travel and view yaw
// are supplied by the caller. All distances below use the player's scale.
// Dive starts 120 ms before contact. A knockdown starts at the hit itself.
export function rescuePose(m: Athlete, kind: 'Dive' | 'Recover', age: number, direction: number) {
  const p = m.parts,
    side = direction < 0 ? -1 : 1;
  const dive = kind === 'Dive';
  const start = dive ? -0.12 : 0,
    end = dive ? 0.59 : 0.82;
  if (age <= start || age >= end) return;
  const attack = dive ? envelope(age, start, 0.003, 0.066, 0.245) : 0;
  const spill = dive ? envelope(age, -0.018, 0.159, 0.209, 0.421) : envelope(age, 0, 0.217, 0.325, 0.567);
  const rise = dive ? envelope(age, 0.218, 0.386, 0.414, end) : envelope(age, 0.297, 0.535, 0.591, end);
  const reach = dive ? envelope(age, start, 0.004, 0.089, 0.332) : 0;
  const air = dive ? clamp((age + 0.081) / 0.303, 0, 1) : clamp(age / 0.278, 0, 1);
  const arc = 4 * air * (1 - air);
  const settle =
    smooth((age - start) / (dive ? 0.094 : 0.129)) *
    (1 - smooth((age - (dive ? 0.393 : 0.567)) / (dive ? 0.197 : 0.253)));
  const turn = dive ? envelope(age, -0.097, 0.048, 0.122, 0.414) : 0;
  const counter = dive ? side * turn : 0;
  const scale = measurements(m);
  const legScale = scale ? (scale.thigh + scale.shin) / legSpan : 1;
  m.rotation.z -= counter * 1.025;
  m.rotation.x += dive ? 0.172 * turn : -1.057 * spill;
  m.position.y += m.scale.y * arc * (dive ? 0.226 : 0.142);
  p.Pelvis.position.x += side * legScale * (0.05 * attack + 0.09 * spill - 0.052 * rise);
  p.Spine.rotation.set(
    mix(p.Spine.rotation.x, 0.07 + 0.217 * rise + (dive ? 0.051 : -0.166) * spill, settle),
    mix(p.Spine.rotation.y, (dive ? 0.039 : -0.219) * side * spill, settle),
    mix(p.Spine.rotation.z, -0.058 * counter + 0.169 * side * rise, settle),
    'YXZ',
  );
  p.Chest.rotation.set(
    mix(p.Chest.rotation.x, 0.074 + 0.14 * rise, settle),
    mix(p.Chest.rotation.y, 0.126 * side * rise, settle),
    mix(p.Chest.rotation.z, 0.068 * side * rise, settle),
    'YXZ',
  );
  p.Head.rotation.x += 0.134 * spill - 0.178 * rise;
  p.Head.rotation.z += 0.336 * counter + 0.121 * side * spill;
  p.Tail.rotation.y -= 0.91 * side * spill;
  if (!dive) {
    p.Tail.rotation.x += 0.89 * spill;
    p.TailMid.rotation.x += 0.45 * spill;
    p.TailTip.rotation.x += 0.21 * spill;
  }
  // Fold the back knee at takeoff, bring it under the hip on recovery.
  // The leading heel finds the court before the other leg straightens.
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    const lead = j === side;
    const hip = p['Hip' + k],
      knee = p['Knee' + k],
      shoe = p['Shoe' + k];
    oldHip.copy(hip.quaternion);
    oldKnee.copy(knee.quaternion);
    oldShoe.copy(shoe.quaternion);
    const tuck =
      (lead ? 0.034 : 0.146) * attack + (lead ? 0.063 : 0.134) * spill + (lead ? 0.105 : 0.041) * rise;
    const z =
      (lead ? 0.131 : -0.206) * spill + (lead ? 0.196 : -0.139) * rise - (lead ? 0.052 : 0.211) * attack;
    ankle(
      m,
      k,
      j * (0.122 + 0.064 * rise) - side * 0.105 * turn,
      0.537 - tuck - 0.056 * rise,
      z,
      (lead ? 0.187 : 0.597) * turn + 0.313 * spill,
    );
    hip.quaternion.slerp(oldHip, 1 - settle);
    knee.quaternion.slerp(oldKnee, 1 - settle);
    shoe.quaternion.slerp(oldShoe, 1 - settle);
  }
  for (let i = 0; i < rescueKeys.length; i++) rescueStarts[i].copy(p[rescueKeys[i]].quaternion);
  // Keep the grip ahead of the face, with strings outboard of the head.
  // The free arm protects the fall and then pushes from the court.
  const crossBody = dive && side > 0 ? spill : 0;
  paw(
    m,
    'R',
    -0.253 + (side > 0 ? 0.804 : -0.039) * reach,
    0.566 * reach - 0.279 - 0.155 * rise,
    0.516 + 0.122 * reach + 0.14 * crossBody,
  );
  face(
    m,
    -0.814 * (1 - reach) + side * 0.063 * reach,
    0.483 + 0.275 * reach,
    0.381 + 0.254 * reach + 0.34 * crossBody,
    0.476 * counter,
  );
  paw(
    m,
    'L',
    // Plant outside the stepping shoe, then push forward as the leg
    // comes underneath. Keep the initial reach and racket path unchanged.
    0.3 + 0.238 * attack + 0.325 * rise,
    -0.365 - 0.26 * spill - 0.267 * rise,
    0.443 - 0.64 * spill + 0.065 * rise - (dive ? 0.538 * attack : 0.152 * rise),
  );
  for (let i = 0; i < rescueKeys.length; i++) p[rescueKeys[i]].quaternion.slerp(rescueStarts[i], 1 - settle);
}

// Jump and Land are two consecutive excerpts of a split landing. Preserve
// the apex pose so they can be joined without a one-frame pop.
function jumpDrill(m: Athlete, phase: number) {
  const load = envelope(phase, 0, 0.155, 0.188, 0.307);
  const air = clamp((phase - 0.263) / 0.474, 0, 1);
  const flight = 4 * air * (1 - air);
  const lift = envelope(phase, 0.14, 0.393, 0.529, 0.751);
  const land = envelope(phase, 0.671, 0.805, 0.837, 1);
  const brace = load + land;
  const p = m.parts;
  m.position.y += m.scale.y * 0.488 * flight;
  p.Spine.rotation.x += 0.212 * brace - 0.168 * lift;
  p.Head.rotation.x -= 0.122 * lift;
  p.Tail.rotation.x -= 0.34 * flight;
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    ankle(
      m,
      k,
      j * (0.142 - 0.052 * lift + 0.041 * land),
      0.546 - 0.156 * brace + (j > 0 ? 0.006 : -0.077) * lift,
      j * 0.112 * flight,
      0.354 * lift,
    );
  }
  paw(m, 'R', -0.12 - 0.22 * lift, -0.305 + 0.56 * lift - 0.222 * brace, 0.625 - 0.174 * brace);
  face(m, -0.62, 0.78 + 0.131 * lift, 0.39 - 0.071 * lift, -0.11 - 0.116 * lift);
  paw(
    m,
    'L',
    -0.105 + 0.472 * lift + 0.38 * brace,
    -0.21 + 0.563 * lift - 0.232 * brace,
    0.606 - 0.257 * lift - 0.196 * brace,
  );
}

// Follow-through accents indexed by the live volley, not the opponent.
// Torso turn, pronation, step, trailing leg and hop each use their own envelope.
const volleys = [
  [0.58, 0.37, 0.13, 0.65, 0.075],
  [0.98, -0.66, 0.22, 0.81, 0.11],
  [-0.42, -0.58, 0.26, 0.19, 0.012],
  [1.19, 0.81, 0.14, 1.03, 0.19],
  [-0.87, 1.06, 0.12, 0.53, 0.048],
  [0.73, -0.32, 0.075, 0.83, 0.135],
];
export function netStroke(m: Athlete, shot: Partial<Swing>, age: number) {
  const accent = volleys[shot.volleyId];
  if (!accent || age < 0 || age > 0.42) return;
  const p = m.parts,
    [yaw, roll, dip, knee, lift] = accent;
  const u = age / 0.42,
    snap = smooth(u / 0.21) * (1 - smooth((u - 0.21) / 0.79));
  const follow = sin(PI * u),
    feint = shot.volleyId === 4 ? sin(tau * u) * follow : 0;
  p.Chest.rotation.y += yaw * 0.55 * snap - 0.51 * feint;
  p.Head.rotation.y -= yaw * 0.29 * snap;
  p.Spine.rotation.x += dip * follow;
  p.ArmL.rotation.z += 0.56 * follow;
  p.ArmR.rotation.x -= 0.21 * snap;
  p.WristR.rotation.x -= 0.14 * snap;
  p.Racket.rotateY(roll * snap);
  p.KneeL.rotation.x += dip * 1.68 * follow;
  p.HipL.rotation.x -= dip * follow;
  p.KneeR.rotation.x += knee * follow;
  p.Tail.rotation.y -= yaw * 0.38 * follow;
  m.position.y += lift * follow;
  m.rotation.z += [-0.085, 0.24, -0.16, 0.25, -0.22, 0.13][shot.volleyId] * snap;
}

// Red panda takes off vertically, fox skids, rabbit cuts low, pup spins,
// cat wrong-foots the opponent and bear hangs a little longer in the air.
const power = [
  [0.85, 0.86, 0.26, 0.11, 0.82],
  [0.17, 1.23, 0.48, -0.35, 0.59],
  [0.045, -0.79, 0.26, 0.21, 0.22],
  [0.53, 2.24, 0.13, -0.21, 1.14],
  [0.32, -1.53, 0.22, 0.28, 0.66],
  [0.69, 0.78, -0.19, -0.12, 0.93],
];
export function finishStroke(m: Athlete, shot: Partial<Swing> | null, t: number, leap: number, down: number) {
  const p = m.parts;
  if (shot && t >= 0 && !shot.serve && leap < 0.04 && down < 0.04) {
    if (shot.ult && t < 0.52) {
      const [lift, yaw, pitch, bank, knee] = power[shot.kind] ?? power[m.userData.number];
      const wind = smooth(t / 0.071) * (1 - smooth(t / 0.17)),
        snap = smooth(t / 0.17) * (1 - smooth((t - 0.17) / 0.35));
      const flight = clamp((t - 0.065) / 0.41, 0, 1);
      const air = flight * (1 - flight) * 4;
      const twist = yaw * (sin((PI * t) / 0.52) * 0.67 - 0.26 * wind);
      m.position.y += lift * air;
      m.rotation.y += twist;
      p.Spine.rotation.x += pitch * snap - 0.19 * wind;
      p.Spine.rotation.z += bank * snap;
      p.Chest.rotation.y += 0.27 * yaw * (snap - wind);
      p.Head.rotation.y -= 0.44 * twist;
      p.Head.rotation.x -= 0.1 * snap;
      p.KneeR.rotation.x += knee * air + 0.43 * wind;
      p.KneeL.rotation.x += 0.46 * wind;
      p.HipL.rotation.x -= 0.53 * air + 0.21 * wind;
      p.ArmL.rotation.z += 0.59 * wind + 0.45 * snap;
      p.WristR.rotation.z -= 0.26 * wind;
      p.Racket.rotateY(yaw * 0.48 * snap);
      p.Tail.rotation.y -= 0.38 * twist;
      p.TailMid.rotation.x -= 0.51 * air;
    } else if (!shot.ult && !(shot.volleyId >= 0)) {
      const u = clamp(t / (shot.front ? 0.21 : 0.32), 0, 1),
        pulse = sin(PI * u);
      p.Spine.rotation.y += pulse * (shot.front ? 0.17 : 0.095);
      p.HipR.rotation.x += 0.16 * pulse;
      p.KneeR.rotation.x += 0.23 * pulse;
      p.ArmL.rotation.z += 0.23 * pulse;
      p.Racket.rotateY(0.39 * pulse);
      if (shot.low) {
        p.HipL.rotation.x -= 0.25 * pulse;
        p.KneeL.rotation.x += 0.37 * pulse;
        p.Spine.rotation.x += 0.16 * pulse;
      }
      if (shot.high) p.KneeR.rotation.x += 0.42 * pulse;
    }
  }
}

// A small eye squash and the ear silhouette carry the expression. There
// are no moving mouth, brow or finger controls on these plush characters.
export function expression(m: Athlete, mode: string, t: number, look = 0) {
  const p = m.parts,
    joy = mode === 'joy',
    hurt = mode === 'hurt',
    power = mode === 'power';
  p.Head.rotation.y += look * 0.093;
  for (const k of sides) {
    const j = k === 'R' ? -1 : 1;
    p['Eye' + k].scale.y *= hurt ? 0.21 : power ? 0.77 : joy ? 0.88 : 1;
    p['Ear' + k].rotation.z +=
      j * (hurt ? -0.37 : joy ? 0.16 + 0.094 * sin((tau * t) / 0.9) : power ? 0.08 : 0);
    p['EarTip' + k].rotation.x += hurt ? 0.29 : power ? -0.29 : 0;
  }
  if (joy) p.Tail.rotation.y += 0.44 * sin((2 * tau * t) / 0.9);
  if (hurt) p.Tail.rotation.x -= 0.39;
}

// Victory: raised racket, sprinter's skip, quiet salute, open arms, wave,
// then a compact fist pump. Losses follow the same physical personalities.
// Each row holds grip XYZ, free hand XYZ, racket XY and jump height.
const victories = [
  [-0.59, 0.48, 0.24, 0.47, 0.24, 0.45, -0.37, 0.93, 0.31],
  [-0.71, -0.14, 0.31, 0.63, 0.44, 0.18, -0.94, 0.31, 0.39],
  [-0.44, -0.23, 0.52, 0.26, 0.19, 0.58, -0.49, 0.85, 0],
  [-0.75, 0.19, 0.24, 0.74, 0.26, 0.16, -0.8, 0.58, 0.36],
  [-0.42, 0.06, 0.54, 0.58, 0.45, 0.18, -0.64, 0.77, 0.14],
  [-0.57, -0.26, 0.36, 0.21, 0.06, 0.61, -0.96, 0.28, 0.09],
];
const defeats = [
  [-0.37, -0.54, 0.42, 0.14, -0.27, 0.51, -0.74, -0.39, 0.26],
  [-0.49, -0.51, 0.16, 0.39, -0.53, 0.12, -0.97, 0.05, 0.16],
  [-0.19, -0.41, 0.58, -0.08, -0.28, 0.58, -0.69, 0.61, 0.31],
  [-0.59, -0.31, 0.41, 0.54, -0.29, 0.47, -0.86, -0.13, 0.12],
  [-0.28, -0.62, 0.26, 0.07, 0.09, 0.59, -0.92, -0.2, 0.21],
  [-0.12, -0.56, 0.41, 0.16, -0.61, 0.28, -0.83, -0.21, 0.28],
];
export function emotion(m: Athlete, win: boolean, t: number) {
  const p = m.parts,
    id = m.userData.number,
    phase = (t * tau) / 0.9,
    wave = sin(phase);
  const [rx, ry, rz, lx, ly, lz, dx, dy, accent] = (win ? victories : defeats)[id];
  const hop = win ? Math.max(0, wave) * accent : 0;
  const lift = hop * 2.5;
  const shake = sin(phase * 2);
  const turn = tilt[id] * 1.22 + (win && id === 3 ? 0.38 : 0.064) * cos(phase);
  const bow = win && id === 2 ? 0.23 * (1 - cos(phase)) : 0;
  p.Spine.rotation.set(
    win ? -0.094 + 0.064 * wave + bow : accent + 0.037 * wave,
    turn,
    win ? 0.057 * wave : tilt[id],
  );
  p.Head.rotation.set(
    win ? -0.048 + 0.4 * bow : 0.124 + 0.062 * wave,
    -turn * 0.64 + (!win && id % 2 ? 0.16 * shake : 0),
    win ? -0.11 * cos(phase) : -tilt[id],
  );
  if (win) {
    paw(m, 'R', rx, ry + (id === 0 ? 0.19 : 0.072) * wave, rz);
    paw(m, 'L', lx + (id === 4 ? 0.17 * shake : 0), ly + (id === 5 ? 0.24 * shake : 0.105 * wave), lz);
    face(m, dx + 0.08 * wave, dy, 0.14, 0.08);
    ankle(m, 'L', 0.16, 0.54, 0.082, 0.23 * lift);
    ankle(m, 'R', -0.12, 0.536 - 0.14 * lift, -0.15 * lift, 0.49 * lift);
    m.position.y += hop * spring[id];
  } else {
    paw(m, 'R', rx, ry + 0.03 * wave, rz);
    paw(m, 'L', lx, ly - 0.055 * wave, lz);
    face(m, dx, dy + 0.048 * wave, 0.21, 0.34);
    ankle(m, 'L', 0.113, 0.485, 0.05);
    ankle(m, 'R', -0.17, 0.489, -0.06);
  }
  expression(m, win ? 'joy' : 'hurt', t);
  groundFeet(m);
}

function portrait(m: Athlete, heads: boolean, t: number) {
  const p = m.parts,
    id = m.userData.number;
  const wave = sin(t * 3.2 + 0.71 * id);
  const yaw = [0.18, -0.23, 0.21, -0.18, 0.29, -0.17][id];
  p.Spine.rotation.set(0.015, yaw, -tilt[id] * 0.59);
  p.Chest.rotation.set(0, 0, 0);
  p.Head.rotation.set(-0.016, -yaw * 0.58, tilt[id] + 0.031 * wave);
  for (const k of sides) p['Eye' + k].scale.y = 1;
  paw(m, 'R', -0.53, 0.036 + 0.093 * wave, 0.39);
  paw(m, 'L', 0.29 + 0.13 * wave, -0.15 + 0.19 * sin(id * 2.19), 0.57);
  face(m, heads ? -0.97 : -0.42 + 0.085 * wave, heads ? 0.05 : 0.93, 0.015, 0.135 * wave);
  if (isHuman(m.userData.look)) {
    ankle(m, 'R', -0.128, 0.585, 0.044);
    ankle(m, 'L', 0.128, 0.577, -0.087);
  } else {
    ankle(m, 'R', -0.2, 0.545, 0.046);
    ankle(m, 'L', 0.17, 0.51, -0.177, 0.32);
  }
}

const library: [string, string, number][] = [
  ['Sprint', '冲刺', 18],
  ['Shuffle', '侧移', 22],
  ['Retreat', '后撤', 22],
  ['Drive', '正手', 18],
  ['Backhand', '反手', 18],
  ['Serve', '发球', 42],
  ['Volley', '专属截击', 18],
  ['Ready', '接发准备', 59],
  ['SplitStep', '分腿垫步', 15],
  ['Brake', '急停', 19],
  ['Smash', '高压扣杀', 30],
  ['Lob', '挑高', 22],
  ['Slice', '削球', 19],
  ['Dive', '飞扑救球', 24],
  ['Recover', '倒地起身', 28],
  ['Stagger', '受击', 15],
  ['Power', '必杀', 21],
  ['Victory', '庆祝', 27],
  ['Defeat', '失落', 27],
  ['Portrait', '亮相', 59],
  ['Block', '网前拦网', 18],
  ['Jump', '起跳', 14],
  ['Land', '落地', 14],
];
export const clipspec: [string, number][] = library.map(([name, , n]) => [name, n]);
export const clipLabels: Record<string, string> = Object.fromEntries(
  library.map(([key, label]) => [key, label]),
);

// Baked clips reuse the match functions. Distance drives the step in a live
// rally; clips use a unit gait cycle to prevent foot phase resets on loop.
export function sampleAthlete(m: Athlete, name: string, u: number, sec: number) {
  const dash = name === 'Sprint',
    side = name === 'Shuffle',
    back = name === 'Retreat';
  const loop = dash || back || side,
    stop = name === 'Brake';
  const step = u * tau;
  const run = stop ? 1 - smooth(u / 0.55) : loop ? (dash ? 1 : 0.88) : 0;
  const phase = name === 'Jump' ? u * 0.5 : name === 'Land' ? 0.5 + u * 0.5 : -1;
  const t =
    phase >= 0
      ? phase
      : loop
        ? 0
        : ['Ready', 'Portrait', 'Victory', 'Defeat'].includes(name)
          ? step / 3.2
          : sec;
  let hit = strokePaths[name] ? u : 0;
  if (name === 'Volley' || name === 'Block') hit = u < 0.4 ? u / 0.8 : 0.5 + (u - 0.4) / 1.2;
  if (name === 'Power') hit = u < 0.5 ? u : 0.5 + 0.5 * smooth((u - 0.5) * 2);

  m.position.set(0, 0, 0);
  m.rotation.set(0, 0, 0);
  const gait: Stride | undefined =
    loop || stop
      ? {
          step,
          brake: stop ? sin(PI * u) ** 2 : 0,
          launch: 0,
          lean: +side,
          sprint: stop ? run : +dash,
          shuffle: +side,
          back: +back,
          forward: side ? 0 : back ? -1 : 1,
        }
      : undefined;
  if (gait) stridePose(m, t, gait, true, run, hit, name);
  else pose(m, t, run, hit, true, name, step);
  if (name === 'Portrait' || name === 'Heads') portrait(m, name === 'Heads', t);
  if (name === 'Victory' || name === 'Defeat') {
    emotion(m, name === 'Victory', u * 0.9);
    return;
  }
  if (name === 'Ready' || name === 'SplitStep' || loop || stop) prepare(m, false, run, hit);
  if (gait) courtStride(m, gait, true, run, hit);
  const p = m.parts;
  if (name === 'Serve' || name === 'Smash')
    jumpPose(m, name, (u - 0.5) * (name === 'Serve' ? (u < 0.5 ? 1.12 : 0.7) : u < 0.5 ? 0.48 : 0.72));
  if (phase >= 0) jumpDrill(m, phase);
  if (name === 'Volley') {
    const age = sec - 0.24,
      shot = { volleyId: m.userData.number, front: true };
    netStroke(m, shot, age);
    finishStroke(m, shot, age, 0, 0);
  }
  if (name === 'Power') {
    finishStroke(m, { kind: m.userData.number, ult: true }, sec - 0.18, 0, 0);
    expression(m, 'power', t);
  }
  if (name === 'SplitStep') splitStep(m, u);
  if (name === 'Dive' || name === 'Recover') {
    const dive = name === 'Dive';
    rescuePose(m, name, dive ? 0.71 * u - 0.12 : 0.82 * u, -1);
    if (!dive) expression(m, 'hurt', sec);
  }
  if (name === 'Stagger') {
    const kick = sin(PI * Math.sqrt(u));
    p.Spine.rotation.x -= 0.49 * kick;
    p.KneeR.rotation.x += 0.48 * kick;
    p.KneeL.rotation.x += 0.32 * kick;
    p.ArmL.rotation.z += 0.52 * kick;
    p.Head.rotation.x -= 0.14 * kick;
    p.Tail.rotation.y -= 0.46 * kick;
    expression(m, 'hurt', sec);
  }
  groundFeet(m);
}
