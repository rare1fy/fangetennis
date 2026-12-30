import type { Match } from './match';
import type { IslandSave } from './islandTour';
import type { Ball } from './types';
import { offersLeft } from './m4Offers';
import { canField } from './m3Career';

// Monday 00:00 UTC+8. Use the highest week seen on this device.
const weekMs = 604800000, origin = Date.UTC(1970, 0, 4, 16);
export const arenaWeek = (now = Date.now()) => Math.floor((now - origin) / weekMs);
export const weekEnds = (week: number) => origin + (week + 1) * weekMs;
export const themes = [
  ['雷霆之巅', 8], ['能量狂欢', 0], ['弹跳乐园', 2],
  ['沸腾看台', 11], ['火山之夜', 12], ['爆裂对决', 1],
] as const;
export const arenaPrize = 12;
export const cards = [
  ['香蕉弧线', '每分首次普通回击打出弧线球', 49],
  ['幻影双生', '每分首次普通回击带一个分身', 40],
  ['巨拍', '基础接球宽度增加 8%', 32],
  ['闪电跑鞋', '跑速 +6%，与心流加速取高', 37],
  ['追球冲刺', '每分首个普通来球，追球跑速 +15%', 30],
  ['冰冻脚印', '每分首次普通回击，对手跑速降低 8%', 33],
  ['幸运口袋', '每分开局获得半格能量', 41],
  ['能量专家', '每分首次回击获得半格能量', 5],
  ['凤凰之心', '每场首次扑救失败改为成功', 43],
  ['风暴球拍', '普通回击的飞行时间缩短 6%', 36],
  ['复制大师', '每分首接大招，普通回击加速一次', 54],
  ['完美节奏', '精准回击区左右加宽 8%', 21],
] as const;

type Phase = 'idle' | 'ready' | 'playing' | 'pick' | 'loss' | 'out' | 'won' | 'expired';
export interface ArenaSave {
  week: number;
  wins: number;
  crown: boolean;
  champions: number;
  best: number;
  serial: number;
  phase: Phase;
  hero: number;
  length: number;
  stage: number;
  skills: number[];
  revived: boolean;
}
type Host = Pick<Match, 'islands' | 'mode' | 'hero' | 'saveIsland' | 'islandDirty'>;
const fresh = (week = 0): ArenaSave => ({
  week, wins: 0, crown: false, champions: 0, best: 0, serial: 0, phase: 'idle',
  hero: 0, length: 3, stage: 0, skills: [], revived: false,
});
const valid = (n: unknown, max: number) => Number.isSafeInteger(n) && +n >= 0 && +n <= max;
export const arenaLength = (save: IslandSave) =>
  save.cleared[5] === 10 ? 6 : save.cleared[2] === 10 ? 3 : 0;
export const running = (a: ArenaSave) => ['ready', 'playing', 'pick', 'loss'].includes(a.phase);
const lost = (a: ArenaSave): ArenaSave =>
  a.revived ? { ...a, phase: 'out', skills: [], revived: false } : { ...a, phase: 'loss' };

// Adjacent pairs in the first eight entries are incompatible. Even after
// four distinct picks, at least four cards are available for the fifth draw.
export function eligible(skills: number[]) {
  return cards.map((_, i) => i).filter(i => !skills.includes(i) && (i >= 8 || !skills.includes(i ^ 1)));
}
export function choices(a: ArenaSave) {
  if (a.phase !== 'pick') return [];
  const bag = eligible(a.skills), result: number[] = [];
  let seed = (a.week * 7919 + a.serial * 104729 + a.stage * 607 + a.hero) >>> 0;
  for (let n = 0; n < 3; n++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    result.push(bag.splice(Math.floor(seed / 4294967296 * bag.length), 1)[0]);
  }
  return result;
}

export function arenaFrom(d?: Partial<ArenaSave>): ArenaSave {
  if (!d || !valid(d.week, 420000)) return fresh();
  const a = fresh(d.week);
  a.serial = valid(d.serial, 1e9) ? d.serial : 0;
  a.best = valid(d.best, 6) ? d.best : 0;
  a.champions = valid(d.champions, 63) ? d.champions : 0;
  // Invalid receipt fields must not turn a previously paid award into a fresh one.
  a.wins = valid(d.wins, 3) ? d.wins : 3;
  a.crown = d.crown !== false;
  if (d.phase === 'expired') a.phase = 'expired';
  if (!a.serial || !valid(d.hero, 5) || ![3, 6].includes(d.length) || !valid(d.stage, d.length)) return a;
  // Only a completed six-match run identifies a past winner in an old save.
  if (d.phase === 'won' && d.length === 6 && d.stage === 6 && d.crown === true)
    a.champions |= 1 << d.hero;
  if (d.phase === 'won' || d.phase === 'out')
    return { ...a, stage: d.stage, length: d.length, phase: d.phase, hero: d.hero };
  if (!['ready', 'playing', 'pick', 'loss'].includes(d.phase) || d.stage >= d.length ||
      !Array.isArray(d.skills) || d.skills.length !== d.stage - Number(d.phase === 'pick') ||
      typeof d.revived !== 'boolean') return a;
  const r = { ...a, stage: d.stage, length: d.length, hero: d.hero, revived: d.revived, phase: d.phase };
  for (const skill of d.skills) {
    if (!choices({ ...r, phase: 'pick', stage: r.skills.length + 1 }).includes(skill)) return a;
    r.skills.push(skill);
  }
  // The durable in-flight marker closes the force-quit loophole. A normal
  // in-memory pause never reloads the save and resumes at the exact score.
  return r.phase === 'playing' || (r.phase === 'loss' && r.revived) ? lost(r) : r;
}

function current(a: ArenaSave, week = arenaWeek()): ArenaSave {
  return week <= a.week ? a : {
    ...fresh(week), best: a.best, champions: a.champions, serial: a.serial,
    phase: a.week ? 'expired' : 'idle',
  };
}
function commit(s: Host, next: ArenaSave) {
  const before = s.islands.arena;
  s.islands.arena = next;
  if (s.saveIsland()) return true;
  s.islands.arena = before;
  return false;
}
export function openArena(s: Host) {
  const a = current(s.islands.arena);
  if (a !== s.islands.arena && s.mode === 'home') {
    s.islands.arena = a;
    s.saveIsland();
  }
  return a;
}
export function nextArena(s: Host, a = s.islands.arena): ArenaSave {
  if (running(a)) return a;
  return { ...a, serial: a.serial + 1, hero: s.hero, length: arenaLength(s.islands),
    phase: 'ready', stage: 0, skills: [], revived: false };
}
export const arenaSlot = (a: ArenaSave) => a.serial * 16 + 2 * a.stage + Number(a.revived);
export const arenaRival = (a: ArenaSave, i = a.stage) => (a.week + i + a.serial) % 6;
// Only the six-match championship has a semifinal. Trials stop at three.
export const arenaRound = (length: number, stage: number) =>
  stage + 1 === length ? (length === 3 ? '体验决赛' : '冠军决赛') :
    length === 6 && stage === 4 ? '半决赛' : '晋级赛';

function canEdit(s: Host, previous: ArenaSave) {
  return s.mode === 'home' && !s.islandDirty && current(s.islands.arena) === previous;
}
export function pickCard(s: Host, previous: ArenaSave, skill: number) {
  return canEdit(s, previous) && choices(previous).includes(skill) &&
    commit(s, { ...previous, phase: 'ready', skills: [...previous.skills, skill] });
}
export function retire(s: Host, previous: ArenaSave) {
  return canEdit(s, previous) && running(previous) &&
    commit(s, { ...previous, phase: 'out', skills: [], revived: false });
}
// The incentive ledger commits the receipt and this update together.
export function revive(s: Host, previous: ArenaSave) {
  if (!canEdit(s, previous) || previous.phase !== 'loss' || previous.revived ||
      previous.hero !== s.hero || previous.length > arenaLength(s.islands)) return false;
  s.islands.arena = { ...previous, phase: 'ready', revived: true };
  return true;
}

export function startArena(s: Match, slot: number) {
  if (s.mode !== 'home' || s.net || s.versus || s.islandDirty ||
      !arenaLength(s.islands) || !canField(s, s.hero)) return;
  const a = nextArena(s, current(s.islands.arena));
  if (a.hero !== s.hero || a.phase !== 'ready' || a.length > arenaLength(s.islands) ||
      slot !== arenaSlot(a) || !commit(s, { ...a, phase: 'playing' })) return;
  const [title, event] = themes[a.week % themes.length];
  return { title: title + ' · 第' + (a.stage + 1) + '场', day: a.week, slot,
    length: 3, level: a.stage < 2 ? 0 : a.stage < 5 ? 1 : 2, rival: arenaRival(a), event };
}
function active(s: Match) {
  const a = s.islands.arena;
  return s.activity === 'arena' && !s.net && !s.versus && s.training < 0 && s.lesson < 0 &&
    s.demo10 < 0 && a.phase === 'playing' && s.activityDay === a.week && s.hero === a.hero &&
    s.activitySlot === arenaSlot(a);
}
export function closeArena(s: Match) {
  if (!active(s)) return;
  s.islands.arena = current(lost(s.islands.arena));
  s.saveIsland();
}
export function settleArena(s: Match, win: boolean) {
  if (!active(s) || !s.finalPoint || s.lastWin !== +!win || s.score[s.lastWin] !== 3) return;
  const a = s.islands.arena;
  let next = current(a), prize = 0;
  if (next !== a) s.milestone = '上周擂台已结束';
  else if (!win) {
    next = lost(a);
    const late = a.length === 6 && a.stage >= 4;
    const result = late ? arenaRound(a.length, a.stage) + ' · 本轮 ' + a.stage + ' 胜' : '';
    s.milestone = a.revived ? (late ? '止步' + result : '本轮结束') :
      !offersLeft(s.islands, 'revive') ? '今日激励已用完 · 可免费重开' :
      (late ? result : '本周胜场保留') + ' · 可免费重开';
  } else {
    const stage = a.stage + 1, final = stage === a.length, crown = stage === 6;
    if (a.wins === 2) prize += arenaPrize;
    if (crown && !a.crown) prize += arenaPrize;
    next = { ...a, stage, wins: Math.min(3, a.wins + 1), crown: a.crown || crown,
      champions: crown ? a.champions | (1 << a.hero) : a.champions,
      best: Math.max(a.best, stage), phase: final ? 'won' : 'pick', skills: final ? [] : a.skills,
      revived: final ? false : a.revived };
    let result = final ? '体验赛通关' : '晋级成功';
    if (crown) {
      const count = s.names.filter((_, i) => next.champions & (1 << i)).length;
      result = s.names[a.hero] + '捧杯 · 夺冠球员 ' + count + '/6';
    } else if (!final && a.length === 6 && stage >= 4) {
      // best is retained across weeks. Never infer a career first from the weekly purse.
      const first = a.best === a.stage && !a.champions && !a.crown;
      result = (first ? '首次闯入' : '晋级') + arenaRound(a.length, stage) + ' · 本轮 ' + stage + ' 胜';
    }
    s.milestone = result + (prize ? ' · 冠军网球 +' + prize : '');
  }
  s.islands.arena = next;
  s.islands.m1.balls += prize;
  s.saveIsland();
}

// This copy is created once per bout. Other modes never inspect stored skills.
export class ArenaPlay {
  private saved = false;
  private used = new Set<number>();
  private copy = false;
  constructor(readonly skills: number[]) {}
  has(id: number) { return this.skills.includes(id); }
  private once(id: number) {
    if (!this.has(id) || this.used.has(id)) return false;
    this.used.add(id);
    return true;
  }
  ready(g: Match) {
    this.used.clear();
    this.copy = false;
    if (this.has(6)) g.energy[0] = Math.min(4, g.energy[0] + 0.5);
  }
  rescue() {
    if (this.saved || !this.has(8)) return '';
    this.saved = true;
    return '凤凰之心';
  }
  shot(g: Match, who: number, serve: boolean, old: Ball) {
    const p = g.ball;
    const ordinary = p.finisher < 0 && !p.combo && !p.blade && !p.reflected && !p.drop;
    if (who) {
      // On the first three courts give wide fusion shots a little more travel time.
      // The third bout is also the first one against standard-level AI.
      const stage = g.islands.arena.stage;
      if (stage < 3 && p.combo && Math.abs(p.tx - g.x) > 3.5) p.duration += stage === 2 ? .08 : .06;
      if (ordinary && this.once(4)) {
        p.arenaSprint = true;
        g.callout(0, cards[4][0], '跑速 +15%', 2);
      }
      return;
    }
    if (serve) return;
    if (this.once(7)) g.energy[0] = Math.min(4, g.energy[0] + 0.5);
    if (this.has(10) && old.finisher >= 0 && this.once(10)) {
      this.copy = true;
      g.callout(0, cards[10][0], '已复制力量', 5);
    }
    if (!ordinary) return;
    if (this.has(9)) p.duration *= 0.94;
    if (this.copy) {
      this.copy = false;
      p.duration = Math.max(0.42, p.duration * (this.has(9) ? 0.98 : 0.92));
    }
    if (this.once(5)) p.arenaIce = true;
    if (this.once(0)) {
      p.gearArc = Math.sign(p.tx || 1) * 1.28;
      g.callout(0, cards[0][0], '弧线回击', 3);
    } else if (this.once(1)) {
      if (p.fakeTarget == null) {
        p.fakeTarget = -Math.sign(p.tx || 1) * 3.7;
        p.gearPhantom = true;
        p.reveal = 0.42;
      }
      g.callout(0, cards[1][0], '真假分身', 4);
    }
  }
}
