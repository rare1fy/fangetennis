// Spine 4.2 weighted-mesh illustrations. The export and the in-game player
// consume these same bones and linear keyframes. No second character atlas.
const scripts = [
  // time, shift, sink, torso, nod, lower grip, free arm, shut eyes
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.16, 4, -4, 1, 2, -2, 0, 0.2],
    [0.47, 12, 29, 3, 5, 7, 0, 1],
    [0.67, 9, 23, 2, 3, 5, 0, 1],
    [0.92, 11, 26, 2.6, 5, 6, 0, 0.92],
    [1.35, 8, 19, 2, 2, 4, 0, 0.32],
    [1.56, 4, 17, 1, -2, 3, 0, 0.08],
    [1.8, 9, 19, 2, 2, 4, 0, 0.12],
    [2.5, 8, 17, 2, 2, 4, 0, 0.1],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.12, -4, -3, -1, -2, 2, -3, 0],
    [0.32, -9, 15, -2, -5, -6, 7, 1],
    [0.59, 4, 18, 1, 4, -7, 9, 0.14],
    [0.81, -6, 15, -1, -3, -6, 6, 0.25],
    [1.1, 0, 16, 1, 2, -7, 9, 0.94],
    [1.55, -3, 14, -1, -2, -5, 7, 0.2],
    [2.5, -4, 12, -1, -2, -5, 6, 0.15],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.24, 1, 1, 0, 0, -1, 1, 0.1],
    [0.53, 1, 10, 0, 2, -3, 4, 1],
    [0.96, 4, 22, 1, 4, -6, 8, 1],
    [1.32, 5, 23, 1, 4, -6, 8, 1],
    [1.8, 3, 15, 0.5, 2, -5, 7, 0.52],
    [2.5, 2, 13, 0.5, 1, -4, 6, 0.24],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.15, -1, -7, -1, -2, 2, -4, 0.03],
    [0.44, -11, 30, -3, -5, -7, 7, 1],
    [0.63, -7, 21, -2, -3, -4, 4, 0.73],
    [0.84, -11, 26, -3, -5, -6, 7, 1],
    [1.26, -8, 23, -2, -4, -5, 6, 0.35],
    [1.47, -6, 17, -2, -3, -5, 5, 1],
    [1.68, -8, 21, -2, -4, -6, 7, 0.28],
    [2.5, -8, 18, -2, -3, -5, 6, 0.22],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.25, 0, 2, 0, 1, -1, 0, 0.05],
    [0.64, 7, 11, 2, 5, -3, 5, 0.9],
    [0.94, 9, 13, 2, 6, -5, 7, 0.94],
    [1.28, 6, 12, 1, 3, -5, 8, 0.24],
    [1.59, 1, 10, -1, -4, -4, 7, 0.15],
    [2.5, 0, 9, -1, -3, -4, 6, 0.12],
  ],
  [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0.23, 6, 6, 1, 2, -2, 2, 0.5],
    [0.5, 8, 23, 2, 4, -6, 8, 1],
    [0.92, 6, 20, 2, 3, -5, 8, 1],
    [1.26, 2, 13, 0.5, 0, -4, 5, 0.25],
    [1.53, -5, 3, -1, -3, -2, 2, 0.04],
    [1.81, -3, 8, -1, -2, -3, 4, 0.1],
    [2.5, -3, 8, -1, -2, -3, 4, 0.1],
  ],
];
const mouths = [
  [309, 313, 32, -0.25],
  [373, 255, 27, 0.04],
  [328, 263, 24, 0.02],
  [354, 278, 22, 0.055],
  [323, 293, 22, 0.17],
  [265, 290, 22, 0.135],
];
export const defeatNames = [
  '赤焰 · 咬牙压拍',
  '雷影 · 摇头叹气',
  '霜月 · 闭目垂首',
  '风铃 · 泄气轻颤',
  '夜瞳 · 偏头收势',
  '星璃 · 低头再振作',
];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ease(a: number, b: number, v: number) {
  const f = clamp((v - a) / (b - a));
  return f * f * (3 - 2 * f);
}
const r = (x: number) => Math.round(x * 10000) / 10000;
const rad = Math.PI / 180;
export function makeDefeat(id: number, rig: { neck: number[]; grip: number[]; free: number[] }) {
  const [nx, ny] = rig.neck,
    [gx, gy] = rig.grip,
    [fx, fy] = rig.free,
    [mx, my, radius, slope] = mouths[id];
  const anchors = [
    [310, 845],
    [320, 477],
    [nx, ny],
    [gx, gy],
    [fx || gx, fy || gy],
    [nx, 140],
    [mx, my],
    [mx, my],
    [nx, ny],
  ];
  const names = ['root', 'chest', 'neck', 'grip', 'hand', 'hair', 'lip', 'corner', 'eyelids'];
  const parents = [-1, 0, 1, 1, 1, 2, 2, 2, 2];
  const bones = anchors.map(([x, y], i) => {
    const parent = parents[i];
    return i
      ? { name: names[i], parent: names[parent], x: x - anchors[parent][0], y: anchors[parent][1] - y }
      : { name: 'root', x: 0, y: 0 };
  });
  const frames = (rows: number[][]) => {
    const tracks: any = {};
    function key(i: number, time: number, x: number, y: number, angle = 0) {
      const t = (tracks[names[i]] ??= { translate: [], rotate: [] });
      t.translate.push({ time, x: r(x), y: r(-y) });
      t.rotate.push({ time, value: r(-angle) });
    }
    // A short delayed response at the tips, never move the shoe roots.
    let prev = rows[0];
    for (const row of rows) {
      const [time, dx, dy, lean, head, grip, hand, blink] = row;
      key(1, time, dx, dy, lean);
      key(2, time, 0, dy * 0.32, head);
      key(3, time, id === 0 ? -grip * 0.48 : 0, Math.abs(grip) * 2.12, grip);
      key(4, time, -hand * 0.7, hand * 2.05, hand);
      if (row === rows[rows.length - 1]) key(5, time, 0, 0);
      else key(5, time, (prev[4] - head) * 0.78, (prev[2] - dy) * 0.14);
      key(6, time, 0, -(id === 0 ? 4.6 : 3.9) - blink * 0.5);
      key(7, time, 0, (id === 0 ? 8.3 : 6.6) + blink * 0.5);
      key(8, time, 0, blink);
      prev = row;
    }
    return { bones: tracks };
  };
  const seq = scripts[id],
    rest = seq[seq.length - 1];
  // Ease in authored time, then bake linear keys that can be read in Spine.
  const bake = (keys: number[][]) => {
    const out = [keys[0]];
    for (let j = 1; j < keys.length; j++) {
      const a = keys[j - 1],
        b = keys[j];
      for (let l = 1; l <= 5; l++)
        out.push(b.map((v, i) => r(a[i] + (v - a[i]) * (i ? ease(0, 1, l / 5) : l / 5))));
    }
    return frames(out);
  };
  const idle = (s: number, f: number, lid = rest[7]) => [
    s,
    rest[1] + f * 1.8,
    rest[2] + f * 4,
    rest[3] + f * 0.44,
    rest[4] + f * 0.83,
    rest[5] + f * 0.76,
    rest[6] + f * 0.77,
    lid,
  ];
  const animations = {
    defeat: bake(seq),
    settle: bake([
      idle(0, 0),
      idle(1.45, 0.95),
      idle(2.35, 0),
      idle(2.46, -0.05, 1),
      idle(2.68, -0.2),
      idle(3.52, -1),
      idle(4.8, 0),
    ]),
  };
  const axis = (end: number, mid: number, span: number) => {
    const arr = [0];
    for (let v = 20; v < end - 4; v += 20) if (Math.abs(v - mid) > span + 3) arr.push(v);
    for (let v = mid - span; v <= mid + span; v += 5) arr.push(v);
    return arr.concat(end).sort((a, b) => a - b);
  };
  const X = axis(619, mx, 50),
    Y = axis(845, my, 30),
    cols = X.length,
    rows = Y.length;
  const vertices: number[] = [],
    triangles: number[] = [],
    uvs: number[] = [],
    idx: number[] = [];
  // Hull first, clockwise from top left. Interior triangles share edge vertices.
  function vertex(i: number, j: number) {
    idx[i + j * cols] = uvs.length / 2;
    const x = X[i],
      y = Y[j];
    uvs.push(r(x / 619), r(y / 845));
    const trunk = 1 - ease(430, 700, y);
    const wrist =
      (id === 0
        ? ease(364, 450, x)
        : 1 - ease([0, 210, 176, 227, 175, 148][id], [0, 299, 264, 307, 239, 222][id], x)) *
      (1 - ease(gy + 36, gy + 110, y)) *
      (id === 3 ? ease(67, 180, y) : 1);
    const hand = id === 0 ? 0 : ease(fx - 81, fx + 34, x) * ease(238, 325, y) * (1 - ease(438, 536, y));
    const head = (1 - wrist) * (1 - hand) * (1 - ease(ny - 5, ny + 64, y));
    const tip = head * (1 - ease(62, ny - 106, y));
    const u = Math.abs(x - mx) / radius,
      mask = (1 - ease(1, 1.69, u)) * (1 - ease(5, 24, Math.abs(y - my - (x - mx) * slope)));
    const lip = mask * head,
      edge = ease(0.06, 1.13, u);
    const w = [
      1 - trunk,
      trunk * (1 - wrist - hand - head),
      head - tip - lip,
      wrist,
      hand,
      tip,
      lip * (1 - edge),
      lip * edge,
    ];
    const sum = w.reduce((s, k) => s + Math.max(0, k), 0);
    vertices.push(w.filter((k) => k > 0).length);
    w.forEach((k, b) => {
      if (k > 0) vertices.push(b, x - anchors[b][0], anchors[b][1] - y, r(k / sum));
    });
  }
  for (let i = 0; i < cols; i++) vertex(i, 0);
  for (let j = 1; j < rows; j++) vertex(cols - 1, j);
  for (let i = cols - 2; i >= 0; i--) vertex(i, rows - 1);
  for (let j = rows - 2; j > 0; j--) vertex(0, j);
  const hull = uvs.length / 2;
  for (let j = 1; j < rows - 1; j++) for (let i = 1; i < cols - 1; i++) vertex(i, j);
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = i + j * cols;
      triangles.push(idx[a], idx[a + cols], idx[a + 1], idx[a + 1], idx[a + cols], idx[a + cols + 1]);
    }
  const mesh = { type: 'mesh', path: 'player' + id, uvs, triangles, vertices, hull, width: 619, height: 845 };
  return {
    skeleton: { spine: '4.2.00', x: -310, y: 0, width: 619, height: 845, images: './' },
    bones,
    slots: [{ name: 'art', bone: 'root', attachment: 'body' }],
    skins: [{ name: 'default', attachments: { art: { body: mesh } } }],
    animations,
  };
}

// Linear bone timelines are evaluated in Y-up space, then mapped to the lobby shader.
// The last track drives the lobby's existing procedural eyelids.
export function defeatPlayer(doc: ReturnType<typeof makeDefeat>) {
  const {x:originX,y:originY,height}=doc.skeleton;
  const mesh = doc.skins[0].attachments.art.body,
    points = mesh.vertices;
  const bind = doc.bones.map((b) => doc.bones.findIndex((other) => other.name === b.parent));
  const world = doc.bones.map(() => ({ x: 0, y: 0, a: 0, c: 1, s: 0 }));
  function animate(sec: number, positions: Float32Array) {
    const enter = sec < 2.5,
      t = enter ? Math.max(0, sec) : (sec - 2.5) % 4.8;
    const anim = (enter ? doc.animations.defeat : doc.animations.settle).bones;
    const keys = anim.chest.translate;
    let j = 1;
    while (j < keys.length - 1 && keys[j].time < t) j++;
    const f = (t - keys[j - 1].time) / (keys[j].time - keys[j - 1].time);
    const mix = (v: number, w: number) => v + (w - v) * f;
    for (let i = 1; i < world.length; i++) {
      const b = doc.bones[i],
        w = world[i],
        p = world[bind[i]],
        k = anim[b.name],
        v = k.translate[j - 1],
        q = k.translate[j];
      const x = b.x + mix(v.x, q.x),
        y = b.y + mix(v.y, q.y);
      w.x = p.x + p.c * x - p.s * y;
      w.y = p.y + p.s * x + p.c * y;
      w.a = p.a + rad * mix(k.rotate[j - 1].value, k.rotate[j].value);
      w.c = Math.cos(w.a);
      w.s = Math.sin(w.a);
    }
    for (let cur = 0, out = 0; cur < points.length; ) {
      let n = points[cur++],
        x = 0,
        y = 0;
      while (n-- > 0) {
        const b = world[points[cur++]],
          dx = points[cur++],
          dy = points[cur++],
          k = points[cur++];
        x += (b.x + b.c * dx - b.s * dy) * k;
        y += (b.y + b.s * dx + b.c * dy) * k;
      }
      positions[out++] = x - originX;
      positions[out++] = height + originY - y;
      positions[out++] = 0;
    }
    return !anim.eyelids ? 0 : -mix(anim.eyelids.translate[j - 1].y, anim.eyelids.translate[j].y);
  }
  return { mesh, animate };
}
