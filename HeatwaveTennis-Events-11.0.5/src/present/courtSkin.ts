import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Single-surface mini games, private contexts and software renderers keep
// the original meshes. Batching only reduced CPU time on hardware WebGL2.
export function canBatchCourtSkin(software: boolean | undefined, caps?: Pick<T.WebGLCapabilities, "isWebGL2" | "floatVertexTextures">) {
  return software === false && caps?.isWebGL2 === true && caps.floatVertexTextures === true;
}

// The opaque court rig binds its gloves and limbs directly to the rig root.
// Keep the original bones, skin weights and materials. Shared bone names do
// not imply a shared bind pose, so offset the joint indices for each part.
export function batchCourtSkin(model: T.Object3D) {
  const root = model.getObjectByName('Actor');
  if (!root) return;
  const groups = new Map<T.MeshStandardMaterial, T.SkinnedMesh[]>();
  const identity = new T.Matrix4();
  for (const part of root.children) {
    if (!(part instanceof T.SkinnedMesh) || !/^(Glove|ArmSkin|LegSkin)_[LR]$/.test(part.name)) continue;
    if (!(part.material instanceof T.MeshStandardMaterial) || part.material.transparent) continue;
    if (!part.visible || part.children.length || part.bindMode !== T.AttachedBindMode) continue;
    part.updateMatrix();
    if (!part.matrix.equals(identity)) continue;
    const group = groups.get(part.material);
    if (group) group.push(part);
    else groups.set(part.material, [part]);
  }
  for (const [material, parts] of groups) {
    const first = parts[0];
    if (parts.length < 2 || !parts.every(p => p.bindMatrix.equals(first.bindMatrix))) continue;
    const geometry = mergeGeometries(parts.map(p => p.geometry));
    if (!geometry) continue;
    const joints = geometry.attributes.skinIndex.array;
    const bones: T.Bone[] = [], inverses: T.Matrix4[] = [];
    let at = 0;
    for (const part of parts) {
      const end = at + part.geometry.attributes.skinIndex.array.length;
      for (; at < end; at++) joints[at] += bones.length;
      bones.push(...part.skeleton.bones);
      inverses.push(...part.skeleton.boneInverses);
    }
    const batch = new T.SkinnedMesh(geometry, material);
    batch.name = 'Court_' + first.name;
    batch.userData.surface = first.userData.surface;
    batch.frustumCulled = false;
    batch.bind(new T.Skeleton(bones, inverses), first.bindMatrix);
    root.remove(...parts);
    root.add(batch);
  }
}
