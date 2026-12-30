import type { IslandSave } from './islandTour';
import { collectionEnd } from './stickers';
import type { Match } from './match';
import type { CourtKind } from './m2Court';

export type VoyageKind = 'special' | 'encounter' | 'revenge';
export type VoyageCard = {
  kind: VoyageKind;
  slot: number;
  day: number;
  title: string;
  rival: number;
  level: number;
  length: number;
  event: -1;
  kinds: readonly CourtKind[];
  balls: number;
  ticket?: boolean;
  claimed: boolean;
};

export const isVoyage = (kind: string): kind is VoyageKind =>
  kind === 'special' || kind === 'encounter' || kind === 'revenge';

// Share the existing club's UTC+8 midnight without sharing its reward receipt.
export function seasonDay(now = Date.now()) {
  return Math.floor((now + 28800000) / 86400000);
}

// The low digit of a slot is also its receipt bit for this day:
// 0 daily, 1–3 encounters in order of appearance, 4 revenge.
export type VoyageSave = {
  day: number;
  paid: number;
  count: number;
  remaining: number;
  open: boolean;
};
const courts: CourtKind[] = ['lava', 'boost', 'ice', 'wind', 'phantom', 'star'];
const challenges = ['熔岩突围', '闪电接球', '冰上网球', '台风警报', '幻影派对', '追星行动'];
const encounters = ['海盗对决', '海豚竞速', '冰海漂流瓶', '暴风雨来袭', '迷雾来信', '宝藏岛寻星'];
const limit = 3;
const gap = (day: number, count: number) => 3 + (day + count) % 3;

function newDay(day: number, remaining = 0): VoyageSave {
  return { day, paid: 0, count: 0, remaining: remaining || gap(day, 0), open: false };
}

export function voyageFrom(data?: Partial<VoyageSave>): VoyageSave {
  if (!Number.isSafeInteger(data?.day) || data.day <= 0 || data.day > 2_932_896)
    return newDay(0);
  // Never reopen a paid encounter if the encounter counter was damaged.
  const paid = Number.isInteger(data.paid) && data.paid >= 0 && data.paid <= 31 ? data.paid : 31;
  const n = Number.isInteger(data.count) && data.count >= 0 && data.count <= limit ? data.count : limit;
  const count = Math.max(n, paid & 8 ? 3 : paid & 4 ? 2 : paid & 2 ? 1 : 0);
  const remaining = count === limit ? 0 :
    Number.isInteger(data.remaining) && data.remaining >= 1 && data.remaining <= 5
      ? data.remaining : gap(data.day, count);
  return { day: data.day, paid, count, remaining, open: count > 0 && data.open === true && !(paid & (1 << count)) };
}

// A clock rollback keeps the most recent board. Only unfinished sailing
// distance carries across midnight, so infrequent players also find encounters.
function current(v: VoyageSave, today: number) {
  today = Math.max(1, Math.min(2_932_896, today));
  return v.day >= today ? v : newDay(today, v.day ? v.remaining : 0);
}

// The map asks for the board every frame. Avoid constructing the entire
// sticker catalogue just to see whether a finale voucher can be spent.
function canUseTicket({ m1, boxes, pending }: IslandSave) {
  let slots = collectionEnd - m1.stickers.length - m1.tickets;
  if (slots > boxes.length + Number(!!pending)) return true;
  if (slots <= 0) return false;
  const reserved = new Set<number>();
  for (const box of boxes) if (box.sticker) reserved.add(box.sticker);
  if (pending?.sticker) reserved.add(pending.sticker);
  for (const id of reserved) if (!m1.stickers.includes(id)) slots--;
  return slots > 0;
}

export function voyageBoard(save: IslandSave, today = seasonDay()) {
  const { day, count, remaining, open, paid } = current(save.voyage, today);
  function card(kind: VoyageKind, id: number, title: string, rival: number, kinds: CourtKind[]): VoyageCard {
    // Only the final encounter includes a draw. An album covered by tickets
    // and sealed stickers receives currency instead of an unusable voucher.
    const finale = kind === 'encounter' && id === limit;
    const ticket = finale && canUseTicket(save);
    return {
      kind, slot: day * 10 + id, day, title, rival, kinds,
      level: kind === 'revenge' ? 2 : 1,
      length: kind === 'revenge' ? 5 : 3,
      event: -1,
      balls: kind === 'encounter' ? 4 + 4 * id + (finale && !ticket ? 14 : 0) : 5,
      ticket,
      claimed: !!(paid & (1 << id)),
    };
  }
  const daily = day % 6;
  const surprise = (day + count) % 6;
  // Keep the draw stable if the sixth island is conquered later the same day.
  const boss = day % 5;
  return {
    day, count, remaining,
    special: save.cleared[1] === 10
      ? card('special', 0, challenges[daily], daily, [courts[daily]]) : null,
    encounter: open
      ? card('encounter', count, encounters[surprise], surprise, [courts[surprise]]) : null,
    revenge: save.cleared[4] === 10
      ? card('revenge', 4, '馆主复仇', boss, [courts[(boss + 1) % 6], courts[(boss + 3) % 6]]) : null,
  };
}

// Commit the highest day seen even when the player only browses the board.
// Redrawing the same day never writes, and a live game keeps its start day.
export function openVoyage(s: Pick<Match, 'mode' | 'islands' | 'saveIsland'>) {
  const today = seasonDay();
  const v = current(s.islands.voyage, today);
  if (s.mode === 'home' && v !== s.islands.voyage) {
    s.islands.voyage = v;
    s.saveIsland();
  }
  return voyageBoard(s.islands, today);
}

// Called once inside the existing mainline transaction, on either result.
export function advanceVoyage(save: IslandSave) {
  const v = save.voyage = current(save.voyage, seasonDay());
  if (v.count === limit || --v.remaining > 0) return;
  v.count++;
  v.open = true;
  v.remaining = v.count === limit ? 0 : gap(v.day, v.count);
}

export function ignoreEncounter(s: Pick<Match, 'mode' | 'islands' | 'saveIsland'>, slot: number) {
  const v = s.islands.voyage;
  if (s.mode !== 'home' || !v.open || voyageBoard(s.islands).encounter?.slot !== slot) return false;
  v.open = false;
  try {
    if (s.saveIsland()) return true;
  } catch { /* Keep this encounter available if the save failed. */ }
  v.open = true;
  return false;
}

// Recompute the caption on a result left open past midnight. Never rerun
// settlement to update this text. A newer recorded day wins on clock rollback.
export function voyageMessage(card: VoyageCard, win: boolean, board: VoyageSave, today = seasonDay()) {
  const expired = Math.max(board.day, today) > card.day;
  if (card.claimed) return expired ? '练习结束 · 新活动已开启' :
    today < card.day ? '时间回拨 · 首胜记录保留' : '今日首胜奖励已领';
  const extra = card.ticket ? ' · 贴纸抽取券 ×1' : '';
  if (!win) return expired ? '本场已结束 · 新活动已开启' : '重试获胜可得冠军网球 ×' + card.balls + extra;
  const prize = card.kind === 'encounter' ? '奇遇完成' : expired ? '上期首胜' : '首胜奖励';
  return prize + ' · 冠军网球 +' + card.balls + extra;
}

export function settleVoyage(s: Match, win: boolean) {
  const card = s.special;
  if (!card || card.kind !== s.activity || card.day !== s.activityDay || card.slot !== s.activitySlot ||
      s.net || s.versus || s.lesson >= 0 || s.training >= 0 || s.demo10 >= 0 ||
      !s.finalPoint || s.lastWin !== (win ? 0 : 1) || s.score[s.lastWin] < card.length) return;

  // Rebuild from the start day, even if the match ran past midnight.
  // A stale result cannot pay against a newer day or a replacement encounter.
  const offer = voyageBoard(s.islands, card.day)[card.kind];
  if (!offer || offer.slot !== card.slot || offer.claimed !== card.claimed) return;
  const v = current(s.islands.voyage, card.day);
  const today = seasonDay();
  if (!offer.claimed && win) {
    v.paid |= 1 << (offer.slot % 10);
    if (offer.kind === 'encounter') {
      v.open = false;
      s.islands.offers.encounter = offer.slot;
      if (offer.ticket) s.islands.m1.tickets++;
    }
    s.islands.m1.balls += offer.balls;
  }
  s.milestone = voyageMessage(offer, win, v, today);
  // The receipt and wallet are one write. Match retries dirty island saves
  // without re-running settlement, just like a mainline finish.
  s.islands.voyage = current(v, today);
  s.saveIsland();
}
