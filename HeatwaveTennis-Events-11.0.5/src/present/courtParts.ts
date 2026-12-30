import * as T from 'three';

type Piece = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;

// The shell, shoes, piping and racket are rigid in their own bone's space.
// Preserve that bone and all original triangles, UV seams and linear colours.
export function batchCourtParts(root: T.Object3D) {
  const groups = new Map<T.Object3D, Map<string, Piece[]>>();
  root.traverse((o) => {
    const parent = o.parent;
    if (!parent || !/^(Head_\d|Foot_[LR]|Forearm_[LR]|Shin_[LR]|Racket)$/.test(parent.name)) return;
    if (!(o instanceof T.Mesh) || o instanceof T.SkinnedMesh || !o.visible || o.children.length) return;
    const m = o.material;
    if (!(m instanceof T.MeshStandardMaterial) || m.map || m.transparent || m.vertexColors) return;
    const key = m.userData.inkLayer == null ? m.customProgramCacheKey() : 'courtInk3_' + m.userData.inkLayer;
    // Face and clothing shaders use local position. Small pieces use different shadow flags.
    if (!key.startsWith('courtInk3_') || key === 'courtInk3_5' || key === 'courtInk3_8') return;
    const attrs = o.geometry.attributes;
    if (!attrs.normal || !attrs.uv || attrs.position.count <= 60) return;
    o.updateMatrix();
    if (o.matrix.determinant() <= 0) return;
    o.matrixAutoUpdate = false;
    if (!groups.has(parent)) groups.set(parent, new Map());
    const byMaterial = groups.get(parent)!;
    const id = key + '/' + m.side;
    if (!byMaterial.has(id)) byMaterial.set(id, []);
    byMaterial.get(id)!.push(o);
  });
  for (const [parent, group] of groups) {
    for (const parts of group.values()) {
      if (parts.length < 2) continue;
      const { material: base, userData } = parts[0];
      const tinted = parts.some((p) => !p.material.color.equals(base.color));
      let vertices = 0,
        elements = 0;
      for (const { geometry: g } of parts) {
        vertices += g.attributes.position.count;
        elements += g.index?.count ?? g.attributes.position.count;
      }
      const geo = new T.BufferGeometry();
      const pos = new Float32Array(vertices * 3),
        norm = new Float32Array(vertices * 3);
      const uv = new Float32Array(vertices * 2),
        color = tinted ? new Float32Array(vertices * 3) : null;
      const index = vertices > 65535 ? new Uint32Array(elements) : new Uint16Array(elements);
      const v = new T.Vector3(),
        normal = new T.Matrix3();
      let offset = 0,
        at = 0;
      for (const part of parts) {
        const g = part.geometry,
          a = g.attributes,
          count = a.position.count;
        normal.getNormalMatrix(part.matrix);
        uv.set(a.uv.array, offset * 2);
        for (let i = 0; i < count; ++i) {
          const j = (i + offset) * 3;
          v.fromBufferAttribute(a.position, i).applyMatrix4(part.matrix).toArray(pos, j);
          v.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal).toArray(norm, j);
          if (color) part.material.color.toArray(color, j);
        }
        if (g.index) {
          for (let i = 0; i < g.index.count; i++) index[at++] = offset + g.index.array[i];
        } else {
          for (let i = 0; i < count; i++) index[at++] = offset + i;
        }
        offset += count;
        parent.remove(part);
      }
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(norm, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(new T.BufferAttribute(index, 1));
      const material = tinted ? base.clone() : base;
      if (color) {
        geo.setAttribute('color', new T.BufferAttribute(color, 3));
        material.color.setHex(0xffffff);
        material.vertexColors = true;
        material.onBeforeCompile = base.onBeforeCompile;
        material.customProgramCacheKey = base.customProgramCacheKey;
      }
      const batch = new T.Mesh(geo, material);
      batch.userData.surface = userData.surface;
      batch.name = parts[0].name;
      batch.matrixAutoUpdate = false;
      parent.add(batch);
    }
  }
}
