import * as T from 'three';

const point = new T.Vector3();

// A frozen outline is sampled at most once per 70 ms. Reuse each of the
// three buffers on a side, without keeping a second animated skeleton alive.
export function captureAfterImage(m: T.Object3D, image: T.Group, mat: T.Material) {
  m.updateMatrixWorld(true);
  let idx = 0;
  m.traverseVisible((part) => {
    if (!(part instanceof T.Mesh)) return;
    const src = part.geometry;
    let echo = image.children[idx++] as T.Mesh;
    if (!echo) {
      echo = new T.Mesh(src, mat);
      echo.matrixAutoUpdate = false;
      echo.frustumCulled = false;
      image.add(echo);
    }
    if (echo.geometry.userData.snapshot !== src.id) {
      if (echo.geometry.userData.snapshot !== undefined) echo.geometry.dispose();
      if (part instanceof T.SkinnedMesh || part.userData.skin) {
        const geometry = new T.BufferGeometry();
        geometry.userData.snapshot = src.id;
        if(src.index) geometry.setIndex(src.index.clone());
        geometry.setAttribute(
          'position',
          new T.BufferAttribute(new Float32Array(src.attributes.position.count * 3), 3).setUsage(
            T.DynamicDrawUsage,
          ),
        );
        echo.geometry = geometry;
      } else echo.geometry = src;
    }
    if (part instanceof T.SkinnedMesh || part.userData.skin) {
      const attr = echo.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        part.getVertexPosition(i, point);
        attr.setXYZ(i, point.x, point.y, point.z);
      }
      attr.needsUpdate = true;
    }
    echo.matrix.copy(part.matrixWorld);
    echo.matrixWorldNeedsUpdate = true;
    echo.visible = true;
  });
  for (; idx < image.children.length; idx++) image.children[idx].visible = false;
}
