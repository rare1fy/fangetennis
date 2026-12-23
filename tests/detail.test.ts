import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, Raycaster, SRGBColorSpace, Vector3 } from 'three';
import sharp from 'sharp';
import { athlete } from '../src/present/athletes';
import { installCast } from '../src/present/cast';
import { createWardrobe, dressPlayer, installWardrobe } from '../src/present/detail';
import { disposeScenes } from '../src/present/dispose';
import { lookTile, loadLooks } from '../src/present/looks';
import { readMesh } from '../tools/mesh-io.mjs';
import { looks } from '../tools/roster.mjs';

const image = (width = 2048) => ({ width }) as HTMLImageElement;

// Probe the actual raised brows, their lower edge and the headgear in rest
// space. Checking only the image dimensions misses a shifted projection.
test.each([
  // look, face centre, outer brow x/y, inner brow x/y, cheek y, band y
  [12, 0, 0.298, 2.049, 0.113, 1.956, 1.909, 2.115],
  [13, 0, 0.341, 2.288, 0.133, 2.141, 2.068, 0],
  [14, -0.005, 0.28, 2.252, 0.121, 2.165, 2.015, 2.325],
  [15, 0, 0.29, 2.237, 0.137, 2.142, 1.997, 0],
  [16, 0, 0.336, 2.276, 0.172, 2.174, 0, 2.114],
  [17, 0.041, 0.278, 2.166, 0.117, 2.056, 1.94, 2.295],
])(
  'look %i has ink on the brow ridges and clear skin beneath',
  async (id, centre, tip, outer, root, inner, cheek, band) => {
    const name = looks.get(id);
    const { g, texture } = readMesh('TennisV8/models/' + name + '.glb');
    const mesh = new Mesh(g, new MeshBasicMaterial());
    const rgb = await sharp(texture).removeAlpha().raw().toBuffer();
    const game = await sharp('src/assets/jerseys/' + id + '.png')
      .removeAlpha()
      .raw()
      .toBuffer();
    const sample = (x: number, y: number) => {
      const ray = new Raycaster(new Vector3(centre + x, y, 2), new Vector3(0, 0, -1));
      const uv = ray.intersectObject(mesh, false)[0].uv;
      const i = (Math.floor(uv.y * 2048) * 2048 + Math.floor(uv.x * 2048)) * 3;
      const texel = rgb.subarray(i, i + 3);
      expect(game.subarray(i, i + 3)).toEqual(texel);
      return [...texel];
    };
    for (const sign of id === 16 ? [1] : [-1, 1]) {
      for (const t of [0, 0.5, 1]) {
        const x = sign * (root + t * (tip - root));
        const y = inner + t * (outer - inner);
        expect.soft(sample(x, y)[0], name + ' brow ' + x).toBeLessThan(120);
      }
      if (cheek) {
        // Frost's long lashes occupy the lower edge of this gap.
        const gap = id === 14 ? 0.07 : 0.09;
        expect.soft(sample(sign * tip, outer - gap)[0], name + ' below brow').toBeGreaterThan(170);
        if (id === 14) expect.soft(sample(sign * tip, outer - 0.103)[0], 'lash').toBeLessThan(90);
        expect.soft(sample(sign * 0.18, cheek - 0.045)[0], name + ' pupil').toBeLessThan(120);
      }
    }
    if (band) {
      const [r, green, b] = sample(0, band);
      if (id === 12) expect.soft(b).toBeLessThan(55);
      if (id === 14 || id === 16) expect.soft(b).toBeGreaterThan(r);
      if (id === 17) expect.soft(green).toBeGreaterThan(210);
      if (id !== 16) expect.soft(sample(0, band - 0.04)[2]).toBeLessThan(170);
    }
    mesh.material.dispose();
    g.dispose();
  },
);

test('human knees have continuous, coloured skin and no long faces from shoe to shorts', () => {
  for (const [id, name] of looks) {
    if (id < 12) continue;
    const { g, bones } = readMesh('TennisV8/models/' + name + '.glb');
    const { position: p, skinWeight, skinIndex, color } = g.attributes;
    const vertex = new Map<string, number>();
    const leg = new Set<number>();
    const edges = new Map<number, number>();
    // UV seams use multiple copies of the same spatial vertex.
    const weld = Array.from({ length: p.count }, (_, i) => {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].join('/');
      if (!vertex.has(key)) vertex.set(key, i);
      let weight = 0;
      for (let k = 0; k < 4; k++) {
        const joint = bones[skinIndex.getComponent(i, k)].name;
        if (/^(Shoe|Knee|Hip)/.test(joint)) weight += skinWeight.getComponent(i, k);
      }
      if (weight > 0.7) leg.add(i);
      return vertex.get(key);
    });
    let longest = 0;
    let dark = 0;
    for (const i of leg) {
      if (color && color.getX(i) + color.getY(i) + color.getZ(i) === 0) dark++;
    }
    for (let i = 0; i < g.index.count; i += 3) {
      const tri = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)];
      if (tri.every((j) => p.getY(j) > 0.69)) continue;
      for (let k = 0; k < 3; k++) {
        const a = weld[tri[k]],
          b = weld[tri[(k + 1) % 3]];
        if (p.getY(a) > 0.69 && p.getY(b) > 0.69) continue;
        const edge = Math.min(a, b) * p.count + Math.max(a, b);
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
      }
      if (tri.every((j) => leg.has(j))) {
        const ys = tri.map((j) => p.getY(j));
        const top = Math.max(...ys),
          bottom = Math.min(...ys);
        if (top > 0.435 && bottom < 0.573) longest = Math.max(longest, top - bottom);
      }
    }
    expect(leg.size, name).toBeGreaterThan(1000);
    expect(dark, name).toBe(0);
    expect(
      [...edges.values()].filter((n) => n !== 2),
      name,
    ).toHaveLength(0);
    expect(longest, name).toBeLessThan(0.119);
  }
});

test('both Ember boot collars sit below the calf and follow the shoe bone', async () => {
  const { g, bones, texture } = readMesh('TennisV8/models/EmberHuman.glb');
  const { position, uv, skinIndex, skinWeight } = g.attributes;
  const rgb = await sharp(texture).removeAlpha().raw().toBuffer();
  for (const side of ['L', 'R']) {
    let top = 0,
      weight = 0,
      count = 0;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (y < 0.29 || y > 0.575 || position.getX(i) > 0 !== (side === 'L')) continue;
      const at = 3 * (Math.floor(uv.getY(i) * 2048) * 2048 + Math.floor(uv.getX(i) * 2048));
      if (rgb[at] < 150 || rgb[at + 1] > 76) continue;
      top = Math.max(top, y);
      count++;
      for (let k = 0; k < 4; k++) {
        if (bones[skinIndex.getComponent(i, k)].name === 'Shoe' + side)
          weight += skinWeight.getComponent(i, k);
      }
    }
    expect(count, side).toBeGreaterThan(80);
    expect(top, side).toBeLessThan(0.38);
    expect(weight / count, side).toBeGreaterThan(0.9);
  }
});

test('runtime meshes have no collapsed faces or sharp noise across the cheek and brow', () => {
  installCast(readFileSync('src/assets/cast.txt', 'utf8'));
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  for (const [look, name] of looks) {
    const m = athlete(look % 6, look);
    const g = m.skin.geometry;
    const p = g.attributes.position;
    const index = g.index.array;
    let collapsed = 0;
    const edges = new Map<string, Vector3>();
    const angles: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(p, index[i]);
      b.fromBufferAttribute(p, index[i + 1]);
      c.fromBufferAttribute(p, index[i + 2]);
      const normal = b.sub(a).cross(c.sub(a));
      if (!normal.lengthSq()) collapsed++;
      if (look < 12 || a.y < 1.7 || a.y > 2.32 || a.z < 0.29 || Math.abs(a.x) > 0.4) continue;
      for (let j = 0; j < 3; j++) {
        const u = index[i + j],
          v = index[i + ((j + 1) % 3)];
        const edge = Math.min(u, v) + '/' + Math.max(u, v);
        const other = edges.get(edge);
        if (other) angles.push(normal.angleTo(other));
        else edges.set(edge, normal.clone());
      }
    }
    expect(collapsed, name).toBe(0);
    if (look >= 12) {
      expect(angles.length).toBeGreaterThan(300);
      angles.sort((a, b) => a - b);
      const p90 = (angles[Math.floor(angles.length * 0.9)] * 180) / Math.PI;
      expect(p90, name).toBeLessThan(22);
    }
    disposeScenes(m);
  }
});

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
