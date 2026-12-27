const { sin, cos, PI, abs, max, min, hypot } = Math;
const tau = 2 * PI;
const dirs = { left: [-1, 0], right: [1, 0], forward: [0, 1], back: [0, -1] };
const smooth = (x) => ((x = max(0, min(1, x))), x * x * (3 - 2 * x));
const ease = (a, b, x) => a + (b - a) * x;
const delta = (x) => x - Math.floor(x + 0.5);
const speeds = [2.55, 5.2];
export function runDuration(direction, fast = false) {
  const [x, z] = dirs[direction],
    v = speeds[+fast];
  return 2 / min(7.15, 2.3 + 0.85 * v + 0.19 * abs(x) + 0.22 * max(0, -z));
}
export function sampleRun(T, id, direction, fast = false, phase = 0) {
  const [lean, forward] = dirs[direction];
  return vinylRun(
    T,
    id,
    {
      lean,
      forward,
      gaitPhase: phase,
      gaitStride: (speeds[+fast] * runDuration(direction, fast)) / 2,
      gaitFast: +fast,
      gaitSpeed: speeds[+fast],
    },
    1,
    0,
  );
}
// +Z is the athlete's forward direction. Distance is measured before court yaw.
// Phase 0/0.5 marks the middle of the loaded right/left foot's plant.
export function vinylRun(T, id, cycle, side, time) {
  const fast = cycle.gaitFast,
    phase = cycle.gaitPhase % 1,
    stride = max(0.18, cycle.gaitStride);
  const sign = side ? 1 : -1,
    n = max(0.00001, hypot(cycle.lean, cycle.forward));
  const x = (sign * cycle.lean) / n,
    z = cycle.forward / n;
  const lateral = abs(x),
    back = max(0, -z),
    forward = max(0, z);
  const strength = 0.72 + 0.28 * smooth((cycle.gaitSpeed - 0.2) / 1.9);
  const tauPhase = phase * tau,
    lead = cos(tauPhase - 0.33),
    bounce = sin(tauPhase) ** 2;
  const pace = [1.01, 1.06, 0.93, 1.08, 0.96, 1][id];
  const yaw = cycle.gaitYaw || 0;
  // Open the hips into a sprint. A retreat keeps both eyes down court.
  const face = x * (0.79 + 0.52 * fast) * smooth(1 + z * 1.12);
  const dir = face - yaw;
  const transverse = x * cos(face) - z * sin(face),
    longitudinal = x * sin(face) + z * cos(face);
  const width = 0.079 + 0.014 * lateral * (1 - fast) + 0.005 * back;
  const contact = min(
    0.16,
    (0.073 + 0.013 * fast - 0.018 * abs(transverse)) / (2 * stride),
  );
  const move = (u, v) => [
    u * cos(dir) + v * sin(dir),
    v * cos(dir) - u * sin(dir),
  ];
  const foot = [],
    footRot = [],
    legs = [];
  for (let j = 0; j < 2; j++) {
    const d = j ? 1 : -1,
      u = delta(phase - j * 0.5),
      s = abs(u),
      flight = smooth((s - contact) / (0.5 - contact));
    const span = 2 * stride,
      reach = contact * span;
    // At touchdown traverse the court at exactly -root velocity. Release into a
    // heel tuck, pass the supporting ankle, then drive the knee into the next plant.
    const toe = smooth((s - contact) / (0.114 + 0.02 * fast));
    const travel =
      -Math.sign(u) *
      (s <= contact
        ? s * span
        : (reach + (0.029 + 0.019 * fast) * toe) * (1 - flight));
    const push = u > 0,
      heel = push ? 1 : 0.42,
      arc = sin(PI * max(0, (s - contact) / (0.5 - contact)));
    const pitch =
      toe *
      (push ? (0.24 + 0.3 * fast) * arc - 0.04 : -0.11 * arc) *
      (1 - 0.72 * back);
    const lift =
      toe *
      (0.019 + 0.018 * fast + arc * (0.029 + 0.032 * fast) * heel) *
      strength;
    const y =
      0.075 * cos(pitch) + (pitch > 0 ? 0.109 : -0.072) * sin(pitch) + lift;
    const q = new T.Quaternion()
      .setFromEuler(new T.Euler(0, dir, 0))
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch, 0, 0)));
    footRot.push(new T.Euler().setFromQuaternion(q).toArray().slice(0, 3));
    legs.push({
      x: d * width + travel * transverse,
      z: travel * longitudinal,
      y,
      toe,
    });
  }
  // The free shoe arcs around its loaded partner on lateral cuts.
  const sep = max(0, 0.149 - (legs[1].x - legs[0].x));
  const sliding = legs[0].toe + legs[1].toe || 1;
  for (let j = 0; j < 2; j++) {
    const d = j ? 1 : -1,
      l = legs[j];
    const [a, b] = move(l.x + (d * sep * l.toe) / sliding, l.z);
    foot.push([a, l.y, b]);
  }
  const push = cycle.launch || 0,
    bank = (0.06 + 0.065 * fast) * x;
  const rock = sin(tauPhase - 0.43),
    tilt =
      longitudinal * (0.112 + 0.19 * fast + 0.065 * push) * strength +
      0.026 * cos(2 * tauPhase - 0.5);
  const bankLocal = -0.044 * lead * pace - bank * cos(face);
  const twist =
    lead * (0.085 + 0.13 * fast) * (1 - 2 * smooth((back - 0.28) / 0.51));
  const bodyQ = new T.Quaternion()
    .setFromEuler(new T.Euler(0, dir + twist, 0))
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(tilt, 0, bankLocal)));
  const body = new T.Euler().setFromQuaternion(bodyQ).toArray().slice(0, 3);
  const [hx, hz] = move(-0.008 * lead, 0);
  const hip = [
    hx,
    0.237 +
      0.011 * fast +
      (0.022 + 0.026 * fast) * bounce * strength -
      0.009 * push,
    hz,
  ];
  for (let j = 0; j < 2; j++) {
    const offset = new T.Vector3(j ? 0.055 : -0.055, 0, 0).applyQuaternion(
      bodyQ,
    );
    const horizontal = hypot(
      foot[j][0] - hx - offset.x,
      foot[j][2] - hz - offset.z,
    );
    hip[1] = min(
      hip[1],
      foot[j][1] -
        offset.y +
        Math.sqrt(max(0.001, 0.197 ** 2 - horizontal ** 2)),
    );
  }
  const world = (a, b, c) =>
    new T.Vector3(a, b, c)
      .applyQuaternion(bodyQ)
      .add(new T.Vector3(...hip))
      .toArray();
  const arm = sin(tauPhase - 0.23) * pace * (0.067 + 0.044 * fast) * strength;
  const pendulum = arm * (1 - 2 * smooth((back - 0.28) / 0.51));
  const open = lateral * (1 - fast);
  // The free hand leads the shuffle. On a sprint the elbows pump close
  // to the ribs and the racket trails the wrist, without changing grip.
  const target = (d, w) => {
    const v = new T.Vector3(
      d * (0.119 + 0.015 * open + 0.006 * back + 0.023 * fast - 0.24 * w),
      -0.086 + 0.034 * fast + 0.22 * w,
      0.067 + w + 0.016 * back,
    );
    v.clampLength(0, 0.168);
    return world(d * 0.064 + v.x, 0.147 + v.y, v.z);
  };
  const grip = target(-1, pendulum),
    off = target(1, -pendulum);
  const axis = new T.Vector3(
    -0.76,
    0.41 + 0.14 * open - 0.05 * fast + 0.09 * rock,
    0.18 - 0.66 * fast - 0.22 * back + 0.18 * sin(tauPhase - 0.71),
  )
    .normalize()
    .applyQuaternion(bodyQ);
  // Spread the load between wrist and forearm through the backward arm pump.
  const ray = new T.Vector3(...grip)
    .sub(new T.Vector3(...world(-0.064, 0.147, 0)))
    .normalize();
  const bend = ray.dot(axis),
    limit = max(-0.37, min(0.36, bend));
  if (bend !== limit)
    axis
      .addScaledVector(ray, -bend)
      .normalize()
      .multiplyScalar(Math.sqrt(1 - limit * limit))
      .addScaledVector(ray, limit);
  const normal = new T.Vector3(0, 0, 1).applyQuaternion(bodyQ);
  normal.addScaledVector(axis, -axis.dot(normal)).normalize();
  const head = [
    -0.58 * tilt + 0.033 * back,
    -0.57 * face - 0.72 * twist,
    0.02 * rock + 0.05 * x,
  ];
  return {
    hip,
    body,
    head,
    foot,
    footRot,
    grip,
    off,
    axis: axis.toArray(),
    normal: normal.toArray(),
    mood: fast > 0.56 ? 10 : 1,
    hand: "open",
    press: 0.51 + 0.27 * fast + 0.07 * lead,
    blink: 0,
    ball: null,
  };
}
