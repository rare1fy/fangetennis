import * as T from 'three';

// Each layer is a single frozen world-space mesh. Keep only positions and indices:
// no duplicate rig, textures, face canvas or per-part draw calls.
export type Echo = T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> & {
  stamp: number;
  owner: number;
  direction: number;
  origin: number;
};
const point = new T.Vector3();
function freeze(actor: T.Object3D, echo: Echo) {
  actor.updateMatrixWorld(true);
  const parts: T.Mesh[] = [];
  let count = 0,
    indices = 0;
  actor.traverseVisible((part) => {
    if (!(part instanceof T.Mesh) || part.name === 'TennisBall') return;
    parts.push(part);
    count += part.geometry.attributes.position.count;
    indices += part.geometry.index?.count ?? part.geometry.attributes.position.count;
  });
  const layout = parts.map((o) => o.geometry.id).join('/');
  if (echo.geometry.userData.layout !== layout) {
    echo.geometry.dispose();
    const geo = (echo.geometry = new T.BufferGeometry());
    geo.userData.layout = layout;
    geo.setAttribute(
      'position',
      new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
    );
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    let off = 0,
      at = 0;
    for (const { geometry: g } of parts) {
      const n = g.attributes.position.count,
        src = g.index?.array;
      if (src) for (let j = 0; j < src.length; j++) index[at++] = off + src[j];
      else for (let j = 0; j < n; j++) index[at++] = off + j;
      off += n;
    }
    geo.setIndex(new T.BufferAttribute(index, 1));
  }
  const out = echo.geometry.attributes.position;
  let at = 0;
  for (const part of parts) {
    const src = part.geometry.attributes.position;
    for (let i = 0; i < src.count; i++) {
      if (part instanceof T.SkinnedMesh) part.getVertexPosition(i, point);
      else point.fromBufferAttribute(src, i);
      point.applyMatrix4(part.matrixWorld);
      out.setXYZ(at++, point.x, point.y, point.z);
    }
  }
  out.needsUpdate = true;
  echo.owner = actor.id;
  echo.origin = actor.position.x;
}
export function updateEchoes(
  scene: T.Scene,
  pool: Echo[],
  actor: T.Object3D,
  time: number,
  live: boolean,
  diveDir: number,
  volley: number,
) {
  const head = pool[0];
  if (!live || (head && (time < head.stamp || head.owner !== actor.id))) {
    for (const layer of pool) {
      layer.visible = false;
      layer.stamp = -Infinity;
    }
    if (!live) return;
  }
  const cut = volley === 1 || volley === 4;
  if ((diveDir || cut) && (!head || time - head.stamp >= 0.064)) {
    let layer = pool.length < 3 ? null : pool.pop();
    if (!layer) {
      layer = new T.Mesh(
        new T.BufferGeometry(),
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      ) as Echo;
      layer.name = 'CourtEcho';
      layer.frustumCulled = false;
      scene.add(layer);
    }
    freeze(actor, layer);
    layer.stamp = time;
    layer.direction = diveDir;
    layer.material.color.setHex(diveDir ? 0x92f6ff : volley === 1 ? 0xffe252 : 0xb790ff);
    pool.unshift(layer);
  }
  for (const layer of pool) {
    const dt = time - layer.stamp,
      t = dt / 0.305;
    layer.visible = t >= 0 && t < 1;
    if (!layer.visible) continue;
    // Ground-hugging dives do not have a positive leap height. Leave the
    // old pose where it was, adding separation only when the root stalls.
    const dir = layer.direction;
    const traveled = (actor.position.x - layer.origin) * dir;
    layer.position.x = -dir * Math.min(1.72, Math.max(0, 0.26 + 1.82 * t - traveled));
    layer.material.opacity = (dir ? 0.34 : 0.23) * (1 - t) ** 1.28;
  }
}
