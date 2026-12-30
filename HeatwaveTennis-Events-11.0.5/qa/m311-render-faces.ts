import * as T from 'three';

// The compact software pass has a single perspective view and no shadow
// pass. Keep the CPU geometry intact for echoes and independent views.
function filterFor(mesh: T.Mesh) {
  const geometry = mesh.geometry, index = geometry.index!;
  const full = index.array, visible = full.slice();
  const positions = geometry.attributes.position;
  const planes = new Float32Array(4 * full.length / 3);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0, j = 0; i < full.length; i += 3, j += 4) {
    a.fromBufferAttribute(positions, full[i]);
    b.fromBufferAttribute(positions, full[i + 1]).sub(a);
    c.fromBufferAttribute(positions, full[i + 2]).sub(a);
    b.cross(c).normalize().toArray(planes, j);
    planes[j + 3] = -b.dot(a);
  }
  const inverse = new T.Matrix4(), eye = new T.Vector3();
  const start = geometry.drawRange.start, count = geometry.drawRange.count;
  return {
    select(origin: T.Vector3) {
      if (!mesh.visible || !mesh.parent?.visible) return false;
      eye.copy(origin).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      const { x, y, z } = eye;
      // Keep a generous margin around silhouettes, including thin details.
      const limit = -.36 * eye.length();
      let size = 0;
      for (let i = 0, j = 0; i < full.length; i += 3, j += 4) {
        if (x*planes[j] + y*planes[j+1] + z*planes[j+2] + planes[j+3] < limit) continue;
        visible[size++] = full[i];
        visible[size++] = full[i+1];
        visible[size++] = full[i+2];
      }
      index.array = visible;
      index.needsUpdate = true;
      geometry.setDrawRange(0, size);
      return true;
    },
    restore() {
      index.array = full;
      index.needsUpdate = true;
      geometry.setDrawRange(start, count);
    },
  };
}

function rigidParts(model: T.Object3D) {
  const result: ReturnType<typeof filterFor>[] = [];
  const shared = new Set<T.BufferGeometry>(), seen = new Set<T.BufferGeometry>();
  model.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    if (seen.has(o.geometry)) shared.add(o.geometry);
    seen.add(o.geometry);
  });
  model.traverse(o => {
    if (!(o instanceof T.Mesh) || o instanceof T.SkinnedMesh || shared.has(o.geometry)) return;
    if (!o.parent?.name.startsWith('Head_')) return;
    if (!(o.material instanceof T.MeshStandardMaterial) || o.material.transparent || o.material.side !== T.FrontSide) return;
    if (!o.geometry.index || o.geometry.index.count < 2700) return;
    result.push(filterFor(o));
  });
  return result;
}

export function rallyFaces() {
  const cache = new WeakMap<T.Object3D, ReturnType<typeof rigidParts>>();
  const active: ReturnType<typeof rigidParts> = [];
  const eye = new T.Vector3();
  function restore() {
    for (const piece of active) piece.restore();
    active.length = 0;
  }
  function select(camera: T.Camera, players: T.Object3D[]) {
    restore();
    if (!(camera instanceof T.PerspectiveCamera)) return;
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const model of players) {
      if (!model.visible) continue;
      let pieces = cache.get(model);
      if (!pieces) cache.set(model, pieces = rigidParts(model));
      for (const piece of pieces) if (piece.select(eye)) active.push(piece);
    }
  }
  return { select, restore };
}
