import {
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TubeGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// A matte vinyl palette, one diffuse ramp and a soft studio bounce. Only the seams emit light.
export function chestSurface() {
  return new ShaderMaterial({
    uniforms: { uLight: { value: 0 } },
    vertexShader: `
      attribute vec4 coat;
      varying vec4 paint;
      varying vec3 N;
      varying vec3 P;
      void main(){
        N=normalize(normalMatrix*normal);
        P=position;
        paint=coat;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 paint;
      varying vec3 N;
      varying vec3 P;
      uniform float uLight;
      void main(){
        vec3 n=normalize(N);
        float k=dot(n,normalize(vec3(-.46,.72,.78)));
        float key=smoothstep(-.46,.73,k);
        float top=smoothstep(-1.45,1.3,P.y);
        float diffuse=key*.78+top*.22;
        vec3 shade=mix(vec3(.74,.56,.74),vec3(1.12,1.045,1.03),diffuse);
        vec3 col=paint.rgb*shade+vec3(.049,.028,.046)*(1.-key);
        float soft=pow(max(0.,dot(n,normalize(vec3(-.38,.65,.72)))),8.);
        col+=vec3(.106,.115,.093)*soft*(.5+abs(paint.a)*.64);
        col+=vec3(.072,.035,.014)*max(0.,n.y);
        if(paint.a<0.)col=mix(col,vec3(1.,.93,.38)+vec3(.36,.08,.56)*uLight,uLight);
        else col+=vec3(.52,.3,.04)*uLight*exp(-abs(P.y-.05)*4.7);
        gl_FragColor=vec4(col,1.);
      }`,
  });
}

// The inverted shell follows the same three joints. It adds a dark readable silhouette
// without post-processing or another WebGL render target on phones.
export function chestInk() {
  return new ShaderMaterial({
    side: BackSide,
    vertexShader: `
      void main(){
        vec3 n=normalize(normalMatrix*normal);
        vec4 eye=modelViewMatrix*vec4(position,1.);
        eye.xy+=n.xy*.039;
        eye.z-=5.0;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      void main(){gl_FragColor=vec4(.062,.082,.18,1.);}
    `,
  });
}

type V = [number, number, number];
const zero: V = [0, 0, 0];
const PI = Math.PI;

// Assemble analytic parts in pivot space. No per-part Object3D allocation at runtime.
class Batch {
  vertices: number[] = [];
  normals: number[] = [];
  coats: number[] = [];
  indices: number[] = [];
  add(
    geometry: BufferGeometry,
    color: number,
    pos: V,
    gloss = 0.55,
    rotation: V = zero,
    scale: V = [1, 1, 1],
  ) {
    const matrix = new Matrix4().compose(
      new Vector3(...pos),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(...scale),
    );
    const nMatrix = new Matrix3().getNormalMatrix(matrix);
    const start = this.vertices.length / 3,
      v = new Vector3();
    const { position, normal } = geometry.attributes;
    const r = (color >> 16) / 255,
      g = ((color >> 8) & 255) / 255,
      b = (color & 255) / 255;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.vertices.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nMatrix);
      this.normals.push(v.x, v.y, v.z);
      this.coats.push(r, g, b, gloss);
    }
    const count = geometry.index?.count ?? position.count;
    for (let i = 0; i < count; i++) this.indices.push(start + (geometry.index ? geometry.index.getX(i) : i));
    geometry.dispose();
  }
  mesh(material: ShaderMaterial) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('coat', new Float32BufferAttribute(this.coats, 4));
    geometry.setIndex(this.indices);
    return new Mesh(geometry, material);
  }
  block(pos: V, size: V, r: number, color: number, gloss = 0.55) {
    this.add(new RoundedBoxGeometry(...size, r > 0.085 ? 2 : 1, r), color, pos, gloss);
  }
  bead(pos: V, size: V, color: number, gloss = 0.64, rot = 0) {
    this.add(new SphereGeometry(1, 14, 10), color, pos, gloss, [0, 0, rot], size);
  }

  // Rounded rectangular tube. One closed shell replaces the stacked planks and hard corner clips.
  rim(
    y: number,
    height: number,
    width: number,
    depth: number,
    radius: number,
    wall: number,
    bevel: number,
    color: number,
    warmth: number,
  ) {
    const profile: [number, number, number, number][] = [];
    const b = Math.min(wall * 0.47, height * 0.47, bevel);
    for (const [s, t, a] of [
      [1, 1, 0],
      [-1, 1, 0.5],
      [-1, -1, 1],
      [1, -1, 1.5],
    ]) {
      for (let i = 0; i <= 4; i++) {
        const v = PI * (a + i / 8),
          c = Math.cos(v),
          sn = Math.sin(v);
        profile.push([(s - 1) * wall * 0.5 + (c - s) * b, y + t * height * 0.5 + (sn - t) * b, c, sn]);
      }
    }
    const n = profile.length,
      m = 44;
    const pos: number[] = [],
      nor: number[] = [],
      idx: number[] = [];
    for (let i = 0; i < m; i++) {
      const quad = Math.floor(i / 11),
        t = (i % 11) / 10;
      const a = (quad + t) * PI * 0.5;
      const c = Math.cos(a),
        s = Math.sin(a);
      for (let j = 0; j < n; j++) {
        const [offset, v, lc, ls] = profile[j];
        const x = (quad === 0 || quad === 3 ? 1 : -1) * (width * 0.5 - radius);
        const z = (quad < 2 ? 1 : -1) * (depth * 0.5 - radius);
        const rr = Math.max(0.024, radius + offset);
        pos.push(x + c * rr, v, z + s * rr);
        nor.push(c * lc, ls, s * lc);
        const next = (i + 1) % m,
          k = (j + 1) % n;
        idx.push(i * n + j, i * n + k, next * n + k, i * n + j, next * n + k, next * n + j);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    geo.setIndex(idx);
    this.add(geo, color, zero, warmth);
  }
  // Domed bands with generous fillets and elliptical cross section.
  arch(
    x: number,
    w: number,
    r: number,
    depth: number,
    color: number,
    gloss = 0.67,
    a = 0,
    b = PI,
    bevel = 0.048,
  ) {
    const half = w / 2;
    const fillet = Math.min(bevel, half * 0.98, depth * 0.48);
    const profile: [number, number, number, number][] = [];
    for (const [sx, sy, angle] of [
      [1, 1, 0],
      [-1, 1, 0.5],
      [-1, -1, 1],
      [1, -1, 1.5],
    ]) {
      for (let i = 0; i <= 4; i++) {
        const v = PI * (angle + i / 8);
        const dx = Math.cos(v),
          dy = Math.sin(v);
        profile.push([
          x + sx * (half - fillet) + dx * fillet,
          r - depth / 2 + sy * (depth / 2 - fillet) + dy * fillet,
          dx,
          dy,
        ]);
      }
    }
    const pos: number[] = [],
      normal: number[] = [],
      idx: number[] = [];
    const n = profile.length,
      steps = Math.max(5, Math.ceil((b - a) * 10));
    const point = (j: number, i: number) => j * n + (i % n);
    for (let j = 0; j <= steps; j++) {
      const angle = a + ((b - a) * j) / steps;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (let i = 0; i < n; i++) {
        const [vx, rr, nx, ny] = profile[i];
        pos.push(vx, 0.105 + rr * s * 1.028, rr * c);
        const norm = new Vector3(nx, (ny * s) / 1.028, ny * c).normalize();
        normal.push(norm.x, norm.y, norm.z);
        if (j) {
          idx.push(
            point(j - 1, i),
            point(j - 1, i + 1),
            point(j, i + 1),
            point(j, i + 1),
            point(j, i),
            point(j - 1, i),
          );
        }
      }
    }
    for (let i = 1; i < n - 1; i++) {
      idx.push(
        point(0, 0),
        point(0, i + 1),
        point(0, i),
        point(steps, 0),
        point(steps, i),
        point(steps, i + 1),
      );
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    geo.setIndex(idx.reverse());
    this.add(geo, color, zero, gloss);
  }
  pipe(points: V[], radius: number, color: number, gloss = 0.65) {
    this.add(
      new TubeGeometry(
        new CatmullRomCurve3(points.map((p) => new Vector3(...p))),
        Math.max(10, points.length),
        radius,
        8,
      ),
      color,
      zero,
      gloss,
    );
  }
  gem(shape: Shape, pos: V, depth: number, bevel: number, color: number, gloss = 0.7, rot: V = zero) {
    this.add(
      new ExtrudeGeometry(shape, {
        depth,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 4,
        curveSegments: 5,
      }),
      color,
      pos,
      gloss,
      rot,
    );
  }
  ring(pos: V, r: number, tube: number, color: number, gloss = 0.8) {
    this.add(new TorusGeometry(r, tube, 10, 36), color, pos, gloss);
  }
}

const themes = [
  {
    band: 0xffae45,
    edge: 0xffc653,
    line: 0x72280b,
    top: 0xe9843b,
    chest: 0xe67b34,
    trim: 0x772a0c,
    inside: 0x6b290d,
  },
  {
    band: 0xc4e1ff,
    edge: 0xe8f7ff,
    line: 0x345090,
    top: 0x2d9aff,
    chest: 0x1673ec,
    trim: 0x0b2568,
    inside: 0x10347b,
  },
  {
    band: 0xffbf17,
    edge: 0xffdc30,
    line: 0x993c09,
    top: 0x3258d5,
    chest: 0x1d3aae,
    trim: 0x0c124c,
    inside: 0x982c1b,
  },
];

function starShape(radius: number, inset: number, count = 5) {
  const shape = new Shape();
  for (let i = 0; i < count * 2; i++) {
    const a = (PI * i) / count,
      r = radius * (i % 2 ? inset : 1);
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else shape.moveTo(0, radius);
  }
  shape.closePath();
  return shape;
}

function tennis(lock: Batch) {
  const ball: V = [0, 0, 1.378];
  lock.bead([0, 0, 1.24], [0.506, 0.506, 0.17], 0x602107, 0.26);
  lock.ring([0, 0, 1.34], 0.407, 0.098, 0xf99818);
  lock.ring([0, 0, 1.396], 0.4, 0.053, 0xffd844);
  lock.ring([0, 0, 1.394], 0.346, 0.031, 0x73310d, 0.33);
  lock.add(new SphereGeometry(0.338, 32, 22), 0xb9ed10, ball, 0.27);
  for (const s of [-1, 1]) {
    const controls: V[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = -PI * 0.53 + (i * PI * 1.06) / 28;
      const y = s * (0.122 + 0.083 * Math.sin(t) ** 2);
      const r = Math.sqrt(0.336 ** 2 - y * y),
        x = r * Math.sin(t);
      controls.push([0.81 * x - 0.586 * y, 0.586 * x + 0.81 * y, ball[2] + r * Math.cos(t)]);
    }
    lock.pipe(controls, 0.026, 0xfffee7, 0.22);
  }
}

function crystal(lock: Batch) {
  const diamond = new Shape();
  diamond.moveTo(0, 0.44);
  diamond.lineTo(0.375, 0);
  diamond.lineTo(0, -0.44);
  diamond.lineTo(-0.375, 0);
  diamond.closePath();
  lock.gem(diamond, [0, 0, 1.24], 0.07, 0.147, 0x163782, 0.3);
  lock.gem(diamond, [0, 0, 1.33], 0.063, 0.126, 0xcbecff, 0.82);
  lock.gem(diamond, [0, 0, 1.426], 0.073, 0.038, 0x2377df, 0.42);
  const points: V[] = [
    [0, 0.41, 1.51],
    [-0.34, 0, 1.51],
    [0, -0.41, 1.51],
    [0.34, 0, 1.51],
  ];
  const inner: V[] = points.map(([x, y]) => [x * 0.57 - 0.031, y * 0.57 + 0.044, 1.68]);
  const face = (a: V, b: V, c: V, col: number) => {
    const geom = new BufferGeometry();
    geom.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c], 3));
    geom.computeVertexNormals();
    lock.add(geom, col, zero, 0.45);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(points[i], points[j], inner[j], [0x78fcff, 0x1aa3ee, 0x1381ed, 0x16cfee][i]);
    face(inner[j], inner[i], points[i], [0xeaffff, 0x28ddff, 0x19b1fa, 0x35afff][i]);
    face(inner[i], inner[j], [-0.031, 0.044, 1.71], [0x37f4ff, 0x0acaff, 0x07a4ff, 0x08ddff][i]);
  }
  lock.gem(starShape(0.065, 0.28, 4), [-0.118, 0.124, 1.715], 0.006, 0.009, 0xffffff, 0.3);
}

function crown(lock: Batch) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const wing = new Shape();
      const d = i * 0.18;
      wing.moveTo(0.28, -d);
      wing.bezierCurveTo(0.43, 0.17 - d, 0.77, 0.096 - d, 0.955 - d, 0.222 - d);
      wing.quadraticCurveTo(1.026 - d, 0.223 - d, 0.984 - d, 0.118 - d);
      wing.quadraticCurveTo(0.85 - d, -0.147 - d, 0.31, -0.136 - d);
      wing.closePath();
      lock.gem(
        wing,
        [0, 0, 1.274 + (s < 0 ? 0.055 : 0) - i * 0.049],
        0.055,
        0.058,
        i ? 0xffa000 : 0xffd332,
        0.47,
        s < 0 ? [0, PI, 0] : zero,
      );
    }
  }
  lock.gem(starShape(0.492, 0.61), [0, 0, 1.344], 0.073, 0.101, 0x933406, 0.3);
  lock.gem(starShape(0.477, 0.6), [0, 0, 1.435], 0.078, 0.089, 0xffc31b, 0.64);
  lock.gem(starShape(0.309, 0.56), [0, 0, 1.559], 0.056, 0.044, 0xffeb61, 0.65);
}
export function buildChest(tier: number, material: ShaderMaterial) {
  const { band, edge, line, top, chest, trim, inside } = themes[tier - 1];
  const wood = tier === 1,
    gold = tier === 3;
  const body = new Batch(),
    lid = new Batch(),
    lock = new Batch();
  // Padded tub. Width 3.16, height 2.73. No separate feet or visible screw heads.
  body.block([0, -1.155, 0], [3.106, 0.48, 2.268], 0.236, band, 0.63);
  body.block([0, -0.95, 0], [2.558, 0.239, 1.782], 0.118, inside, -0.2);
  body.rim(-0.599, 1.199, 2.948, 2.093, 0.452, 0.344, 0.105, wood ? trim : chest, 0.33);
  if (wood) {
    for (let i = 0; i < 2; i++)
      body.rim(-0.839 + i * 0.477, 0.462, 3.006, 2.147, 0.425, 0.179, 0.067, i ? chest : 0xc8662c, 0.17);
  }
  for (const s of [-1, 1]) {
    body.block([s * 1.092, -0.622, 0], [0.408, 1.208, 2.278], 0.168, band, 0.63);
    body.add(new CylinderGeometry(0.096, 0.096, 0.475, 18), trim, [s * 0.969, 0.025, -1.063], 0.37, [
      0,
      0,
      PI / 2,
    ]);
  }
  body.rim(-0.116, 0.299, 3.169, 2.355, 0.45, 0.354, 0.129, band, 0.78);
  body.rim(0.046, 0.088, 3.016, 2.225, 0.437, 0.321, 0.038, trim, -0.2);

  // Large padded barrel and just two broad end bands. Each rounded lip follows the hinge.
  lid.arch(0, 2.817, 1.089, 0.254, top, 0.36, 0, PI, 0.107);
  for (const s of [-1, 1]) {
    lid.arch(s * 1.214, 0.555, 1.177, 0.405, band, 0.72, 0, PI, 0.196);
    lid.arch(s * 1.291, 0.351, 0.915, 0.913, top, 0.39, 0, PI, 0.167);
  }
  lid.rim(0.197, 0.262, 3.141, 2.347, 0.468, 0.341, 0.122, band, 0.61);
  if (wood) {
    const t = PI * 0.242;
    for (const a of [t, PI - t]) {
      lid.add(
        new CylinderGeometry(0.018, 0.018, 1.926, 8),
        trim,
        [0, 0.105 + 1.088 * Math.sin(a) * 1.028, 1.088 * Math.cos(a)],
        0.08,
        [0, 0, PI / 2],
      );
    }
  }
  lock.block([0, 0, 1.172], [0.338, 0.348, 0.337], 0.128, line, 0.31);
  if (wood) tennis(lock);
  else if (!gold) crystal(lock);
  else {
    crown(lock);
    const crownTop = new Shape();
    crownTop.moveTo(-0.32, 0.02);
    crownTop.lineTo(-0.39, 0.262);
    crownTop.lineTo(-0.168, 0.154);
    crownTop.lineTo(0, 0.376);
    crownTop.lineTo(0.168, 0.154);
    crownTop.lineTo(0.39, 0.262);
    crownTop.lineTo(0.32, 0.02);
    crownTop.closePath();
    lid.gem(crownTop, [0, 0.677, 0.951], 0.089, 0.069, edge, 0.63, [-0.45, 0, 0]);
    lid.block([0, 0.67, 1.02], [0.849, 0.133, 0.23], 0.063, band, 0.64);
    for (const x of [-1, 0, 1])
      lid.bead([x * 0.418, x ? 0.961 : 1.078, x ? 0.86 : 0.805], [0.101, 0.101, 0.095], edge, 0.71);
  }
  const root = new Group(),
    hinge = new Group();
  const base = body.mesh(material),
    barrel = lid.mesh(material),
    latch = lock.mesh(material);
  root.name = ['Wood', 'Silver', 'Gold'][tier - 1];
  base.name = 'ChestBody';
  barrel.name = 'ChestLid';
  latch.name = 'Latch';
  hinge.name = 'Hinge';
  hinge.position.set(0, 0.075, -1.088);
  barrel.position.copy(hinge.position).negate();
  hinge.add(barrel);
  root.add(base, hinge, latch);
  return { root, hinge, base, barrel, latch };
}
