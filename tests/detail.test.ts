import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import sharp from 'sharp';
import { athlete } from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { createWardrobe, dressPlayer, installWardrobe } from '../src/present/detail';
import { disposeScenes } from '../src/present/dispose';
import { lookTile, loadLooks } from '../src/present/looks';
import { readMesh } from '../tools/mesh-io.mjs';
import { looks } from '../tools/roster.mjs';

const image = (width = 2048) => ({ width }) as HTMLImageElement;

test('all active skins keep the local UVs and a separate true-colour map', async () => {
  const thumb = image();
  installCast(readFileSync('src/assets/cast.txt', 'utf8'), thumb);
  const wardrobe = installWardrobe(async () => image());
  for (const [look, name] of looks.entries()) {
    const animal = look < 6;
    const { g, texture } = readMesh('TennisV8/models/' + name + '.glb');
    const original = await sharp(texture).metadata();
    expect(original.width).toBe(animal ? 4096 : 2048);
    expect(animal ? [2048] : [1024, 2048]).toContain(original.height);
    const runtime = await sharp('src/assets/jerseys/' + look + '.png').metadata();
    expect([runtime.width, runtime.height]).toEqual([2048, animal ? 1024 : original.height]);
    expect(runtime.isPalette).toBeFalsy();
    const m = athlete(look % 6, look);
    const mat = m.skin.material;
    const preview = mat.map;
    expect(preview.image).toBe(thumb);
    expect(preview.repeat.x).toBeLessThan(0.5);
    const src = g.attributes.uv.array,
      uv = m.skin.geometry.attributes.uv.array;
    expect(uv.length).toBe(src.length);
    expect(
      uv.every((v, i) => Math.abs(v - src[i]) < 0.00001),
      name,
    ).toBe(true);
    await wardrobe.request(look).ready;
    dressPlayer(m);
    expect(mat.map).not.toBe(preview);
    expect(mat.map.repeat.toArray()).toEqual([1, 1]);
    expect(mat.map.offset.toArray()).toEqual([0, 0]);
    expect(mat.map.colorSpace).toBe(SRGBColorSpace);
    expect(mat.map.minFilter).toBe(LinearMipmapLinearFilter);
    expect(mat.map.flipY).toBe(false);
    const freed = vi.fn();
    mat.map.addEventListener('dispose', freed);
    disposeScenes(m);
    expect(freed).not.toHaveBeenCalled();
    expect(mat.map).toBe(preview);
    wardrobe.dispose();
    expect(freed).toHaveBeenCalledOnce();
  }
});

test('eviction restores the correct thumbnail, including when a different skin is still loading', async () => {
  installCast(readFileSync('src/assets/cast.txt', 'utf8'), image());
  let resolve: (x: HTMLImageElement) => void;
  const slow = new Promise<HTMLImageElement>((done) => (resolve = done));
  const load = vi.fn(async (look: number) => (look === 12 ? slow : image()));
  const wardrobe = installWardrobe(load);
  const m = athlete(0, 0);
  const atlas = m.skin.material.map;
  const pending = wardrobe.request(12);
  await wardrobe.request(0).ready;
  dressPlayer(m);
  expect(m.skin.material.map).not.toBe(atlas);
  await wardrobe.request(1).ready;
  resolve(image());
  await pending.ready;
  expect(pending.texture).toBeUndefined();
  await wardrobe.request(2).ready;
  expect(m.skin.material.map).toBe(atlas);
  expect(load).toHaveBeenCalledTimes(4);
  wardrobe.dispose();
  disposeScenes(m);
});

test('portrait, score and skill crops use pixel coordinates in the delivered sheets', async () => {
  const players = await sharp('src/assets/players.png').metadata(),
    looks = await sharp('src/assets/looks.png').metadata();
  installCast(readFileSync('src/assets/cast.txt', 'utf8'));
  const art = { players, looks } as unknown as Record<string, CanvasImageSource>;
  expect(lookTile(5, art)).toMatchObject({ x: 1536, y: 768, size: 768 });
  expect(lookTile(5, art, true)).toMatchObject({ x: 1920, y: 1536, size: 384 });
  loadLooks({ readStore: () => '[6,7,8,9,10,11]', writeStore: () => {} });
  try {
    const single = looks.width === 1152;
    const packed = JSON.parse(readFileSync('src/assets/cast.txt', 'utf8'));
    for (let id = 0; id < 6; id++) {
      const player = packed[id + 12];
      if (single && player) expect(id).toBe(0);
      for (const head of [false, true]) {
        const tile = lookTile(id, art, head);
        expect(tile.image).toBe(player ? art.looks : art.players);
        expect(tile.size).toBe(head ? 384 : 768);
        expect(tile.x + tile.size).toBeLessThanOrEqual((tile.image as HTMLImageElement).width);
        expect(tile.y + tile.size).toBeLessThanOrEqual((tile.image as HTMLImageElement).height);
      }
    }
  } finally {
    loadLooks({ readStore: () => null, writeStore: () => {} });
  }
});

test('a transient decode failure retries only for a visible skin and recovers', async () => {
  const load = vi.fn(async () => image()).mockRejectedValueOnce(new Error('decode'));
  const wardrobe = createWardrobe(load);
  vi.useFakeTimers();
  try {
    await wardrobe.request(12).ready;
    await wardrobe.request(12).ready;
    expect(load).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(501);
    const next = wardrobe.request(12);
    await next.ready;
    expect(next.texture).toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    wardrobe.dispose();
    vi.useRealTimers();
  }
});

test('switching skins only changes atlas transforms, without another pixel upload', () => {
  installCast(readFileSync('src/assets/cast.txt', 'utf8'), image());
  const a = athlete(0, 0),
    atlas = a.skin.material.map;
  const before = atlas.source.version;
  const b = athlete(1, 1),
    c = athlete(0, 0);
  expect(b.skin.material.map.source).toBe(atlas.source);
  expect(c.skin.material.map).toBe(atlas);
  expect(atlas.offset.equals(b.skin.material.map.offset)).toBe(false);
  expect(atlas.source.version).toBe(before);
  disposeScenes(a, b, c);
});

test('new saves default to the chibi roster while animal choices persist', () => {
  installCast(readFileSync('src/assets/cast.txt', 'utf8'), image());
  const art = { players: image(2304), looks: image(2304) };
  loadLooks({ readStore: () => null, writeStore: () => {} });
  for (let i = 0; i < 6; i++)
    expect(lookTile(i, art).image).toBe(looks.has(i + 12) ? art.looks : art.players);
  loadLooks({ readStore: () => '[0,1,2,3,4,5]', writeStore: () => {} });
  for (let i = 0; i < 6; i++) expect(lookTile(i, art).image).toBe(art.players);
});
