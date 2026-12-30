import {expect, it} from 'vitest';
import * as T from 'three';
import {createIslandScene, type IslandView} from '../src/islands';

it('reuses one water tile across islands and pauses both the surface and shore when motion is off', () => {
  let sea: T.ShaderMaterial;
  const renderer = {
    getViewport: (v: T.Vector4) => v.set(0,0,900,1600),
    getSize: (v: T.Vector2) => v.set(900,1600),
    setViewport() {},
    setScissor() {},
    render(scene: T.Scene) {
      scene.traverse((obj) => {
        if (!(obj instanceof T.Mesh) || !(obj.material instanceof T.ShaderMaterial)) return;
        const uniforms = obj.material.uniforms;
        if (uniforms.noiseTile) sea = obj.material;
        if (uniforms.t && !state.motion) expect(uniforms.t.value).toBe(0);
      });
    },
  } as unknown as T.WebGLRenderer;
  const map = createIslandScene(renderer);
  const state: IslandView = {island:0,stage:false,cleared:0,scroll:0,now:6450,motion:true};
  map.draw(state);
  const tile = sea.uniforms.noiseTile.value as T.DataTexture;
  expect(tile.image.data.byteLength).toBeLessThanOrEqual(16384);
  expect(sea.uniforms.t.value).toBeCloseTo(6.45);
  const version = tile.version;
  state.stage = true;
  state.scroll = 530;
  state.motion = false;
  for (const now of [6800, 7500]) {
    state.now = now;
    map.draw(state);
    expect(sea.uniforms.scroll.value).toBe(530);
    expect(sea.uniforms.noiseTile.value).toBe(tile);
    expect(tile.version).toBe(version);
  }
  let released = 0;
  tile.addEventListener('dispose', () => released++);
  map.dispose();
  expect(released).toBe(1);
});
