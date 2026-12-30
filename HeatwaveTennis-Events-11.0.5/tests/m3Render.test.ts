import * as T from 'three';
import { it, expect, vi } from 'vitest';
import { athlete } from '../src/present/vinyl';
import { disposeScenes } from '../src/present/dispose';
import { equipRacket } from '../src/present/rackets';
import { makeResultRig } from '../src/present/resultRig';
import { cosmeticTrail } from '../src/effects/m1Skins';
import { prepareCutIn } from '../src/effects/presentation';
import { createEffects } from '../src/effects';
import { createArena } from '../src/present/arena';
import { createCourt } from '../src/present/court';
import { designFrame } from '../src/ui/backdrop';
import { Match } from '../src/core/match';

it('starts software auto in compact mode but keeps HD and normal GPU entry available', ({
  onTestFinished,
}) => {
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: canvas });
  for (const software of [true, false]) {
    const s = new Match();
    s.play();
    const renderer = {
      shadowMap: { autoUpdate: true },
      extensions: { has: () => false },
    } as unknown as T.WebGLRenderer;
    let directionalShadow = false;
    const court = createCourt(renderer, (scene) => {
      directionalShadow = scene.children.some((m) => m instanceof T.DirectionalLight && m.castShadow);
      const contacts = scene.children.find(
        (m) => m instanceof T.InstancedMesh && m.count === 6 && m.material instanceof T.ShaderMaterial &&
          m.geometry instanceof T.PlaneGeometry && m.instanceMatrix.version > 0,
      );
      expect(contacts?.visible).toBe(true);
      expect(scene.children.some(
        (m) => m instanceof T.Mesh && m.visible && m.geometry instanceof T.CircleGeometry &&
          m.material.map instanceof T.CanvasTexture && m.position.x === s.ball.x && m.position.z === s.ball.z,
      )).toBe(true);
    }, s, canvas, software);
    try {
      let compact: boolean;
      const frame = () => {
        court.render(s, 16, (value) => {
          compact = value;
        });
        return [compact, renderer.shadowMap.autoUpdate, directionalShadow];
      };
      s.qualityMode = '自动';
      expect(frame()).toEqual([software, !software, !software]);
      s.ball.x += 1.5;
      s.qualityMode = '高清';
      expect(frame()).toEqual([false, true, true]);
      s.phase = 'live';
      s.qualityMode = '自动';
      expect(frame()).toEqual([software, !software, !software]);
      s.qualityMode = '流畅';
      expect(frame()).toEqual([true, false, !software]);
    } finally {
      court.dispose();
    }
  }
});

it('skips GPU cut-in warmup on a CPU-backed HUD', ({ onTestFinished }) => {
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const created = vi.fn();
  vi.stubGlobal('document', {});
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      constructor() {
        created();
      }
      getContext() {
        return null;
      }
    },
  );
  const s = new Match();
  s.play();
  s.phase = 'ready';
  s.delay = 3;
  s.motionOK = true;
  for (const cpu of [true, false]) {
    const ctx = new Proxy(
      { getContextAttributes: () => ({ willReadFrequently: cpu }) },
      { get: (o, k) => Reflect.get(o, k) ?? (() => ({ width: 30, addColorStop() {} })) },
    ) as unknown as CanvasRenderingContext2D;
    const draw = createEffects(s, ctx, {}, (x, z) => [450 + x, 800 + z, 50]);
    draw(0, 0);
    draw(0, 0);
    expect(created).toHaveBeenCalledTimes(cpu ? 0 : 1);
  }
});

it('warms the three cut-in states on a disposable surface and tolerates blocked WebViews', ({
  onTestFinished,
}) => {
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.stubGlobal('document', {});
  vi.stubGlobal('OffscreenCanvas', undefined);
  expect(() => prepareCutIn({}, designFrame)).not.toThrow();
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        throw Error('unavailable');
      }
    },
  );
  expect(() => prepareCutIn({}, designFrame)).not.toThrow();
  const close = vi.fn(),
    portrait = vi.fn();
  const ctx = new Proxy(
    { drawImage: portrait },
    {
      get: (target, key) => target[key] ?? (() => ({ addColorStop() {} })),
    },
  );
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        return ctx;
      }
      transferToImageBitmap() {
        return { close };
      }
    },
  );
  prepareCutIn({ vinylHeads: {} as HTMLImageElement }, designFrame);
  expect(portrait).toHaveBeenCalledTimes(3);
  expect(close).toHaveBeenCalledTimes(3);
});

it('keeps geometry, rig, skins and racket socket across the six court models', ({ onTestFinished }) => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  function census(model: T.Object3D) {
    let meshes = 0,
      triangles = 0;
    const skins: string[] = [];
    model.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      meshes++;
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      if (o instanceof T.SkinnedMesh || o.material.map) skins.push(o.name);
    });
    return { meshes, triangles, skins };
  }
  for (let i = 0; i < 6; i++) {
    const ghost = athlete(i, false),
      live = athlete(i),
      before = census(ghost),
      after = census(live);
    expect(after.meshes).toBeLessThanOrEqual(before.meshes - 10);
    expect(after.triangles).toEqual(before.triangles);
    expect(after.skins).toEqual(before.skins);
    const a = ghost.userData.vinyl,
      b = live.userData.vinyl;
    const socket = live.parts.Racket;
    for (const k of [1, 6, 7, 14, 27]) {
      const t = b.clips[k].hit ?? 0.2;
      expect(b.sample(k, t).racketCenter).toEqual(a.sample(k, t).racketCenter);
    }
    const original = socket.children.slice();
    equipRacket(socket, -1, 1, 0.2, false, true, 'racket-tide');
    expect(socket.getObjectByName('IslandRacket_racket-tide')).toBeTruthy();
    expect(original.every((o) => !o.visible)).toBe(true);
    equipRacket(socket, -1, 2, -1, true, false);
    expect(socket.children.length).toBe(original.length);
    expect(original.every((o) => o.visible)).toBe(true);
    disposeScenes(ghost, live);
  }
});

it('reserves the salute and second beat for their own victory tiers only', () => {
  const pose = (honor: number, win = true) => makeResultRig(0, win, honor).animations;
  const base = pose(0),
    ace = pose(3),
    legend = pose(4);
  expect(pose(2)).toEqual(base);
  expect(pose(0, false)).toEqual(pose(4, false));
  expect(ace.victory.bones.grip).not.toEqual(base.victory.bones.grip);
  expect(ace.victory.bones.fist).not.toEqual(legend.victory.bones.fist);
  expect(legend.settle).toEqual(base.settle);
});

it('protects decoy and fusion readability with the moon tide equipped', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  s.islands.m1.wear.trail = 'trail-tide';
  Object.assign(s.ball, { to: 1, split: false, hidden: false, element: -1, finisher: -1, mix: -1 });
  s.trail.length = 2;
  expect(cosmeticTrail(s)).toBe('trail-tide');
  for (const [name, value] of Object.entries({
    to: 0,
    split: true,
    hidden: true,
    element: 1,
    finisher: 0,
    mix: 4,
  })) {
    const previous = s.ball[name];
    s.ball[name] = value;
    expect(cosmeticTrail(s)).toBeUndefined();
    s.ball[name] = previous;
  }
});

it('compiles only confirmed partners after the first countdown frame and reuses their exact rig', ({ onTestFinished }) => {
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: canvas });
  for (const [software, parallel] of [[false, true], [true, true], [false, false]]) {
    const s = new Match();
    expect(s.startFusionPractice(43)).toBe(true);
    const compile = vi.fn();
    const renderer = {
      shadowMap: { autoUpdate: true },
      extensions: { has: (name:string) => parallel && name === 'KHR_parallel_shader_compile' },
      compile,
    } as unknown as T.WebGLRenderer;
    const court = createCourt(renderer, () => {}, s, canvas, software);
    const draw = () => court.render(s, 16, () => {});
    try {
      draw();
      expect(compile).toHaveBeenCalledTimes(parallel ? 1 : 0);
      compile.mockClear();
      const growth = JSON.stringify(s.growth);
      draw();
      draw();
      expect(JSON.stringify(s.growth)).toBe(growth);
      expect(compile).toHaveBeenCalledTimes(software || !parallel ? 0 : 1);
      if (software || !parallel) continue;
      const [guest, , scene] = compile.mock.calls[0];
      expect(guest.parent).toBe(scene);
      expect(guest.visible).toBe(false);
      expect(guest.tones.size).toBeGreaterThan(0);
      for (let i=0; i<100 && !s.ball.combo; i++) s.frame(.02,0,0);
      expect(s.ball.combo).toBe('43');
      draw();
      expect(guest.visible).toBe(true);
      expect(compile).toHaveBeenCalledTimes(1);
      court.resetPlayers();
      expect(guest.parent).toBe(null);
    } finally {
      court.dispose();
    }
  }
});

it('shares only software guest programs and preserves each of the six rigs’ ink layers', ({ onTestFinished }) => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  onTestFinished(() => { vi.unstubAllGlobals(); });
  vi.stubGlobal('Path2D', class {});
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  function layers(rig: T.Object3D, shared: boolean) {
    const result: number[] = [];
    rig.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const material = o.material as T.MeshStandardMaterial;
      const key = material.customProgramCacheKey();
      if (!key.startsWith('courtInk3_')) return;
      if (!shared) {
        expect(key).toMatch(/^courtInk3_[0-9]+$/);
        result.push(Number(key.split('_')[1]));
        return;
      }
      expect(key).toBe('courtInk3_guest');
      const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <opaque_fragment>' } as T.WebGLProgramParametersWithUniforms;
      material.onBeforeCompile(shader, {} as T.WebGLRenderer);
      expect(shader.fragmentShader).toContain('int layer=courtLayer;');
      result.push(shader.uniforms.courtLayer.value);
    });
    return result;
  }
  for (let id = 0; id < 6; id++) {
    const main = athlete(id, true, true);
    const guest = athlete(id, false, true);
    const reference = athlete(id, false, false);
    try {
      expect(new Set(layers(main, false)).size).toBeGreaterThan(5);
      expect(layers(guest, true)).toEqual(layers(reference, false));
    } finally {
      disposeScenes(main, guest, reference);
    }
  }
});

it('keeps off-camera shadow casters and restores the original deck after a lens change', () => {
  const scene = new T.Scene();
  const filter = createArena(scene).batchScenery(true)!;
  const deck = scene.children.find((o) => o instanceof T.Group)!;
  const chunk = deck.children.find(
    (o) => o instanceof T.Mesh && o.geometry.index.usage === T.DynamicDrawUsage,
  ) as T.Mesh;
  const geometry = chunk.geometry, index = geometry.index;
  const full = index.array.slice();
  const camera = new T.PerspectiveCamera(38, 9 / 16, .1, 260);
  try {
    for (const x of [-13, 0, 13]) {
      camera.position.set(x, 12, 21);
      camera.lookAt(x, 0, -5);
      camera.updateMatrixWorld();
      filter(camera);
      expect(geometry.drawRange.count).toBeGreaterThan(0);
      expect(geometry.drawRange.count).toBeLessThan(full.length);
      const uploads = index.version;
      filter(camera);
      expect(index.version).toBe(uploads);
    }
    camera.lookAt(13, 12, 80);
    camera.updateMatrixWorld();
    filter(camera);
    expect(geometry.drawRange.count).toBe(0);
    chunk.castShadow = true;
    filter(camera);
    expect(geometry.drawRange.count).toBe(full.length);
    expect(index.array).toEqual(full);
  } finally {
    disposeScenes(scene);
  }
});
