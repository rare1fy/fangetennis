const dimension = 2048;
// Extend island borders with the nearest covered texel. A full bleed
// protects the tiny lobby avatars and distant players at low mip levels.
export function pad(covered, pixels) {
  const d = dimension;
  const costs = new Uint16Array(d * d);
  costs.fill(65535);
  function visit(i, j, weight) {
    const cost = costs[j] + weight;
    if (cost >= costs[i]) return;
    costs[i] = cost;
    pixels[i * 3] = pixels[j * 3];
    pixels[i * 3 + 1] = pixels[j * 3 + 1];
    pixels[i * 3 + 2] = pixels[j * 3 + 2];
  }
  for (let i = 0; i < costs.length; i++) {
    if (covered[i]) {
      costs[i] = 0;
      continue;
    }
    if (i % d > 0) visit(i, i - 1, 3);
    if (i < d) continue;
    visit(i, i - d, 3);
    if (i % d > 0) visit(i, i - d - 1, 4);
    if (i % d < d - 1) visit(i, i - d + 1, 4);
  }
  for (let i = costs.length - 1; i >= 0; i--) {
    if (covered[i]) continue;
    if (i % d < d - 1) visit(i, i + 1, 3);
    if (i >= costs.length - d) continue;
    visit(i, i + d, 3);
    if (i % d > 0) visit(i, i + d - 1, 4);
    if (i % d < d - 1) visit(i, i + d + 1, 4);
  }
}

// Each row starts with UV in texel coordinates, then the interpolated fields.
export function raster(g, pts, covered, visit) {
  for (let j = 0; j < g.index.count; j += 3) {
    const a = pts[g.index.array[j]],
      b = pts[g.index.array[j + 1]],
      c = pts[g.index.array[j + 2]];
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = c[0] - a[0],
      f = c[1] - a[1],
      det = u * f - v * w;
    if (Math.abs(det) < 1e-8) continue;
    const maxX = Math.min(dimension - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const maxY = Math.min(dimension - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    const minX = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const dx = x - a[0],
          dy = y - a[1],
          i = (dx * f - dy * w) / det,
          k = (dy * u - dx * v) / det;
        if (i < -0.00001 || k < -0.00001 || i + k > 1.00001) continue;
        const idx = y * dimension + x;
        covered[idx] = 1;
        const interp = (h) => a[h] + i * (b[h] - a[h]) + k * (c[h] - a[h]);
        const t = 3 * idx;
        visit(t, interp);
      }
  }
}
