import { islandConfig, type stageInfo } from './islandTour';
import { settleArena } from './m3Arena';
import { isVoyage, seasonDay, settleVoyage, voyageBoard, type VoyageCard, type VoyageKind } from './m2Voyage';
import { hasSurfTrail, surfXP } from './m1Cosmetics';
import type { Match } from './match';

export const stations = [
  [1, '闪电码头', 0, 7, '提早跑向落点，站稳后回击'],
  [0, '红土浪潮', 0, 1, '赤焰抽球重，先守底线再反击'],
  [2, '冰浪防线', 1, 2, '霜月擅长防守，抓住机会抢网'],
  [3, '逆风海湾', 1, 3, '风铃专打变线，观察侧风后再移动'],
  [4, '海雾灯塔', 1, 9, '夜瞳会放假球，先回中再选边'],
  [5, '群星之巅', 2, 11, '星璃会反射必杀，大招后及时回中'],
] as const;
export const starGoals = [
  '两侧都接球',
  '完美 3 次',
  '网前回击 1 次',
  '两侧接球并完美 3 次',
  '完美 6 次',
  '完美 8 次',
];
export function starGoal(s: Pick<Match, 'activitySlot' | 'rallyGoals'>) {
  const { wings, press, perfect } = s.rallyGoals;
  return [
    wings === 3,
    perfect >= 3,
    press >= 1,
    wings === 3 && perfect >= 3,
    perfect >= 6,
    perfect >= 8,
  ][s.activitySlot];
}
export const challenges = [
  ['极限折返', '十球逐渐提速，接回即得分'],
  ['网前拦截', '冲到网前，抢在落地前截击'],
  ['完美时机', '提前站进金环，打出完美才算成功'],
] as const;
export const venues = ['晴昼', '日落', '星夜'];
// Only to preserve legacy color preferences when reading old saves.
const mastery = [0, 20, 60, 120];
export type Activity = 'island' | 'solo' | 'journey' | 'daily' | 'drill' | 'cup' | VoyageKind | 'arena';
export const circuitKey = 'tennis.circuit.1';
export { seasonDay };
export function dailyEvent(day = seasonDay()) {
  return [10, 7, 9, 2, 11, 6, 0, 3, 12, 1, 8, 5][day % 12];
}
export function progressFrom(data: any = {}, islandWins = 0) {
  const count = (v: number, max = 999999) =>
    Number.isSafeInteger(v) ? Math.min(max, Math.max(0, v)) : 0;
  const vector = (key: string, n: number, cap?: number) =>
    Array.from({ length: n }, (_, i) => count(data?.[key]?.[i], cap));
  const c = {
    stars: vector('stars', 6, 3),
    xp: vector('xp', 6),
    best: vector('best', 3, 10),
    colors: vector('colors', 6, 3),
    venue: count(data?.venue, 2),
    daily: count(data?.daily),
    // One bit per gym, independent of which player got the first win.
    bossXp: count(data?.bossXp, 0x3ff),
    crowns: count(data?.crowns),
    stage: count(data?.stage, 2),
    captain: count(data?.captain, 5),
  };
  if (!hasVenue(c, c.venue, islandWins)) c.venue = 0;
  c.colors = c.colors.map((id, i) => (c.xp[i] >= mastery[id] ? id : 0));
  return c;
}
export type Circuit = ReturnType<typeof progressFrom>;
export function hasVenue(c: { stars: number[]; best: number[] }, id: number, islandWins = 0) {
  return (
    id === 0 ||
    (id === 1 && (islandWins >= 5 || c.stars[1] > 0 || c.best.some((v) => v >= 7))) ||
    (id === 2 && (islandWins === 10 || c.stars[5] > 0))
  );
}
export function nextStop(c: Circuit) {
  const i = c.stars.indexOf(0);
  return i < 0 ? 6 : i;
}
export function circuitConfig(s: Match, kind: Activity, slot = 0, skipDrop = false): ReturnType<typeof stageInfo> | VoyageCard | undefined {
  const c = s.circuit;
  if (!Number.isInteger(slot) || slot < 0) return;
  const day = seasonDay();
  if (isVoyage(kind)) {
    const card = voyageBoard(s.islands, day)[kind];
    return card && card.slot === slot ? card : undefined;
  }
  if (kind === 'island') return islandConfig(s.islands, slot, skipDrop);
  if (kind === 'journey' && slot < 6 && slot <= nextStop(c)) {
    const [rival, title, level, event] = stations[slot];
    return { rival, title, level, event, length: slot === 5 ? 7 : 5, slot, day };
  }
  if (kind === 'daily')
    return {
      rival: (day + 2) % 6,
      title: '今日挑战',
      level: 1,
      event: dailyEvent(day),
      length: 5,
      slot: 0,
      day,
    };
  if (kind === 'drill' && slot < 3)
    return {
      rival: (s.hero + 1) % 6,
      title: challenges[slot][0],
      level: 1,
      event: -1,
      length: 5,
      slot,
      day,
    };
  if (kind === 'cup') {
    const stage = c.stage;
    const title = ['八强赛', '半决赛', '决赛'][stage];
    const hero = stage ? c.captain : s.hero;
    return {
      rival: (hero + 1 + 2 * stage) % 6,
      title: '海岛杯 · ' + title,
      level: [0, 1, 2][stage],
      event: [10, 3, 11][stage],
      length: stage === 2 ? 7 : 5,
      slot: stage,
      day,
    };
  }
}
export function settleCircuit(s: Match, win: boolean, soloXp = 0) {
  if (isVoyage(s.activity)) return settleVoyage(s, win);
  if (s.activity === 'arena') return settleArena(s, win);
  const c = s.circuit,
    h = s.hero,
    n = s.activitySlot,
    kind = s.activity;
  let xp = kind === 'solo' ? soloXp : win ? 12 : 5,
    line = '';
  const previous = hasVenue(c, 1) ? (hasVenue(c, 2) ? 2 : 1) : 0;
  if (kind === 'island' && win) {
    // The daily event and the island route share one receipt, including old saves.
    const day = seasonDay();
    if (day > c.daily) {
      c.daily = day;
      xp += 15;
      line = '海岛首胜 · 熟练度额外 +15';
    }
    const bit = 1 << Math.floor(n / 10);
    if (s.m1Result?.boss && !(c.bossXp & bit)) {
      c.bossXp |= bit;
      xp += 25;
      line = '首次击败馆主 · 熟练度额外 +25';
    }
  } else if (kind === 'journey') {
    const stars = win ? 1 + Number(starGoal(s)) + Number(s.score[1] <= 2) : 0;
    xp += Math.max(0, stars - c.stars[n]) * 5;
    c.stars[n] = Math.max(stars, c.stars[n]);
    line = win ? stations[n][1] + '  ' + '★'.repeat(stars) + '☆'.repeat(3 - stars) : stations[n][4];
  } else if (kind === 'drill') {
    const best = c.best[n],
      score = s.score[0];
    c.best[n] = Math.max(best, score);
    xp = score + Math.max(0, score - best);
    line = (score > best ? '新纪录！' : '个人最佳 ' + best + ' 球') + '  ·  ' + challenges[n][0];
  } else if (kind === 'daily') {
    const first = win && s.activityDay > c.daily;
    if (first) {
      c.daily = s.activityDay;
      xp += 15;
    }
    line = first ? '今日首胜奖励 +15' : win ? '今日挑战完成' : '再试一次，赢取首胜奖励';
  } else if (kind === 'cup') {
    c.stage = win ? (n + 1) % 3 : 0;
    c.captain = h;
    if (win && n === 2) {
      xp += 25;
      c.crowns++;
    }
    line = !win
      ? '本次止步，下一届从八强开始'
      : n === 2
        ? '海岛杯冠军 × ' + c.crowns
        : '晋级' + (n ? '决赛' : '半决赛');
  }
  const unlocked = hasSurfTrail(s);
  if (kind === 'island' && s.m1Result) s.m1Result.xpGained = xp;
  c.xp[h] += xp;
  s.tour.mp[h] = c.xp[h];
  const venue = previous < 2 && hasVenue(c, previous + 1) ? venues[previous + 1] + '球场解锁' : '';
  const gift = !unlocked && hasSurfTrail(s) ? '浪花拖尾解锁 · 去球场使用' : '';
  if (gift && kind === 'island' && s.m1Result) s.m1Result.surfUnlocked = true;
  const soloHint = kind === 'solo' && !hasSurfTrail(s)
    ? '再得 ' + (surfXP - c.xp[h]) + ' 熟练度解锁浪花拖尾'
    : '';
  const hint = venue || gift || soloHint;
  s.milestone = [line || hint, line && hint, kind !== 'solo' && s.names[h] + '熟练度 +' + xp]
    .filter(Boolean)
    .join('  ·  ');
  s.saveCircuit();
  if (kind !== 'solo') s.save10();
}
export function drillLane(n: number) {
  return [-1, 1, 1, -1, 1, -1, -1, 1, -1, 1][n];
}
export function feedDrill(s: Match) {
  const n = s.round;
  const tx = [-2.9, 3.4, -1.8, 4.5, 1.8, -4.2, 0.9, -3.6, 4.8, -4.65][n];
  const tz = [8.6, 7.8, 5.9, 8.5, 4.9, 8.7, 5.55, 8.7, 6.6, 8.2][n];
  const duration = s.activitySlot === 0 ? 1.78 - 0.087 * n : 1.86 - 0.052 * n;
  Object.assign(s.ball, {
    tx,
    tz: s.activitySlot === 1 ? 6.75 : tz,
    forecast: tx,
    duration,
    spin: 0,
    skill: -1,
    element: -1,
    mix: -1,
    finisher: -1,
    drop: false,
    lift: false,
    emberServe: false,
    speed: 18 / duration,
  });
  s.tries = [true, true];
  s.calls = [[], []];
}
export function settleFeed(s: Match, returned: boolean) {
  const n = s.activitySlot;
  const passed = returned && (n === 0 || (n === 1 ? !!s.swings[0]?.volley : s.grade?.quality === 2));
  s.lessonReason = passed
    ? '好球！'
    : !returned
      ? '提前进入落点环'
      : n === 1
        ? '提前冲到网前，抢在落地前接球'
        : '再早一步，站稳等一跳';
  s.lastWin = passed ? 0 : 1;
  s.score[s.lastWin]++;
  s.feedHistory.push(passed);
  s.phase = 'point';
  s.delay = 0.84;
  s.focus = null;
  s.hitstop = 0;
  s.trail = [];
  s.playCue(passed ? 'point' : 'tap', 0);
  if (s.round === 9) {
    s.finalPoint = true;
    const win = s.score[0] >= 7;
    settleCircuit(s, win);
    s.reward =
      '命中 ' + s.score[0] + ' / 10  ·  ' + (win ? '挑战成功' : '还差 ' + (7 - s.score[0]) + ' 球');
  }
}
