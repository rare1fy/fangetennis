import * as T from 'three';

/** Shared meshes, instancing and rig materials may be referenced by multiple objects. */
export function disposeScenes(...objects: T.Object3D[]) {
  const resources = new Set<
    T.BufferGeometry | T.Material | T.Texture | T.InstancedMesh | T.LightShadow | T.Skeleton
  >();
  for (const object of objects)
    object?.traverse((child) => {
      if (child instanceof T.DirectionalLight) resources.add(child.shadow);
      if (!(child instanceof T.Mesh)) return;
      if (child instanceof T.InstancedMesh) resources.add(child);
      if (child instanceof T.SkinnedMesh) resources.add(child.skeleton);
      if (child.customDepthMaterial) resources.add(child.customDepthMaterial);
      resources.add(child.geometry);
      for (const mat of Array.isArray(child.material) ? child.material : [child.material]) {
        resources.add(mat);
        if (mat.map && !mat.map.userData.wardrobe) resources.add(mat.map);
      }
    });
  for (const resource of resources) resource.dispose();
}
