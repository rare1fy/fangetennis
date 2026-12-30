import { tourSeries } from '../core/m1Cosmetics';
import type { CourtFrame } from '../present/state';

type G = CanvasRenderingContext2D;
type XY = [number, number];
const tau = Math.PI * 2;
const trails = {
  'trail-tide': ['#1047bd', '#00dfef', '#eaffff'],
  'trail-surf': ['#0554c4', '#08e9eb', '#f4ffff'],
  party: ['#ff39a2', '#00e5ff', '#fff275'],
  'trail-butterfly': ['#491287', '#ec5cff', '#61faff'],
  'trail-music': ['#1b347e', '#36ffce', '#ffef5c'],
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

const seriesBalls = new Map(tourSeries.map(theme => ['ball-' + theme.key, theme]));

// Keep the ball stamp and the frame ornaments legible at inventory scale.
// The same silhouette is printed in white on the ball and enamel on the frame.
export function seriesEmblem(g: G, key: string, edge: string, fill: string | CanvasGradient, accent: string) {
  g.beginPath();
  if (key === 'bolt') {
    g.moveTo(.29, -.51);
    g.lineTo(-.11, -.45);
    g.lineTo(-.39, .09);
    g.lineTo(-.07, .07);
    g.lineTo(-.23, .55);
    g.lineTo(.39, -.12);
    g.lineTo(.08, -.1);
  } else if (key === 'moon') {
    g.arc(0, 0, .46, -1.2, .36, true);
    g.bezierCurveTo(.05, .25, -.14, -.19, .167, -.429);
  } else if (key === 'leaf') {
    g.moveTo(.39, -.41);
    g.bezierCurveTo(.01, -.32, -.53, -.36, -.29, .25);
    g.bezierCurveTo(.25, .52, .39, .08, .39, -.41);
  } else if (key === 'wave') {
    g.moveTo(-.49, .15);
    g.bezierCurveTo(-.18, .05, -.36, -.51, .16, -.41);
    g.quadraticCurveTo(.44, -.36, .37, -.06);
    g.bezierCurveTo(.04, -.33, -.03, .27, .5, .09);
    g.quadraticCurveTo(.11, .61, -.49, .15);
  } else if (key === 'bloom') {
    g.moveTo(-.147, -.202);
    for (let i = 0; i < 5; i++) {
      g.bezierCurveTo(-.27, -.56, .27, -.56, .147, -.202);
      g.rotate(tau / 5);
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = i * tau / 10, r = i % 2 ? .26 : .49;
      g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
  }
  g.closePath();
  g.strokeStyle = edge;
  g.lineJoin = 'round';
  g.lineWidth = .112;
  g.stroke();
  g.fillStyle = fill;
  g.fill();
  if (key === 'leaf' || key === 'wave') {
    g.beginPath();
    if (key === 'leaf') {
      g.moveTo(-.31, .33);
      g.quadraticCurveTo(-.24, .12, .15, -.16);
    } else {
      g.moveTo(-.26, .09);
      g.quadraticCurveTo(-.03, .1, .04, .21);
    }
    g.lineWidth = .081;
    g.lineCap = 'round';
    g.strokeStyle = accent;
    g.stroke();
  } else if (key === 'bloom') {
    disk(g, 0, 0, .161, edge);
    disk(g, 0, 0, .118, '#ffd534');
  } else if (key === 'moon') {
    disk(g, .31, -.25, .086, accent);
  }
}

/** Same paint in the shop and the match, in units of the ball radius. */
export function iceFelt(g: G, id: string, t: number, spin = 0) {
  const aurora = id === 'skin-7';
  const peach = id === 'ball-peach', sun = id === 'ball-sun';
  const theme = seriesBalls.get(id);
  const edge = theme ? theme.colors[3] : peach ? '#951454' : sun ? '#a7410b' : aurora ? '#421d90' : '#092e74';
  const seam = theme ? theme.colors[2] : peach ? '#d41b60' : sun ? '#e26410' : aurora ? '#5533be' : '#1353c6';
  g.save();
  const glow = g.createRadialGradient(-0.37, -0.56, 0.05, -0.12, -0.22, 1.24);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.38, theme ? theme.colors[0] : peach ? '#ffb7df' : sun ? '#fff56e' : aurora ? '#c1fffa' : '#62edff');
  glow.addColorStop(0.7, theme ? theme.colors[1] : peach ? '#ff4b94' : sun ? '#ffa900' : aurora ? '#5284ff' : '#1998fb');
  glow.addColorStop(1, theme ? theme.colors[2] : peach ? '#c1125a' : sun ? '#fc4a00' : aurora ? '#8211c7' : '#0640b3');
  disk(g, 0, 0, 1.05, '#f4feff');
  disk(g, 0, 0, 0.97, glow);
  g.save();
  g.clip();
  g.rotate(-0.62 + t * (spin < 0 ? -1 : 1) * (3.7 + Math.min(3, Math.abs(spin || 0))));
  if (aurora) {
    // Polar light sweeps behind the two glints.
    for (const band of [-1, 1]) {
      g.beginPath();
      g.moveTo(-.86, band * .49);
      g.bezierCurveTo(-.4, band * .84, .13, band * .08, .9, band * .43);
      g.bezierCurveTo(.19, band * .32, -.27, band * 1.06, -.86, band * .49);
      g.fillStyle = band < 0 ? '#67ffe9' : '#ff9efa';
      g.fill();
    }
  } else if (!peach && !theme) for (let i = 0; i < 12; i++) {
    g.rotate(tau / 12);
    g.beginPath();
    g.moveTo(0, -0.98);
    g.lineTo(0.48, -0.849);
    g.lineTo(i % 2 ? 0.36 : 0.09, -0.4);
    g.closePath();
    g.fillStyle = i % 2 ? '#f3ffff67' : sun ? '#fff25775' : '#2269ea38';
    g.fill();
  }
  g.beginPath();
  for (const side of [-1, 1]) {
    const d = (sun || peach ? .08 : .025) * Math.sin(6 * t);
    g.moveTo(side * 1.12 + d, -0.71);
    g.bezierCurveTo(side * 0.38 + d, -0.68, side * 0.38 + d, 0.68, side * 1.12 + d, 0.71);
  }
  g.strokeStyle = seam;
  g.lineWidth = 0.235;
  g.stroke();
  g.strokeStyle = aurora ? '#ffe662' : '#fcffff';
  g.lineWidth = 0.15;
  g.stroke();
  g.beginPath();
  if (theme) {
    g.rotate(.62);
    g.scale(.82, .82);
    seriesEmblem(g, theme.key, edge, '#fffceb', edge);
  }
  else if (peach) {
    g.moveTo(0, -.19);
    g.bezierCurveTo(.28, -.55, .65, -.06, 0, .39);
    g.bezierCurveTo(-.65, -.06, -.28, -.55, 0, -.19);
    g.fillStyle = '#fff9f3';
    g.fill();
  } else if (sun) {
    disk(g, 0, 0, .23, '#fffef2');
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      g.rotate(tau / 8);
      g.moveTo(0, -.36);
      g.lineTo(0, -.49);
    }
  } else if (aurora) {
    g.rotate(.62);
    for (const [x, y, r] of [[-.085, .04, .4], [.224, -.246, .138]]) {
      g.moveTo(x, y - r);
      g.quadraticCurveTo(x + r * .12, y - r * .16, x + r * .8, y);
      g.quadraticCurveTo(x + r * .12, y + r * .16, x, y + r);
      g.quadraticCurveTo(x - r * .12, y + r * .16, x - r * .8, y);
      g.quadraticCurveTo(x - r * .12, y - r * .16, x, y - r);
    }
    g.fillStyle = '#fff6ad';
    g.fill();
  } else for (let i = 0; i < 6; i++) {
    g.rotate(tau / 6);
    g.moveTo(0, 0);
    g.lineTo(0, 0.42);
    g.moveTo(-0.105, 0.31);
    g.lineTo(0, 0.21);
    g.lineTo(0.105, 0.31);
  }
  if (!theme) {
    g.lineWidth = peach || sun ? .13 : .154;
    if (!peach && !sun) g.lineJoin = 'round';
    g.strokeStyle = edge;
    g.stroke();
    g.lineWidth = aurora ? .054 : peach || sun ? .071 : .088;
    g.strokeStyle = 'white';
    g.stroke();
  }
  g.restore();
  g.beginPath();
  g.arc(0, 0, 0.95, 0, tau);
  g.lineWidth = 0.1;
  g.strokeStyle = edge;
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
    id === 'trail-music' || id === 'trail-butterfly' || id === 'skin-11' || id === 'skin-8' || id === 'bonus-6' || id === 'bonus-1' || id === 'bonus-7';
  g.rotate(upright ? 0.28 * Math.sin(t * 4 + index) : t * 2 + index * 2.7);
  g.scale(r, r);
  if (id === 'trail-butterfly') {
    const tint = index % 2 ? '#64fffa' : '#ff81f3';
    g.scale(.95 + .26 * Math.sin(t * 9 + index), 1);
    for (const d of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, -.18);
      g.bezierCurveTo(d * 1.37, -1.94, d * 1.54, -.07, d * .66, .07);
      g.bezierCurveTo(d * 1.32, .98, d * .18, 1.14, 0, .31);
      g.closePath();
      g.lineWidth = .19;
      g.strokeStyle = '#571196';
      g.stroke();
      g.fillStyle = tint;
      g.fill();
      disk(g, d * .66, -.44, .15, '#fff7ff');
    }
    disk(g, 0, -.14, .19, '#fff87b');
    disk(g, 0, .19, .16, '#ffca1a');
    g.restore();
    return;
  }
  if (id === 'trail-music') {
    for (const border of [true, false]) {
      const color = border ? '#142778' : index % 2 ? '#fff471' : '#3effde';
      g.beginPath();
      g.moveTo(-.44, .67);
      g.lineTo(-.44, -.58);
      g.lineTo(.8, -.98);
      g.lineTo(.8, .31);
      g.lineJoin = 'round';
      g.lineWidth = border ? .54 : .29;
      g.strokeStyle = color;
      g.stroke();
      disk(g, -.71, .67, border ? .52 : .37, color);
      disk(g, .53, .31, border ? .52 : .37, color);
    }
    g.restore();
    return;
  }
  if (id === 'trail-tide') {
    if (index % 4 === 0) {
      g.beginPath();
      g.moveTo(0, -1.3);
      for (let j=0; j<4; j++) {
        g.quadraticCurveTo(.14,-.16,1.3,0);
        g.rotate(Math.PI/2);
      }
      g.lineWidth=.27;
      g.strokeStyle='#cb7607';
      g.stroke();
      g.fillStyle='#ffdf37';
      g.fill();
      disk(g,0,0,.24,'#fff7cc');
    } else {
      disk(g,0,0,.61,'#ffffff');
      disk(g,.08,.09,.41,'#91f7ff');
      disk(g,-.73,-.45,.23,'#eaffff');
    }
    g.restore();
    return;
  }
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
  const tide = id === 'trail-tide';
  const swirl = tide || id === 'trail-butterfly' || id === 'trail-music' || id === 'skin-11' || id === 'bonus-4' || id === 'bonus-9';
  // Reuse the offsets across the five color bands.
  const profile = path.map((_, i) => {
    const u = i / n;
    const wave = electric
      ? Math.asin(Math.sin(u * 32 - t * 4)) * 0.64
      : Math.sin(u * (swirl ? 13 : 7) - t * 6);
    // Let every strand meet the same tip. Tail sway that grows with u
    // makes short, fast returns look like hooks.
    const envelope = Math.sin(u * Math.PI);
    return [envelope, wave * envelope, Math.pow(1 - u, 1.03)];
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
  const weave = electric ? 0.4 : swirl ? 0.23 : surf ? 0.17 : 0.08;
  let spectrum: CanvasGradient | undefined;
  if (id === 'party') {
    spectrum = g.createLinearGradient(path[0][0], path[0][1], path[n][0], path[n][1]);
    ['#fff888', '#ff7937', '#ff3bac', '#826aff', '#00ddff', '#50ff93'].forEach((color, i) =>
      spectrum.addColorStop(i / 5, color),
    );
  }
  ribbon(edge, 1.15, surf || tide ? 0.72 : 0.22, 0, weave);
  ribbon(spectrum || main, 0.85, spectrum ? 0.98 : 0.72, 0, weave);
  ribbon(core, 0.3, 0.92, 0, weave);
  ribbon(main, 0.095, 0.92, -0.93, -weave);
  ribbon(core, 0.083, 0.85, 0.87, -weave);
  if (tide) {
    ribbon('#19baff',.38,.92,.77,-.34);
    ribbon(core,.135,.95,.98,-.34);
  }
  if (surf) {
    // Paired crests and foam grow out of the wake. Keep the ball itself unobstructed.
    ribbon(core, 0.17, 0.96, -0.72, 0.26);
    ribbon(main, 0.28, 0.9, 0.8, -0.31);
    ribbon(core, 0.15, 0.98, 1.03, -0.31);
  }
  const count = motion ? 5 : 3;
  for (let j = 0; j < count; j++) {
    const u = (j / count + t * 0.87) % 1,
      i = Math.min(n - 1, Math.floor(u * n)),
      k = u * n - i;
    const [x, y] = path[i],
      [dx, dy] = path[i + 1],
      [nx, ny] = normal[i];
    const spread = (j % 2 ? 1 : -1) * width * (0.85 + 0.27 * Math.sin(j * 9 + t * 2) + 0.54 * Math.sin(Math.PI * u));
    g.save();
    g.translate(x + (dx - x) * k + nx * spread, y + (dy - y) * k + ny * spread);
    g.globalAlpha = alpha * Math.min(1, u * 6, (1 - u) * 3);
    trailChip(g, id, width * (0.39 + (j % 3) * 0.12) * (1 - 0.44 * u), t, j);
    g.restore();
  }
  g.restore();
}

export function shotTrail(g: G, s: CourtFrame, proj: (x: number, z: number, h?: number) => number[]) {
  const id = cosmeticTrail(s);
  if (!id) return;
  const b = s.ball;
  const [x0, y0, scale] = proj(b.x, b.z, Math.max(0.18, b.h));
  const radius = Math.max(15, Math.min(27, scale * 0.398));
  // In screen units, the wake is at most three ball diameters. Also trim
  // history by simulation time so a slow ball cannot drag a stale arc.
  const limit = b.bounced ? radius * 3.8 : Math.min(144, radius * 6.2);
  const cutoff = b.bounced ? Math.max(s.lastDrop, s.time - 0.095) : s.time - 0.16;
  const sample: XY[] = [[x0, y0]], dist = [0];
  let len = 0, prevTime = s.time;
  for (const [x, z, h, , stamp] of s.trail) {
    if (b.bounced && stamp < s.lastDrop) break;
    const [px, py] = proj(x, z, Math.max(0.18, h)),
      [ax, ay] = sample[sample.length - 1];
    const dx = px - ax, dy = py - ay;
    const step = Math.hypot(dx, dy);
    if (step < 0.2) continue;
    // A reversal in screen space (e.g. at the apex) would fold the ribbon
    // back across the ball. Only draw the visible side of that turn.
    if (len > 0 && dx * (ax - x0) + dy * (ay - y0) <= 0) break;
    const valid = stamp < cutoff ? (prevTime - cutoff) / (prevTime - stamp) : 1;
    const r = Math.min(valid, (limit - len) / step);
    if (!(r > 0)) break;
    sample.push([ax + dx * r, ay + dy * r]);
    len += step * r;
    dist.push(len);
    if (r < 1 || len >= limit) break;
    prevTime = stamp;
  }
  if (len < 6) return;
  const segments = Math.max(7, Math.ceil(len / 7)), path: XY[] = [];
  let j = 1;
  for (let k = 0; k <= segments; k++) {
    const at = k / segments * len;
    while (j < sample.length - 1 && dist[j] < at) j++;
    const mix = (at - dist[j - 1]) / (dist[j] - dist[j - 1]),
      [x, y] = sample[j - 1], [dx, dy] = sample[j];
    path.push([x + mix * (dx - x), y + mix * (dy - y)]);
  }
  // Smooth spacing noise with a symmetric three-sample filter. Preserve
  // both endpoints and actual spin, without using the intended target.
  let px = x0, py = y0;
  for (let k = 1; k < segments; k++) {
    const point = path[k], next = path[k + 1];
    const x = point[0], y = point[1];
    point[0] = (px + 2 * x + next[0]) * 0.25;
    point[1] = (py + 2 * y + next[1]) * 0.25;
    px = x; py = y;
  }
  paintContrail(g, id, path, Math.min(radius * 0.76, len * 0.21), s.motionOK ? s.time : 0, s.motionOK);
}
