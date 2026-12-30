import { openWhenReady } from './chestClock';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { circuitKey, hasVenue, seasonDay, settleCircuit } from '../src/core/circuit';
import {
  chestPayout,
  cupLevel,
  islandKey,
  nextChestSticker,
  silverRemaining,
  silverPreview,
  spendShards,
  tourFrom,
  upgradeSilverChest,
} from '../src/core/islandTour';
import { cosmeticTrail } from '../src/effects/m1Skins';
import { Incentives, rewardKey } from '../src/platform/rewarded';
import { buyLook, hasLook, shopGoods, shopStickers, drawStickerPack } from '../src/core/m1Cosmetics';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function fixture() {
  const disk = new Map<string, string>();
  const load = () => new Match({ readStore: (k) => disk.get(k), writeStore: (k, v) => disk.set(k, v) });
  return { disk, load };
}
function settle(g: Match, slot: number, side: 0 | 1 = 0, perfect = false) {
  g.beginActivity('island', slot);
  expect(g.mode).toBe('play');
  if (perfect) {
    g.stat.perfect = 10;
    g.stat.longest = 10;
  }
  g.score = side ? [1, g.target - 1] : [g.target - 1, 1];
  g.won(side);
  expect(g.finalPoint).toBe(true);
  g.showResult(side);
  g.home();
  return g.islandAward;
}
describe('11.0.4 free route and old receipts', () => {
  it('leaves both uses available after a failed incentive callback and charges only the retry', async () => {
    const { disk, load } = fixture();
    const writes: string[] = [];
    let fail = false;
    const store = {
      readStore: (k: string) => disk.get(k),
      writeStore: (k: string, v: string) => {
        writes.push(k);
        if (fail) throw new Error('full');
        disk.set(k, v);
      },
    };
    const g = new Match(store);
    g.islands = tourFrom({ boxes: [{ seq: 3, items: [8] }] });
    g.saveIsland();
    const offer = new Incentives();
    offer.init(store);
    writes.length = 0;
    fail = true;
    const upgrade = () => offer.run('silver', () => upgradeSilverChest(g, 0, 3));
    expect(await upgrade()).toBe(false);
    expect(writes).toEqual([islandKey]);
    expect(g.islands.boxes[0].items).toEqual([8]);
    expect(silverRemaining(load().islands)).toBe(2);
    fail = false;
    expect(await upgrade()).toBe(true);
    expect(await upgrade()).toBe(false);
    expect(writes).toEqual([islandKey, islandKey]);
    expect(disk.has(rewardKey)).toBe(false);
    expect(silverRemaining(load().islands)).toBe(1);
  });
  it.each([[circuitKey], ['tour10'], [islandKey], [islandKey, circuitKey], [islandKey, 'tour10']])(
    'restores both mastery receipts if writes to %s fail',
    (...failed: string[]) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 25, 12));
      const { disk, load } = fixture();
      const g = load();
      g.islands = tourFrom({ cleared: [9] });
      g.saveIsland();
      const partial = new Match({
        readStore: (k) => disk.get(k),
        writeStore: (k, v) => {
          if (failed.includes(k)) throw new Error('full');
          disk.set(k, v);
        },
      });
      settle(partial, 9);
      const retry = load();
      expect(retry.circuit.xp[0]).toBe(12 + 15 + 25);
      expect(retry.circuit.daily).toBe(seasonDay());
      expect(retry.circuit.bossXp).toBe(1);
      retry.hero = 1;
      settle(retry, 9);
      const next = load();
      expect(next.circuit.xp.slice(0, 2)).toEqual([52, 12]);
      expect(next.tour.mp.slice(0, 2)).toEqual([52, 12]);
      expect(next.islands.boxes.length).toBe(failed.includes(islandKey) ? 1 : 2);
      expect(next.tour.islandCredits).toEqual([9]);
      vi.setSystemTime(new Date(2026, 11, 26, 12));
      next.hero = 1;
      settle(next, 9);
      expect(load().circuit.xp[1]).toBe(12 + 12 + 15);
    },
  );
  it('stores an upgraded chest and one daily use in one write and rolls both back across midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 55));
    const { disk, load } = fixture();
    disk.set(islandKey, JSON.stringify({ boxes: [1, 2, 3, 4].map((seq) => ({ seq, items: [seq] })) }));
    const g = load();
    const write = vi.spyOn(disk, 'set');
    expect(silverRemaining(g.islands)).toBe(2);
    expect(upgradeSilverChest(g, 0, 1)).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toBe(islandKey);
    const saved = JSON.parse(write.mock.calls[0][1]);
    expect(saved).toMatchObject({ silverDay: 20261231, silverUsed: 1 });
    expect(saved.boxes[0].items).toHaveLength(2);
    expect(upgradeSilverChest(g, 0, 1)).toBe(false);
    expect(silverRemaining(g.islands)).toBe(1);
    expect(upgradeSilverChest(load(), 1, 2)).toBe(true);
    const h = load();
    expect(silverRemaining(h.islands)).toBe(0);
    expect(upgradeSilverChest(h, 2, 3)).toBe(false);
    vi.setSystemTime(new Date(2026, 11, 30, 15));
    expect(upgradeSilverChest(h, 2, 3)).toBe(false);
    vi.setSystemTime(new Date(2027, 0, 1, 0, 5));
    expect(silverRemaining(h.islands)).toBe(2);
    write.mockImplementationOnce(() => {
      throw new Error('full');
    });
    expect(upgradeSilverChest(h, 2, 3)).toBe(false);
    expect(h.islands).toMatchObject({ silverDay: 20261231, silverUsed: 2 });
    expect(h.islands.boxes[2]).toEqual({ seq: 3, items: [3] });
    expect(h.saveIsland()).toBe(true);
    const restored = load();
    expect(silverRemaining(restored.islands)).toBe(2);
    expect(upgradeSilverChest(restored, 2, 3)).toBe(true);
    expect(load().islands).toMatchObject({ silverDay: 20270101, silverUsed: 1 });
  });
  it('imports earlier daily limits once and ignores damaged dates without losing a chest', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 12));
    const { disk, load } = fixture();
    const key = rewardKey;
    const boxes = [
      { seq: 5, items: [6] },
      { seq: 6, items: [7] },
    ];
    disk.set(islandKey, JSON.stringify({ boxes }));
    disk.set(key, JSON.stringify({ date: 20261220, silver: 1, opener: 1 }));
    const g = load();
    expect(silverRemaining(g.islands)).toBe(1);
    expect(upgradeSilverChest(g, 0, 5)).toBe(true);
    disk.set(key, JSON.stringify({ date: 20261220, silver: 0, opener: 2 }));
    expect(upgradeSilverChest(load(), 1, 6)).toBe(false);
    const broken = tourFrom({ boxes, silverDay: 20260231, silverUsed: 2 });
    expect(broken.boxes).toEqual(boxes);
    expect(silverRemaining(broken)).toBe(2);
    expect(tourFrom({ silverDay: 20261220, silverUsed: 99 }).silverUsed).toBe(2);
  });
  it('charges exactly once for each equipment rarity, including after restarts', () => {
    const { load } = fixture();
    let g = load();
    g.gear.shards = 52;
    for (const [id, price] of [
      [6, 4],
      [30, 12],
      [60, 36],
    ]) {
      const before = g.gear.shards;
      expect(g.redeemItem(id)).toBe(true);
      g = load();
      expect(g.gear.owned).toContain(id);
      expect(g.redeemItem(id)).toBe(false);
      expect(g.gear.shards).toBe(before - price);
    }
    expect(g.gear.shards).toBe(0);
    expect(g.redeemItem(7)).toBe(false);
  });
  it('charges the listed price for every standard item and sticker pack, never for an owned item', () => {
    const { load } = fixture();
    let g = load();
    g.islands = tourFrom({ cleared: [10], m1: { balls: 2470 } });
    for (const sticker of shopStickers) expect(buyLook(g, sticker.id)).toBeUndefined();
    const goods = [...shopGoods.filter(q => q.slot !== 'sticker'), drawStickerPack];
    expect(goods.map((q) => q.price)).toEqual([300, 120, 180, 200, 40, 60, 40, 60, ...Array(6).fill([90, 150]).flat(), 30]);
    for (const item of goods) {
      const before = g.islands.m1.balls;
      const acquired = buyLook(g, item.id)!;
      expect(acquired).toBeTruthy();
      g = load();
      expect(hasLook(g, acquired)).toBe(true);
      expect(buyLook(g, acquired.id)).toBeUndefined();
      expect(g.islands.m1.balls).toBe(before - item.price);
    }
    expect(g.islands.m1.balls).toBe(0);
    expect(buyLook(g, drawStickerPack.id)).toBeUndefined();
  });
  it('points solo results to the next earned trail and never to a retired mode', () => {
    const g = fixture().load();
    settleCircuit(g, true, 12);
    expect(g.milestone).toContain('再得 8 熟练度解锁浪花拖尾');
    settleCircuit(g, true, 12);
    expect(g.milestone).toContain('浪花拖尾解锁 · 去球场使用');
    g.circuit.stars.fill(3);
    g.circuit.xp[0] = 120;
    settleCircuit(g, true, 12);
    expect(g.milestone).toBe('');
  });
  it('gates aurora on all chest stickers and commits both balances together for three island wins', () => {
    const { load } = fixture();
    const g = load();
    g.gear.shards = 54;
    g.islands.m1.balls = 300;
    expect(spendShards(g, 'aurora')).toBe(false);
    g.islands.m1.stickers = [60, 61, 62, 63, 64, 65];
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(spendShards(g, 'aurora')).toBe(false);
    expect([g.gear.shards, g.islands.m1.balls, g.islands.m1.aurora]).toEqual([54, 300, 0]);
    g.saveIsland = save;
    expect(spendShards(g, 'party')).toBe(true);
    expect(spendShards(g, 'aurora')).toBe(true);
    const h = load();
    expect([h.gear.shards, h.islands.m1.balls, h.islands.m1.aurora]).toEqual([24, 150, 3]);
    expect(spendShards(h, 'aurora')).toBe(false);
    settle(h, 0, 1);
    expect(h.islands.m1.aurora).toBe(3);
    for (let n = 0; n < 3; n++) settle(h, n);
    expect(load().islands.m1.aurora).toBe(0);
    expect(spendShards(h, 'aurora')).toBe(true);
    expect([h.gear.shards, h.islands.m1.balls]).toEqual([0, 0]);
  });
  it('shares one daily bonus with the old daily event and never pays the same first boss twice', () => {
    const { load, disk } = fixture();
    const g = load();
    settle(g, 0);
    expect(g.circuit.xp[0]).toBe(12 + 15);
    expect(g.circuit.daily).toBe(seasonDay());
    const next = load();
    next.beginActivity('daily');
    next.score = [next.target - 1, 0];
    next.won(0);
    expect(next.circuit.xp[0]).toBe(27 + 12);
    disk.set(circuitKey, JSON.stringify({ daily: seasonDay(), xp: [10] }));
    const old = load();
    expect(old.circuit.xp[0]).toBe(39); // Higher legacy tour mastery survives migration.
    old.islands = tourFrom({ cleared: [9] });
    settle(old, 9);
    expect(old.circuit.xp[0]).toBe(39 + 12 + 25);
    const replay = load();
    settle(replay, 9);
    expect(replay.circuit.xp[0]).toBe(39 + 12 + 25 + 12);
    expect(replay.rank10()).toBe(old.rank10());
  });
  it('lets the old circuit, drills or island progress independently unlock a court and keeps selection', () => {
    const { load, disk } = fixture();
    const g = load();
    g.equip('venue', 1);
    expect(g.courtId).toBe(0);
    g.islands = tourFrom({ cleared: [4] });
    settle(g, 4);
    g.equip('venue', 1);
    expect(g.courtId).toBe(1);
    g.equip('venue', 2);
    expect(g.courtId).toBe(1);
    const h = load();
    expect(h.courtId).toBe(1);
    h.islands = tourFrom({ cleared: [9] });
    settle(h, 9);
    h.equip('venue', 2);
    expect(load().courtId).toBe(2);
    disk.delete(islandKey);
    disk.set(circuitKey, JSON.stringify({ stars: [1, 1, 1, 1, 1, 1], venue: 2, colors: [3], xp: [120] }));
    const legacy = load();
    expect([legacy.courtId, legacy.circuit.colors[0]]).toEqual([2, 3]);
    expect(hasVenue(legacy.circuit, 1)).toBe(true);
    disk.set(circuitKey, JSON.stringify({ best: [0, 7, 0], venue: 1 }));
    expect(load().courtId).toBe(1);
  });
  it('locks cup bonuses at the win, applies them only to that gym and doubles them at 30 stars', () => {
    const { load } = fixture();
    const g = load();
    g.islands = tourFrom({ cleared: [9], m1: { stars: [3, ...Array(8).fill(7)] } });
    const first = settle(g, 9, 0, true)!;
    expect(cupLevel(g.islands, 0)).toBe(1);
    expect(chestPayout(first)).toBe(34);
    expect(chestPayout(settle(g, 4)!)).toBe(14);
    expect(chestPayout(settle(g, 10)!)).toBe(5);
    expect(chestPayout(settle(g, 0, 0, true)!)).toBe(7);
    const h = load();
    expect(cupLevel(h.islands, 0)).toBe(2);
    expect(h.islands.boxes.map((b) => chestPayout(b))).toEqual([34, 14, 5, 7]);
    for (let i = 0; i < 4; i++) openWhenReady(h, 0);
    expect(h.islands.m1.balls).toBe(60);
    expect(chestPayout(settle(h, 9)!)).toBe(38);
  });
  it('protects pre-upgrade boxes, pending stickers and old claims from repeat payout', () => {
    const { load } = fixture();
    const g = load();
    g.islands = tourFrom({
      cleared: [10],
      m1: { claimed: [7], stars: Array(10).fill(7), stickers: [60], balls: 30 },
      boxes: [{ items: [10] }, { seq: 1, items: [2], sticker: 61 }],
      pending: { seq: 2, items: [2], sticker: 62 },
    });
    g.gear.shards = 24;
    expect(nextChestSticker(g.islands)).toBe(63);
    for (const id of [60, 61, 62, 64]) expect(spendShards(g, id)).toBe(false);
    expect(spendShards(g, 63, () => 0)).toBe(true);
    const h = load();
    expect(spendShards(h, 63)).toBe(false);
    expect(h.gear.shards).toBe(12);
    expect(h.claimPrize(0, 15)).toBe(false);
    openWhenReady(h, 0);
    h.takeChest(-1);
    openWhenReady(h, 0);
    expect(h.islands.m1.balls).toBe(40);
    expect(h.islands.m1.stickers).toEqual(expect.arrayContaining([60, 61, 62, 63]));
  });
  it('rolls back failed spending and wood upgrades, validates identity and never rerolls the original item', () => {
    const { load } = fixture();
    const g = load();
    g.gear.shards = 12;
    g.islands = tourFrom({
      boxes: [{ seq: 14, items: [8], cup: 1, party: true, sticker: 62 }, { items: [2] }],
    });
    const prev = JSON.stringify([g.gear, g.islands]);
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(spendShards(g, 60)).toBe(false);
    expect(upgradeSilverChest(g, 0, 14)).toBe(false);
    g.saveIsland = () => {
      throw new Error('no space');
    };
    expect(spendShards(g, 'party')).toBe(false);
    expect(upgradeSilverChest(g, 0, 14)).toBe(false);
    expect(JSON.stringify([g.gear, g.islands])).toBe(prev);
    g.saveIsland = save;
    expect(upgradeSilverChest(g, 1, 14)).toBe(false);
    expect(upgradeSilverChest(g, 0, 15)).toBe(false);
    expect(upgradeSilverChest(g, 0, 14, () => 0)).toBe(true);
    const h = load();
    expect(upgradeSilverChest(h, 0, 14)).toBe(false);
    expect(h.islands.boxes[0]).toEqual({ seq: 14, items: [8, 36], cup: 1, party: true, sticker: 62 });
    openWhenReady(h, 0);
    expect(h.islands.m1.balls).toBe(12 + 2 + 6);
    expect(upgradeSilverChest(h, 0, 14)).toBe(false);
    expect(h.islands.boxes).toEqual([{ items: [2] }]);
  });
  it('shows a guaranteed rare wish ahead of suit completion, guards stale claims and keeps the preview on reload',()=>{
    const {load}=fixture(), g=load();
    g.islands=tourFrom({boxes:[{seq:5,items:[7]}]});
    g.gear.owned=[6,9,10,11];
    expect(silverPreview(g,g.islands.boxes[0])).toMatchObject({id:38, complete:true});
    g.islands.m1.wish=56;
    expect(silverPreview(g,g.islands.boxes[0])).toMatchObject({id:56, wish:true});
    expect(upgradeSilverChest(g,0,5,()=>0.9,38)).toBe(false);
    expect(silverRemaining(g.islands)).toBe(2);
    expect(g.saveIsland()).toBe(true);
    const h=load();
    expect(silverPreview(h,h.islands.boxes[0]).id).toBe(56);
    expect(upgradeSilverChest(h,0,5,()=>0.9,56)).toBe(true);
    expect(load().islands.boxes[0].items).toEqual([7,56]);
  });
  it('keeps the last available rare piece and sticker distinct from sealed rewards', () => {
    const g = fixture().load();
    g.islands = tourFrom({
      boxes: [
        { seq: 1, items: [0] },
        { seq: 2, items: [58], sticker: 60 },
      ],
    });
    g.gear.owned = Array.from({ length: 28 }, (_, i) => 30 + i);
    expect(upgradeSilverChest(g, 0, 1, () => 0)).toBe(true);
    expect(g.islands.boxes[0]).toEqual({ seq: 1, items: [0, 59], sticker: 61 });
  });
  it('accepts only one celebration at a time, charges victories, keeps the normal trail and can renew after all gear is owned', () => {
    const { load } = fixture();
    const g = load();
    g.islands = tourFrom({
      cleared: [10],
      m1: { owned: ['trail-star'], wear: { trail: 'trail-star' }, stickers: [60, 61, 62, 63, 64, 65] },
    });
    g.gear.owned = Array.from({ length: 90 }, (_, i) => i);
    expect(spendShards(g, 'party')).toBe(false);
    g.gear.shards = 12;
    expect(nextChestSticker(g.islands)).toBeUndefined();
    expect(spendShards(g, 'party')).toBe(true);
    expect(spendShards(g, 'party')).toBe(false);
    expect(g.gear.shards).toBe(6);
    const h = load();
    settle(h, 0, 1);
    expect(h.islands.m1.party).toBe(3);
    const frame = {
      ...h,
      activity: 'island',
      phase: 'live',
      trail: [[], []],
      ball: { to: 1 },
    } as unknown as Match;
    expect(cosmeticTrail(frame)).toBe('party');
    expect(cosmeticTrail({ ...frame, activity: 'solo' } as Match)).toBe('trail-star');
    for (let i = 0; i < 3; i++) expect(chestPayout(settle(h, 0)!)).toBe(12);
    expect(h.islands.m1.party).toBe(0);
    expect(cosmeticTrail(frame)).toBe('trail-star');
    expect(chestPayout(settle(h, 0)!)).toBe(6);
    expect(spendShards(h, 'party')).toBe(true);
    expect(load().gear.shards).toBe(0);
    expect(load().islands.m1.party).toBe(3);
    expect(load().gear.owned.length).toBe(90);
  });
});
