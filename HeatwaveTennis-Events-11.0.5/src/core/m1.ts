import { payTreasure, treasureLedger } from './treasure';
import { joins, canField, missedVisit, stampReturn, stampRewards } from './m3Career';
import { collectionEnd } from './stickers';
import { cosmeticSlot, exclusiveGoods } from './m1Cosmetics';
import type { Match } from './match';
import { featuredSets, islandConfig, stageInfo, unlocked } from './islandTour';
import { grantGear } from '../equipment/gear';
import { courtGoal } from './m2Court';

export type M1 = {
  treasure: number[];
  stamps: number;
  version: 1;
  balls: number;
  party: number;
  aurora: number;
  owned: string[];
  wear: Partial<Record<string, string>>;
  stickers: number[];
  tickets: number;
  introSeen: boolean;
  seenRules: number;
  storyVersion: 2;
  lessonsRead: number;
  wish: number;
  chestSeq: number;
  goldMiss: number;
  stars: number[];
  claimed: number[];
  firstPick: boolean[];
  pendingScores: { slot: number; hero: number }[];
  streak: number;
};
export type M1Result = {
  before: number;
  earned: number;
  after: number;
  boss: boolean;
  master: boolean;
  title: number;
  slot: number;
  treasure?: number;
  scoreLabel?: string;
  xpGained?: number;
  surfUnlocked?: boolean;
  recruit?: number;
  stamped?: boolean;
  missedStamp?: string;
};
type Prize = {
  kind: 'skin' | 'sys' | 'gear' | 'trophy';
  index: number;
  label: string;
  id?: string;
};
const skin = (index: number): Prize => {
  const item = exclusiveGoods.find((v) => v.skin === index)!;
  return { kind: 'skin', index, label: item.name, id: item.id };
};
const add = <T>(list: T[], n: T) => {
  if (!list.includes(n)) list.push(n);
};
const steps = [5, 10, 15, 20, 25, 30];
const drawTicket: Prize = { kind: 'sys', index: 6, label: '贴纸抽取券', id: 'draw-ticket' };
export function prizeFor(gym: number, stars: number): Prize {
  if (stars === 0 || stars === 10 || stars === 20)
    return {
      kind: 'gear',
      index: featuredSets[gym] * 3 + (stars === 10 ? 0 : 30),
      label: stars === 10 ? '精良装备自选' : '稀有装备自选',
    };
  if (stars === 5) return drawTicket;
  if (stars === 15) return { kind: 'sys', index: 0, label: '冠军网球 ×30' };
  if (stars === 25)
    return { kind: 'skin', index: [8, 9, 9, 10, 11, 8][gym % 6], label: '限定拖尾', id: 'bonus-' + gym };
  return gym < 6 ? skin([0, 4, 1, 2, 5, 3][gym]) : { kind: 'sys', index: 0, label: '冠军网球 ×60' };
}
export function firstGifts(gym: number): Prize[] {
  if (gym >= 6) return gym === 6 ? [skin(8)] : [];
  if (gym === 5) return [skin(6), { kind: 'trophy', index: 17, id: 'frame-gold', label: '冠军头像框' }];
  return [
    gym === 0 ? prizeFor(0, 0) : skin([0, 9, 7, 10, 11][gym]),
    drawTicket,
  ];
}
function collect(m: M1, r: Prize, grant = false) {
  if (r === drawTicket) {
    if (grant) m.tickets++;
  } else if (r.id) add(m.owned, r.id);
}
export function starCount(m: M1, gym: number) {
  if (!Number.isInteger(gym) || gym < 0 || gym >= 10) return 0;
  return countStars(m, gym * 10, gym * 10 + 10);
}
function countStars(m: M1, start: number, end: number) {
  let stars = 0;
  for (let i = start; i < end; i++) {
    const b = m.stars[i];
    stars += (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1);
  }
  return stars;
}
export function tourStars(m: M1) {
  return countStars(m, 0, 100);
}
export function unlockedPrize(m: M1, gym: number) {
  const n = starCount(m, gym);
  const out = steps.filter((v, i) => n >= v && !(m.claimed[gym] & (1 << i)));
  if (gym === 0 && m.stars[9] & 1 && !m.firstPick[0]) out.unshift(0);
  return out;
}
function count(n: unknown, cap = 1e9): number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= cap ? n : 0;
}
// Victory bits belong to the route. Historic wins grant one star, never replayed loot.
export function m1From(d?: any, cleared: number[] = [], losses: number[] = []): M1 {
  const progress = Array.from({ length: 10 }, (_, i) => count(cleared[i], 10));
  const m: M1 = {
    version: 1,
    treasure: treasureLedger(d?.treasure),
    stamps: count(d?.stamps, 31),
    balls: count(d?.balls),
    party: count(d?.party, 3),
    aurora: count(d?.aurora, 3),
    streak: count(d?.streak),
    owned: [],
    wear: {},
    stickers: [],
    tickets: count(d?.tickets),
    // The old countdown captions were marked seen on draw, without confirmation.
    storyVersion: 2,
    seenRules: d?.storyVersion === 2 ? count(d?.seenRules, (1<<19)-1) : 0,
    lessonsRead: count(d?.lessonsRead, (1<<16)-1),
    introSeen: d?.introSeen === true || progress.some(n => n > 0) || losses[0] > 0,
    wish: count(d?.wish, 89) === d?.wish ? d.wish : -1,
    chestSeq: count(d?.chestSeq),
    goldMiss: count(d?.goldMiss, 4),
    stars: Array.from({ length: 100 }, (_, slot) => {
      const n = progress[Math.floor(slot / 10)];
      const won = slot % 10 < n;
      // Only the open loss can have skill stars before a win.
      const attempted = won || (slot % 10 === n && count(losses[slot]) > 0);
      const bits = attempted && Array.isArray(d?.stars) ? count(d.stars[slot], 7) : 0;
      return (bits & 6) | Number(won);
    }),
    claimed: Array(10).fill(0),
    firstPick: Array(10).fill(false),
    pendingScores: [],
  };
  // Historic clears never create new score awards. Only retry explicit, verified records.
  if (d?.version === 1 && Array.isArray(d.pendingScores)) {
    const seen = new Set<number>();
    for (const record of d.pendingScores) {
      const slot = record?.slot,
        hero = record?.hero;
      if (!Number.isInteger(slot) || !(m.stars[slot] & 1) || seen.has(slot)) continue;
      if (!Number.isInteger(hero) || hero < 0 || hero >= 6) continue;
      m.pendingScores.push({ slot, hero });
      seen.add(slot);
    }
  }
  if (Array.isArray(d?.stickers)) for (const id of d.stickers) if (Number.isInteger(id) && id >= 0 && id < collectionEnd) add(m.stickers, id);
  if (Array.isArray(d?.owned))
    for (const id of d.owned) {
      const slot = typeof id === 'string' && cosmeticSlot(id);
      if (slot && slot !== 'sticker') add(m.owned, id);
    }
  m.firstPick[0] = progress[0] === 10 && Array.isArray(d?.firstPick) && d.firstPick[0] === true;
  for (let i = 0; i < 10; i++) {
    if (progress[i] === 10) firstGifts(i).forEach((r) => collect(m, r));
    const n = starCount(m, i);
    const flags = Array.isArray(d?.claimed) ? count(d.claimed[i]) : 0;
    steps.forEach((v, k) => {
      if (n < v || !(flags & (1 << k))) return;
      m.claimed[i] |= 1 << k;
      // Repair missing collectibles only. Currency and gear were paid when the claim was saved.
      collect(m, prizeFor(i, v));
    });
  }
  for (const id of stampRewards(m.stamps)) add(m.owned, id);
  for (const key of ['boat', 'trail', 'frame', 'racket', 'ball']) {
    const id = d?.wear?.[key];
    if (m.owned.includes(id) && cosmeticSlot(id) === key) m.wear[key] = id;
  }
  return m;
}
export function goalsFor(slot: number) {
  const length = stageInfo(slot).length,
    gym = Math.floor(slot / 10);
  const court = courtGoal(slot, length);
  const p = Math.max(1, Math.round(length * (gym >= 6 ? 0.65 : gym >= 2 ? 0.5 : 0.34))),
    r = length < 5 ? length : length < 7 ? 4 : gym >= 6 ? 7 : 5,
    score = Math.min(length - 1, Math.ceil(length * 0.6));
  const goals = [
    { key: 'perfect', label: '精准回击 ' + p + ' 次', min: p },
    { key: 'longest', label: '单回合 ' + r + ' 拍或零封', min: r },
    { key: 'score', label: '拿到 ' + score + ' 分', min: score },
  ];
  return [
    { key: 'win', label: '赢得比赛', min: 1 },
    goals[[2, 1, 0, 1, 2, 0, 1, 0, 1, 0][slot % 10]],
    court ?? goals[[0, 2, 1, 0, 1, 2, 0, 1, 2, 1][slot % 10]],
  ].map((g, i) => ({
    ...g,
    id: 'm1-' + slot + '-' + i,
    version: g.key === 'court' ? 2 : 1,
    alternative: g.key === 'court' ? 'score' : g.key === 'longest' ? 'shutout' : null,
    fallbackMin: g.key === 'court' ? court.fallbackMin : 0,
  }));
}
export function settleM1(s: Match, win: boolean) {
  const slot = s.activitySlot;
  if (
    s.m1Result ||
    s.activity !== 'island' ||
    !s.finalPoint ||
    s.lastWin !== (win ? 0 : 1) ||
    s.training >= 0 ||
    s.lesson >= 0 ||
    s.demo10 >= 0 ||
    s.drilling ||
    s.net ||
    s.versus ||
    !islandConfig(s.islands, slot, s.islandSkipDrop)
  )
    return false;
  const m = s.islands.m1,
    gym = Math.floor(slot / 10),
    before = m.stars[slot];
  const shutout = win && s.score[1] === 0;
  const stats: Record<string, number> = {
    win: +win,
    score: s.score[0],
    perfect: s.stat.perfect,
    longest: s.stat.longest,
    court: s.court?.successes ?? 0,
  };
  const earned = goalsFor(slot).reduce((v, g, i) => {
    const met = stats[g.key] >= g.min || (g.alternative === 'shutout' && shutout) ||
      (g.alternative === 'score' && (s.court?.opportunities ?? 0) < g.min && s.score[0] >= g.fallbackMin);
    return v | (Number(met) << i);
  }, 0);
  const boss = slot % 10 === 9 && win && s.islands.cleared[gym] < 10,
    after = before | earned;
  m.stars[slot] = after;
  const master = before !== after && starCount(m, gym) === 30;
  if (boss) firstGifts(gym).forEach((r) => collect(m, r, true));
  m.streak = win ? m.streak + 1 : 0;
  // A previous fusion, a rival's shot or a regular mentor skill is not a finishing fusion.
  const fused = win && s.m1LastFused && s.ball.to === 1 && s.ball.united && !!s.ball.combo;
  let title = -1;
  if (win) {
    // Migrated players may finish the elite gyms out of order.
    if (boss) title = s.islands.cleared.every((n, i) => i === gym || n === 10) ? 7 : 5;
    else if (master) title = 6;
    else if (s.m1Deficit >= Math.min(3, s.finishLine)) title = 0;
    else if (fused) title = 2;
    else if (shutout) title = 1;
    else if (m.streak % 3 === 0) title = 3;
    else if (after === 7 && before !== 7) title = 4;
  }
  const joining = joins.findIndex(n => n === slot + 1);
  const recruit = win && joining > 0 && !canField(s, joining) ? joining : undefined;
  const missedStamp = missedVisit(s,slot,win);
  const stamped = win && !missedStamp && stampReturn(s, slot);
  const loot = win ? payTreasure(s.treasure, slot, m.treasure) : 0;
  if (loot) m.balls += loot;
  s.m1Result = { ...(loot ? { treasure: loot } : {}), before, earned, after, boss, master, title, slot,
    ...(recruit ? { recruit } : {}), ...(stamped ? { stamped } : {}), ...(missedStamp ? { missedStamp } : {}) };
  return true;
}

export function redeemPrize(s: Match, gym: number, stars: number, part?: number, equip = false) {
  if (!unlocked(s.islands, gym)) return false;
  const old = s.islands.m1,
    gear = s.gear;
  if (!unlockedPrize(old, gym).includes(stars)) return false;
  const r = prizeFor(gym, stars);
  if (r.kind === 'gear' && ![0, 1, 2].includes(part ?? -1)) return false;
  const m = m1From(old, s.islands.cleared, s.islands.losses);
  if (!unlockedPrize(m, gym).includes(stars)) return false;
  if (stars === 0) m.firstPick[gym] = true;
  else m.claimed[gym] |= 1 << steps.indexOf(stars);
  collect(m, r, true);
  if (equip && stars === 30 && r.kind === 'skin' && r.id) {
    const slot = cosmeticSlot(r.id);
    if (slot) m.wear[slot] = r.id;
  }
  if (stars === 15) m.balls += 30;
  if (stars === 30 && gym >= 6) m.balls += 60;
  s.islands.m1 = m;
  if (r.kind === 'gear') {
    s.gear = { ...gear, owned: [...gear.owned] };
    grantGear(s, r.index + part!);
  }
  try {
    if (s.saveIsland()) return true;
  } catch {
    // Some store adapters throw on quota failures.
  }
  s.islands.m1 = old;
  s.gear = gear;
  return false;
}
