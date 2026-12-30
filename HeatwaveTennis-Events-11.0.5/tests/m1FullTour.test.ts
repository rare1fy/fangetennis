import { openWhenReady } from './chestClock';
import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { islandConfig, islandKey, unlocked } from '../src/core/islandTour';
import { goalsFor, prizeFor, starCount, unlockedPrize } from '../src/core/m1';
import {
  buyLook,
  drawStickerPack,
  exclusiveGoods, tideGoods,
  hasLook,
  shopGoods, seriesGoods,
  shopStickers,
  usable,
  wearLook,
} from '../src/core/m1Cosmetics';

afterEach(() => {
  vi.restoreAllMocks();
});

it('takes one fresh Match through 100 island clears, 300 stars, all honors and all shop purchases', () => {
  let seed = 3300001;
  vi.spyOn(Math, 'random').mockImplementation(
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  );
  const disk = new Map<string, string>();
  const store = (data: Map<string, string>) => ({
    readStore: (k: string) => data.get(k) ?? null,
    writeStore: (k: string, value: string) => data.set(k, value),
  });
  const g = new Match(store(disk));
  expect(g.islands.cleared).toEqual(Array(10).fill(0));
  expect(g.islands.m1.stars).toEqual(Array(100).fill(0));
  expect(g.gear.owned).toEqual([0, 1, 2, 3, 4, 5]);
  expect(usable(g, drawStickerPack)).toBe('short');
  expect(buyLook(g, drawStickerPack.id)).toBeUndefined();

  let losses = 0,
    blocked = 0,
    claims = 0,
    pieces = 0,
    base = 0,
    cupIncome = 0,
    bonus = 0,
    prizes = 0,
    spent = 0;
  const tiers = [0, 0, 0, 0];
  const owned = new Set(g.gear.owned);
  const stickers = new Set<number>();
  const duplicates = [0, 0, 0];
  let shardIncome = 0,
    shardCost = 0;
  // Derive each duplicate from the sealed ids, including repeats within a single box.
  function receive(id: number) {
    if (!owned.has(id)) {
      owned.add(id);
      return 0;
    }
    const grade = Math.floor(id / 30);
    duplicates[grade]++;
    const earned = [1, 3, 9][grade];
    shardIncome += earned;
    return earned;
  }
  function balance() {
    expect(g.islands.m1.balls).toBe(base + bonus + cupIncome + prizes - spent);
    expect(g.islands.m1.balls).toBeGreaterThanOrEqual(0);
    expect(g.gear.shards).toBe(shardIncome - shardCost);
    expect(g.gear.shards).toBeGreaterThanOrEqual(0);
    expect(g.gear.owned).toEqual([...owned]);
  }
  // Only the original instance advances. Probe restart on an isolated copy of the actual written keys.
  function restart() {
    expect(g.islandDirty).toBe(false);
    expect(JSON.parse(disk.get(islandKey)!)).toEqual({ ...g.islands, gear: g.gear });
    const h = new Match(store(new Map(disk)));
    expect(h.islands).toEqual(g.islands);
    expect(h.gear).toEqual(g.gear);
    expect(h.rank10()).toBe(g.rank10());
    expect(h.tour.islandCredits).toEqual(g.tour.islandCredits);
    return h;
  }

  // Stage only the deciding score and recorded skills. Let Match do all settlement and saving.
  function finish(slot: number, side: 0 | 1, skills = true) {
    g.beginActivity('island', slot);
    expect(g.mode).toBe('play');
    expect(g.activitySlot).toBe(slot);
    expect(g.m1Result).toBeNull();
    const goals = goalsFor(slot);
    if (g.court) {
      g.court.opportunities = goals[2].min;
      g.court.successes = skills ? goals[2].min : 0;
    }
    g.stat.perfect = skills ? (goals.find((v) => v.key === 'perfect')?.min ?? 0) : 0;
    g.stat.longest = skills ? (goals.find((v) => v.key === 'longest')?.min ?? 2) : 2;
    g.score = side ? [1, g.target - 1] : [g.target - 1, 1];
    g.won(side);
    expect(g.finalPoint).toBe(true);
    expect(g.m1Result?.slot).toBe(slot);
    g.showResult(side);
    const before = new Map(disk);
    expect(g.award10(side === 0)).toBe('');
    expect(disk).toEqual(before);
    if (side) {
      losses++;
      expect(g.islandAward).toBeNull();
    }
    balance();
    g.home();
    return g.m1Result!;
  }

  function openAll() {
    while (g.islands.boxes.length) {
      const index = g.islands.boxes.length - 1;
      const box = g.islands.boxes[index];
      const tier = box.items.length;
      if (box.sticker) {
        if (stickers.has(box.sticker)) bonus += 3;
        stickers.add(box.sticker);
      }
      base += [0, 5, 12, 30][tier];
      // The first trophy has 29 stars when issued. Every subsequent one has 30.
      const cup = tier !== 3 ? 0 : box.seq === 10 ? 1 : 2;
      expect(box.cup || 0).toBe(cup);
      cupIncome += 4 * cup;
      tiers[tier]++;
      pieces += tier;
      const expected = box.items.map((id) => ({ id, shards: receive(id) }));
      const loot = openWhenReady(g, index);
      expect(loot).toEqual(expected);
      expect(openWhenReady(g, index)).toEqual([]);
      if (pieces === 1) {
        const id = loot[0].id;
        expect(g.equipItem(id)).toBe(true);
        expect(g.gear.slots[g.hero][id % 3]).toBe(id);
      }
      balance();
    }
  }

  function claim(gym: number, stars: number) {
    const prize = prizeFor(gym, stars);
    const part = [0, 1, 2].find((i) => !g.gear.owned.includes(prize.index + i)) ?? 0;
    expect(g.claimPrize(gym, stars, part)).toBe(true);
    claims++;
    if (stars === 15) prizes += 30;
    if (stars === 30 && gym >= 6) prizes += 60;
    if (prize.kind === 'gear') receive(prize.index + part);
    const before = disk.get(islandKey);
    expect(g.claimPrize(gym, stars, (part + 1) % 3)).toBe(false);
    expect(disk.get(islandKey)).toBe(before);
    balance();
  }

  for (let slot = 0; slot < 100; slot++) {
    const gym = Math.floor(slot / 10),
      n = slot % 10;
    expect(unlocked(g.islands, gym)).toBe(true);
    expect(islandConfig(g.islands, slot + 1)).toBeUndefined();
    if (slot === 2) {
      expect(finish(slot, 1)).toMatchObject({ before: 0, after: 6 });
      expect(restart().islands.m1.stars[slot]).toBe(6);
      expect(islandConfig(g.islands, slot + 1)).toBeUndefined();
    }
    const r = finish(slot, 0, slot !== 0 && slot !== 2);
    if (slot === 2) expect(r).toMatchObject({ before: 6, earned: 1, after: 7 });
    expect(r.after).toBe(slot === 0 ? 3 : 7);
    expect(r.boss).toBe(n === 9);
    expect(r.master).toBe(n === 9 && gym > 0);
    expect(g.islands.cleared[gym]).toBe(n + 1);
    expect(g.islandAward?.seq).toBe(slot + 1);
    expect(g.islandAward?.items).toHaveLength(n === 9 ? 3 : n === 4 || gym >= 6 ? 2 : 1);
    if (n === 9) {
      expect(r.title).toBe(slot === 99 ? 7 : 5);
      expect(g.islandAward!.items.some((id) => id >= 60)).toBe(true);
    }
    if (g.islands.boxes.length === 4) {
      blocked++;
      g.beginActivity('island', slot + 1);
      expect(g.mode).toBe('home');
      if (slot === 3) restart();
      openAll();
    }
    if (n !== 9) continue;
    openAll();
    if (slot === 9) {
      expect(starCount(g.islands.m1, 0)).toBe(29);
      expect(g.claimPrize(0, 30)).toBe(false);
      expect(finish(0, 1)).toMatchObject({ before: 3, earned: 6, after: 7, master: true, boss: false });
      expect(g.islands.m1.chestSeq).toBe(10);
      expect(usable(g, shopGoods[0])).toBe('short');
    }
    expect(starCount(g.islands.m1, gym)).toBe(30);
    const due = [5, 10, 15, 20, 25, 30];
    if (gym === 0) due.unshift(0);
    expect(unlockedPrize(restart().islands.m1, gym)).toEqual(due);
    for (const stars of due.reverse()) claim(gym, stars);
    expect(unlockedPrize(g.islands.m1, gym)).toEqual([]);
    // Budget for the original collection and 21 sticker draws on this run.
    for (const item of shopGoods.filter(item => !seriesGoods.includes(item))) {
      if (item.slot === 'sticker' || usable(g, item) !== 'buy') continue;
      expect(buyLook(g, item.id)).toEqual(item);
      spent += item.price;
      expect(buyLook(g, item.id)).toBeUndefined();
      expect(wearLook(g, item.id)).toBe(true);
      balance();
    }
    const restored = restart();
    for (const stars of due) expect(restored.claimPrize(gym, stars, 0)).toBe(false);
    expect(restored.gear).toEqual(g.gear);
    expect(restored.islands).toEqual(g.islands);
    if (gym === 5) console.log('M1 six main gyms', { base, bonus, prizes, spent, gear: owned.size, shardIncome });
  }

  expect({ losses, blocked, claims, pieces, base, prizes, tiers }).toEqual({
    losses: 2,
    blocked: 20,
    claims: 61,
    pieces: 162,
    base: 1044,
    prizes: 540,
    tiers: [0, 48, 42, 10],
  });
  expect(g.rank10()).toBe(2088);
  expect(cupIncome).toBe(76);
  expect(g.tour.islandCredits).toEqual(Array.from({ length: 100 }, (_, i) => i));
  expect(g.islands.m1.pendingScores).toEqual([]);
  expect(g.islands.m1.stars).toEqual(Array(100).fill(7));
  expect(g.islands.m1.claimed).toEqual(Array(10).fill(63));
  expect(g.islands.m1.firstPick[0]).toBe(true);
  expect(g.islands.m1.tickets).toBe(15);
  expect(exclusiveGoods).toHaveLength(27);
  // Five return matches are independent of the 100 first wins.
  const standard = exclusiveGoods.filter(item => !tideGoods.includes(item) && item.id!=='frame-legend');
  expect(standard).toHaveLength(23);
  for (const item of tideGoods) expect(hasLook(g, item)).toBe(false);
  for (const item of standard) {
    expect(hasLook(g, item)).toBe(true);
    expect(buyLook(g, item.id)).toBeUndefined();
    expect(wearLook(g, item.id)).toBe(true);
    expect(g.islands.m1.wear[item.slot]).toBe(item.id);
  }
  for (let i = 0; i < 21; i++) {
    const item = buyLook(g, drawStickerPack.id)!;
    expect(stickers.has(item.sticker)).toBe(false);
    stickers.add(item.sticker);
    if (i >= 15) spent += drawStickerPack.price;
    balance();
  }
  expect(g.islands.m1.tickets).toBe(0);
  for (const item of shopStickers) expect(buyLook(g, item.id)).toBeUndefined();
  expect(spent).toBe(1180);
  const missing = Array.from({ length: 90 }, (_, i) => i).find((id) => !g.gear.owned.includes(id))!;
  expect(g.redeemItem(missing)).toBe(true);
  expect(g.redeemItem(missing)).toBe(false);
  shardCost = [4, 12, 36][Math.floor(missing / 30)];
  owned.add(missing);
  balance();
  const h = restart();
  expect(h.islands.cleared).toEqual(Array(10).fill(10));
  expect(h.islands.boxes).toEqual([]);
  expect(new Set(h.islands.m1.stickers)).toEqual(stickers);
  for (const item of [...shopGoods, ...standard].filter(v => !seriesGoods.includes(v) && v.slot !== 'sticker')) expect(hasLook(h, item)).toBe(true);
  for (let gym = 0; gym < 10; gym++) expect(unlockedPrize(h.islands.m1, gym)).toEqual([]);
  console.log('M1 full tour', {
    base,
    bonus,
    prizes,
    spent,
    balls: h.islands.m1.balls,
    gear: h.gear.owned.length,
    duplicates,
    shardIncome,
    shardCost,
    shards: h.gear.shards,
    stickers: h.islands.m1.stickers.length,
    score: h.rank10(),
  });
});
