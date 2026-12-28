import * as T from "three";
import { Parts, tau, type Animation } from "./model";
const S = 0.585,
  C = Math.sqrt(1 - S * S);
type Point = [number, number, number];
/** One draw per island for local particles, in model coordinates. */
export function localWeather(group: T.Group, i: number, updates: Animation[]) {
  const lightning = i === 1,
    n = lightning ? 2 : i === 2 ? 26 : 15;
  const geom = new T.BufferGeometry();
  const data = new T.BufferAttribute(
    new Float32Array(n * (lightning ? 6 : 1) * 12),
    3,
  );
  const tint = [],
    indices = [],
    uv = [];
  for (let j = 0; j < data.count / 4; j++) {
    const rgb = new T.Color(
      [
        j % 2 ? 0xffa000 : 0xffec3d,
        0xffffa7,
        0xf5ffff,
        j % 2 ? 0xff9892 : 0xffffa1,
        0xffbeff,
        0xffef5d,
        0xfff0a1,
      ][i],
    ).convertLinearToSRGB();
    for (let k = 0; k < 4; k++) tint.push(rgb.r, rgb.g, rgb.b);
    uv.push(-1, -1, 1, -1, 1, 1, -1, 1);
    const o = j * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  geom.setIndex(indices);
  geom.setAttribute("position", data);
  geom.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geom.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 p;varying vec3 rgb;attribute vec3 color;void main(){rgb=color;p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;varying vec3 rgb;void main(){
     float d=${lightning ? "abs(p.y)" : i >= 4 ? "pow(abs(p.x),.56)+pow(abs(p.y),.56)" : "length(p)"};
     float a=1.-smoothstep(${i === 2 || i === 3 ? ".65" : ".3"},1.,d);
     gl_FragColor=vec4(mix(rgb,vec3(1.),(1.-smoothstep(.0,.5,d))*.8),a);
   }`,
  });
  const mesh = new T.Mesh(geom, mat);
  geom.boundingSphere = new T.Sphere(new T.Vector3(0, 142, 0), 260);
  mesh.renderOrder = 1;
  group.add(mesh);
  const stroke = (k: number, a: Point, b: Point, r: number) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      scale = r / Math.max(1, Math.hypot(dx, dy)),
      x = dy * scale,
      y = dx * scale;
    data.setXYZ(k * 4, a[0] + x, a[1] - y, a[2]);
    data.setXYZ(k * 4 + 1, b[0] + x, b[1] - y, b[2]);
    data.setXYZ(k * 4 + 2, b[0] - x, b[1] + y, b[2]);
    data.setXYZ(k * 4 + 3, a[0] - x, a[1] + y, a[2]);
  };
  updates.push((t) => {
    if (!group.visible) return;
    for (let k = 0; k < n; k++) {
      if (lightning) {
        const sign = k === 0 ? 1 : -1;
        let point: Point = [sign * 122, 190, -53];
        for (let j = 1; j <= 6; j++) {
          const f = j / 6,
            swing = Math.sin(t * 19 + j * 17 + k) * 9;
          const dest: Point = [
            sign * (122 - 94 * f),
            190 +
              43 * f +
              Math.sin(f * Math.PI) * (swing + (j % 2 === 1 ? 36 : 6)),
            -53 - 38 * f,
          ];
          stroke(k * 6 + j - 1, point, dest, 5.45 + Math.sin(16 * t) * 2.12);
          point = dest;
        }
        continue;
      }
      const seed = k * 22.375 + i * 7.54,
        a = (k * 0.618 + t * (i === 0 ? 0.56 : 0.185)) % 1;
      const h = Math.sin(seed) * 145;
      let x = h,
        y = 267 - 174 * a,
        z = -12 + Math.cos(seed) * 76;
      if (i === 0) {
        x = -16 + Math.sin(seed * 1.7) * (20 + a * 79);
        y = 170 + 95 * Math.sin(a * Math.PI) - 22 * a;
        z = -68 + 52 * a;
      } else if (i === 2) {
        x += 17 * Math.sin(seed + t * 2);
        z += 20;
      } else if (i === 3) {
        x = 332 * a - 166;
        y = 154 + 44 * Math.sin(seed) + 28 * Math.cos(seed + a * 6);
        z += 34;
      } else if (i >= 4) {
        x = 152 * Math.sin(seed + t * 0.19);
        y = 76 + 176 * a;
        z = -15 + 34 * Math.cos(t + seed);
      }
      const r =
        (i === 2 ? 4.8 : i === 3 ? 6 : i >= 4 ? 11 : 6) * Math.sin(Math.PI * a);
      const f = i === 3 ? Math.sin(seed + t * 3) : 0;
      stroke(
        k,
        [x - r, y - r * f, z],
        [x + r, y + r * f, z],
        r * (i === 3 ? 0.56 : 1.21),
      );
    }
    data.needsUpdate = true;
  });
}

export function cloudInstance(alpha = 0, size = 1, layer = 0) {
  return {
    position: new T.Vector3(),
    scale: new T.Vector3(size, size, size),
    matrix: new T.Matrix4(),
    depth: 0,
    layer,
    alpha,
    visible: true,
  };
}

function cloudBatch(count: number) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float opacityScale;
      varying float alpha;
      varying vec3 n;
      void main(){
        alpha=opacityScale;
        // All cloud transforms are translations and axis-aligned scales.
        vec3 s=vec3(instanceMatrix[0].x, instanceMatrix[1].y, instanceMatrix[2].z);
        n=normalMatrix*(normal/s);
        gl_Position=projectionMatrix*(modelViewMatrix*(instanceMatrix*vec4(position,1.)));
      }`,
    fragmentShader: `varying vec3 n;varying float alpha;void main(){
     vec3 v=normalize(n);float d=dot(v,vec3(-.32,.72,.63));
     vec3 c=mix(vec3(.52,.82,.98),vec3(1.),smoothstep(-.51,.86,d));
     gl_FragColor=vec4(c,alpha*smoothstep(.02,.71,v.z));}`,
  });
  const b = new Parts();
  for (const [x, y, z, r] of [
    [-53, 0, 1, 30],
    [-21, 9, -11, 42],
    [10, 13, 0, 42],
    [54, 1, 12, 28],
    [3, 0, 34, 21],
    [-31, 0, 35, 18],
  ]) {
    b.sphere(0xffffff, x, y, z, r, r * 0.78, r * 0.9);
  }
  const geometry = b.mesh(mat).geometry;
  const opacity = new T.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute("opacityScale", opacity.setUsage(T.DynamicDrawUsage));
  geometry.computeBoundingSphere();
  const mesh = new T.InstancedMesh(geometry, mat, count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false; // Cull per instance before packing the visible list.
  return { mesh, opacity };
}

/** Clouds sit at a separate height. Correct Z by height so the projected path is stable. */
export function atmosphere(
  scene: T.Scene,
  mat: T.Material,
  mist: ReturnType<typeof cloudInstance>[],
) {
  const distant = new Parts();
  const layers = [
    [-28, 400, 1.8],
    [931, 650, 1.85],
    [-36, 1110, 1.26],
    [944, 1310, 2.35],
    [902, -202, 1.6],
    [-42, -326, 1.73],
    [-38, -940, 1.68],
    [940, -890, 1.93],
    [98, 333, 0.84],
    [753, 805, 0.74],
    [449, 1122, 0.98],
    [762, -300, 1.2],
    [117, -632, 0.74],
    [371, -1075, 1.12],
    [457, -60, 0.94],
    [1130, 194, 1.42],
    [-300, 930, 2.1],
    [1164, 1144, 2.1],
  ];
  const clouds = layers.map(([x, y, size], k) => {
    const far = k >= 8;
    const m = cloudInstance(far ? 0.39 : 0.9, size);
    return { m, x, y, far };
  });
  const { mesh, opacity } = cloudBatch(clouds.length + mist.length);
  scene.add(mesh);
  const visible: typeof mist = [];
  const sphere = new T.Sphere();
  function collect(m: (typeof mist)[number], frustum: T.Frustum) {
    if (!m.visible) return;
    m.matrix.makeScale(m.scale.x, m.scale.y, m.scale.z).setPosition(m.position);
    sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(m.matrix);
    if (!frustum.intersectsSphere(sphere)) return;
    m.depth = S * sphere.center.y + C * sphere.center.z;
    visible.push(m);
  }
  for (const [x, y, size] of [
    [86, 493, 0.85],
    [749, 657, 0.76],
    [468, 111, 0.86],
    [151, -426, 0.94],
    [694, -971, 0.81],
    [1022, 1066, 1.24],
    [-116, 1221, 1.5],
  ]) {
    distant.local(x, -1, y / S, [0, 0, 0], () => {
      distant.sphere(
        0x2cacbf,
        -20,
        0,
        0,
        57 * size,
        34 * size,
        33 * size,
        undefined,
        0.63,
      );
      distant.sphere(
        0x40c2cc,
        29,
        0,
        1,
        37 * size,
        24 * size,
        33 * size,
        undefined,
        0.64,
      );
      distant.sphere(
        0x5ed3e2,
        -4,
        1,
        21,
        70 * size,
        4,
        35 * size,
        undefined,
        0.63,
      );
    });
  }
  const horizon = distant.mesh(mat);
  scene.add(horizon);
  const flock = new T.Group();
  scene.add(flock);
  const birds = Array.from({ length: 3 }, (_, j) => {
    const b = new Parts();
    b.sphere(0xe3eefe, 0, 0, 0, 4.5, 3.8, 13);
    b.sphere(0xffffff, 0, 2, -8, 5);
    b.sphere(0xffb600, 0, 2, -13, 2, 2, 5);
    const bird = b.mesh(mat);
    bird.position.set(-31 * j, 0, Math.abs(j - 1) * 39);
    flock.add(bird);
    const wings = [-1, 1].map((s) => {
      const w = new Parts();
      w.sphere(0xffffff, s * 9, 0, 0, 12, 1.8, 5, [0, 0, s * 0.29]);
      w.sphere(0x23406e, s * 20, 2, 1, 6, 1.3, 3, [0, 0, -s * 0.29]);
      const m = w.mesh(mat);
      bird.add(m);
      return m;
    });
    return wings;
  });
  flock.rotation.y = -1.24;
  return (t: number, scroll: number, frustum: T.Frustum) => {
    horizon.position.z = (-scroll * 0.15) / S;
    visible.length = 0;
    for (const { m, x, y, far } of clouds) {
      const h = far ? 3 : 358;
      const drift = Math.sin(t * 0.15 + y) * (far ? 36 : 17);
      m.position.set(
        x + drift,
        h,
        (y +
          h * C +
          scroll * (far ? -0.24 : 0.24) +
          Math.sin(t * 0.33 + y) * 5) /
          S,
      );
      collect(m, frustum);
    }
    for (const m of mist) collect(m, frustum);
    // Preserve Three's back-to-front sort, with the unlock mist always last.
    visible.sort((a, b) => a.layer - b.layer || a.depth - b.depth);
    mesh.count = visible.length;
    for (let i = 0; i < visible.length; i++) {
      mesh.setMatrixAt(i, visible[i].matrix);
      opacity.setX(i, visible[i].alpha);
    }
    opacity.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    const x = ((t * 45 + 158) % 1380) - 205;
    flock.position.set(
      x,
      337,
      (774 - 0.37 * x + 337 * C - scroll * 0.85 + 62 * Math.cos(0.54 * t)) / S,
    );
    birds.forEach(([a, b], i) => {
      a.rotation.z = 0.67 * Math.sin(t * 4 + i);
      b.rotation.z = -a.rotation.z;
    });
  };
}
