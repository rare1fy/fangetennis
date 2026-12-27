import type { Match } from './match';

export type CosmeticSlot = 'ball' | 'trail' | 'boat' | 'frame' | 'racket' | 'sticker';
export type Cosmetic = {
  id: string;
  name: string;
  slot: CosmeticSlot;
  price: number;
  source?: string;
  sticker?: number;
  skin?: number;
};
type Customer = Pick<Match, 'islands' | 'saveIsland'> & Partial<Pick<Match, 'circuit'>>;
export const surfXP = 20;
export const surfTrail: Cosmetic = {
  id: 'trail-surf',
  name: '浪花拖尾',
  slot: 'trail',
  price: 0,
  source: '海岛首胜解锁',
};
const stickerNames = [
  '赤焰点赞',
  '赤焰挑衅',
  '雷影出击',
  '雷影酷炫',
  '霜月冰封',
  '霜月委屈',
  '风铃鼓掌',
  '风铃惊喜',
  '夜瞳嘘声',
  '夜瞳偷笑',
  '星璃捧杯',
  '星璃飞吻',
];
export const shopStickers: Cosmetic[] = stickerNames.map((name, i) => ({
  name,
  id: 'sticker-' + i,
  slot: 'sticker',
  sticker: 48 + i,
  price: i % 2 ? 100 : 60,
}));
export const shopGoods: Cosmetic[] = [
  { id: 'boat-orange', name: '橙浪快艇', slot: 'boat', price: 300 },
  shopStickers[0],
  { id: 'ball-ice', name: '冰晶网球', slot: 'ball', price: 120 },
  { id: 'trail-star', name: '流星拖尾', slot: 'trail', price: 180 },
  { id: 'frame-summer', name: '夏日头像框', slot: 'frame', price: 200 },
];
export const drawStickerPack: Cosmetic = {
  id: 'random-sticker',
  name: '随机普通贴纸',
  slot: 'sticker',
  price: 30,
};
const honors: [string, CosmeticSlot, string][] = [
  ['火山之怒球拍', 'racket', '熔岩岛满星'],
  ['极光冰晶球拍', 'racket', '冰晶岛满星'],
  ['四叶草幸运球拍', 'racket', '风铃岛满星'],
  ['星辰传说球拍', 'racket', '星辉岛满星'],
  ['闪电摩托艇', 'boat', '雷霆岛满星'],
  ['幽灵船快艇', 'boat', '幻影岛满星'],
  ['黄金快艇', 'boat', '星辉岛通关'],
  ['极光网球', 'ball', '冰晶岛通关'],
  ['熔岩拖尾', 'trail', '熔岩岛精英通关'],
  ['闪电拖尾', 'trail', '雷霆岛通关'],
  ['花瓣残影', 'trail', '风铃岛通关'],
  ['紫色幻影', 'trail', '幻影岛通关'],
];
export const exclusiveGoods: Cosmetic[] = honors.map(([name, slot, source], skin) => ({
  id: 'skin-' + skin,
  name,
  slot,
  price: 0,
  source,
  skin,
}));
exclusiveGoods.push({ id: 'frame-gold', slot: 'frame', name: '冠军头像框', price: 0, source: '星辉岛通关' });
const trailNames = ['绯红', '雷光', '霜蓝', '青叶', '幽紫', '星芒', '焰心', '闪击', '极地', '薄荷'];
trailNames.forEach((name, i) =>
  exclusiveGoods.push({
    id: 'bonus-' + i,
    slot: 'trail',
    name: name + '拖尾',
    price: 0,
    source: ['熔岩', '雷霆', '冰晶', '风铃', '幻影', '星辉'][i % 6] + (i >= 6 ? '精英' : '岛') + ' 25星',
  }),
);
const items = [...shopGoods, ...shopStickers.slice(1), drawStickerPack, ...exclusiveGoods, surfTrail];
export function cosmeticSlot(id: string) {
  return items.find((item) => item.id === id)?.slot;
}

// Read both new and legacy mastery without issuing a second shop reward.
export function hasSurfTrail(s: Customer) {
  return s.islands.m1.owned.includes(surfTrail.id) || !!s.circuit?.xp.some((xp) => xp >= surfXP);
}
export function hasLook(s: Customer, item: Cosmetic) {
  if (item.id === surfTrail.id) return hasSurfTrail(s);
  return item.sticker !== undefined
    ? s.islands.m1.stickers.includes(item.sticker)
    : s.islands.m1.owned.includes(item.id);
}
export function remaining(s: Customer) {
  return shopStickers.filter((item) => item.price === 60 && !hasLook(s, item));
}
export function usable(s: Customer, item: Cosmetic) {
  if (hasLook(s, item)) return s.islands.m1.wear[item.slot] === item.id ? 'using' : 'owned';
  if (item.source) return 'exclusive';
  if (item === drawStickerPack && !remaining(s).length) return 'sold';
  if (!(s.islands.cleared[0] >= 10)) return 'locked';
  return s.islands.m1.balls < item.price ? 'short' : 'buy';
}

/** Replace the save atomically. Failed writes must leave no phantom unlock or spent currency. */
function commit(s: Customer, changes: Partial<Customer['islands']['m1']>) {
  const prev = s.islands.m1;
  s.islands.m1 = { ...prev, ...changes };
  try {
    if (s.saveIsland()) return true;
  } catch {
    /* Restore before returning to the UI. */
  }
  s.islands.m1 = prev;
  return false;
}
export function buyLook(s: Customer, id: string, random = Math.random): Cosmetic | undefined {
  const listing = items.find((q) => q.id === id);
  if (!listing || usable(s, listing) !== 'buy') return;
  const save = s.islands.m1;
  if (!Number.isSafeInteger(save.balls)) return;
  let item = listing;
  if (item === drawStickerPack) {
    const pool = remaining(s);
    item = pool[Math.floor(random() * pool.length)];
    if (!item) return;
  }
  const add =
    item.sticker !== undefined
      ? { stickers: [...save.stickers, item.sticker] }
      : { owned: [...save.owned, item.id] };
  if (commit(s, { ...add, balls: save.balls - listing.price })) return item;
}
export function wearLook(s: Customer, id: string, wear = true) {
  const item = items.find((q) => q.id === id);
  if (!item || item.slot === 'sticker' || !hasLook(s, item)) return false;
  const slots = { ...s.islands.m1.wear };
  if (wear) slots[item.slot] = id;
  else if (slots[item.slot] === id) delete slots[item.slot];
  else return false;
  // Persist the mastery entitlement alongside wear in a single save, including migrated careers.
  if (item === surfTrail && wear && !s.islands.m1.owned.includes(id))
    return commit(s, { wear: slots, owned: [...s.islands.m1.owned, id] });
  return commit(s, { wear: slots });
}
