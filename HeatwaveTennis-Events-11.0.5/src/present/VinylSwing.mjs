import { assistPose } from "./VinylAssist.mjs";

// Angles in radians. The first three channels drive the lumbar joint. The
// last two turn the racket about its grip and feather the strings. Negative
// time is the wind-up fraction, positive is the follow-through fraction.
const curves = [
  // Red drops his loaded shoulder and drives down past the contact.
  [
    [-0.74, 0.04, -0.13, 0.06, 0.06, -0.09],
    [-0.32, 0.136, -0.21, 0.13, 0.19, -0.19],
    [0.22, 0.12, 0.24, 0.08, -0.22, 0.18],
    [0.53, 0.07, 0.18, -0.05, -0.11, 0.07],
    [0.81, -0.022, -0.04, 0, 0.04, -0.035],
  ],
  // Yellow folds into a compact reverse turn and snaps through in one beat.
  [
    [-0.47, -0.02, 0.13, -0.05, -0.11, 0.07],
    [-0.19, 0.045, -0.15, 0.025, 0.17, -0.21],
    [0.15, 0.02, 0.29, -0.06, -0.21, 0.26],
    [0.36, 0.06, 0.1, 0.02, 0.074, -0.06],
    [0.58, 0, -0.048, 0, 0, 0],
  ],
  // Blue holds the open face high, slices down, then arrests it.
  [
    [-0.65, -0.05, -0.1, -0.11, 0.17, -0.26],
    [-0.29, -0.05, -0.1, -0.11, 0.17, -0.26],
    [0.29, 0.105, 0.115, 0.08, -0.29, -0.23],
    [0.55, 0.1, 0.085, 0.06, -0.22, -0.18],
    [0.76, 0.02, 0.04, 0, 0.02, -0.04],
  ],
  // Green describes a loop; the shoulder trails the upward brush.
  [
    [-0.69, -0.095, -0.21, 0.026, 0.16, 0.2],
    [-0.32, 0.046, -0.19, 0.135, -0.19, 0.14],
    [0.2, 0.028, 0.14, -0.095, 0.18, -0.17],
    [0.44, -0.066, 0.31, -0.13, 0.28, -0.38],
    [0.74, -0.015, 0.11, 0.045, -0.06, 0.09],
  ],
  // Purple shows the opposite lane and checks the first follow-through.
  [
    [-0.73, 0.036, 0.21, 0.04, -0.12, 0.28],
    [-0.35, -0.034, -0.22, -0.06, 0.16, -0.21],
    [0.19, 0.055, 0.21, -0.07, 0.16, 0.27],
    [0.4, 0.018, -0.17, 0.077, -0.15, -0.18],
    [0.68, -0.008, 0.098, 0.027, 0.055, 0.09],
  ],
  // Gold opens the face to absorb, draws back, then counters.
  [
    [-0.6, -0.047, 0.1, -0.026, -0.25, -0.3],
    [-0.21, -0.079, -0.14, -0.03, -0.18, -0.27],
    [0.15, -0.046, -0.12, 0.04, -0.13, -0.15],
    [0.39, 0.092, 0.27, -0.08, 0.18, 0.31],
    [0.68, 0.015, 0.11, -0.03, 0.074, 0.1],
  ],
];
const neutral = (at) => [at, 0, 0, 0, 0, 0];
for (const c of curves) c.splice(0, 2, neutral(-1), c[0], c[1], neutral(0));
for (const c of curves) c.push(neutral(1));
const guestEcho = [
  [0.048, 0.034, 0.02, -0.072, 0.03],
  [0.008, 0.075, 0, -0.04, 0.09],
  [-0.024, 0.01, 0.035, -0.055, -0.09],
  [-0.033, 0.046, -0.05, 0.085, 0.08],
  [0, -0.082, 0.02, 0.053, -0.08],
  [-0.015, -0.038, -0.04, -0.048, 0.12],
];
const smooth = (x) => x * x * (3 - 2 * x);
const reverse = new Set([7, 23, 25, 26, 32, 36, 38]);

export function upperPose(T, p, hero, k, t, options, clip) {
  if (!p || !options) return p;
  if (options.mentor || options.defense)
    return assistPose(T, p, hero, k, t, options);
  const c = curves[options.fusion];
  if (
    !c ||
    clip?.hit == null ||
    k === 14 ||
    t <= 0 ||
    t >= clip.duration ||
    t === clip.hit
  )
    return p;
  const at =
    (t - clip.hit) / (t < clip.hit ? clip.hit : clip.duration - clip.hit);
  let i = 1;
  while (i < c.length - 1 && c[i][0] < at) i++;
  const a = c[i - 1],
    b = c[i],
    f = smooth((at - a[0]) / (b[0] - a[0]));
  const dive = k === 26 || k === 27;
  const amount =
    (dive ? 0.13 : k === 13 || k === 31 || k === 32 ? 0.63 : 1) *
    (options.united ? 1 : 0.86) *
    T.MathUtils.clamp(options.weight ?? 1, 0, 1);
  if (!amount) return p;
  const echo = guestEcho[options.guest];
  const second =
    echo && at > 0.34 && at < 0.88
      ? Math.sin((Math.PI * (at - 0.34)) / 0.54) ** 2
      : 0;
  const channel = (j) =>
    amount * (a[j] + (b[j] - a[j]) * f + (second ? second * echo[j - 1] : 0));
  const side = reverse.has(k) ? -1 : 1;
  p.spine = [channel(1), side * channel(2), side * channel(3)];
  // Apply one rigid transform to both arms, their targets and the racket.
  // Local pivot is in the waistband so pelvis, both knees and shoes stay put.
  const hip = new T.Quaternion().setFromEuler(new T.Euler(...p.body));
  const pivot = new T.Vector3(0, 0.039, 0)
    .applyQuaternion(hip)
    .add(new T.Vector3(...p.hip));
  const turn = hip
    .clone()
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(...p.spine)))
    .multiply(hip.invert());
  for (const name of ["grip", "off"])
    p[name] = new T.Vector3(...p[name])
      .sub(pivot)
      .applyQuaternion(turn)
      .add(pivot)
      .toArray();
  // Clear the flared skirt on the low slice as the butt travels past the hip.
  if (k === 13 && hero === 2 && at > 0 && at < 0.6)
    p.grip[2] += 0.014 * amount * Math.sin((Math.PI * at) / 0.6) ** 2;
  if ((k === 24 || k === 38) && hero === 2 && at > 0.31 && at < 0.85)
    p.grip[2] +=
      (k === 24 ? 0.018 : 0.009) *
      amount *
      Math.sin((Math.PI * (at - 0.31)) / 0.54) ** 2;
  const axis = new T.Vector3(...p.axis).applyQuaternion(turn);
  const normal = new T.Vector3(...p.normal).applyQuaternion(turn);
  // Drive the racket from its butt, never displace the grip in isolation.
  const lateral = new T.Vector3(axis.z, 0, -axis.x);
  if (lateral.lengthSq() > 0.0001) {
    const angle = channel(4) * lateral.length();
    lateral.normalize();
    axis.applyAxisAngle(lateral, angle);
    normal.applyAxisAngle(lateral, angle);
  }
  p.axis = axis.toArray();
  p.normal = normal.applyAxisAngle(axis, side * channel(5)).toArray();
  return p;
}
