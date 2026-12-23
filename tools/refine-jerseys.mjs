// Correct material registration on the fitted A-pose, in bind-space units.
// Called for covered body texels only. Leave arms, exposed skin, and lining
// outside the repaired bands unchanged.
const BLUE = [17, 78, 227],
  CYAN = [24, 209, 244],
  WHITE = [248, 248, 255];
const IVORY = [255, 244, 225],
  GOLD = [255, 191, 9];

function smooth(v, lo, hi) {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

// Follow both pairs of grooves measured on the elliptical skirt. Unlike a
// projected mask, each pleat and the hem stripe close across the side views.
function pleats(a, y, z, source) {
  const angle = (Math.atan2(0.777 * a, Math.abs(z)) * 180) / Math.PI;
  const waist = smooth(y, 0.76, 1.06);
  const groove = Math.min(Math.abs(angle - 18), Math.abs(angle - (61 + 2 * waist)));
  const width = 7.3 - 2.5 * waist;
  const panel = smooth(groove, width - 0.55, width + 0.55) * smooth(y, 0.737, 0.781);
  const band = smooth(y, 0.796, 0.804) * smooth(y, 0.854, 0.846);
  const cloth = mix(BLUE, mix(CYAN, WHITE, band), panel);
  const seam = 1 - 0.153 * Math.exp(-(((y - 1.058) / 0.021) ** 2));
  return mix(
    source,
    cloth.map((c) => c * seam),
    smooth(y, 0.74, 0.751) * smooth(y, 1.064, 1.056),
  );
}

// The original projected star sits below the raised badge. Define half the
// outline in front view from its five ridges and soften the tips by one texel.
const badge = [
  [0, 1.475],
  [0.057, 1.406],
  [0.149, 1.384],
  [0.081, 1.31],
  [0.096, 1.211],
  [0, 1.251],
];
function star(x, y) {
  let d2 = Infinity,
    inside = false;
  for (let i = 1; i < badge.length; ++i) {
    const [u, v] = badge[i - 1],
      [w, h] = badge[i];
    const dx = w - u,
      dy = h - v,
      du = x - u,
      dv = y - v;
    const t = Math.min(1, Math.max(0, (dx * du + dy * dv) / (dx * dx + dy * dy)));
    d2 = Math.min(d2, (du - dx * t) ** 2 + (dv - dy * t) ** 2);
    if (y > v !== y > h && x < u + (dx * dv) / dy) inside = !inside;
  }
  return inside ? 1 : smooth(d2, 0.012 ** 2, 0.005 ** 2);
}

export function refineJersey(name, x, y, z, r, g, b) {
  const a = Math.abs(x);
  if (name === 'Frost' && y > 0.74 && y < 1.064 && a < 1.43 - 0.93 * y)
    return pleats(a, y, z, [r, g, b]);
  if (name !== 'Nova' || y < 1.127 || y > 1.55 || a > 0.36) return null;
  // Follow the existing sleeve edge while keeping the inner gold piping
  // continuous over both the front and the back of the singlet.
  const seam = 0.31 + 0.068 * (1.35 - y) + 0.068 * smooth(y, 1.257, 1.137);
  const inside = seam - 0.067;
  const neck = 1.523 + 1.1 * a * a;
  const mask =
    smooth(y, 1.127, 1.141) *
    smooth(y, 1.546, 1.524) *
    smooth(y, neck + 0.006, neck - 0.006) *
    smooth(a, seam - 0.012, seam - 0.04);
  if (!mask) return null;
  const edge = Math.max(
    smooth(a, inside - 0.004, inside + 0.004),
    smooth(y, neck - 0.024, neck - 0.016),
    smooth(y, 1.159, 1.151),
  );
  const crest = z > 0.125 && a < 0.18 && y < 1.5 ? star(a, y) : 0;
  return mix([r, g, b], mix(IVORY, GOLD, Math.max(edge, crest)), mask);
}
