import { hasLook, useLook } from './cast';
import { selectedLook } from './looks';
import { playerStems } from './squad';
import * as T from 'three';
export * from './animalMotion';

type Coat = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
export interface Athlete extends T.Group {
  parts: Record<string, T.Bone>;
  skin: Coat;
  tones?: Set<T.MeshStandardMaterial>;
}

type V = T.Vector3;
type Weights = [string, number][];
type WeightField = (v: V) => Weights;
type Section = [number, number, number?, number?]; // y, width, depth, forward offset
const white = 0xfff9eb,
  ink = 0x192044;
const kits = [
  [0xf4273a, 0x991738, 0xffc52a],
  [0xffbf08, 0x28223f, 0xfffa8a],
  [0x2485fa, 0x1543bf, 0x6eefff],
  [0x10bc80, 0x075b52, 0xd1f545],
  [0x9240e9, 0x311951, 0xff91db],
  [0xffa207, 0xb24d28, 0xffeda8],
];

function skeleton(m: Athlete, human: boolean) {
  const parts = (m.parts = {} as Athlete['parts']);
  function joint(parent: string, key: string, x = 0, y = 0, z = 0) {
    const b = (parts[key] = new T.Bone());
    b.name = key;
    b.position.set(x, y, z);
    (parts[parent] ?? m).add(b);
  }
  joint('', 'Base');
  joint('Base', 'Pelvis', 0, 0.79);
  joint('Pelvis', 'Spine', 0, 0.18);
  joint('Spine', 'Chest', 0, 0.34);
  joint('Chest', 'Head', 0, 0.25);
  joint('Pelvis', 'Tail', 0, 0, -0.28);
  joint('Tail', 'TailMid');
  joint('TailMid', 'TailTip');
  for (const s of [-1, 1]) {
    const j = s < 0 ? 'R' : 'L';
    joint('Head', 'Eye' + j);
    joint('Head', 'Ear' + j);
    joint('Ear' + j, 'EarTip' + j);
    joint('Chest', 'Arm' + j, s * 0.392, 0.09);
    joint('Arm' + j, 'Elbow' + j, 0, -0.43);
    joint('Elbow' + j, 'Wrist' + j, 0, -0.43);
    joint('Pelvis', 'Hip' + j, s * 0.195, -0.02);
    joint('Hip' + j, 'Knee' + j, 0, -0.31);
    joint('Knee' + j, 'Shoe' + j, 0, -0.3);
  }
  joint('WristR', 'Racket');
  if (human) {
    joint('Chest', 'DeltoidR', -0.392, 0.09);
    joint('Chest', 'DeltoidL', 0.392, 0.09);
  }
  return parts;
}

// Circular sections run continuously over each bending joint. Radius and colour
// changes at the cuffs are sewn to the same weight field as the limb beneath.
function profile(rows: Section[], n: number) {
  const positions: number[] = [],
    index: number[] = [];
  rows.forEach(([y, x, z = x, d = 0], j) => {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      positions.push(Math.sin(a) * x, y, Math.cos(a) * z + d);
      if (j) {
        const k = j * n + i,
          l = j * n + ((i + 1) % n);
        index.push(k - n, l - n, k, k, l - n, l);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
const ramp = (y: number, a: number, b: number) => T.MathUtils.smoothstep((y - a) / (b - a), 0, 1);
function outfit(p: Athlete['parts'], id: number) {
  const [team, deep, trim] = kits[id],
    jersey = id === 1 ? deep : team;
  const mats = new Map<number, T.MeshStandardMaterial>();
  function add(k: string, g: T.BufferGeometry, c: number, field?: WeightField) {
    if (!mats.has(c)) mats.set(c, new T.MeshStandardMaterial({ color: c }));
    const mesh = new T.Mesh(g, mats.get(c));
    if (field) mesh.userData.field = field;
    p[k].add(mesh);
    return mesh;
  }
  function egg(
    k: string,
    c: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    d: number,
    n = 12,
  ) {
    const m = add(k, new T.SphereGeometry(1, n, n / 2), c);
    m.scale.set(a, b, d);
    m.position.set(x, y, z);
    return m;
  }
  function strip(k: string, c: number, rows: Section[], field?: WeightField, n = 14) {
    return add(k, profile(rows, n), c, field);
  }
  function line(k: string, c: number, a: number[], b: number[], r: number, n = 6) {
    const dir = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const m = add(k, new T.CylinderGeometry(r, r, dir.length(), n, 1, true), c);
    m.position.fromArray(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  }

  const k = 'Racket';
  strip(k, ink, [
    [-0.368, 0.052],
    [-0.338, 0.058],
    [0.169, 0.057],
    [0.19, 0],
  ]);
  for (const o of [-0.33, -0.262, -0.194, 0.15])
    strip(k, white, [
      [o, 0.061],
      [o + 0.025, 0.061],
    ]);
  for (const side of [-1, 1]) line(k, team, [0, -0.319, 0], [side * 0.203, -0.63, 0], 0.037);
  const frame = add(k, new T.TorusGeometry(0.375, 0.044, 8, 36), team);
  frame.position.y = -1;
  frame.scale.y = 1.19;
  for (const angle of [0.57, Math.PI + 0.57]) {
    const rim = add(k, new T.TorusGeometry(0.375, 0.049, 6, 8, 0.77).rotateZ(angle), trim);
    rim.position.y = -1;
    rim.scale.y = 1.19;
  }
  for (let i = -4; i <= 4; i++) {
    const d = i * 0.074,
      l = Math.sqrt(0.373 ** 2 - d * d);
    line(k, white, [-l, d * 1.19 - 1, 0], [l, d * 1.19 - 1, 0], 0.009, 4);
    line(k, white, [d, -1 - l * 1.19, 0], [d, -1 + l * 1.19, 0], 0.009, 4);
  }
}

// Bake the bind-space vertices once, keeping the articulated racket separate
// so bench players can stow it. Two draw calls regardless of species or outfit.
function assemble(m: Athlete) {
  const bones = Object.values(m.parts),
    ids = new Map(bones.map((b, i) => [b.name, i]));
  const batch = () => ({
    xyz: [] as number[],
    normal: [] as number[],
    rgb: [] as number[],
    index: [] as number[],
    weights: [] as number[],
    joints: [] as number[],
  });
  const body = batch(),
    bat = batch();
  const point = new T.Vector3(),
    norm = new T.Vector3(),
    col = new T.Color(),
    local = new T.Vector3();
  const scraps: T.Mesh[] = [];
  m.updateMatrixWorld(true);
  m.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    scraps.push(node);
    let parent = node.parent;
    while (!(parent instanceof T.Bone)) parent = parent.parent;
    const { field, blend } = node.userData;
    const inv = new T.Matrix4().copy(parent.matrixWorld).invert();
    const dst = parent === m.parts.Racket ? bat : body;
    const transform =
      dst === body ? node.matrixWorld : new T.Matrix4().multiplyMatrices(inv, node.matrixWorld);
    const nm = new T.Matrix3().getNormalMatrix(transform);
    const { position, normal, color } = node.geometry.attributes;
    const base = dst.xyz.length / 3;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(transform);
      norm.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize();
      col.copy(node.material.color);
      if (color) col.multiply(new T.Color(color.getX(i), color.getY(i), color.getZ(i)));
      dst.xyz.push(point.x, point.y, point.z);
      dst.normal.push(norm.x, norm.y, norm.z);
      dst.rgb.push(col.r, col.g, col.b);
      if (dst === bat) continue;
      let values: Weights;
      local.copy(point).applyMatrix4(inv);
      if (field) values = field(local);
      else if (blend) {
        const w = ramp(local[blend.axis as 'x' | 'y' | 'z'], blend.from, blend.to);
        values = [
          [parent.name, 1 - w],
          [blend.bone, w],
        ];
      } else values = [[parent.name, 1]];
      for (let k = 0; k < 4; k++) {
        const pair = values[k];
        dst.joints.push(pair ? ids.get(pair[0]) : 0);
        dst.weights.push(pair ? Math.max(0, pair[1]) : 0);
      }
    }
    const indices = node.geometry.index,
      reverse = transform.determinant() < 0;
    const vertex = (j: number) => base + (indices ? indices.getX(j) : j);
    for (let i = 0; i < (indices ?? position).count; i += 3)
      dst.index.push(vertex(i), vertex(i + (reverse ? 2 : 1)), vertex(i + (reverse ? 1 : 2)));
  });
  for (const piece of scraps) piece.removeFromParent();
  const geo = (b: typeof body) => {
    const g = new T.BufferGeometry();
    for (const [key, arr] of [
      ['position', b.xyz],
      ['normal', b.normal],
      ['color', b.rgb],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(arr, 3));
    g.setIndex(b.index);
    return g;
  };
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float edge=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
      float up=smoothstep(-.55,.32,normal.y);
      outgoingLight=outgoingLight*mix(vec3(.71,.70,.84),vec3(1.01,1.,.985),up)+diffuseColor.rgb*.054;
      outgoingLight+=edge*mix(vec3(.044,.035,.088),vec3(.26,.20,.14),up);
      outgoingLight*=1.-.42*smoothstep(.44,.96,edge);
      #include <opaque_fragment>`,
    );
  };
  const g = geo(body);
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(body.joints, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(body.weights, 4));
  const skin = (m.skin = new T.SkinnedMesh(g, mat));
  skin.name = 'Player';
  skin.frustumCulled = false;
  m.add(skin);
  skin.bind(new T.Skeleton(bones));
  // In r162 the built-in skin shader uses texelFetch, unavailable in GLSL ES
  // 1.00. This compact rig also fits in vertex uniforms on WebGL 1 devices.
  // Bind the same matrix palette for colour and shadow passes.
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  skin.customDepthMaterial = depth;
  for (const material of [mat, depth]) {
    const shade = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      shade.call(material, shader, renderer);
      if (renderer.capabilities.isWebGL2) return;
      const skeleton = skin.skeleton;
      if (!skeleton.boneTexture) skeleton.computeBoneTexture();
      shader.uniforms.jointTransforms = { value: skeleton.boneMatrices.subarray(0, bones.length * 16) };
      shader.vertexShader = shader.vertexShader.replace(
        '#include <skinning_pars_vertex>',
        [
          'uniform mat4 bindMatrix;',
          'uniform mat4 bindMatrixInverse;',
          'uniform mat4 jointTransforms[' + bones.length + '];',
          'mat4 getBoneMatrix(const in float i){return jointTransforms[int(i)];}',
        ].join('\n'),
      );
    };
    material.customProgramCacheKey = () => material.type + '-player-' + bones.length;
  }
  const racket = new T.Mesh(geo(bat), mat.clone());
  racket.name = 'Strings';
  m.parts.Racket.add(racket);
  racket.castShadow = skin.castShadow = true;
}

export function athlete(id: number, look = selectedLook(id), bake = false): Athlete {
  const m = new T.Group() as Athlete;
  m.name = playerStems[id];
  m.userData.number = id;
  look = selectedLook(id);
  const p = skeleton(m, true);
  if (!hasLook(look)) throw Error('人形数据尚未加载');
  outfit(p, id);
  assemble(m);
  useLook(m, look);
  return m;
}
