import { stats97 } from '../core/data';

export const gearSets = [
  '香蕉风暴',
  '幻影戏法',
  '熔岩爆破',
  '磁力核心',
  '雷霆闪步',
  '极寒领域',
  '幸运小丑',
  '黑洞引力',
  '不死凤凰',
  '星辰复制',
];
export const gearParts = ['球拍', '护腕', '球鞋'];
export const gearTiers = ['精良', '稀有', '史诗'];
export const gearEffects = [
  ['连续完美两拍或每7拍，蓄一次弧线球', '弧线球触地后向另一侧弹开'],
  ['每 5 次常规回球，向反侧打出幻影', '延长幻影的迷惑时间'],
  ['常规回球15%弹地加速，10次保底', '爆裂弹地时压低弹跳高度'],
  ['每4拍蓄吸附0.2米，每分限用1次', '吸附距离增至 0.4 米'],
  ['扑救后追远球闪步0.32米，冷却8秒', '闪步距离增至 0.65 米'],
  ['每完美 4 次，下个常规回球低弹跳', '落点生成 2 秒冰面，对手踩中打滑'],
  ['每6次常规球随机球路，连续不重复', '首次零分遇赛点，5 秒内触发随机球路'],
  ['连续完美三拍，下个常规回球过网加速', '过网加速更强，球更快落地'],
  ['零分遇赛点跑速+4%，与海浪不叠加', '对手赛点时极限救球，整场一次'],
  ['完美接大招，存元素蓄能0.25，冷却3拍', '下个完美常规回球附带简化元素'],
];
export const gearPrice = [4, 12, 36];
const bonus = [
  [11, 6, 6],
  [14, 7, 7],
  [17, 9, 9],
];
export type GearBag = { owned: number[]; slots: number[][]; shards: number };
type Holder = { gear: GearBag; islands?: { m1: { wish: number } } };
export const duplicateShards = [1, 3, 9];
const valid = (id: number) => Number.isInteger(id) && id >= 0 && id < 90;
export const gearSet = (id: number) => (id < 0 ? -1 : Math.floor((id % 30) / 3));
export const gearTier = (id: number) => Math.floor(id / 30);
// The item itself rewards a play style. Matching the other slots is optional.
const strokes = ['底线', '完美', '底线', '网前', '边路', '网前', '边路', '完美', '底线', '完美'] as const;
export const racketStyle = (id: number) => strokes[gearSet(id)];
export const attackingShoes = (id: number) => [1, 3, 4, 5, 7].includes(gearSet(id));
export const itemCharge = (id: number) => (id % 3 === 0 ? 1 : 0.5) + gearTier(id) * 0.25;
export const guardPercent = (id: number) => 35 + 15 * gearTier(id);
export function itemTechnique(id: number) {
  if (!valid(id)) return '';
  if (id % 3 === 1) return '熔岩、冰滑、火球减速时长 −' + guardPercent(id) + '%，每分一次';
  const condition = id % 3 === 0 ? racketStyle(id) + '回球' : attackingShoes(id) ? '回击后上网' : '边路回击后回中';
  return condition + ' · 能量 +' + itemCharge(id) + '，每分一次';
}
export const gearName = (id: number) =>
  valid(id) ? gearSets[gearSet(id)] + ' · ' + gearParts[id % 3] : '未装备';
export const gearOwned = (s: Holder, id: number) => valid(id) && s.gear.owned.includes(id);
export const gearOwner = (s: Holder, id: number) =>
  valid(id) ? s.gear.slots.findIndex((row) => row[id % 3] === id) : -1;
export const gearPoints = (id: number) => (valid(id) ? bonus[gearTier(id)][id % 3] : 0);
export function gearFrom(saved?: Partial<GearBag> & { gilded?: number }): GearBag {
  const fresh = !Array.isArray(saved?.owned);
  const owned = fresh ? [0, 1, 2, 3, 4, 5] : [...new Set(saved.owned.filter(valid))];
  const seen = new Set<number>();
  const slots = Array.from({ length: 6 }, (_, hero) =>
    [0, 1, 2].map((part) => {
      const id = fresh && hero === 0 ? part : saved?.slots?.[hero]?.[part];
      if (!owned.includes(id) || part !== id % 3 || seen.has(id)) return -1;
      seen.add(id);
      return id;
    }),
  );
  // One-time refund. The returned bag no longer serializes the old bitmask.
  let shards = Number.isSafeInteger(saved?.shards) && saved.shards >= 0 ? saved.shards : 0;
  const old = saved?.gilded;
  if (Number.isInteger(old) && old > 0 && old < (1 << 30)) {
    for (let i = 0; i < 30; i++) {
      if ((old & (1 << i)) && [i, i + 30, i + 60].every(id => owned.includes(id)))
        shards = Math.min(Number.MAX_SAFE_INTEGER, shards + 18);
    }
  }
  return { owned, slots, shards };
}
export function grantGear(s: Holder, id: number) {
  if (!valid(id)) return false;
  if (s.islands?.m1?.wish === id) s.islands.m1.wish = -1;
  if (gearOwned(s, id)) {
    s.gear.shards += duplicateShards[gearTier(id)];
    return false;
  }
  s.gear.owned.push(id);
  return true;
}
export function craftGear(s: Holder, id: number) {
  if (!valid(id) || gearOwned(s, id) || s.gear.shards < gearPrice[gearTier(id)]) return false;
  s.gear.shards -= gearPrice[gearTier(id)];
  return grantGear(s, id);
}
export function wearGear(s: Holder, hero: number, id: number) {
  if (!s.gear.slots[hero] || !gearOwned(s, id)) return false;
  const prev = gearOwner(s, id);
  if (prev !== -1) s.gear.slots[prev][id % 3] = -1;
  if (prev !== hero) s.gear.slots[hero][id % 3] = id;
  return true;
}
export function activeGear(slots: number[]) {
  const sets = slots.map(gearSet);
  const two = sets.find((s, i) => s >= 0 && sets.lastIndexOf(s) !== i) ?? -1;
  return { two, three: two >= 0 && sets.every((s) => s === two) ? two : -1 };
}
// Cap each attribute at the established 390-point baseline. The set's mechanical
// bonus is independent of item quality. Gear points are shared by all six heroes.
export function pieceStats(id: number) {
  const n = gearPoints(id);
  if (!n) return [0, 0, 0, 0, 0];
  const a = Math.ceil(n / 2),
    b = n - a;
  return id % 3 === 0 ? [a, 0, 0, 0, b] : id % 3 === 1 ? [0, 0, a, b, 0] : [0, a, 0, b, 0];
}
export function gearStats(hero: number, slots: number[]) {
  const stats = stats97[hero].map((v, i) => v - [9, 5, 5, 8, 8][i]);
  for (const id of slots) pieceStats(id).forEach((v, i) => (stats[i] += v));
  return stats;
}

// Preserve the inspected piece. Fill other slots from the strongest matching gear.
export function setLoadout(s: Holder, hero: number, set: number, selected?: number) {
  if (!s.gear.slots[hero]) return [-1, -1, -1];
  return [0, 1, 2].map((part) => {
    if (selected >= 0 && selected % 3 === part && gearSet(selected) === set && gearOwned(s, selected))
      return selected;
    const ids = s.gear.owned.filter((id) => gearSet(id) === set && id % 3 === part);
    return ids.sort((a, b) => b - a)[0] ?? -1;
  });
}
export function wearLoadout(s: Holder, hero: number, ids: number[], allowTransfer = false) {
  if (!s.gear.slots[hero] || !ids.length || ids.some((id) => !gearOwned(s, id))) return false;
  if (new Set(ids.map((id) => id % 3)).size !== ids.length) return false;
  const owners = ids.map((id) => gearOwner(s, id));
  if (!allowTransfer && owners.some((n) => n >= 0 && n !== hero)) return false;
  if (owners.every((n) => n === hero)) return false;
  ids.forEach((id, i) => {
    if (owners[i] !== hero) wearGear(s, hero, id);
  });
  return true;
}
