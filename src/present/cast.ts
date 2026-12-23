import { supportShoulders } from './limbIK';
import { fabric, pendingGeometry } from './detail';
import { isHuman, playerIds } from './squad';
import * as T from 'three';
import { inflateSync } from 'fflate';
import type { Athlete } from './athletes';

// One packed mesh per look. The offline client and the mini game share the
// same data. Only expand a mesh when a player wearing that kit enters a scene.
interface MeshRecord {
  count: number;
  faces: number;
  data: string | Uint8Array;
  detail?: { count: number; faces: number; path: string };
  joints: number[][];
  body?: unknown;
  uv?: number[];
  color: boolean;
}
let meshes: MeshRecord[] = [];
type MeshLoader = (path: string, id: number) => Promise<MeshRecord['data']>;
let stream: MeshLoader;
const requests = new Map<number, Promise<MeshRecord['data']>>();
// Cloning a Three texture also dirties the shared Source. Create every
// atlas transform before the first draw so repeated switches never re-upload it.
let previews: T.Texture[] = [];
function releasePreviews() {
  for (const preview of previews) preview?.dispose();
  previews = [];
}
import.meta.hot?.dispose(releasePreviews);
export function installCast(raw: string | MeshRecord[], image?: CanvasImageSource, loader?: MeshLoader) {
  const records: MeshRecord[] = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(records) || !playerIds.every((id) => records[id]?.uv)) throw Error('球员模型不完整');
  stream = loader;
  requests.clear();
  // A sparse release may contain any subset of the six Q skins. Never
  // activate an old human mesh, even when an old host still cached its pack.
  meshes = records.map((record, id) =>
    playerIds.includes(id) || (isHuman(id) && record?.uv && record.data) ? record : null,
  );
  releasePreviews();
  if (!image) return;
  const kit = fabric(image);
  kit.userData.wardrobe = true;
  previews = meshes.map((record, index) => {
    const box = record?.uv;
    if (!box) return null;
    const preview = index === 0 ? kit : kit.clone();
    preview.offset.set(box[0] / 2048, box[1] / 2048);
    preview.repeat.set(box[2] / 2048, box[3] / 2048);
    return preview;
  });
}
export function bindPlayer(m: Athlete, g: T.BufferGeometry, joints: number[][], body?: unknown) {
  const mesh = m.skin;
  mesh.geometry.dispose();
  mesh.geometry = g;
  mesh.material.vertexColors = !!g.attributes.color;
  // The full map uses the same geometry with an identity texture transform.
  if (g.attributes.uv) mesh.material.map = previews[m.userData.look] ?? null;
  if (body) m.userData.body = body;
  mesh.skeleton.bones.forEach((b, i) => {
    if (joints[i]) b.position.fromArray(joints[i]);
    else if (b.name.startsWith('Deltoid')) b.position.copy(m.parts['Arm' + b.name.slice(-1)].position);
    else throw Error('Missing joint ' + b.name);
  });
  // Recreate the reference frame used by the offline skin fitter. The
  // animated angles are absolute targets, so reset before playing a clip.
  const stance = m.userData.body?.stance;
  if (stance) {
    for (const side of ['L', 'R']) {
      m.parts['Arm' + side].rotation.z = (side === 'L' ? 1 : -1) * stance.spread;
      m.parts['Elbow' + side].rotation.x = stance.elbow ?? 0;
      m.parts['Hip' + side].rotation.x = stance.hip;
      m.parts['Knee' + side].rotation.x = stance.knee;
      m.parts['Shoe' + side].rotation.x = stance.shoe;
    }
  }
  supportShoulders(m);
  m.updateMatrixWorld(true);
  mesh.skeleton.calculateInverses();
  if (stance) {
    for (const side of ['L', 'R'])
      for (const part of ['Arm', 'Elbow', 'Hip', 'Knee', 'Shoe']) m.parts[part + side].quaternion.identity();
    supportShoulders(m);
    m.updateMatrixWorld(true);
  }
}
function decode(data: string) {
  // Older mini game engines have neither atob nor TextDecoder.
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new Uint8Array((data.length * 3) >> 2);
  let n = 0,
    rem = 0,
    bits = 0;
  for (let i = 0; i < data.length && data[i] !== '='; i++) {
    rem = (rem << 6) | chars.indexOf(data[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[n++] = (rem >> bits) & 255;
    }
  }
  return inflateSync(bytes.subarray(0, n));
}
export function hasLook(id: number) {
  return !!meshes[id];
}
function geometry(src: MeshRecord) {
  const { count: n, faces, uv, color } = src;
  const g = new T.BufferGeometry(),
    bytes = typeof src.data === 'string' ? decode(src.data) : inflateSync(src.data);
  let offset = 0;
  function take(size: number) {
    const start = offset;
    offset += size;
    return bytes.subarray(start, offset);
  }
  function shorts(size: number) {
    const a = take(size * 2);
    return new Uint16Array(a.buffer, a.byteOffset, size);
  }
  g.setIndex(new T.BufferAttribute(shorts(faces * 3), 1));
  const xyz = new Float32Array(n * 3);
  const positions = shorts(n * 3);
  for (let i = 0; i < xyz.length; i++) xyz[i] = (positions[i] - 32768) / 7000;
  g.setAttribute('position', new T.BufferAttribute(xyz, 3));
  if (uv) {
    const st = new Float32Array(n * 2),
      local = shorts(n * 2);
    for (let i = 0; i < st.length; i++) st[i] = local[i] / 65535;
    g.setAttribute('uv', new T.BufferAttribute(st, 2));
  }
  const normal = take(n * 3);
  g.setAttribute(
    'normal',
    new T.BufferAttribute(new Int8Array(normal.buffer, normal.byteOffset, normal.length), 3, true),
  );
  g.setAttribute('skinIndex', new T.BufferAttribute(take(n * 4), 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(take(n * 4), 4, true));
  if (color) g.setAttribute('color', new T.BufferAttribute(take(n * 3), 3, true));
  if (offset !== bytes.length) throw Error('球员网格数据损坏');
  return g;
}

export function useLook(m: Athlete, id: number) {
  const src = meshes[id];
  if (!src) return;
  const g = geometry(src);
  m.userData.look = id;
  bindPlayer(m, g, src.joints, src.body);
  const detail = src.detail;
  if (!detail || !stream) return;
  let alive = true, attempts = 0, retryAt = 0;
  g.addEventListener('dispose', () => {
    alive = false;
    pendingGeometry.delete(g);
  });
  const upgrade = async () => {
    if (Date.now() < retryAt) return;
    pendingGeometry.delete(g);
    attempts++;
    let request = requests.get(id);
    if (!request) {
      request = stream(detail.path, id);
      requests.set(id, request);
    }
    try {
      const data = await request;
      if (!alive || meshes[id] !== src || m.skin.geometry !== g) return;
      // Keep the current pose, bind matrices, material and atlas transform.
      // The preview and the full mesh share the same authored skeleton.
      const original = geometry({ ...src, count: detail.count, faces: detail.faces, data });
      m.skin.geometry = original;
      m.skin.boundingBox = m.skin.boundingSphere = null;
      g.dispose();
    } catch (error) {
      if (requests.get(id) === request) requests.delete(id);
      if (!alive || meshes[id] !== src) return;
      if (attempts < 3) {
        retryAt = Date.now() + 500 * attempts;
        pendingGeometry.set(g, upgrade);
      } else console.warn('球员高清模型加载失败', id, error);
    }
  };
  pendingGeometry.set(g, upgrade);
}
