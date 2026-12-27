import type { CourtFrame } from '../present/state';

type G = CanvasRenderingContext2D;
type XY = [number, number];
const tau = Math.PI * 2;
const trails = {
  'trail-surf': ['#0554c4', '#08e9eb', '#f4ffff'],
  party: ['#ff39a2', '#00e5ff', '#fff275'],
  'trail-star': ['#ff8130', '#ffde31', '#fffaca'],
  'skin-8': ['#ef2340', '#ff7608', '#ffe450'],
  'skin-9': ['#0065ff', '#00ddff', '#fffdec'],
  'skin-10': ['#07af7a', '#47fcad', '#fff1f8'],
  'skin-11': ['#6225db', '#c171ff', '#e3bcff'],
  'bonus-0': ['#fe3934', '#ff7030', '#ffeda0'],
  'bonus-1': ['#b96005', '#ffcd16', '#fff79f'],
  'bonus-2': ['#0a84f0', '#14ddff', '#e4ffff'],
  'bonus-3': ['#0fa44f', '#58ef6c', '#f3ff8e'],
  'bonus-4': ['#6e14c5', '#a444ff', '#ffc1fb'],
  'bonus-5': ['#ff7800', '#ffdf00', '#ffffde'],
  'bonus-6': ['#af132f', '#ff295b', '#ffe672'],
  'bonus-7': ['#2935eb', '#51d8ff', '#fff92d'],
  'bonus-8': ['#504cfa', '#1f9eff', '#76ffff'],
  'bonus-9': ['#05869a', '#07e8ac', '#ffdafa'],
};
export function cosmeticTrail(s: CourtFrame) {
  const ball = s.ball,
    id = s.activity === 'island' && s.islands?.m1?.party > 0 ? 'party' : s.islands?.m1?.wear.trail;
  // Only decorate the local player's ordinary shots. Don't mark the real ball in a decoy volley.
  return id &&
    Object.hasOwnProperty.call(trails, id) &&
    s.phase === 'live' &&
    ball.to &&
    !ball.hidden &&
    !ball.split &&
    !(ball.finisher >= 0 || ball.mix >= 0 || ball.element >= 0) &&
    s.trail.length >= 2
    ? id
    : undefined;
}
function disk(g: G, x: number, y: number, r: number, fill: string | CanvasGradient) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fillStyle = fill;
  g.fill();
}

/** Same paint in the shop and the match, in units of the ball radius. */
export function iceFelt(g: G, id: string, t: number, spin = 0) {
  const aurora = id === 'skin-7';
  g.save();
  const glow = g.createRadialGradient(-0.37, -0.56, 0.05, -0.12, -0.22, 1.24);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.38, aurora ? '#c1fffa' : '#62edff');
  glow.addColorStop(0.7, aurora ? '#57c5ff' : '#1998fb');
  glow.addColorStop(1, aurora ? '#7136f5' : '#0640b3');
  disk(g, 0, 0, 1.05, '#f4feff');
  disk(g, 0, 0, 0.97, glow);
  g.save();
  g.clip();
  g.rotate(-0.62 + t * (spin < 0 ? -1 : 1) * (3.7 + Math.min(3, Math.abs(spin || 0))));
  for (let i = 0; i < 12; i++) {
    g.rotate(tau / 12);
    g.beginPath();
    g.moveTo(0, -0.98);
    g.lineTo(0.48, -0.849);
    g.lineTo(i % 2 ? 0.36 : 0.09, -0.4);
    g.closePath();
    g.fillStyle = i % 2 ? '#f3ffff67' : '#2269ea38';
    g.fill();
  }
  g.beginPath();
  for (const side of [-1, 1]) {
    const d = 0.08 * Math.sin(6 * t);
    g.moveTo(side * 1.12 + d, -0.71);
    g.bezierCurveTo(side * 0.38 + d, -0.68, side * 0.38 + d, 0.68, side * 1.12 + d, 0.71);
  }
  g.strokeStyle = '#1353c6';
  g.lineWidth = 0.235;
  g.stroke();
  g.strokeStyle = aurora ? '#ffe662' : '#fcffff';
  g.lineWidth = 0.15;
  g.stroke();
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.rotate(tau / 6);
    g.moveTo(0, 0);
    g.lineTo(0, 0.42);
    g.moveTo(-0.105, 0.31);
    g.lineTo(0, 0.21);
    g.lineTo(0.105, 0.31);
  }
  g.lineWidth = 0.13;
  g.strokeStyle = '#165dd799';
  g.stroke();
  g.lineWidth = 0.071;
  g.strokeStyle = 'white';
  g.stroke();
  g.restore();
  g.beginPath();
  g.arc(0, 0, 0.95, 0, tau);
  g.lineWidth = 0.1;
  g.strokeStyle = '#092e74';
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 0.8, 3.61, 4.78);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 0.092;
  g.stroke();
  disk(g, -0.38, -0.54, 0.115, '#ffffff');
  g.restore();
}

// The same motif caps the collection thumbnail and appears in the flying trail.
export function trailChip(g: G, id: string, r: number, t: number, index: number) {
  g.save();
  const upright =
    id === 'skin-11' || id === 'skin-8' || id === 'bonus-6' || id === 'bonus-1' || id === 'bonus-7';
  g.rotate(upright ? 0.28 * Math.sin(t * 4 + index) : t * 2 + index * 2.7);
  g.scale(r, r);
  if (id === 'trail-surf') {
    disk(g, 0, 0, 1, '#046cc6');
    disk(g, 0, 0, 0.83, '#edffff');
    disk(g, 0, 0, 0.65, '#32e1f6');
    disk(g, -0.18, -0.32, 0.31, '#ffffff');
    if (index % 2) disk(g, 0.93, -0.87, 0.38, '#eaffff');
    g.restore();
    return;
  }
  g.beginPath();
  if (id === 'skin-8') {
    g.moveTo(0, -1.2);
    g.bezierCurveTo(1, -0.3, 1.2, 0.94, 0, 1);
    g.bezierCurveTo(-1.08, 0.92, -1.08, -0.25, -0.74, -0.61);
    g.quadraticCurveTo(-0.24, 0.02, 0, -1.2);
  } else if (id === 'bonus-0' || id === 'bonus-8') {
    const w = id === 'bonus-0' ? 0.62 : 0.82;
    g.moveTo(0, -1.1);
    g.lineTo(w, -0.15);
    g.lineTo(w * 0.68, 0.58);
    g.lineTo(0, 1.14);
    g.lineTo(-w, 0.12);
  } else if (id === 'bonus-1') {
    for (const shift of [-0.4, 0.4]) {
      g.moveTo(shift - 0.6, 0.8);
      g.lineTo(shift - 0.25, -0.4);
      g.lineTo(shift + 0.6, -0.8);
      g.lineTo(shift + 0.18, -0.08);
      g.closePath();
    }
  } else if (id === 'bonus-2') {
    for (let j = 0; j < 6; j++) {
      g.rotate(Math.PI / 3);
      g.moveTo(-0.23, 0.75);
      g.lineTo(0, 0.54);
      g.lineTo(0.23, 0.75);
      g.moveTo(0, 0);
      g.lineTo(0, 1);
    }
    g.lineWidth = 0.39;
    g.strokeStyle = '#0874cd';
    g.stroke();
    g.lineWidth = 0.19;
    g.strokeStyle = '#efffff';
    g.stroke();
    g.restore();
    return;
  } else if (id === 'bonus-3') {
    g.moveTo(-0.8, 0.8);
    g.quadraticCurveTo(-1.1, -0.85, 0.95, -0.96);
    g.quadraticCurveTo(1, 0.96, -0.8, 0.8);
  } else if (id === 'bonus-4') {
    g.arc(0, 0, 1, -1.48, 1.24, true);
    g.bezierCurveTo(-0.55, 0.63, -0.75, -0.52, 0.09, -1);
  } else if (id === 'bonus-9') {
    for (let j = 0; j < 4; j++) {
      g.rotate(Math.PI / 2);
      g.moveTo(0, 0);
      g.bezierCurveTo(-1.48, -1.41, 1.48, -1.41, 0, 0);
    }
  } else if (id === 'skin-10' || id === 'bonus-6') {
    g.moveTo(0, -0.77);
    g.bezierCurveTo(-0.71, -1.7, -1.24, 0.05, 0, 1);
    g.bezierCurveTo(1.18, 0.19, 0.94, -1.61, 0, -0.77);
  } else if (id === 'skin-11') {
    g.moveTo(-1, 0.88);
    g.lineTo(-1, 0);
    g.arc(0, 0, 1, Math.PI, tau);
    g.lineTo(1, 0.97);
    g.lineTo(0.47, 0.72);
    g.lineTo(0, 1);
    g.lineTo(-0.5, 0.63);
    g.fillStyle = '#f4d9ff';
    g.fill();
    for (const i of [-1, 1]) disk(g, i * 0.38, 0, 0.17, '#470782');
    g.restore();
    return;
  } else if (id === 'skin-9' || id === 'bonus-7') {
    g.moveTo(0.32, -1.23);
    g.lineTo(-0.65, 0);
    g.lineTo(-0.14, 0);
    g.lineTo(-0.33, 1.14);
    g.lineTo(0.72, -0.17);
    g.lineTo(0.1, -0.17);
  } else {
    if (id === 'bonus-5') g.scale(0.8, 1.18);
    const n = id === 'trail-star' && index % 3 !== 2 ? 5 : 4;
    for (let i = 0; i < n * 2; i++) {
      const a = (Math.PI * i) / n,
        q = i % 2 ? (n === 5 ? 0.48 : 0.3) : 1;
      g.lineTo(q * Math.sin(a), -q * Math.cos(a));
    }
  }
  g.closePath();
  g.lineWidth = 0.155;
  g.strokeStyle = id === 'skin-10' ? '#db318a' : trails[id][0];
  g.stroke();
  g.fillStyle =
    index % 2
      ? trails[id][2]
      : id === 'trail-star'
        ? '#fff354'
        : id === 'skin-10'
          ? '#ff86cc'
          : trails[id][1];
  g.fill();
  if (id === 'skin-8') disk(g, 0, 0.34, 0.44, '#fff375');
  if (id === 'bonus-9') disk(g, 0, 0, 0.27, '#fff89c');
  if (id === 'bonus-3' || id === 'bonus-8' || id === 'bonus-0') {
    g.beginPath();
    if (id === 'bonus-3') {
      g.moveTo(-0.72, 0.72);
      g.lineTo(0.53, -0.57);
    } else {
      g.moveTo(0, -0.98);
      g.lineTo(-0.22, 0);
      g.lineTo(0, 0.8);
    }
    g.strokeStyle = '#f4ffff';
    g.lineWidth = 0.16;
    g.stroke();
  }
  g.restore();
}

/** Sampled in screen-space so that the visual size is stable on near and far courts. */
export function paintContrail(g: G, id: string, path: XY[], width: number, t: number, motion: boolean) {
  const [edge, main, core] = trails[id],
    n = path.length - 1;
  if (n < 2) return;
  const normal: XY[] = path.map((_, i) => {
    const [x, y] = path[Math.max(i - 1, 0)],
      [dx, dy] = path[Math.min(n, i + 1)],
      len = Math.max(0.01, Math.hypot(dx - x, dy - y));
    return [(dy - y) / len, (x - dx) / len];
  });
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const alpha = g.globalAlpha;
  const electric = id === 'skin-9' || id === 'bonus-1' || id === 'bonus-7';
  const swirl = id === 'skin-11' || id === 'bonus-4' || id === 'bonus-9';
  // Reuse the offsets across the five color bands.
  const profile = path.map((_, i) => {
    const u = i / n;
    const wave = electric
      ? Math.asin(Math.sin(u * 32 - t * 4)) * 0.64
      : Math.sin(u * (swirl ? 13 : 7) - t * 6);
    return [Math.sin(u * Math.PI), wave * u, Math.pow(1 - u, 0.79)];
  });
  function ribbon(color: string | CanvasGradient, w: number, opacity: number, lane: number, drift: number) {
    g.beginPath();
    for (let k = 0; k <= 2 * n + 1; k++) {
      const i = k <= n ? k : 2 * n + 1 - k,
        [x, y] = path[i],
        [nx, ny] = normal[i],
        [sway, wave, taper] = profile[i],
        offset = width * (lane * sway + drift * wave + (k <= n ? 1 : -1) * w * taper);
      g.lineTo(x + nx * offset, y + ny * offset);
    }
    g.closePath();
    g.globalAlpha = alpha * opacity;
    g.fillStyle = color;
    g.fill();
  }
  const surf = id === 'trail-surf';
  const weave = swirl ? 0.8 : surf ? 0.64 : electric ? 0.95 : id === 'bonus-3' ? 0.49 : 0.12;
  let spectrum: CanvasGradient | undefined;
  if (id === 'party') {
    spectrum = g.createLinearGradient(path[0][0], path[0][1], path[n][0], path[n][1]);
    ['#fff888', '#ff7937', '#ff3bac', '#826aff', '#00ddff', '#50ff93'].forEach((color, i) =>
      spectrum.addColorStop(i / 5, color),
    );
  }
  ribbon(edge, 1.32, surf ? 0.72 : 0.22, 0, weave);
  ribbon(spectrum || main, 0.92, spectrum ? 0.98 : 0.72, 0, weave);
  ribbon(core, 0.38, 0.92, 0, weave);
  ribbon(main, 0.095, 0.92, -1.24, -weave);
  ribbon(core, 0.083, 0.85, 1.13, -weave);
  if (surf) {
    // Paired crests and foam grow out of the wake. Keep the ball itself unobstructed.
    ribbon(core, 0.17, 0.96, -0.87, 0.72);
    ribbon(main, 0.28, 0.9, 0.94, -0.71);
    ribbon(core, 0.15, 0.98, 1.22, -0.71);
  }
  const count = motion ? 9 : 3;
  for (let j = 0; j < count; j++) {
    const u = (j / count + t * 0.87) % 1,
      i = Math.min(n - 1, Math.floor(u * n)),
      k = u * n - i;
    const [x, y] = path[i],
      [dx, dy] = path[i + 1],
      [nx, ny] = normal[i];
    const spread = (j % 2 ? 1 : -1) * width * (0.85 + 0.64 * Math.sin(j * 9 + t * 2) + 0.78 * u);
    g.save();
    g.translate(x + (dx - x) * k + nx * spread, y + (dy - y) * k + ny * spread);
    g.globalAlpha = alpha * Math.min(1, u * 8, (1 - u) * 5);
    trailChip(g, id, width * (0.33 + (j % 3) * 0.14), t, j);
    g.restore();
  }
  g.restore();
}

export function shotTrail(g: G, s: CourtFrame, proj: (x: number, z: number, h?: number) => number[]) {
  const id = cosmeticTrail(s);
  if (!id) return;
  const b = s.ball,
    limit = b.bounced ? 128 : 238;
  const [x0, y0, scale] = proj(b.x, b.z, Math.max(0.18, b.h));
  const sample: XY[] = [[x0, y0]],
    dist = [0];
  let len = 0;
  for (const [x, z, h, , stamp] of s.trail) {
    if (b.bounced && stamp < s.lastDrop) break;
    const [px, py] = proj(x, z, Math.max(0.18, h)),
      [ax, ay] = sample[sample.length - 1];
    const step = Math.hypot(px - ax, py - ay);
    if (step < 0.2) continue;
    const r = Math.min(1, (limit - len) / step);
    sample.push([ax + (px - ax) * r, ay + (py - ay) * r]);
    len += step * r;
    dist.push(len);
    if (r < 1 || len >= limit) break;
  }
  if (len < 6) return;
  const [x1, y1] = sample[sample.length - 1],
    segments = Math.max(7, Math.ceil(len / 7));
  const side = b.tx < b.sx ? -1 : 1,
    path: XY[] = [];
  let j = 1;
  for (let k = 0; k <= segments; k++) {
    const u = k / segments,
      at = u * len;
    while (j < sample.length - 1 && dist[j] < at) j++;
    const mix = (at - dist[j - 1]) / (dist[j] - dist[j - 1]),
      [x, y] = sample[j - 1],
      [dx, dy] = sample[j];
    const bend = side * 0.78 * u * u * (1 - u);
    path.push([x + mix * (dx - x) + (y1 - y0) * bend, y + mix * (dy - y) - (x1 - x0) * bend]);
  }
  paintContrail(
    g,
    id,
    path,
    Math.max(15, Math.min(27, scale * 0.398)) * Math.min(1, len / 48),
    s.motionOK ? s.time : 0,
    s.motionOK,
  );
}
