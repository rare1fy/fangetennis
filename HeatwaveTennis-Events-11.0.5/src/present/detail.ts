import * as T from 'three';
import type { Athlete } from './athletes';

export function fabric(image: CanvasImageSource) {
  const map = new T.Texture(image as HTMLImageElement);
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

type Entry = { texture?: T.Texture; ready?: Promise<void>; attempts?: number; retryAt?: number };
type Loader = (look: number) => Promise<CanvasImageSource>;

// The two active athletes can use full-size maps. The substitutes and
// projections use the resident atlas. No actor should pin an evicted map.
export function createWardrobe(load: Loader) {
  const cache = new Map<number, Entry>();
  function decode(look: number, entry: Entry) {
    entry.retryAt = undefined;
    const attempt = (entry.attempts = (entry.attempts ?? 0) + 1);
    entry.ready = load(look)
      .then((image) => {
        if (cache.get(look) !== entry) return;
        entry.texture = fabric(image);
        entry.texture.userData.wardrobe = true;
      })
      .catch((error) => {
        if (cache.get(look) !== entry) return;
        if (attempt < 3) entry.retryAt = Date.now() + 500 * attempt;
        else console.warn('球员高清纹理加载失败', look, error);
      });
  }
  function request(look: number) {
    const old = cache.get(look);
    if (old) {
      if (old.retryAt && Date.now() >= old.retryAt) decode(look, old);
      cache.delete(look);
      cache.set(look, old);
      return old;
    }
    if (cache.size >= 2) {
      const first = cache.keys().next().value;
      cache.get(first)?.texture?.dispose();
      cache.delete(first);
    }
    const entry: Entry = {};
    cache.set(look, entry);
    decode(look, entry);
    return entry;
  }
  function dispose() {
    for (const entry of cache.values()) entry.texture?.dispose();
    cache.clear();
  }
  return { request, dispose };
}
let wardrobe: ReturnType<typeof createWardrobe> | undefined;
import.meta.hot?.dispose(() => wardrobe?.dispose());
export function installWardrobe(loader: Loader) {
  wardrobe?.dispose();
  wardrobe = createWardrobe(loader);
  return wardrobe;
}

// Only foreground actors need their full geometry. Benched players and
// projections may be created in advance; leave those on the resident preview.
export const pendingGeometry = new WeakMap<T.BufferGeometry, () => void>();
export function dressPlayer(m: Athlete) {
  pendingGeometry.get(m.skin.geometry)?.();
  const look = m.userData.look;
  if (!wardrobe || look == null || !m.skin.material.map) return;
  const entry = wardrobe.request(look);
  if (!entry.texture) return;
  const mat = m.skin.material;
  if (mat.map === entry.texture) return;
  // Restore the atlas whenever this look leaves the two-player cache.
  const atlas = mat.map;
  const full = entry.texture;
  const restore = () => {
    if (mat.map === full) mat.map = atlas;
    full.removeEventListener('dispose', restore);
    mat.removeEventListener('dispose', restore);
  };

  mat.map = full;
  full.addEventListener('dispose', restore);
  mat.addEventListener('dispose', restore);
}
