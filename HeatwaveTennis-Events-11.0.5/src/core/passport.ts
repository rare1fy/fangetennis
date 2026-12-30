import type { Match } from './match';
import type { IslandSave } from './islandTour';
import { starCount } from './m1';
import { borrowedGear } from './m4Offers';
import { seasonDay } from './m2Voyage';
import { grantGear, gearName, gearSets } from '../equipment/gear';

export type Passport = {
  start: number;
  opened: number;
  progress: number[];
  matches: number[];
  claimed: number;
};
type Player = Pick<Match, 'mode' | 'gear' | 'islands' | 'saveIsland'>;
type Fixture = Pick<Match, 'islands' | 'score' | 'stat' | 'hero' | 'gear'> & { islandTrial?: boolean };
const routes: [name: string, task: string, goal: number, balls: number, gear: number][] = [
  ['登船礼', '完成一场道馆赛', 1, 15, 0],
  ['甜点击球', '累计 2 次完美回击', 2, 25, -1],
  ['拉锯高手', '单回合达到 4 拍', 4, 20, 1],
  ['能量爆发', '打出 1 次大招', 1, 35, -1],
  ['试穿出战', '穿装备完成 2 场', 2, 30, 2],
  ['抢分高手', '累计拿下 4 分', 4, 50, -1],
  ['海岛之巅', '赢下 2 场道馆赛', 2, 80, 3],
];
// 7 days + main & elite trophy tracks. A bit is set only in the same save as the prize.
export function passportFrom(v?: Partial<Passport>): Passport {
  const valid = Number.isInteger(v?.start) && v.start > 0 && v.start <= 2932896;
  const opened = valid && Number.isInteger(v.opened) ? Math.max(1, Math.min(7, v.opened)) : 0;
  return {
    start: valid ? v.start : 0,
    opened,
    progress: routes.map((r, i) => {
      const n = v?.progress?.[i];
      return i < opened && Number.isInteger(n) ? Math.max(0, Math.min(n, r[2])) : 0;
    }),
    matches: routes.map((_, i) => {
      const n = v?.matches?.[i];
      return i < opened && Number.isInteger(n) ? Math.max(0, Math.min(4, n)) : 0;
    }),
    claimed: Number.isInteger(v?.claimed) && v.claimed >= 0 ? v.claimed & 0x7fff : 0,
  };
}
export function daysOpen(book: Passport, today = seasonDay()) {
  return book.start ? Math.min(7, Math.max(book.opened, 1 + today - book.start)) : 1;
}
// Called once by the mainline settlement, including losses. Missed days never expire.
export function recordRoute(s: Fixture, win: boolean, today = seasonDay()) {
  const b = s.islands.passport;
  if (!b.start) b.start = today;
  b.opened = daysOpen(b, today);
  const gains = [
    1,
    s.stat.perfect,
    s.stat.longest,
    s.stat.ult,
    +(s.islandTrial || borrowedGear(s).some((n) => n >= 0)),
    s.score[0],
    +win,
  ];
  for (let i = 0; i < b.opened; i++) {
    b.matches[i] = Math.min(4, b.matches[i] + 1);
    const n = b.progress[i],
      gain = gains[i] || 0;
    b.progress[i] = Math.min(routes[i][2], i === 2 ? Math.max(n, gain) : n + gain);
  }
}
export type Track = 'week' | 'cups' | 'eliteCups';
export function cupStats(save: IslandSave, elite: boolean) {
  const total = elite ? 4 : 6,
    start = elite ? 6 : 0;
  let won = 0,
    full = 0;
  for (let i = start; i < start + total; i++)
    if (save.cleared[i] === 10) {
      won++;
      if (starCount(save.m1, i) === 30) full++;
    }
  return { won, full, total };
}
export function prizeSteps(save: IslandSave, track: Track, today = seasonDay()) {
  const b = save.passport;
  const step = (
    id: number,
    title: string,
    task: string,
    goal: number,
    value: number,
    balls: number,
    part: number,
    open = true,
  ) => ({
    id,
    title,
    task,
    goal,
    value: Math.min(goal, value),
    balls,
    part,
    open,
    ready: open && value >= goal,
    taken: !!(b.claimed & (1 << id)),
    backup: -1,
  });
  if (track === 'week')
    return routes.map(([name, task, n, balls, part], i) => {
      const row = step(i, name, task, n, b.progress[i], balls, part, i < daysOpen(b, today));
      if (i !== 0 && i !== 4) {
        row.backup = b.matches[i];
        row.ready ||= row.open && row.backup >= 4;
      }
      return row;
    });
  const elite = track === 'eliteCups',
    base = elite ? 11 : 7;
  const { won, full, total } = cupStats(save, elite);
  return [
    step(base, '首座奖杯', '夺得 1 座奖杯', 1, won, elite ? 80 : 45, 0),
    step(base + 1, '半程冠军', '拿下 ' + total / 2 + ' 座奖杯', total / 2, won, elite ? 100 : 75, 1),
    step(base + 2, '全岛冠军', '集齐 ' + total + ' 座奖杯', total, won, elite ? 160 : 120, 2),
    step(base + 3, '满星之王', '集齐 ' + total + ' 座满星奖杯', total, full, elite ? 300 : 200, 3),
  ];
}
export function waitingPrize(save: IslandSave, track: Track) {
  return prizeSteps(save, track).some((r) => r.ready && !r.taken);
}
export type Step = ReturnType<typeof prizeSteps>[number];
export function choices(s: Pick<Player, 'gear' | 'islands'>, r: Step) {
  if (r.part < 0) return [];
  const base = r.id < 7 && r.part < 3 ? 30 : 60;
  const sets = Array.from({ length: 10 }, (_, i) => base + 3 * i);
  const items = sets.map((id) => (r.part === 3 ? [id, id + 1, id + 2] : [id + r.part]));
  // Prefer a wish and still-missing pieces. Never make a player buy a duplicate.
  const owned = (id: number) => s.gear.owned.includes(id);
  return items
    .filter((ids) => !ids.every(owned))
    .sort(
      (a, b) =>
        +b.includes(s.islands.m1.wish) - +a.includes(s.islands.m1.wish) ||
        a.filter(owned).length - b.filter(owned).length,
    );
}
export function prizeName(r: Step, ids: number[]) {
  if (!ids.length) return '冠军网球';
  return (
    (ids[0] >= 60 ? '史诗' : '稀有') +
    ' · ' +
    (r.part === 3 ? gearSets[(ids[0] % 30) / 3] + '套装' : gearName(ids[0]))
  );
}
export function prizeBalls(r: Step, ids: number[]) {
  return r.balls + (!ids.length && r.part >= 0 ? (r.part === 3 ? 150 : r.id < 7 ? 25 : 50) : 0);
}
export function claimRoute(s: Player, track: Track, id: number, choice: number) {
  const save = s.islands,
    book = save.passport;
  const r = prizeSteps(save, track).find((x) => x.id === id);
  if (s.mode !== 'home' || !r?.ready || r.taken) return false;
  const options = choices(s, r);
  const ids = options.find((row) => row[0] === choice);
  if (!ids && (options.length || choice !== -1)) return false;
  const old = save.m1,
    bag = s.gear,
    prev = bag.owned,
    shards = bag.shards;
  const balls = prizeBalls(r, ids || []);
  if (old.balls + balls > 1e9) return false;
  save.passport = { ...book, claimed: book.claimed | (1 << id) };
  save.m1 = { ...old, balls: old.balls + balls };
  bag.owned = prev.slice();
  for (const item of ids || []) grantGear(s, item);
  try {
    if (s.saveIsland()) return true;
  } catch {
    /* roll back the entire grant */
  }
  save.passport = book;
  save.m1 = old;
  bag.owned = prev;
  bag.shards = shards;
  return false;
}
