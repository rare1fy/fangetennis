import type { Paint } from './paint';

// Hand-drawn enamel ornaments. A 100-unit ring has a clear centre and a
// 124-unit safe box shared by the shop, records, profile and lobby.
export function glint(p: Paint, x: number, y: number, r: number) {
  const g = p.g;
  g.beginPath();
  g.moveTo(x, y - r);
  for (const [a, b] of [
    [0.8, 0],
    [0, 1],
    [-0.8, 0],
    [0, -1],
  ])
    g.quadraticCurveTo(x, y, x + a * r, y + b * r);
  p.finish('#fffef3');
}

export function portraitFrame(p: Paint, key: string, colors: string[], cx: number, cy: number, size: number) {
  const [light, mid, deep, edge] = colors;
  const g = p.g;
  g.save();
  g.translate(cx, cy);
  g.scale(size / 100, size / 100);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const fine = size > 130;
  function place(x: number, y: number, scale: number, angle = 0, mirror = 1) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(scale * mirror, scale);
  }
  function sweep(
    color: string,
    weight: number,
    x: number,
    y: number,
    a: number,
    b: number,
    u: number,
    v: number,
  ) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(a, b, u, v);
    g.strokeStyle = color;
    g.lineWidth = weight;
    g.stroke();
  }
  function arc(r: number, a: number, b: number, color: string, w: number) {
    g.beginPath();
    g.arc(0, 0, r, a, b);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  // Dark inset, chrome edges, broad enamel bevel and two reflected bands.
  const rim = (r: number, w: number, ...stops: string[]) =>
    p.circle(0, 0, r, '#0000', stops.length > 1 ? p.grad(-26, -46, 22, 47, ...stops) : stops[0], w);
  rim(48, 14.5, edge);
  rim(48.6, 11.3, '#ffffd5', light, mid, deep, light, deep);
  rim(48, 8.3, mid, light, '#ffffff', mid, deep, light, mid);
  rim(43.9, 2.1, '#fff9be', '#ee9936', '#fffdd4', '#fff496');
  arc(51.8, -2.63, -1.33, '#ffffffeb', 2.3);
  arc(51.8, -1.23, -1.09, '#ffffffeb', 2.3);
  arc(46.1, 1.43, 2.43, '#ffffffa6', 1.3);
  arc(51.6, 0.03, 0.23, light, 2.4);

  function leaf(x: number, y: number, scale: number, turn: number, mirror = 1) {
    place(x, y, scale, turn, mirror);
    g.beginPath();
    g.moveTo(-14, 11);
    g.bezierCurveTo(-19, -8, 6, -16, 17, -12);
    g.bezierCurveTo(10, -3, 15, 19, -14, 11);
    p.finish(p.grad(-5, -12, 4, 11, '#f9ff7b', '#a8f724', '#12bd56', '#087b56'), '#064e45', 2.1);
    g.beginPath();
    g.moveTo(-14, 11);
    g.quadraticCurveTo(-1, -6, 15, -11);
    g.quadraticCurveTo(0, 3, -14, 11);
    p.finish('#11773c');
    sweep('#f5ff84', 1.3, -12, 7, 1, -7, 13, -10);
    sweep('#ffffff9c', 1.8, -11, -1, -6, -8, 5, -10);
    if (fine) {
      sweep('#27a740', 1, -4, 1, -2, -3, -2, -6);
      sweep('#afe962', 1, -4, 4, 0, 5, 5, 2);
    }
    g.restore();
  }
  function blossom(x: number, y: number, scale: number, turn: number) {
    place(x, y, scale, turn);
    const petal = p.grad(-3, -20, 1, 0, '#fffafc', '#ffbde8', '#ff629f', '#d41476');
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(0, 1);
      g.bezierCurveTo(-6, -3, -12, -13, -5, -18);
      g.quadraticCurveTo(-2, -20, 0, -16);
      g.bezierCurveTo(7, -24, 15, -8, 0, 1);
      p.finish(petal, '#aa1c68', 1.35);
      sweep('#ffffffce', 1.8, -6, -12, -6, -15, -4, -16);
      sweep('#ffdfed', 1.1, 1, -4, 5, -7, 5, -10);
      g.rotate(Math.PI * 0.4);
    }
    p.circle(0, 0, 5.4, '#d62072');
    for (let i = 0; i < 7; i++) {
      sweep('#ffe585', 1, 0, 0, 1, -4, 0, -6);
      p.circle(0, -6.6, 1.35, '#fff58c');
      g.rotate((2 * Math.PI) / 7);
    }
    p.circle(0, 0, 4, p.grad(0, -4, 0, 4, '#fffb7c', '#ffbf16', '#ff7316'), '#bb4610', 1);
    p.circle(-1, -1.4, 1.45, '#fffde2');
    g.restore();
  }
  function bolt(x: number, y: number, scale: number, turn: number) {
    place(x, y, scale, turn);
    p.shape(
      [
        [-7, -20],
        [13, -21],
        [4, -7],
        [15, -8],
        [-11, 22],
        [-5, 5],
        [-16, 6],
      ],
      p.grad(-8, -21, 7, 18, '#fff689', '#ffe920', '#ff9f00', '#ffeb28'),
      '#882508',
      2.8,
    );
    p.shape(
      [
        [-7, -20],
        [13, -21],
        [7, -17],
        [-5, -16],
        [-16, 6],
      ],
      '#ffffcb',
    );
    p.shape(
      [
        [13, -21],
        [4, -7],
        [-1, -4],
        [7, -17],
      ],
      '#ff9000',
    );
    p.shape(
      [
        [-16, 6],
        [-9, 2],
        [-1, 2],
        [-5, 5],
      ],
      '#ff8600',
    );
    p.shape(
      [
        [-11, 22],
        [6, -3],
        [15, -8],
      ],
      '#f67200',
    );
    p.shape(
      [
        [-11, 22],
        [-5, 5],
        [-1, 2],
      ],
      '#fffdb0',
    );
    p.shape(
      [
        [-1, -4],
        [4, -7],
        [15, -8],
        [6, -3],
      ],
      '#ffffb4',
    );
    sweep('#ffffff', 1.5, -9, -10, -8, -12, -6, -16);
    g.restore();
  }
  function droplet(x: number, y: number, r: number) {
    const shine = g.createRadialGradient(x - r * 0.33, y - r * 0.45, 0, x, y, r);
    ['#fff', '#84feff', '#32cdfb', '#1482d0', '#92ffff'].forEach((c, i) => shine.addColorStop(i / 4, c));
    p.circle(x, y, r, shine, '#164b94', Math.min(r * 0.27, 1.3));
    p.circle(x - r * 0.32, y - r * 0.35, r * 0.33, '#fff');
  }
  function crest(x: number, y: number, scale: number, turn: number, mirror = 1) {
    place(x, y, scale, turn, mirror);
    g.beginPath();
    g.moveTo(33, 8);
    g.bezierCurveTo(12, 24, -18, 24, -21, 0);
    g.bezierCurveTo(-25, -24, 6, -26, 4, -10);
    g.bezierCurveTo(3, -4, -6, -10, -5, -3);
    g.bezierCurveTo(-4, 8, 19, 12, 33, 8);
    p.finish(p.grad(0, -18, 0, 19, '#ddffff', '#2af4ff', '#10aeff', '#1678f2', '#92ffff'), edge, 2.15);
    g.beginPath();
    g.moveTo(-17, 3);
    g.bezierCurveTo(-22, -9, -8, -23, 2, -11);
    g.bezierCurveTo(-8, -16, -17, -3, -12, 11);
    p.finish('#ffffff');
    g.beginPath();
    g.moveTo(-10, -3);
    g.bezierCurveTo(-11, 6, 4, 17, 26, 11);
    g.bezierCurveTo(12, 20, -15, 14, -10, -3);
    p.finish('#75ffff');
    sweep('#fff', 1.6, -2, 7, 6, 12, 17, 11);
    g.restore();
  }
  function star(x: number, y: number, scale: number, turn: number) {
    place(x, y, scale, turn);
    const tips: [number, number][] = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 10.5 : 20;
      return [r * Math.sin((i * Math.PI) / 5), -r * Math.cos((i * Math.PI) / 5)];
    });
    p.shape(tips, p.grad(0, -18, 1, 18, '#ffffbb', '#ffe123', '#ffac0d'), '#87401f', 3.2);
    for (let i = 0; i < 10; i++) {
      p.shape([[0, 0], tips[i], tips[(i + 1) % 10]], i % 2 ? '#fff6a08c' : '#ff8f0061');
    }
    g.scale(0.71, 0.71);
    p.shape(tips, p.grad(0, -17, 0, 18, '#fffef2', '#fff74f', '#ffc715'));
    g.restore();
  }

  if (key === 'bolt') {
    for (const sign of [-1, 1]) {
      place(0, 0, 1, 0, sign);
      p.shape(
        [
          [10, 44],
          [32, 37],
          [57, 14],
          [53, 34],
          [43, 42],
          [48, 42],
          [18, 55],
        ],
        p.grad(34, 18, 42, 54, '#fffdb9', '#ffb508', '#ff8121', '#f84c0a'),
        edge,
        2,
      );
      p.shape(
        [
          [16, 45],
          [31, 40],
          [53, 21],
          [46, 35],
          [33, 43],
          [39, 43],
          [16, 51],
        ],
        p.grad(33, 32, 33, 51, '#fffacc', '#fff348', '#fb9c00'),
      );
      sweep('#fff9c6', 1.5, 26, 44, 43, 36, 49, 26);
      g.restore();
    }
    bolt(-41, -26, 1.03, 0.12);
    bolt(45, 10, 0.84, 0.19);
    star(0, 49, 0.57, 0);
    glint(p, -49, -40, 6);
    glint(p, 30, -39, 5);
  } else if (key === 'bloom') {
    leaf(-18, -48, 0.81, 0.51);
    leaf(48, 15, 0.75, -0.56);
    leaf(15, 47, 0.83, 0.68);
    blossom(-35, -35, 1.03, -0.22);
    blossom(38, 34, 1.08, 0.28);
    blossom(-49, -10, 0.55, 0.15);
    glint(p, 32, -37, 6);
    glint(p, -17, 45, 4);
  } else if (key === 'wave') {
    crest(40, 24, 0.79, -0.68, -1);
    crest(-36, 29, 0.98, 0.34);
    crest(-6, 47, 0.63, -0.18, -1);
    for (const [x, y, r] of [
      [-53, 1, 6],
      [-44, -9, 3],
      [50, -9, 6.8],
      [44, -23, 4],
      [-24, 9, 2.3],
    ])
      droplet(x, y, r);
    glint(p, -29, -39, 6);
  } else if (key === 'moon') {
    place(-33, -35, 1, 0.05);
    g.beginPath();
    g.arc(0, 0, 22, -1.21, 0.42, true);
    g.bezierCurveTo(-2, 13, -10, -10, 7.77, -20.58);
    p.finish(p.grad(-6, -21, 3, 22, '#fffbc0', '#ffe72c', '#ffab08', '#f9840a'), edge, 2.3);
    g.beginPath();
    g.moveTo(20, 9);
    g.bezierCurveTo(-3, 32, -31, 4, 3, -18);
    g.bezierCurveTo(-10, -8, -3, 13, 20, 9);
    p.finish('#ffae11');
    sweep('#fffde7', 2.7, -18, -2, -16, -14, -4, -17);
    sweep('#ffe54e', 2, -12, 15, -1, 24, 13, 14);
    star(10, -8, 0.5, 0.11);
    g.restore();
    for (const [x, y, r] of [
      [8, -49, 2.6],
      [24, -42, 1.75],
      [37, -33, 1.3],
      [44, -20, 2],
      [-48, 7, 2],
      [-43, 24, 1.6],
    ]) {
      p.circle(x, y, r, '#fff78a');
    }
    star(39, 34, 0.91, 0.14);
    star(13, 48, 0.51, -0.2);
    star(48, 10, 0.48, 0.22);
    glint(p, 28, 23, 5);
  } else if (key === 'leaf') {
    for (const sign of [-1, 1]) {
      leaf(sign * 45, 16, 1, -0.43 * sign, sign);
      leaf(sign * 32, 38, 1.05, 0.59 * sign, sign);
      leaf(sign * 11, -46, 0.88, 0.02 * sign, sign);
      droplet(sign * 47, -8, 4);
    }
    droplet(-19, 45, 5.6);
    droplet(21, 46, 4.6);
    droplet(0, -44, 4.4);
    glint(p, 33, -36, 5);
  } else {
    g.beginPath();
    g.moveTo(-50, -24);
    g.bezierCurveTo(-44, 23, -6, 54, 44, 16);
    g.bezierCurveTo(11, 72, -57, 50, -50, -24);
    p.finish(p.grad(-42, 0, 32, 35, '#ff4720', '#ffb700', '#ffffa7'), edge, 2.5);
    g.beginPath();
    g.moveTo(-46, -5);
    g.bezierCurveTo(-43, 31, -3, 48, 36, 25);
    g.bezierCurveTo(-8, 60, -46, 23, -46, -5);
    p.finish('#fff9de');
    sweep('#ffb42d', 2, -33, 40, -11, 61, 28, 44);
    star(43, 29, 0.94, 0.14);
    star(-36, -32, 0.73, -0.32);
    star(-14, -49, 0.45, 0.1);
    glint(p, -44, -41, 5);
    glint(p, 28, 20, 6);
  }
  g.restore();
}
