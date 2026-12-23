import * as T from 'three';

const coats = [
  [0xe76535, 0xffefce, 0x713732],
  [0xff8f2b, 0xfff1d2, 0x833d24],
  [0xfff5ed, 0xfffefa, 0xf1b5c4],
  [0xffdda1, 0xfff3d9, 0x995033],
  [0x41365d, 0xfff9ef, 0x211c3c],
  [0xd9904f, 0xffe6b2, 0x8b492c],
];
export function fur(id: number) {
  const [main, light, dark] = coats[id];
  return { main, light, dark };
}

const tau = 2 * Math.PI,
  { sin, cos, pow, sqrt, abs, exp } = Math;
type Surface = (u: number, v: number) => T.Vector3;
type Section = [number, number, number, number, number, number?]; // height, x, z, radii, tint

/** Weld each ring at its seam so even the back of the near-side player shades smoothly. */
function grid(steps: number, rows: number, at: Surface, closed: boolean | 'disc' = true, reverse = false) {
  const p: number[] = [],
    ix: number[] = [],
    n = closed ? steps : steps + 1;
  // A marking starts with one centre point and a fan, not an entire ring of coincident points.
  if (closed === 'disc') {
    p.push(...at(0, 0).toArray());
    for (let i = 0; i < n; i++) {
      const a = 1 + i,
        b = 1 + ((i + 1) % n);
      if (reverse) ix.push(0, a, b);
      else ix.push(0, b, a);
    }
  }
  for (let j = closed === 'disc' ? 1 : 0; j <= rows; j++) {
    const base = p.length / 3;
    for (let i = 0; i < n; i++) {
      const v = at(i / steps, j / rows);
      p.push(v.x, v.y, v.z);
      if (j === rows || i === steps) continue;
      const a = base + i,
        b = base + ((i + 1) % n);
      if (reverse) ix.push(a, a + n, b, b, a + n, b + n);
      else ix.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

export function makeMascot(id: number, parts: Record<string, T.Bone>, bake = false) {
  const head = parts.Head,
    { main, light, dark } = fur(id);
  const band = [0xea1534, 0xffc207, 0x2688f8, 0x06bf82, 0x9142e8, 0xffa711][id];
  const edge = [0xffcf57, 0x34314b, 0x95efff, 0xdfff61, 0xf8b4ff, 0xfff1a4][id];
  const ink = id === 4 ? 0x160f24 : 0x3b2024;
  const mats = new Map<number, T.MeshStandardMaterial>();
  function mesh(parent: T.Bone, geo: T.BufferGeometry, tint: number) {
    const key = geo.getAttribute('color') ? -1 : tint;
    if (!mats.has(key))
      mats.set(key, new T.MeshStandardMaterial({ color: tint, vertexColors: key === -1, roughness: 0.66 }));
    const node = new T.Mesh(geo, mats.get(key));
    parent.add(node);
    return node;
  }
  function oval(
    parent: T.Bone,
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    n = 12,
    m = 8,
  ) {
    const node = mesh(
      parent,
      new T.SphereGeometry(1, bake ? n : Math.min(n, 14), bake ? m : Math.min(m, 9)),
      tint,
    );
    node.position.set(x, y, z);
    node.scale.set(w, h, d);
    return node;
  }
  function blend(
    parent: T.Bone,
    geo: T.BufferGeometry,
    tint: number,
    bone: string,
    axis: string,
    from: number,
    to: number,
  ) {
    const node = mesh(parent, geo, tint);
    node.userData.blend = { bone, axis, from, to };
  }

  // Superellipsoid cheeks. Coordinates are shared by the markings and elastic band.
  const width = [0.84, 0.82, 0.795, 0.824, 0.818, 0.834][id];
  function shell(a: number, y: number, rise = 0) {
    const t = (y - 0.613) / 0.706,
      r = pow(Math.max(0.000001, 1 - t * t), 0.444);
    const cheek =
      id === 1
        ? 0.173 * exp(-(((t + 0.294) / 0.13) ** 2)) + 0.077 * exp(-(((t + 0.502) / 0.088) ** 2))
        : id === 0
          ? 0.047 * exp(-(((t + 0.368) / 0.133) ** 2))
          : 0;
    const rx = width * r * (1 - 0.179 * t + cheek * pow(abs(sin(a)), 6));
    return new T.Vector3((rx + rise) * sin(a), y, (0.69 * r * (1 - 0.068 * t) + rise) * cos(a));
  }
  const skull = grid(36, 24, (u, v) => shell(tau * u, 0.613 - 0.706 * cos(Math.PI * v)));
  const tones: number[] = [];
  for (let j = 0; j <= 24; j++) {
    const hue = new T.Color(main).lerp(new T.Color(id === 2 ? 0xe8bec0 : dark), 0.29 * pow(1 - j / 24, 3));
    if (id === 4) hue.lerp(new T.Color(0x705391), 0.24 * pow(j / 24, 2));
    for (let i = 0; i < 36; i++) tones.push(...hue.toArray());
  }
  skull.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  mesh(head, skull, 0xffffff);

  // The masks sit on the sculpt rather than on a billboard. All offsets are
  // measured from the same analytic surface, including the fox's wider cheeks.
  function patch(c: number, angle: number, y: number, w: number, h: number, offset = 0.012, slope = 0) {
    const g = grid(
      bake ? 52 : 16,
      bake ? 7 : 3,
      (u, v) => {
        const x = cos(u * tau) * w * v;
        return shell(angle + x, y + sin(u * tau) * h * v + x * slope, offset + 0.006 * (1 - v * v));
      },
      'disc',
      true,
    );
    mesh(head, g, c);
  }
  if (id === 0 || id === 1 || id === 4) {
    const arc = id === 4 ? 1.517 : 1.59;
    const bib = grid(
      bake ? 108 : 34,
      bake ? 15 : 8,
      (u, v) => {
        const a = (2 * u - 1) * arc * (1 - 0.15 * pow(v, 9));
        const top =
          id === 4
            ? 0.326 + 0.46 * exp(-((a / 0.268) ** 2))
            : id === 0
              ? 0.245 + 0.273 * exp(-((a / 0.477) ** 2)) + 0.02 * cos(6 * a)
              : 0.309 + 0.243 * exp(-((a / 0.528) ** 2)) + 0.145 * pow(abs(a) / arc, 3);
        return shell(a, -0.093 + (0.093 + top) * v * v, 0.012 * Math.min(1, v * 8));
      },
      false,
    );
    mesh(head, bib, light);
  }
  if (id === 3) {
    patch(0xbe6e3a, 2.322, 0.816, 0.409, 0.335, 0.012, -0.04);
    patch(0xbe6e3a, 1.943, 0.542, 0.087, 0.08, 0.011);
  }
  if (id === 4) {
    for (const s of [-1, 1]) {
      patch(0x70518a, s * 2.603, 0.499, 0.084, 0.241, 0.01, s * 0.39);
      patch(0x70518a, s * 2.324, 0.537, 0.092, 0.177, 0.01, s * 0.46);
    }
  }
  const eyesAt = [0.39, 0.384, 0.393, 0.379, 0.426, 0.387][id];
  const eyeY = id === 4 ? 0.55 : 0.542;
  for (const s of [-1, 1]) {
    const side = s === 1 ? 'L' : 'R';
    if (id === 0) {
      patch(dark, s * 0.523, 0.512, 0.353, 0.192, 0.019, -s * 0.226);
      patch(light, s * 0.46, 0.763, 0.146, 0.061, 0.019, -s * 0.102);
      patch(light, s * 1.059, 0.386, 0.151, 0.106, 0.023, s * 0.333);
    }
    if (id === 3 && s === -1) patch(0xc07137, -0.474, 0.635, 0.383, 0.316, 0.017, -0.07);
    const eye = parts['Eye' + side];
    eye.position.copy(shell(s * eyesAt, eyeY, 0.033));
    const radius = id === 4 ? 0.091 : 0.079;
    oval(eye, 0x261728, 0, 0, 0, radius, 0.107, 0.054, 36, 22).rotation.y = s * eyesAt * 0.84;
    oval(eye, 0xfffdf9, -0.018, 0.041, 0.047, 0.027, 0.028, 0.016, 24, 16);
    patch(
      [0xfd9576, 0xf97557, 0xffa19d, 0xfa9676, 0xe59194, 0xf98f7a][id],
      s * 0.647,
      0.377,
      0.117,
      0.054,
      0.031,
    );
  }
  if (id === 5 || id === 3) {
    oval(head, light, 0, 0.382, 0.63, id === 5 ? 0.313 : 0.277, 0.201, 0.123, 20, 12);
  }
  const noseY = id === 2 ? 0.457 : 0.45;
  const nz = id === 5 || id === 3 ? 0.757 : 0.734;
  const noseC = id === 2 || id === 4 ? 0xee7581 : ink;
  const nose = oval(head, noseC, 0, noseY, nz, id === 2 ? 0.069 : 0.086, 0.056, 0.05, 36, 20);
  const pos = nose.geometry.getAttribute('position');
  const normal = nose.geometry.getAttribute('normal');
  const dir = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // Transform the sphere normals with the taper, including its duplicated UV poles.
    const x = pos.getX(i),
      y = pos.getY(i),
      scale = 0.94 + 0.36 * y;
    pos.setX(i, x * scale);
    dir.set(x / scale, y - (0.36 * x * x) / scale, pos.getZ(i)).normalize();
    normal.setXYZ(i, dir.x, dir.y, dir.z);
  }
  // A single embroidered smile stays readable when reduced to a portrait.
  const smile = new T.CatmullRomCurve3(
    [-1, -0.68, 0, 0.68, 1].map(
      (k) =>
        new T.Vector3(
          0.124 * k,
          0.323 + 0.039 * k * k + 0.019 * (id === 4 || id === 5 ? cos(k * tau * 0.68) : 0),
          (id === 5 || id === 3 ? 0.751 : 0.706) - 0.012 * k * k,
        ),
    ),
  );
  mesh(head, new T.TubeGeometry(smile, bake ? 36 : 12, 0.015, bake ? 10 : 6, false), ink);

  // Sculpt the ear silhouette and the recessed lining from identical sections.
  // Coordinates stay in the ear root frame; the tip influences the distal rings.
  for (const s of [-1, 1]) {
    const side = s > 0 ? 'L' : 'R';
    const ear = parts['Ear' + side],
      tip = parts['EarTip' + side];
    const flap = id === 3,
      round = id === 5 || id === 0;
    ear.position.set(s * (flap ? 0.623 : round ? 0.558 : 0.437), flap ? 0.966 : 1.049, flap ? 0.157 : -0.058);
    let rings: Section[];
    if (flap)
      rings = [
        [-0.73, 0.277, 0.118, 0.009, 0.008],
        [-0.709, 0.276, 0.119, 0.101, 0.049],
        [-0.655, 0.267, 0.117, 0.173, 0.086],
        [-0.555, 0.256, 0.114, 0.213, 0.125],
        [-0.43, 0.236, 0.11, 0.203, 0.136],
        [-0.218, 0.187, 0.076, 0.166, 0.126],
        [-0.058, 0.104, 0.018, 0.145, 0.119],
        [0.056, 0.034, -0.011, 0.123, 0.113],
        [0.103, -0.028, -0.017, 0.089, 0.091],
        [0.124, -0.057, -0.023, 0.008, 0.009],
      ];
    else if (id === 0)
      rings = [
        [-0.161, -0.082, 0, 0.008, 0.008],
        [-0.108, -0.043, 0, 0.17, 0.092],
        [-0.022, 0, 0, 0.248, 0.143],
        [0.092, 0.044, 0, 0.269, 0.151],
        [0.211, 0.079, 0, 0.242, 0.149],
        [0.321, 0.112, 0, 0.189, 0.127],
        [0.405, 0.133, 0, 0.137, 0.096],
        [0.466, 0.137, 0, 0.079, 0.051],
        [0.489, 0.137, 0, 0.008, 0.008],
      ];
    else if (round)
      rings = [
        [-0.161, -0.082, 0, 0.008, 0.008],
        [-0.108, -0.043, 0, 0.171, 0.093],
        [-0.022, 0.005, 0, 0.251, 0.131],
        [0.092, 0.054, 0, 0.282, 0.169],
        [0.211, 0.085, 0, 0.277, 0.157],
        [0.318, 0.105, 0, 0.235, 0.127],
        [0.392, 0.109, 0, 0.171, 0.096],
        [0.437, 0.11, 0, 0.105, 0.049],
        [0.457, 0.11, 0, 0.008, 0.008],
      ];
    else if (id === 2)
      rings = [
        [-0.119, -0.062, 0, 0.008, 0.008],
        [-0.019, -0.035, 0, 0.129, 0.098],
        [0.145, 0.012, 0, 0.181, 0.125],
        [0.378, 0.061, -0.006, 0.198, 0.131],
        [0.605, 0.107, -0.019, 0.218, 0.136],
        [0.756, 0.128, -0.017, 0.208, 0.127],
        [0.877, 0.137, 0.002, 0.171, 0.101],
        [0.947, 0.133, 0.033, 0.11, 0.074],
        [0.979, 0.128, 0.049, 0.071, 0.048],
        [0.991, 0.126, 0.055, 0.008, 0.007],
      ];
    else
      rings = [
        [-0.174, -0.021, 0, 0.01, 0.01],
        [-0.095, -0.028, 0, 0.275, 0.132],
        [0.009, 0.003, 0, 0.311, 0.182],
        [0.13, 0.061, 0, 0.258, 0.153],
        [0.284, 0.121, 0, 0.197, 0.127],
        [0.422, 0.177, 0.014, 0.131, 0.095],
        [0.539, 0.229, 0.024, 0.079, 0.061],
        [0.584, 0.235, 0.025, 0.051, 0.038],
        [0.596, 0.233, 0.023, 0.008, 0.01],
      ];
    if (id === 4) for (const row of rings) row[0] *= 0.862;
    const tipRow = rings[id === 2 ? 3 : flap ? 4 : round ? 3 : 4];
    tip.position.set(s * tipRow[1], tipRow[0], tipRow[2]);
    const from = flap ? -0.139 : round ? 0.056 : id === 2 ? 0.235 : 0.071;
    const to = flap ? -0.704 : round ? 0.395 : id === 2 ? 0.879 : 0.477;
    function profile(a: number, v: number, lining: boolean) {
      const r = rings[Math.round(v * (rings.length - 1))];
      const [y, x, z, w, d] = r;
      return new T.Vector3(s * x + sin(a) * w, y, z + cos(a) * d + (lining ? 0.005 : 0));
    }
    const shellGeo = grid(16, rings.length - 1, (u, v) => profile(tau * u, v, false));
    const exterior = flap ? dark : id === 0 ? light : id === 5 ? 0xc4783c : main;
    if (id === 1 || id === 0 || flap) {
      const colors: number[] = [];
      rings.forEach((r, j) => {
        const fraction = flap ? 1 - j / (rings.length - 1) : j / (rings.length - 1);
        const tint = new T.Color(exterior).lerp(
          new T.Color(id === 0 ? main : id === 1 ? 0x682f29 : 0xc37939),
          flap
            ? 0.65 * (1 - fraction)
            : id === 0
              ? 0.6 * (1 - fraction)
              : T.MathUtils.smoothstep(fraction, 0.506, 0.657),
        );
        for (let i = 0; i < 16; i++) colors.push(...tint.toArray());
      });
      shellGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    }
    blend(
      ear,
      shellGeo,
      shellGeo.hasAttribute('color') ? 0xffffff : exterior,
      'EarTip' + side,
      'y',
      from,
      to,
    );
    if (!flap) {
      const lining = grid(
        10,
        rings.length - 3,
        (u, v) => {
          const t = (1 + v * (rings.length - 3)) / (rings.length - 1);
          const range = Math.max(0.01, (round ? 0.93 : 0.794) * pow(sin(Math.PI * v), 0.51));
          return profile(range * (u * 2 - 1) + 0.21 * s, t, true);
        },
        false,
      );
      blend(
        ear,
        lining,
        [0x783334, 0xffc398, 0xffa1a4, 0, 0xf491aa, 0xffd399][id],
        'EarTip' + side,
        'y',
        from,
        to,
      );
    }
  }

  // Sporty, swept-back forelocks give the two warm coats different silhouettes.
  if (id === 0 || id === 1) {
    const crest = (offset: number, height: number, bend: number, w: number) => {
      const crestGeo = grid(12, 8, (u, v) => {
        const a = u * tau,
          r = Math.max(0.005, pow(1 - v * v, 0.61));
        return new T.Vector3(
          offset + bend * v * v + w * r * sin(a),
          1.212 + height * v,
          0.131 - 0.21 * v * v + r * 0.163 * cos(a),
        );
      });
      mesh(head, crestGeo, id === 0 ? 0xf07339 : 0xff962e);
    };
    if (id === 0) {
      crest(-0.111, 0.236, 0.147, 0.152);
      crest(0.107, 0.187, 0.122, 0.122);
    } else crest(0.081, 0.217, -0.213, 0.181);
  }

  // The woven band wraps the whole head. Contrasting piping above the brow
  // and a trailing bow distinguish the uniform even from the baseline camera.
  const h = (a: number) => 0.859 + 0.052 * sin(a + 0.28) - 0.092 * (1 - cos(a));
  const seams = [
    [-0.008, 0.006, band],
    [0.004, 0.041, band],
    [0.037, 0.047, band],
    [0.043, 0.047, edge],
    [0.073, 0.047, edge],
    [0.079, 0.047, band],
    [0.178, 0.045, band],
    [0.196, 0.033, band],
    [0.201, 0.004, band],
  ];
  const steps = bake ? 112 : 40;
  const tape = grid(steps, seams.length - 1, (u, v) => {
    const a = tau * u,
      [dy, r] = seams[Math.round(v * (seams.length - 1))];
    return shell(a, h(a) + dy, r);
  });
  const tapeColor: number[] = [];
  for (const row of seams) for (let i = 0; i < steps; i++) tapeColor.push(...new T.Color(row[2]).toArray());
  tape.setAttribute('color', new T.Float32BufferAttribute(tapeColor, 3));
  mesh(head, tape, 0xffffff);
  const knot = shell(Math.PI, h(Math.PI) + 0.11, 0.054);
  for (const s of [-1, 1]) {
    const strip = grid(
      10,
      10,
      (u, v) => {
        const x = s * (0.045 + v * (s === 1 ? 0.426 : 0.327)),
          y = knot.y - (s === 1 ? 0.245 : 0.327) * v + 0.043 * sin(5 * v);
        const r = pow(sin(Math.PI * v), 0.236) * (0.064 + 0.083 * v);
        const offset = sin(tau * u) * r;
        return new T.Vector3(
          x + offset * 0.698 * s,
          y + offset * 0.812,
          knot.z + 0.075 * v * v - 0.083 * sin(v * Math.PI) + cos(tau * u) * 0.037,
        );
      },
      true,
      s > 0,
    );
    const color: number[] = [];
    for (let j = 0; j < 11; j++)
      for (let i = 0; i < 10; i++) color.push(...new T.Color(j === 8 ? edge : band).toArray());
    strip.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    mesh(head, strip, 0xffffff);
  }
  oval(head, band, knot.x, knot.y, knot.z, 0.162, 0.134, 0.12);
  oval(head, edge, knot.x, knot.y, knot.z - 0.072, 0.097, 0.078, 0.065, 10, 6);

  // Each team's small stitched badge has a distinct silhouette.
  const badgeA = -0.49,
    y0 = h(badgeA) + 0.104;
  const symbols = [
    [
      [-0.033, -0.074],
      [-0.078, -0.016],
      [-0.066, 0.05],
      [-0.03, 0.014],
      [0.013, 0.104],
      [0.081, -0.007],
      [0.052, -0.061],
      [0.012, -0.078],
    ],
    [
      [-0.066, -0.014],
      [-0.011, 0.092],
      [0.072, 0.092],
      [0.021, 0.021],
      [0.078, 0.021],
      [-0.041, -0.096],
      [-0.008, -0.014],
    ],
    Array.from({ length: 24 }, (_, i) =>
      [cos((i * tau) / 24), sin((i * tau) / 24)].map((k) => k * [0.09, 0.076, 0.028, 0.078][i % 4]),
    ),
    [
      [0, -0.092],
      [-0.068, -0.025],
      [-0.084, 0.027],
      [-0.058, 0.077],
      [0, 0.042],
      [0.058, 0.077],
      [0.084, 0.027],
      [0.068, -0.025],
    ],
    [
      [-0.092, 0],
      [-0.036, 0.023],
      [0, 0.099],
      [0.036, 0.023],
      [0.092, 0],
      [0.036, -0.023],
      [0, -0.099],
      [-0.036, -0.023],
    ],
    Array.from({ length: 10 }, (_, i) =>
      [cos((i * tau) / 10), sin((i * tau) / 10)].map((k) => k * (i % 2 ? 0.043 : 0.099)),
    ),
  ];
  const badge = oval(head, id === 1 ? edge : 0xfff5da, 0, 0, 0, 0.141, 0.126, 0.055, 36, 20);
  badge.position.copy(shell(badgeA, y0, 0.065));
  badge.rotation.set(-0.352, badgeA, 0, 'YXZ');
  const mark = symbols[id];
  const patchGeo = grid(
    mark.length,
    1,
    (u, v) => {
      const [x, y] = mark[Math.round(u * mark.length)];
      return new T.Vector3(x * v, y * v, 0.058);
    },
    'disc',
    id === 2 || id === 5,
  );
  const insignia = mesh(head, patchGeo, id === 5 ? 0xf98a18 : band);
  insignia.position.copy(badge.position);
  insignia.quaternion.copy(badge.quaternion);

  // Two adjoining skin spans share the same ring normals at the mid-tail joint.
  // The spine rises towards the tip; the longest plumes have wider midsections.
  const reach = [1.02, 1.026, 0.354, 0.592, 0.94, 0.33][id];
  const lift = [0.332, 0.383, 0.119, 0.304, 0.469, 0.1][id];
  const side = [0.148, -0.157, 0, -0.123, 0.293, 0][id];
  const radius = [0.195, 0.236, 0.16, 0.119, 0.098, 0.131][id];
  const base = parts.Tail,
    mid = parts.TailMid,
    tip = parts.TailTip;
  const center = (t: number) => new T.Vector3(side * t * t, lift * t * t, -reach * t);
  base.position.set(0, 0, -0.28);
  mid.position.copy(center(0.5));
  tip.position.copy(center(0.8)).sub(mid.position);
  const n = 14,
    count = 24,
    tuft = [light, light, 0xfffefa, light, light, main][id];
  const tail = grid(n, count, (u, t) => {
    const bulb = id === 2 || id === 5,
      plume = id === 1;
    const r =
      radius *
      (bulb
        ? sqrt(Math.max(0.0001, 4 * t * (1 - t)))
        : (plume ? 0.43 + 0.62 * pow(sin(t * Math.PI), 2) : 0.747 + 0.253 * sin(t * Math.PI)) *
          sqrt(Math.max(0.0001, 1 - pow(t, plume ? 6 : 12))));
    return center(t).add(new T.Vector3(r * sin(tau * u), r * cos(tau * u), 0));
  });
  const swatch: number[] = [];
  for (let j = 0; j <= count; j++) {
    const tint =
      j >= count - (id === 0 ? 3 : 6) ? tuft : id === 0 && j % 8 < 4 ? dark : id === 3 ? dark : main;
    for (let i = 0; i < n; i++) swatch.push(...new T.Color(tint).toArray());
  }
  tail.setAttribute('color', new T.Float32BufferAttribute(swatch, 3));
  for (let k = 0; k < 2; k++) {
    const segment = new T.BufferGeometry();
    const offset = (k * n * count) / 2;
    for (const key of ['position', 'normal', 'color']) {
      const data = tail.getAttribute(key).array.slice(offset * 3, (offset + n * (count / 2 + 1)) * 3);
      segment.setAttribute(key, new T.Float32BufferAttribute(data, 3));
    }
    segment.setIndex(
      [...tail.index.array.slice(offset * 6, (offset + (n * count) / 2) * 6)].map((v) => v - offset),
    );
    if (k) segment.translate(-mid.position.x, -mid.position.y, -mid.position.z);
    blend(k ? mid : base, segment, 0xffffff, k ? 'TailTip' : 'TailMid', 'z', -0.044 * reach, -0.448 * reach);
  }
}
