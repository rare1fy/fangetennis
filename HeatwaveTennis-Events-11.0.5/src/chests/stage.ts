import { Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { mini } from '../platform/mini';
import wood from './wood.png';
import silver from './silver.png';
import goldIcon from './gold.png';

// This keeps the home button and route map free of any additional GL startup.
// On hosts where Vite image urls aren't available, cache actual model renders instead.
const urls = [wood, silver, goldIcon];
const baked =
  !mini && typeof Image !== 'undefined'
    ? urls.map((src) => {
        const img = new Image();
        img.src = src;
        return img;
      })
    : [];
import type { Paint } from '../ui/paint';
import { buildChest, chestSurface, chestInk } from './models';
import { action, MAX_SWING } from './motion';

function canvas() {
  if (!mini) return document.createElement('canvas');
  const c = mini.createCanvas();
  c.addEventListener ??= () => {};
  c.removeEventListener ??= () => {};
  if (!c.style) Object.assign(c, { style: {} });
  return c;
}
function createStage() {
  const surface = canvas(),
    scene = new Scene(),
    camera = new OrthographicCamera(-2.18, 2.18, 2.18, -2.18, 0.01, 30);
  const renderer = new WebGLRenderer({
    canvas: surface,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setClearColor(0, 0);
  renderer.setSize(704, 704, false);
  const material = chestSurface(),
    stroke = chestInk(),
    chests = new Map<number, ReturnType<typeof buildChest>>();
  const thumbs = new Map<number, HTMLCanvasElement>();
  let current: ReturnType<typeof buildChest> | undefined;
  function render(tier: number, open: number, yaw: number, elapsedMs = -1) {
    if (!chests.has(tier)) {
      const next = buildChest(tier, material);
      for (const part of [next.base, next.barrel, next.latch]) part.add(new Mesh(part.geometry, stroke));
      chests.set(tier, next);
    }
    const chest = chests.get(tier)!;
    if (current !== chest) {
      if (current) scene.remove(current.root);
      current = chest;
      scene.add(chest.root);
    }
    const a = action(elapsedMs);
    chest.hinge.rotation.x = -MAX_SWING * open;
    chest.root.rotation.y = yaw;
    chest.root.rotation.z = a.twist;
    chest.root.scale.set(1 + a.squash * 0.6, 1 - a.squash, 1 + a.squash * 0.42);
    chest.root.position.y = a.y;
    chest.latch.position.set(0, a.latchY, a.latchZ);
    material.uniforms.uLight.value = a.glow;
    const dy = 0.53 * open;
    camera.position.set(0, 2.14 + open * 2.41, 10);
    camera.zoom = 0.908 - open * 0.09;
    camera.updateProjectionMatrix();
    camera.lookAt(0, dy, 0);
    renderer.render(scene, camera);
    return surface;
  }
  function thumbnail(tier: number) {
    if (!thumbs.has(tier)) {
      const copy = canvas();
      copy.width = copy.height = 232;
      const g = copy.getContext('2d')!;
      g.drawImage(render(tier, 0, -0.36), 0, 0, 232, 232);
      thumbs.set(tier, copy);
    }
    return thumbs.get(tier)!;
  }
  function dispose() {
    for (const chest of chests.values()) {
      chest.base.geometry.dispose();
      chest.barrel.geometry.dispose();
      chest.latch.geometry.dispose();
    }
    material.dispose();
    stroke.dispose();
    renderer.dispose();
    thumbs.clear();
    chests.clear();
  }
  return { render, thumbnail, dispose };
}

let stage: ReturnType<typeof createStage> | undefined,
  lost = false;
export function disposeChestStage() {
  stage?.dispose();
  stage = undefined;
  lost = false;
}

/** Thumbnail slots use just one baked frame per tier. Only the main preview is live. */
export function drawChest(
  p: Paint,
  tier: number,
  x: number,
  y: number,
  size: number,
  open?: number,
  yaw = -0.33,
  elapsedMs = -1,
) {
  if (![1, 2, 3].includes(tier)) return;
  const png = baked[tier - 1];
  if ((open == null || lost) && png) {
    if (png.complete && png.naturalWidth > 0) {
      p.g.drawImage(png, x - size * 0.035, y - size * 0.035, size * 1.07, size * 1.07);
      return;
    }
    if (!png.complete && open == null) return;
  }
  if (!lost && (mini || typeof document !== 'undefined')) {
    try {
      stage ??= createStage();
      const img = open == null ? stage.thumbnail(tier) : stage.render(tier, open, yaw, elapsedMs);
      p.g.drawImage(img, x - size * 0.08, y - size * 0.08, size * 1.16, size * 1.16);
      return;
    } catch {
      lost = true;
    }
  }
  // Last-resort fallback keeps rewards accessible on devices without WebGL or PNG support.
  const gold = ['', '#e19a31', '#c2e4ff', '#ffc91a'][tier];
  const fill = ['', '#a9501b', '#3163bb', '#fa8311'][tier];
  p.g.save();
  p.g.translate(x, y);
  p.g.scale(size / 100, size / 100);
  p.panel(6, 43, 88, 42, 8, fill, gold, 7);
  p.panel(6, 19 - 19 * (open || 0), 88, 30, 11, fill, gold, 7);
  p.circle(50, 49, 15, '#c6ff04', gold, 5);
  p.g.restore();
}
