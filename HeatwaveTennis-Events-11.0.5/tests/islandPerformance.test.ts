import { expect, it } from "vitest";
import * as T from "three";
import { createIslandScene, type IslandView } from "../src/islands";
import { Parts } from "../src/islands/model";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

it("preserves triangle positions, normals and tints while sharing bevel vertices", () => {
  const before = new Parts(),
    after = new Parts();
  const rot: [number, number, number] = [-0.08, 0.73, 1.2];
  for (const bevel of [0, 0.7, 4, 11]) {
    const original = bevel
      ? new RoundedBoxGeometry(32, 9, 11, 1, bevel)
      : new T.BoxGeometry(32, 9, 11);
    before.piece(original, 0xff9922, 0, 1, -3, rot);
    after.box(0xff9922, 0, 1, -3, 32, 9, 11, bevel, rot);
  }
  const mat = new T.MeshBasicMaterial();
  const initial = before.mesh(mat).geometry;
  const compact = after.mesh(mat).geometry;
  expect(compact.attributes.position.count).toBeLessThan(
    initial.attributes.position.count / 4,
  );
  const a = initial.toNonIndexed(),
    b = compact.toNonIndexed();
  for (const attr of ["position", "normal", "tint"])
    expect(b.attributes[attr].array).toEqual(a.attributes[attr].array);
});

function capture() {
  let scene: T.Scene, camera: T.OrthographicCamera;
  const renderer = {
    getViewport: (v: T.Vector4) => v.set(0, 0, 900, 1600),
    getSize: (v: T.Vector2) => v.set(900, 1600),
    setViewport() {},
    setScissor() {},
    render(s: T.Scene, c: T.OrthographicCamera) {
      scene = s;
      camera = c;
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
    },
  } as unknown as T.WebGLRenderer;
  const map = createIslandScene(renderer);
  function stats() {
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    let calls = 0,
      vertices = 0,
      bytes = 0,
      uploads = 0,
      islands = 0;
    let clouds: T.InstancedMesh;
    const geos = new Set<T.BufferGeometry>();
    scene.traverse((obj) => {
      if (!(obj instanceof T.Mesh) || geos.has(obj.geometry)) return;
      if (obj.name === "Court") islands++;
      if (obj instanceof T.InstancedMesh) clouds = obj;
      const g: T.BufferGeometry = obj.geometry;
      geos.add(g);
      bytes += g.index?.array.byteLength ?? 0;
      for (const attr of Object.values(g.attributes))
        bytes += attr.array.byteLength;
      if (g.attributes.color)
        uploads += (g.attributes.position as T.BufferAttribute).version;
    });
    scene.traverseVisible((obj) => {
      if (
        !(obj instanceof T.Mesh) ||
        (obj.frustumCulled && !frustum.intersectsObject(obj))
      )
        return;
      const m = obj.material;
      const passes =
        m.transparent && m.side === T.DoubleSide && !m.forceSinglePass ? 2 : 1;
      const g: T.BufferGeometry = obj.geometry;
      const n = obj instanceof T.InstancedMesh ? obj.count : 1;
      calls += passes;
      vertices += passes * n * g.attributes.position.count;
    });
    return { calls, vertices, bytes, uploads, clouds, islands };
  }
  return { map, stats };
}

it("builds islands once as they come into view and batches the visible clouds in depth order", () => {
  const { map, stats } = capture();
  const state: IslandView = {
    island: 0,
    stage: false,
    progress: 0,
    scroll: 0,
    cleared: 0,
    now: 5784,
    motion: true,
  };
  map.draw(state);
  const first = stats();
  expect(first.islands).toBe(4);
  expect(first.bytes).toBeLessThan(4_000_000);
  expect(first.calls).toBeLessThan(52);
  expect(first.vertices).toBeLessThan(85_000);
  const { clouds } = first;
  expect(clouds.count).toBe(10);
  const alpha = clouds.geometry.attributes.opacityScale;
  expect(alpha.getX(clouds.count - 1)).toBeCloseTo(0.79);
  map.draw({ ...state, scroll: 630 });
  expect(stats().islands).toBe(6);
  expect(clouds.count).toBe(14);
  map.draw({ ...state, scroll: 1230 });
  expect(clouds.count).toBe(12);
  map.draw({ ...state, stage: true, scroll: 1460, champion: true });
  expect(stats().islands).toBe(7);
  const all = stats();
  map.draw({
    ...state,
    sailing: true,
    island: 1,
    sailingFrom: 0,
    poster: {} as HTMLImageElement,
  });
  expect(clouds.visible).toBe(false);
  map.draw({ ...state, motion: false });
  expect(clouds.visible).toBe(true);
  const still = stats();
  const version = clouds.instanceMatrix.version;
  map.draw({ ...state, motion: false, now: state.now + 16 });
  expect(stats().uploads).toBe(still.uploads);
  expect(clouds.instanceMatrix.version).toBe(version);
  map.draw({ ...state, motion: false, progress: 6, now: state.now + 32 });
  expect(clouds.instanceMatrix.version).toBeGreaterThan(version);
  expect(alpha.getX(clouds.count - 1)).not.toBeCloseTo(0.79);
  map.draw({ ...state, stage: true, scroll: 1460, champion: true });
  expect(stats().bytes).toBe(all.bytes);
  let disposed = false;
  clouds.addEventListener("dispose", () => {
    disposed = true;
  });
  map.dispose();
  expect(disposed).toBe(true);
});
