import { passportFrom, recordRoute, type Passport } from './passport';
import { m1From, settleM1, starCount, type M1 } from './m1';
import { advanceVoyage, voyageFrom, type VoyageSave } from './m2Voyage';
import { arenaFrom, type ArenaSave } from './m3Arena';
import { commitOffer, localDate, offersFrom, offersLeft, useLoan, validDate, type Offers } from './m4Offers';
import { grantGear, gearTier, duplicateShards } from '../equipment/gear';
import type { Match } from './match';

export const islandKey = 'tennis.island-tour.1';
export const islandNames = ['熔岩岛', '雷霆岛', '冰晶岛', '风铃岛', '幻影岛', '星辉岛'];
export const islandColors = ['#ff604e', '#ffbd14', '#67cfff', '#3ee584', '#b776ff', '#ffe456'];
export const chestNames = ['', '木质宝箱', '白银宝箱', '黄金宝箱'];
// Main gyms follow the sailing route. The four elite rematches follow the six main gyms.
const gyms = [
  [-1, -1, -1, 12, 12, 11, 1, 12, 4, 12],
  [7, 0, 1, 11, 8, 10, 3, 2, 4, 8],
  [2, 3, 7, 5, 2, 11, 9, 10, 4, 2],
  [3, 6, 5, 7, 3, 9, 12, 2, 4, 6],
  [9, 5, 10, 6, 9, 7, 3, 8, 4, 9],
  [10, 0, 8, 12, 10, 9, 6, 1, 4, 0],
  [1, 12, 8, 4, 1, 11, 10, 6, 0, 12],
  [8, 4, 0, 10, 7, 1, 11, 5, 8, 4],
  [5, 9, 2, 7, 6, 8, 2, 1, 12, 11],
  [6, 9, 3, 5, 7, 4, 10, 12, 6, 3],
];
export const featuredSets = [2, 4, 5, 0, 1, 9, 8, 3, 7, 6] as const;
export const gymIsland = (gym: number) => gym % 6;
export const gymTitle = (gym: number) => islandNames[gymIsland(gym)] + (gym >= 6 ? ' · 精英' : '');
export const chestTier = (slot: number) => (slot % 10 === 9 ? 3 : slot % 10 === 4 || slot >= 60 ? 2 : 1);
export const chestBalls = [0, 5, 12, 30];
// Old boxes keep their original contents and carry no M1 bonus or pity credit.
export const chestWaitMs = [0, 5, 30, 120].map(minutes => minutes * 60_000);
export type Chest = { items: number[]; readyAt?: number; seq?: number; sticker?: number; cup?: 1 | 2; party?: true };
export function chestSeconds(box?: Chest, now = Date.now()) {
  return Math.max(0, Math.ceil(((box?.readyAt ?? 0) - now) / 1000));
}
// Keep the tray order for ready chests, then focus the shortest wait.
// A legacy overflow chest still has to be cleared before the regular tray.
export function nextChestSlot({ boxes, pending }: Pick<IslandSave,'boxes'|'pending'>, now = Date.now()) {
  if (pending) return -1;
  let first = 0, earliest = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const due = boxes[i].readyAt ?? 0;
    if (due <= now) return i;
    if (due < earliest) {
      earliest = due;
      first = i;
    }
  }
  return first;
}
// Prefer the number ready to open, otherwise show occupied slots.
export function chestBadge({ boxes, pending }: Pick<IslandSave,'boxes'|'pending'>, now = Date.now()) {
  if (pending) return { count: 1, ready: !chestSeconds(pending, now) };
  const n = boxes.reduce((total, box) => total + Number(!chestSeconds(box, now)), 0);
  return { count: n || boxes.length, ready: n > 0 };
}
export function chestClock(seconds: number) {
  const pad = (v: number) => String(v).padStart(2, '0');
  return (seconds >= 3600 ? Math.floor(seconds / 3600) + ':' : '') +
    pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
}
export function skipChestWait(s: Pick<Match, 'islands' | 'saveIsland' | 'mode'>, index: number, box: Chest) {
  if (s.mode !== 'home' || s.islands.boxes[index] !== box || !chestSeconds(box)) return false;
  return commitOffer(s, 'skipChest', () => {
    s.islands.boxes = s.islands.boxes.slice();
    s.islands.boxes[index] = { ...box, readyAt: 0 };
    return true;
  });
}
export const partyWins = 3;
export const partyBalls = 6;
export const partyPrice = 6;
export const stickerPrice = 12;
export const auroraPrice = 24,
  auroraBalls = 150;
export type ShardDeal = 'party' | 'aurora' | number;
export const shardPrice = (deal: ShardDeal) =>
  deal === 'party' ? partyPrice : deal === 'aurora' ? auroraPrice : stickerPrice;
export const chestStickers = [60, 61, 62, 63, 64, 65];
export const cupBalls = [0, 1, 2, 4];
export function cupLevel(save: IslandSave, gym: number): 0 | 1 | 2 {
  return save.cleared[gym] !== 10 ? 0 : starCount(save.m1, gym) === 30 ? 2 : 1;
}
export function chestPayout(box: Chest, tier = box.items.length) {
  return box.seq ? chestBalls[tier] + (box.cup || 0) * cupBalls[tier] + (box.party ? partyBalls : 0) : 0;
}
// Sealed pieces already belong to the player. Don't charge twice for a reserved sticker.
export function nextChestSticker(save: IslandSave) {
  return availableChestStickers(save)[0];
}
function availableChestStickers(save: IslandSave) {
  return chestStickers.filter(
    (id) =>
      !save.m1.stickers.includes(id) &&
      save.pending?.sticker !== id &&
      !save.boxes.some((b) => b.sticker === id),
  );
}
export function silverRemaining(save: IslandSave, today = localDate()) {
  return offersLeft(save, 'silver', today);
}
// A sealed box offers one specific rare piece, even after reloading. Other
// unopened boxes reserve items but cannot count towards a playable three-piece.
export function silverPreview(s: Pick<Match, 'gear' | 'islands'>, box: Chest) {
  const held = new Set([...s.gear.owned, ...s.islands.boxes.flatMap(b => b.items), ...(s.islands.pending?.items || [])]);
  const wish = s.islands.m1.wish;
  const parts = new Uint8Array(10);
  for (const id of [...s.gear.owned, ...box.items]) parts[Math.floor(id % 30 / 3)] |= 1 << (id % 3);
  let choice = 30, best = -1;
  for (let i = 0; i < 30; i++) {
    const id = 30 + (i + (box.seq || 0) % 10 * 3) % 30;
    if (held.has(id)) continue;
    const mask = parts[Math.floor((id - 30) / 3)];
    const score = id === wish ? 4 : mask & (1 << (id % 3)) ? 0 : !mask ? 1 : mask & (mask - 1) ? 3 : 2;
    if (score > best) { best = score; choice = id }
  }
  if (best < 0) choice = s.gear.owned.find(id => id >= 30 && id < 60) ?? choice;
  return {id: choice, wish: best === 4, complete: best === 3, duplicate: best < 0};
}
// Upgrade only the advertised sealed chest. The original roll, serial and bonuses
// stay attached. A stale or duplicated completion cannot touch another slot.
export function upgradeSilverChest(
  s: Pick<Match, 'mode' | 'islands' | 'gear' | 'saveIsland'>,
  index: number,
  seq: number,
  random: () => number = Math.random,
  promised?: number,
) {
  const { boxes, silverDay, silverUsed } = s.islands;
  const today = Math.max(localDate(), s.islands.offers.date);
  const remaining = silverRemaining(s.islands, today);
  const box = boxes[index];
  if (
    s.mode !== 'home' ||
    !Number.isInteger(index) ||
    !seq ||
    box?.seq !== seq ||
    box.items.length !== 1 ||
    remaining <= 0
  )
    return false;
  const item = silverPreview(s, box).id;
  if (promised !== undefined && promised !== item) return false;
  const silver = { ...box, items: [...box.items, item] };
  // Credit elapsed time, keeping already unlocked boxes open.
  if (chestSeconds(box)) silver.readyAt += chestWaitMs[2] - chestWaitMs[1];
  // 5% original sticker chance + 95% × 10/95 gives this upgraded box the usual 15%.
  if (silver.sticker === undefined && random() < 10 / 95) {
    const pool = availableChestStickers(s.islands);
    silver.sticker = pool.length ? pool[Math.floor(random() * pool.length)] : 60 + Math.floor(random() * 6);
  }
  return commitOffer(s, 'silver', () => {
    s.islands.boxes = boxes.slice();
    s.islands.boxes[index] = silver;
    s.islands.silverDay = today;
    s.islands.silverUsed = (today === silverDay ? silverUsed : 0) + 1;
    return true;
  });
}
export function spendShards(s: Pick<Match, 'mode' | 'islands' | 'gear' | 'saveIsland'>, deal: ShardDeal, random = Math.random) {
  if (s.mode !== 'home') return false;
  const m = s.islands.m1,
    price = shardPrice(deal);
  if (!Number.isSafeInteger(s.gear.shards) || s.gear.shards < price) return false;
  if (deal === 'aurora') {
    if (
      m.aurora > 0 ||
      !Number.isSafeInteger(m.balls) ||
      m.balls < auroraBalls ||
      !chestStickers.every((id) => m.stickers.includes(id))
    )
      return false;
  } else if (deal === 'party') {
    if (m.party > 0) return false;
  } else if (!Number.isInteger(deal) || nextChestSticker(s.islands) !== deal) return false;
  if (typeof deal === 'number') {
    const pool = availableChestStickers(s.islands);
    deal = pool[Math.floor(random() * pool.length)];
    if (deal === undefined) return false;
  }
  const prev = s.gear.shards;
  s.gear.shards -= price;
  s.islands.m1 =
    deal === 'party'
      ? { ...m, party: partyWins }
      : deal === 'aurora'
        ? { ...m, aurora: partyWins, balls: m.balls - auroraBalls }
        : { ...m, stickers: [...m.stickers, deal] };
  try {
    if (s.saveIsland()) return true;
  } catch {
    // Same transaction and rollback as opening an island chest.
  }
  s.gear.shards = prev;
  s.islands.m1 = m;
  return false;
}
export type IslandSave = {
  m1: M1;
  voyage: VoyageSave;
  passport: Passport;
  arena: ArenaSave;
  offers: Offers;
  deferredGold: number;
  silverDay: number;
  silverUsed: number;
  cleared: number[];
  losses: number[];
  tried: boolean[];
  legacy: boolean[];
  boxes: Chest[];
  pending: Chest | null;
};
const checkChest = (v: any): v is Chest =>
  Array.isArray(v?.items) &&
  v.items.length > 0 &&
  v.items.length <= 3 &&
  [...v.items].every((i: number) => Number.isInteger(i) && i >= 0 && i < 90) &&
  (v.seq === undefined || (Number.isSafeInteger(v.seq) && v.seq > 0 && v.seq <= 1e9)) &&
  (v.sticker === undefined || (Number.isInteger(v.sticker) && v.sticker >= 60 && v.sticker < 66));
function clearedBefore(cleared: number[], gym: number) {
  for (let i = 0; i < gym; i++) if (cleared[i] !== 10) return false;
  return true;
}
export function tourFrom(data?: any, oldQuota?: { date?: number; silver?: number; opener?: number }): IslandSave {
  const cleared: number[] = [];
  const oldFormat = data?.m1 === undefined && data?.legacy === undefined;
  gyms.forEach((_, i) => {
    const n = Array.isArray(data?.cleared) ? data.cleared[i] : 0;
    // A grandfathered elite clear cannot unlock the rest of the elite chain.
    const ready =
      clearedBefore(cleared, i) ||
      (i >= 6 &&
        cleared[i - 6] === 10 &&
        (oldFormat || (Array.isArray(data?.legacy) && data.legacy[i - 6] === true)));
    cleared.push(ready && Number.isInteger(n) && n >= 0 && n <= 10 ? n : 0);
  });
  const legacy = cleared.slice(6).map((n, i) => n > 0 && !clearedBefore(cleared, i + 6));
  const losses = Array.from({ length: 100 }, (_, i) => {
    const gym = Math.floor(i / 10);
    const n = Array.isArray(data?.losses) ? data.losses[i] : 0;
    return unlocked({ cleared, legacy }, gym) && i % 10 <= cleared[gym] && Number.isSafeInteger(n)
      ? Math.min(999, Math.max(0, n))
      : 0;
  });
  const boxes: Chest[] = [];
  const seen = new Set<number>();
  const m1 = m1From(data?.m1, cleared, losses);
  if (Array.isArray(data?.gear?.owned) && data.gear.owned.includes(m1.wish)) m1.wish = -1;
  function readBox(v: any) {
    if (!checkChest(v)) return null;
    if (!v.seq) return { items: v.items };
    if (seen.has(v.seq)) return null;
    seen.add(v.seq);
    m1.chestSeq = Math.max(m1.chestSeq, v.seq);
    // Preserve legacy contents. Only new, explicitly sealed bonuses pay out.
    const box = { ...v };
    if (!Number.isSafeInteger(box.readyAt) || box.readyAt < 0) delete box.readyAt;
    else box.readyAt = Math.min(box.readyAt, Date.now() + chestWaitMs[box.items.length]);
    if (box.cup !== 1 && box.cup !== 2) delete box.cup;
    if (box.party !== true) delete box.party;
    return box;
  }
  if (Array.isArray(data?.boxes))
    for (const v of data.boxes) {
      const box = readBox(v);
      if (box) boxes.push(box);
      if (boxes.length === 4) break;
    }
  const day = data?.silverDay ?? oldQuota?.date;
  const used = data?.silverDay == null ? oldQuota?.silver : data.silverUsed;
  const valid = validDate(day);
  const silverDay = valid ? day : 0;
  const silverUsed = valid && Number.isSafeInteger(used) ? Math.max(0, Math.min(2, used)) : 0;
  const clearedMask = cleared.reduce((bits, n, gym) => n === 10 ? bits | (1 << gym) : bits, 0);
  return {
    m1,
    voyage: voyageFrom(data?.voyage),
    passport: passportFrom(data?.passport),
    arena: arenaFrom(data?.arena),
    offers: offersFrom(data?.offers, silverDay, silverUsed, oldQuota),
    deferredGold: Number.isInteger(data?.deferredGold) && data.deferredGold > 0 && data.deferredGold <= 1023
      ? data.deferredGold & clearedMask : 0,
    silverDay,
    silverUsed,
    cleared,
    losses,
    tried: Array.from({ length: 100 }, (_, i) => Array.isArray(data?.tried) && data.tried[i] === true),
    legacy,
    boxes,
    pending: readBox(data?.pending),
  };
}
export const unlocked = (t: Pick<IslandSave, 'cleared' | 'legacy'>, gym: number) =>
  Number.isInteger(gym) &&
  gym >= 0 &&
  gym < 10 &&
  (clearedBefore(t.cleared, gym) || (gym >= 6 && t.legacy[gym - 6] === true && t.cleared[gym - 6] === 10));
export function stageInfo(slot: number) {
  const gym = Math.floor(slot / 10),
    i = slot % 10,
    island = gymIsland(gym);
  const rival = (island + [1, 3, 5, 2, 0, 4, 2, 1, 5, 0][i] + (gym >= 6 && i !== 9 ? 2 : 0)) % 6;
  return {
    slot,
    day: 0,
    rival,
    title: slot === 99 ? '海岛冠军战' : gymTitle(gym) + ' · 第' + (i + 1) + '关',
    event: gyms[gym][i],
    // A deciding point ends even a tied boss fight within five points.
    length: slot < 4 ? 2 : 3,
    level:
      gym >= 6 ? 2 : island < 2 && i < 4 ? 0 : (island >= 4 && i >= 4) || (island >= 2 && i === 9) ? 2 : 1,
  };
}
export function islandConfig(s: IslandSave, slot: number, skipDrop = false) {
  const gym = Math.floor(slot / 10);
  if (
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= 100 ||
    s.pending ||
    (s.boxes.length >= 4 && !skipDrop) ||
    !unlocked(s, gym) ||
    slot % 10 > s.cleared[gym]
  )
    return;
  return stageInfo(slot);
}
// Roll once at the decisive point. A reload cannot reroll loot or remove an earned chest.
export function drop(
  s: Pick<Match, 'gear' | 'islands'>,
  gym: number,
  tier: number,
  firstClear = s.islands.cleared[gym] < 10,
  random: () => number = Math.random,
): Chest {
  const { m1, boxes } = s.islands;
  const roll = (n: number) => Math.floor(random() * n);
  const grades = Array.from({ length: tier }, () => {
    const r = roll(100);
    return r < [0, 88, 55, 20][tier] ? 0 : r < [0, 99, 97, 85][tier] ? 1 : 2;
  });
  if (tier === 3) {
    const floor = firstClear || m1.goldMiss >= 4 ? 2 : 1;
    // Upgrade the featured piece instead of adding a fourth item.
    if (Math.max(...grades) < floor) grades[0] = floor;
    m1.goldMiss = grades.includes(2) ? 0 : m1.goldMiss + 1;
  }
  const reserved = new Set(s.gear.owned);
  const stickers = new Set(m1.stickers);
  for (const box of boxes) {
    for (const id of box.items) reserved.add(id);
    if (box.sticker) stickers.add(box.sticker);
  }
  const items = grades.map((grade, i) => {
    const theme = i ? roll(10) : featuredSets[gym];
    const pool = [0, 1, 2].map((part) => grade * 30 + theme * 3 + part);
    const fresh = pool.filter((id) => !reserved.has(id));
    const id = fresh.length ? fresh[roll(fresh.length)] : pool[roll(3)];
    reserved.add(id);
    return id;
  });
  const box: Chest = { items, seq: ++m1.chestSeq };
  if (roll(100) < [0, 5, 15, 50][tier]) {
    const missing = chestStickers.filter((id) => !stickers.has(id));
    box.sticker = missing.length ? missing[roll(missing.length)] : 60 + roll(6);
  }
  return box;
}
// Empty trays get one optional ready-to-open wooden chest. No new pity
// progress, carry-over gold, cup bonus or celebration charge is consumed.
export function supplyChest(s: Pick<Match, 'mode' | 'gear' | 'islands' | 'saveIsland'>, day: number) {
  const { islands } = s;
  if (s.mode !== 'home' || day !== localDate() || islands.pending || islands.boxes.length) return false;
  return commitOffer(s, 'supply', () => {
    const current = islands.cleared.findIndex(n => n < 10);
    islands.m1 = { ...islands.m1 };
    islands.boxes = [drop(s, current < 0 ? 9 : current, 1, false)];
    return true;
  });
}

export function finishIsland(s: Match, win: boolean) {
  if (s.islandAward || s.islands.pending || s.activity !== 'island') return;
  const slot = s.activitySlot,
    gym = Math.floor(slot / 10),
    n = slot % 10;
  if (!islandConfig(s.islands, slot, s.islandSkipDrop) || !settleM1(s, win)) return;
  recordRoute(s,win);
  advanceVoyage(s.islands);
  useLoan(s);
  if (!win) {
    s.islands.losses[slot]++;
    s.saveIsland();
    return;
  }
  s.islands.losses[slot] = 0;
  const tier = chestTier(slot);
  const first = n === s.islands.cleared[gym];
  if (first) s.islands.m1.pendingScores.push({ slot, hero: s.hero });
  s.islands.cleared[gym] = Math.max(n + 1, s.islands.cleared[gym]);
  const bit = 1 << gym;
  if (s.islands.boxes.length >= 4) {
    // No loot roll, pity advancement or temporary chest bonus consumption.
    if (first && tier === 3) s.islands.deferredGold |= bit;
    s.saveIsland();
    return;
  }
  const box = drop(s, gym, tier, first || !!(s.islands.deferredGold & bit));
  if (tier === 3) s.islands.deferredGold &= ~bit;
  box.readyAt = Date.now() + chestWaitMs[tier];
  // Include the first boss chest. Later awards cannot retroactively boost queued boxes.
  const cup = cupLevel(s.islands, gym);
  if (cup) box.cup = cup;
  if (s.islands.m1.party > 0) {
    box.party = true;
    s.islands.m1.party--;
  }
  if (s.islands.m1.aurora > 0) s.islands.m1.aurora--;
  s.islandAward = box;
  s.islands.boxes.push(box);
  s.saveIsland();
}
export function openIslandChest(s: Match, index: number) {
  if (!['home', 'end'].includes(s.mode) || !Number.isInteger(index) || index < -1 || index > 3) return [];
  const box = index === -1 ? s.islands.pending : s.islands.boxes[index];
  if (!box || chestSeconds(box)) return [];
  const oldGear = s.gear,
    oldM = s.islands.m1;
  s.gear = { ...oldGear, owned: [...oldGear.owned] };
  s.islands.m1 = { ...oldM, stickers: [...oldM.stickers] };
  if (index === -1) s.islands.pending = null;
  else s.islands.boxes.splice(index, 1);
  const { m1 } = s.islands;
  if (box.seq) {
    m1.balls += chestPayout(box);
    if (box.sticker) {
      if (m1.stickers.includes(box.sticker)) m1.balls += 3;
      else m1.stickers.push(box.sticker);
    }
  }
  const loot = box.items.map((id) => ({
    id,
    shards: grantGear(s, id) ? 0 : duplicateShards[gearTier(id)],
  }));
  try {
    if (s.saveIsland()) return loot;
  } catch {
    // Keep the exact contents and serial number available for the next attempt.
  }
  s.gear = oldGear;
  s.islands.m1 = oldM;
  if (index === -1) s.islands.pending = box;
  else s.islands.boxes.splice(index, 0, box);
  return [];
}
