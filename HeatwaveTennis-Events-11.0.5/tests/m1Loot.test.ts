import { describe, it, expect } from "vitest";
import { Match } from "../src/core/match";
import { drop, tourFrom } from "../src/core/islandTour";
import { baseSticker, validSlots, saveStickers } from "../src/core/stickers";
import {
  gearFrom,
  grantGear,
  wearLoadout,
  setLoadout,
  gearOwner,
  gearPrice,
} from "../src/equipment/gear";
function create() {
  const raw = new Map<string, string>();
  return () =>
    new Match({
      readStore: (k) => raw.get(k) || null,
      writeStore: (k, v) => {
        raw.set(k, v);
      },
    });
}
describe("M1 treasure transactions", () => {
  it("grants Pity at generation, persists order and leaves legacy boxes alone", () => {
    const load = create(),
      g = load();
    g.home();
    const rolls = () => drop(g, 2, 3, false, () => 0.01);
    for (let i = 0; i < 4; i++) {
      const c = rolls();
      g.islands.boxes.push(c);
      expect(c.seq).toBe(i + 1);
      expect(c.items.length).toBe(3);
      expect(c.items[0]).toBeGreaterThanOrEqual(45);
      expect(c.items[0]).toBeLessThan(48);
    }
    expect(g.islands.m1.goldMiss).toBe(4);
    g.islands.pending = { items: [0, 30, 86] };
    g.saveIsland();
    const h = load();
    h.home();
    expect(h.islands.boxes).toEqual(g.islands.boxes);
    expect(h.takeChest(-1).map((v) => v.id)).toEqual([0, 30, 86]);
    expect(h.islands.m1.balls).toBe(0);
    h.takeChest(3);
    h.takeChest(0);
    expect(h.islands.m1.balls).toBe(60);
    expect(h.islands.m1.goldMiss).toBe(4);
    const pity = drop(h, 2, 3, false, () => 0);
    expect(pity.seq).toBe(5);
    expect(pity.items[0]).toBeGreaterThanOrEqual(75);
    expect(h.islands.m1.goldMiss).toBe(0);
    expect(drop(h, 0, 3, true, () => 0).items[0]).toBe(66);
  });
  it("reserves missing pieces and stickers before opening; duplicates convert once", () => {
    const load = create(),
      g = load();
    g.home();
    g.islands.m1.wish = 7;
    for (let i = 0; i < 4; i++)
      g.islands.boxes.push(drop(g, 0, 1, false, () => 0));
    expect(g.islands.boxes.map((b) => b.items[0])).toEqual([6, 7, 8, 6]);
    expect(g.islands.boxes.map((b) => b.sticker)).toEqual([60, 61, 62, 63]);
    expect(g.takeChest(1)).toEqual([{ id: 7, shards: 0 }]);
    expect(g.islands.m1.wish).toBe(-1);
    g.takeChest(0);
    g.takeChest(0);
    g.takeChest(0);
    expect(g.takeChest(0)).toEqual([]);
    expect(g.gear.shards).toBe(1);
    expect(g.islands.m1.balls).toBe(20);
    g.islands.m1.stickers.push(64, 65);
    g.islands.boxes.push(drop(g, 0, 1, false, () => 0));
    g.takeChest(0);
    expect(g.islands.m1.balls).toBe(28);
    const h = load();
    expect(h.islands.m1).toEqual(g.islands.m1);
    expect(h.islands.boxes).toEqual([]);
  });
  it("keeps previous loot, removes duplicate serial numbers and ignores corrupt bonus ids", () => {
    const boxes = [
      { seq: 4, items: [2] },
      { seq: 4, items: [1] },
      { items: [2] },
      { items: [2] },
      { seq: 5, items: [9], sticker: 86 },
    ];
    const r = tourFrom({ boxes, m1: { wish: 0 }, gear: { owned: [0] } });
    expect(r.boxes.map((b) => b.items)).toEqual([[2], [2], [2]]);
    expect(r.m1.chestSeq).toBe(4);
    expect(r.m1.wish).toBe(-1);
  });
  it("does not spend twice, supports transferred sets without toggling existing equipment", () => {
    const g = create()();
    g.home();
    g.gear = gearFrom({ owned: [3, 4] });
    g.islands.m1.wish = 65;
    g.gear.shards = gearPrice[2] - 1;
    expect(g.redeemItem(65)).toBe(false);
    g.gear.shards++;
    expect(g.redeemItem(65)).toBe(true);
    expect(g.redeemItem(65)).toBe(false);
    expect(g.gear.shards).toBe(0);
    expect(g.islands.m1.wish).toBe(-1);
    expect(wearLoadout(g, 2, [4])).toBe(true);
    const ids = setLoadout(g, 0, 1, 65);
    expect(ids).toEqual([3, 4, 65]);
    expect(wearLoadout(g, 0, ids)).toBe(false);
    expect(gearOwner(g, 4)).toBe(2);
    expect(wearLoadout(g, 0, ids, true)).toBe(true);
    expect(gearOwner(g, 4)).toBe(0);
    expect(wearLoadout(g, 0, ids, true)).toBe(false);
    expect(g.gear.slots[0]).toEqual(ids);
    grantGear(g, 65);
    expect(g.gear.shards).toBe(9);
  });
  it("rolls back a failed chest commit before a retry", () => {
    const g = create()();
    g.home();
    g.islands.m1.wish = 7;
    g.islands.boxes.push({ seq: 1, items: [7, 1], sticker: 61 });
    const before = JSON.stringify([g.gear, g.islands]);
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(g.takeChest(0)).toEqual([]);
    expect(JSON.stringify([g.gear, g.islands])).toBe(before);
    g.saveIsland = save;
    expect(g.takeChest(0)).toHaveLength(2);
    expect(g.takeChest(0)).toEqual([]);
    expect(g.islands.m1.balls).toBe(12);
    expect(g.gear.shards).toBe(1);
  });
  it("keeps the chosen part, clears the wish and pays shards if a sealed chest contains the same piece", () => {
    const load = create(),
      g = load();
    g.home();
    g.islands.cleared[0] = 7;
    g.islands.m1.stars.fill(7, 0, 7);
    g.islands.m1.wish = 38;
    g.islands.boxes.push({ seq: 1, items: [38] });
    const snapshot = JSON.stringify([g.gear, g.islands]);
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(g.claimPrize(0, 20, 2)).toBe(false);
    expect(JSON.stringify([g.gear, g.islands])).toBe(snapshot);
    g.saveIsland = save;
    expect(g.claimPrize(0, 20, 2)).toBe(true);
    expect(g.claimPrize(0, 20, 1)).toBe(false);
    expect(g.islands.m1.wish).toBe(-1);
    expect(g.takeChest(0)).toEqual([{ id: 38, shards: 3 }]);
    const h = load();
    expect(h.gear.owned.filter((id) => id === 38)).toHaveLength(1);
    expect(h.gear.shards).toBe(3);
    expect(h.islands.m1.balls).toBe(5);
    expect(h.islands.m1.claimed[0]).toBe(8);
    expect(h.claimPrize(0, 20, 2)).toBe(false);
  });
  it("keeps currency and loadout unchanged when exchange or transfer persistence fails", () => {
    const load = create(),
      g = load();
    g.home();
    g.islands.m1.wish = 68;
    g.gear.shards = 36;
    const save = g.saveIsland.bind(g);
    g.saveIsland = () => false;
    expect(g.redeemItem(68)).toBe(false);
    expect(g.gear.shards).toBe(36);
    expect(g.gear.owned).not.toContain(68);
    expect(g.islands.m1.wish).toBe(68);
    g.saveIsland = save;
    expect(g.redeemItem(68)).toBe(true);
    expect(g.equipItem(68)).toBe(true);
    g.hero = 1;
    g.saveIsland = () => false;
    expect(g.equipItem(68)).toBe(false);
    expect(gearOwner(g, 68)).toBe(0);
    g.saveIsland = save;
    expect(g.equipItem(68)).toBe(true);
    const h = load();
    expect(gearOwner(h, 68)).toBe(1);
    expect(h.gear.slots[0][2]).toBe(-1);
    expect(h.gear.shards).toBe(0);
    expect(h.islands.m1.wish).toBe(-1);
  });
  it("only allows unlocked collectible reactions, restores them and preserves old wire protocol", () => {
    const load = create(),
      g = load(),
      slots = [80, 60, 66, 48, 47];
    expect(validSlots(slots)).toBe(false);
    expect(validSlots(slots, [80, 60, 66])).toBe(false);
    expect(validSlots(slots.map(baseSticker))).toBe(true);
    g.islands.m1.stickers = [80, 60, 66, 48, 47];
    g.saveIsland();
    g.stickerSlots = slots;
    saveStickers(g);
    const h = load();
    expect(h.stickerSlots).toEqual(slots);
    h.home();
    h.beginActivity("island", 0);
    h.phase = "ready";
    h.delay = 1;
    h.stickerSequence.observe(h);
    expect(h.stickerBubbles.find((b) => b.side === 0)?.id).toBe(80);
  });
});
