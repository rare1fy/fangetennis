import * as T from "three";

type Triplet = [number, number, number];
export const tau = Math.PI * 2;
type XYZ = [number, number, number];
export type Animation = (t: number) => void;

// Parts only consumes these two attributes. The index is read-only, even when a
// caller scales or bends its copy before adding it to a batch.
export function copyShape(source: T.BufferGeometry) {
  const g = new T.BufferGeometry();
  g.setIndex(source.index);
  g.setAttribute("position", source.attributes.position.clone());
  g.setAttribute("normal", source.attributes.normal.clone());
  return g;
}

// One bevel segment on each edge. The toy shader doesn't use UVs, so the six
// faces share their rounded edges and corners (56 vertices instead of 324).
function bevelTemplate() {
  const grid = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const positions = grid.attributes.position;
  const unique = new Map<string, number>();
  const normals: number[] = [];
  const indices: number[] = [];
  const v = new T.Vector3();
  for (const index of grid.index!.array) {
    v.fromBufferAttribute(positions, index);
    const key = v.toArray().join(",");
    let i = unique.get(key);
    if (i === undefined) {
      i = unique.size;
      unique.set(key, i);
      v.set(
        v.x - Math.sign(v.x) / 6,
        v.y - Math.sign(v.y) / 6,
        v.z - Math.sign(v.z) / 6,
      ).normalize();
      normals.push(v.x, v.y, v.z);
    }
    indices.push(i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  return { geometry, normals };
}
let bevels: ReturnType<typeof bevelTemplate>;
let cube: T.BoxGeometry,
  sphereSmall: T.SphereGeometry,
  sphereLarge: T.SphereGeometry;
function boxShape(w: number, h: number, d: number, bevel: number) {
  if (!bevel) return copyShape((cube ??= new T.BoxGeometry())).scale(w, h, d);
  const { geometry, normals } = (bevels ??= bevelTemplate());
  const g = copyShape(geometry);
  const p = g.attributes.position;
  const radius = Math.min(w / 2, h / 2, d / 2, bevel);
  for (let i = 0; i < p.count; i++) {
    const x = normals[i * 3],
      y = normals[i * 3 + 1],
      z = normals[i * 3 + 2];
    p.setXYZ(
      i,
      (w / 2 - radius) * Math.sign(x) + radius * x,
      (h / 2 - radius) * Math.sign(y) + radius * y,
      (d / 2 - radius) * Math.sign(z) + radius * z,
    );
  }
  return g;
}

/** Lit toy shaders, including highlights on the bevels. Color values are authored in display space. */
export function toyMaterial() {
  return new T.ShaderMaterial({
    vertexShader: `
      attribute vec4 tint;
      varying vec3 localPos;
      varying vec4 color;
      varying vec3 N;
      void main(){
        color = tint;
        localPos=position;
        N = normalMatrix * normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 localPos;
      varying vec4 color;
      varying vec3 N;
      void main(){
        vec3 n=normalize(N);
        vec3 key=normalize(vec3(-.55,.68,.58));
        float sun=dot(key,n);
        float term=smoothstep(-.35,.82,sun);
        vec3 shade=mix(vec3(.56,.61,.82),vec3(1.08,1.065,1.04),term);
        vec3 lit=color.rgb*shade;
        float h=max(0.,dot(normalize(key+vec3(0,0,1)),n));
        float rim=pow(1.-clamp(n.z,0.,1.),3.)*smoothstep(-.4,.65,n.y);
        lit+=(color.a<-.5?.32:1.)*(.145*pow(h,23.)+.22*pow(h,118.))+rim*vec3(.39,.44,.49);
        lit*=.87+.13*smoothstep(-.8,.3,n.y);
        lit+=.12*vec3(.12,.82,1.)*pow(max(0.,dot(normalize(vec3(.87,-.28,.35)),n)),6.);
        if (color.a<-.5){
          float r=length(localPos.xz);
          if(color.a< -1.5){
            // Bright enamel edge on each stage platform.
            lit*=1.-.16*smoothstep(41.,82.,r);
            lit+=.17*(1.-smoothstep(0.,4.,abs(r-60.)));
            lit+=.06-.0015*localPos.z;
          }else{
            // Contact under the landmark and raised court.
            float shade=1.-smoothstep(.23,1.,length((localPos.xz+vec2(1.,70.))/vec2(130.,94.)));
            vec2 q=localPos.xz-vec2(26.,46.);
            q=mat2(.949,.315,-.315,.949)*q;
            float contact=1.-smoothstep(0.,17.,length(max(abs(q)-vec2(74.,83.),vec2(0.))));
            lit*=1.-.07*smoothstep(24.,181.,r)-.19*shade-.26*contact;
          }
        }
        gl_FragColor=vec4(mix(lit,color.rgb,max(0.,color.a)),1.);
      }`,
  });
}

// Rigid pieces are batched at build time. Motion pivots stay in independent meshes.
export class Parts {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private mat = new T.Matrix4();
  local(x: number, y: number, z: number, r: XYZ, fn: () => void) {
    const previous = this.mat;
    this.mat = previous
      .clone()
      .multiply(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(...r))
          .setPosition(x, y, z),
      );
    fn();
    this.mat = previous;
  }
  piece(
    geo: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    r: XYZ = [0, 0, 0],
    flat = 0,
  ) {
    const m = this.mat
      .clone()
      .multiply(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(...r))
          .setPosition(x, y, z),
      );
    geo.applyMatrix4(m);
    const k = this.positions.length / 3;
    const pos = geo.attributes.position,
      nor = geo.attributes.normal;
    const c = new T.Color(color).convertLinearToSRGB();
    for (let i = 0; i < pos.count; i++) {
      this.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.colors.push(c.r, c.g, c.b, flat);
    }
    const idx = geo.index;
    for (let i = 0; i < (idx?.count ?? pos.count); i++)
      this.indices.push(k + (idx ? idx.getX(i) : i));
    geo.dispose();
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bevel = 0,
    rot?: XYZ,
  ) {
    this.piece(boxShape(w, h, d, bevel), c, x, y, z, rot);
  }
  sphere(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rot?: XYZ,
    flat = 0,
  ) {
    const source =
      w > 16
        ? (sphereLarge ??= new T.SphereGeometry(1, 12, 7))
        : (sphereSmall ??= new T.SphereGeometry(1, 8, 5));
    this.piece(copyShape(source).scale(w, h, d), c, x, y, z, rot, flat);
  }
  disk(
    c: number,
    x: number,
    y: number,
    z: number,
    rt: number,
    h: number,
    rb = rt,
    n = 32,
    rot?: XYZ,
  ) {
    this.piece(new T.CylinderGeometry(rt, rb, h, n), c, x, y, z, rot);
  }
  line(c: number, points: Triplet[], width: number, n = 12, flat = 0) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    this.piece(
      new T.TubeGeometry(path, n, width, 7),
      c,
      0,
      0,
      0,
      undefined,
      flat,
    );
  }
  // Round the in-plane corners first so the silhouette stays soft in side light.
  relief(
    c: number,
    verts: number[][],
    round: number,
    depth: number,
    bevel: number,
    x: number,
    y: number,
    z: number,
    r?: XYZ,
  ) {
    const v = verts.map(([x, y]) => new T.Vector2(x, y)),
      s = new T.Shape();
    const from = (i: number, offset: number) => {
      const p = v[i],
        q = v[(i + offset + v.length) % v.length];
      return p.clone().lerp(q, Math.min(0.45, round / p.distanceTo(q)));
    };
    const start = from(0, -1);
    s.moveTo(start.x, start.y);
    v.forEach((p, i) => {
      const a = from(i, -1),
        b = from(i, 1);
      if (i) s.lineTo(a.x, a.y);
      s.quadraticCurveTo(p.x, p.y, b.x, b.y);
    });
    s.closePath();
    const geo = new T.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelThickness: bevel,
      bevelSize: bevel,
      curveSegments: 3,
    });
    this.piece(geo.translate(0, 0, -depth / 2), c, x, y, z, r);
  }
  // Turn a radial cross-section around the up axis, ordered from bottom to top.
  lathe(
    c: number,
    p: number[][],
    x = 0,
    y = 0,
    z = 0,
    segments = 56,
    flat = 0,
  ) {
    this.piece(
      new T.LatheGeometry(
        p.map(([r, h]) => new T.Vector2(r, h)),
        segments,
      ),
      c,
      x,
      y,
      z,
      undefined,
      flat,
    );
  }
  mesh(mat: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("tint", new T.Float32BufferAttribute(this.colors, 4));
    g.setIndex(this.indices);
    return new T.Mesh(g, mat);
  }
}

// CPU directional occlusion bake for fixed parts. Store as vertex tint so external
// GLBs share the same contact shadows and phones don't need a shadow map.
export function bakeLight(group: T.Group) {
  group.updateMatrixWorld(true);
  const res = 128,
    light = new Float32Array(res * res).fill(-1000);
  const list: { obj: T.Mesh; g: T.BufferGeometry; data: Float32Array }[] = [];
  const v = new T.Vector3();
  group.traverse((m) => {
    if (!(m instanceof T.Mesh) || !["Symbol", "Court"].includes(m.name)) return;
    const g = m.geometry,
      pos = g.attributes.position;
    const buf = new Float32Array(pos.count * 3);
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j).applyMatrix4(m.matrixWorld);
      const k = 3 * j;
      buf[k] = (v.x + 0.52 * v.y + 240) * 0.211;
      buf[k + 1] = (v.z - 0.28 * v.y + 310) * 0.211;
      buf[k + 2] = v.y;
    }
    list.push({ obj: m, g, data: buf });
    const ix = g.index!.array;
    for (let j = 0; j < ix.length; j += 3) {
      const a = ix[j] * 3,
        b = ix[j + 1] * 3,
        c = ix[j + 2] * 3;
      const ax = buf[a],
        az = buf[a + 1],
        bx = buf[b],
        bz = buf[b + 1],
        cx = buf[c],
        cz = buf[c + 1];
      const den = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (Math.abs(den) < 0.03) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        x1 = Math.min(res - 1, Math.max(ax, bx, cx));
      const z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))),
        z1 = Math.min(res - 1, Math.max(az, bz, cz));
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / den;
          const w = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / den;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const y = buf[a + 2] * (1 - u - w) + buf[b + 2] * u + buf[c + 2] * w;
          light[x + z * res] = Math.max(light[x + z * res], y);
        }
    }
  });
  for (const { g, data } of list) {
    const tint = g.attributes.tint;
    for (let j = 0; j < tint.count; j++) {
      const x = Math.round(data[j * 3]),
        z = Math.round(data[3 * j + 1]),
        h = data[j * 3 + 2];
      let occ = 0;
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          if (light[x + dx + (z + dz) * res] > h + 9) occ++;
      const c = 0.022 * occ + 0.105 * Math.max(0, 1 - h / 58);
      tint.setXYZ(
        j,
        tint.getX(j) * (1 - c),
        tint.getY(j) * (1 - 0.91 * c),
        tint.getZ(j) * (1 - 0.58 * c),
      );
    }
  }
}
