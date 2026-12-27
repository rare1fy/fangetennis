import { it, expect } from 'vitest';
import { Group, Mesh, MeshBasicMaterial } from 'three';
import { Match } from '../src/core/match';
import {
  buyLook,
  wearLook,
  usable,
  drawStickerPack,
  exclusiveGoods,
  remaining,
  shopGoods,
  shopStickers,
} from '../src/core/m1Cosmetics';
import { cosmeticTrail } from '../src/effects/m1Skins';
import { boat } from '../src/islands/sea';
import { equipRacket } from '../src/present/rackets';

function fixture() {
  const data = new Map<string, string>();
  const store = {
    readStore: (k: string) => data.get(k) ?? null,
    writeStore: (k: string, v: string) => {
      data.set(k, v);
    },
  };
  const g = new Match(store);
  g.islands.cleared[0] = 10;
  g.islands.m1.balls = 192;
  return { g, store };
}
it('buy once, equip, restore and remove a meteor trail without changing the underlying gear', () => {
  const { g, store } = fixture();
  const before = JSON.stringify(g.gear);
  expect(buyLook(g, 'trail-star')?.name).toBe('流星拖尾');
  expect(buyLook(g, 'trail-star')).toBeUndefined();
  expect(wearLook(g, 'trail-star')).toBe(true);
  const loaded = new Match(store);
  expect(loaded.islands.m1.balls).toBe(12);
  expect(loaded.islands.m1.wear.trail).toBe('trail-star');
  expect(wearLook(loaded, 'trail-star', false)).toBe(true);
  expect(new Match(store).islands.m1.wear.trail).toBeUndefined();
  expect(JSON.stringify(g.gear)).toBe(before);
});
it('does not sell locked, insufficient, nonexistent or honor-only goods and rolls back failed writes', () => {
  const { g, store } = fixture();
  expect(buyLook(g, 'boat-orange')).toBeUndefined();
  expect(wearLook(g, 'boat-orange')).toBe(false);
  expect(buyLook(g, 'invented')).toBeUndefined();
  for (const item of exclusiveGoods) expect(buyLook(g, item.id)).toBeUndefined();
  g.islands.cleared[0] = 9;
  expect(buyLook(g, 'trail-star')).toBeUndefined();
  g.islands.cleared[0] = 10;
  store.writeStore = () => {
    throw new Error('full');
  };
  expect(buyLook(g, 'trail-star')).toBeUndefined();
  expect(g.islands.m1.balls).toBe(192);
  expect(g.islands.m1.owned).toEqual([]);
});
it('collects exactly six ordinary random stickers then disables the pool, leaving premium and island rewards intact', () => {
  const { g, store } = fixture();
  for (let i = 0; i < 6; i++) expect(buyLook(g, drawStickerPack.id, () => 0)?.sticker).toBe(48 + 2 * i);
  const next = new Match(store);
  expect(remaining(next)).toHaveLength(0);
  expect(usable(next, drawStickerPack)).toBe('sold');
  next.islands.m1.balls = 1000;
  expect(buyLook(next, drawStickerPack.id)).toBeUndefined();
  expect(buyLook(next, 'sticker-0')).toBeUndefined();
  for (const item of shopStickers.filter((q) => q.price === 100))
    expect(buyLook(next, item.id)?.sticker).toBe(item.sticker);
  expect(next.islands.m1.balls).toBe(400);
  expect(new Match(store).islands.m1.stickers.filter((n) => n < 60)).toHaveLength(12);
});
it('all cosmetic reward slots survive reloading including the ten 25-star trails', () => {
  const { g, store } = fixture();
  g.islands.m1.balls = 1000;
  g.islands.m1.owned = exclusiveGoods.map((q) => q.id);
  for (const item of [...shopGoods, ...exclusiveGoods]) {
    if (item.sticker !== undefined) continue;
    if (item.price) expect(buyLook(g, item.id)).toBeTruthy();
    expect(wearLook(g, item.id)).toBe(true);
    expect(new Match(store).islands.m1.wear[item.slot]).toBe(item.id);
  }
});
it('decorates only ordinary local returns without revealing hidden or split balls', () => {
  const { g } = fixture();
  g.home();
  g.beginActivity('island', 0);
  g.islands.m1.wear.trail = 'trail-star';
  g.phase = 'live';
  g.trail = [
    [0, 0, 1],
    [0, 0, 2],
  ];
  const ordinary = { to: 1, element: -1, finisher: -1, mix: -1, hidden: false, split: false };
  for (const q of [
    { to: 0 },
    { element: 1 },
    { finisher: 3 },
    { mix: 4 },
    { hidden: true },
    { split: true },
  ]) {
    Object.assign(g.ball, ordinary, q);
    expect(cosmeticTrail(g)).toBeUndefined();
  }
  Object.assign(g.ball, ordinary);
  expect(cosmeticTrail(g)).toBe('trail-star');
});
it('real boat and racket geometry changes on equip and the original racket is restored', () => {
  const mat = new MeshBasicMaterial();
  const boats = ['', 'boat-orange', 'skin-4', 'skin-5', 'skin-6'].map(
    (id) => boat(mat, false, id).geometry.attributes.position.count,
  );
  expect(new Set(boats).size).toBe(5);
  const socket = new Group(),
    base = new Group();
  socket.add(base);
  const sizes = new Set();
  for (let i = 0; i < 4; i++) {
    equipRacket(socket, -1, 0, -1, false, true, 'skin-' + i);
    expect(base.visible).toBe(false);
    expect(socket.children).toHaveLength(2);
    sizes.add((socket.children[1] as Mesh).geometry.attributes.position.count);
  }
  expect(sizes.size).toBe(4);
  equipRacket(socket, -1, 0, -1, false, true);
  expect(socket.children).toHaveLength(1);
  expect(base.visible).toBe(true);
});
