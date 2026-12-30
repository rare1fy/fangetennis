import { collectionEnd } from './stickers';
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
  price: 0,
  source: '随机抽取',
}));
// Each pair shares a motif, but the player can buy either piece independently.
export const tourSeries = [
  { key: 'bolt', name: '闪电', colors: ['#fffe81', '#ffae08', '#dd410b', '#932114'] },
  { key: 'bloom', name: '樱花', colors: ['#ffcfed', '#ff64ce', '#b826b3', '#650b78'] },
  { key: 'wave', name: '潮汐', colors: ['#9dfff7', '#0ce1d7', '#1471e6', '#0c3483'] },
  { key: 'moon', name: '弦月', colors: ['#e6c0ff', '#a766ff', '#4237ce', '#241472'] },
  { key: 'leaf', name: '青芽', colors: ['#e1ff69', '#75e52d', '#00936e', '#015361'] },
  { key: 'star', name: '流星', colors: ['#ffcb99', '#ff5c5c', '#db1747', '#730d47'] },
];
export const seriesGoods: Cosmetic[] = tourSeries.flatMap(({key, name}) => [
  { id: 'ball-' + key, name: name + '网球', slot: 'ball', price: 90 },
  { id: 'frame-' + key, name: name + '头像框', slot: 'frame', price: 150 },
]);
export const shopGoods: Cosmetic[] = [
  { id: 'boat-orange', name: '橙浪快艇', slot: 'boat', price: 300 },
  shopStickers[0],
  { id: 'ball-ice', name: '冰晶网球', slot: 'ball', price: 120 },
  { id: 'trail-star', name: '流星拖尾', slot: 'trail', price: 180 },
  { id: 'frame-summer', name: '夏日头像框', slot: 'frame', price: 200 },
  { id: 'ball-peach', name: '蜜桃网球', slot: 'ball', price: 40 },
  { id: 'trail-butterfly', name: '幻蝶拖尾', slot: 'trail', price: 60 },
  { id: 'ball-sun', name: '日耀网球', slot: 'ball', price: 40 },
  { id: 'trail-music', name: '音符拖尾', slot: 'trail', price: 60 },
  ...seriesGoods,
];
export const drawStickerPack: Cosmetic = {
  id: 'random-sticker',
  name: '随机贴纸',
  slot: 'sticker',
  price: 30,
};
const poolItems: Cosmetic[] = Array.from({length: collectionEnd}, (_, sticker) =>
  shopStickers[sticker - 48] ?? {
    id: 'draw-' + sticker, slot: 'sticker', sticker, price: 0, source: '随机抽取',
    name: (sticker < 48 ? '球员贴纸 ' : '收藏贴纸 ') + (sticker < 48 ? sticker + 1 : sticker - 47),
  });
export function drawPrice(s: Customer) {
  return s.islands.m1.tickets > 0 ? 0 : drawStickerPack.price;
}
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
export const tideGoods: Cosmetic[] = [
  { id:'trail-tide', name:'月潮拖尾', slot:'trail', price:0, source:'球员回访 · 集齐 1 枚印章' },
  { id:'boat-tide', name:'飞鱼快艇', slot:'boat', price:0, source:'球员回访 · 集齐 3 枚印章' },
  { id:'racket-tide', name:'海王球拍', slot:'racket', price:0, source:'球员回访 · 集齐 5 枚印章' },
];
export const legendFrame: Cosmetic = {
  id:'frame-legend', name:'传奇桂冠', slot:'frame', price:0, source:'任一球员熟练度达 500',
};
exclusiveGoods.push(...tideGoods,legendFrame);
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
  if (item.id === legendFrame.id && s.circuit?.xp.some(xp => xp>=500)) return true;
  return item.sticker !== undefined
    ? s.islands.m1.stickers.includes(item.sticker)
    : s.islands.m1.owned.includes(item.id);
}
export function remaining(s: Customer) {
  const sealed = new Set(s.islands.boxes.map(b => b.sticker));
  if (s.islands.pending) sealed.add(s.islands.pending.sticker);
  return poolItems.filter(item => !sealed.has(item.sticker) && !hasLook(s, item));
}
export function usable(s: Customer, item: Cosmetic) {
  if (hasLook(s, item)) return s.islands.m1.wear[item.slot] === item.id ? 'using' : 'owned';
  if (item.source) return 'exclusive';
  if (item === drawStickerPack) {
    if (!remaining(s).length) return 'sold';
    return s.islands.m1.balls < drawPrice(s) ? 'short' : 'buy';
  }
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
  const ticket = listing === drawStickerPack && save.tickets > 0;
  if (commit(s, { ...add, tickets: save.tickets - Number(ticket), balls: save.balls - (ticket ? 0 : listing.price) })) return item;
}
export function wearLook(s: Customer, id: string, wear = true) {
  const item = items.find((q) => q.id === id);
  if (!item || item.slot === 'sticker' || !hasLook(s, item)) return false;
  const slots = { ...s.islands.m1.wear };
  if (wear) slots[item.slot] = id;
  else if (slots[item.slot] === id) delete slots[item.slot];
  else return false;
  // Persist the mastery entitlement alongside wear in a single save, including migrated careers.
  if ((item === surfTrail || item === legendFrame) && wear && !s.islands.m1.owned.includes(id))
    return commit(s, { wear: slots, owned: [...s.islands.m1.owned, id] });
  return commit(s, { wear: slots });
}
