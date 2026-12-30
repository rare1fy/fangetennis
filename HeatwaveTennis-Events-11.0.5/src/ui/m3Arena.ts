import {
  arenaLength, arenaPrize, arenaRival, arenaRound, arenaSlot, arenaWeek, cards, choices, nextArena,
  openArena, pickCard, retire, revive, running, themes, weekEnds, type ArenaSave,
} from '../core/m3Arena';
import { offerLabel, runOffer, sponsor } from '../platform/rewarded';
import { canField } from '../core/m3Career';
import { offersLeft } from '../core/m4Offers';
import { eventMark, mark } from './bookArt';
import { icon } from './m1Style';
import { type Paint, white, yellow } from './paint';
import type { Button, ScreenState, Command } from './types';

const deep = '#071938', ice = '#a4ebff';
const closingWindow = 5 * 60000;
function remaining(left: number) {
  if (left > 7 * 86400000) return '设备时间已回拨 · 进度保留';
  if (left <= 0) return '本周已结束';
  if (left <= closingWindow) {
    const seconds = Math.ceil(left / 1000);
    if (seconds % 60 === 0) return '剩余 ' + seconds / 60 + ' 分钟';
    return '剩余 ' + (seconds >= 60 ? Math.floor(seconds / 60) + ' 分 ' : '') + seconds % 60 + ' 秒';
  }
  const minutes = Math.floor(left / 60000), hours = Math.floor(minutes % 1440 / 60);
  return '剩余 ' + (minutes >= 1440 ? Math.floor(minutes / 1440) + '天' : '') +
    (hours ? hours + '小时' : '') + (minutes < 1440 && minutes % 60 ? minutes % 60 + '分钟' : '');
}

function nextChallenger(s: ScreenState, a: ArenaSave) {
  if (s.islandDirty || running(a) || arenaLength(s.islands) !== 6 ||
    !(a.champions & (1 << s.hero))) return -1;
  return s.names.findIndex((_, i) => !(a.champions & (1 << i)) && canField(s, i));
}

function goal(s: ScreenState, a: ArenaSave, challenger: number) {
  if (a.length === 3 && (a.phase === 'won' || a.phase === 'out') && arenaLength(s.islands) === 6)
    return s.names[s.hero] + '从第 1 场出战 · 赢满六场夺冠';
  if (!a.champions && a.phase === 'out' && a.length === 6 && a.stage >= 4)
    return (a.stage === 5 ? '下轮冲冠' : '下轮冲决赛') + ' · 回击先回中，见圈就推满';
  if (!a.champions) return '赢一场选一次能力，最后一场直接结算';
  if (a.champions === 63) return '全员已夺冠  ·  下周主题 ' + themes[(a.week + 1) % themes.length][0];
  const count = s.names.filter((_, i) => a.champions & (1 << i)).length;
  const next = challenger >= 0 ? '可换' + s.names[challenger] + '争冠' :
    !(a.champions & (1 << s.hero)) ? '下轮用' + s.names[s.hero] + '争冠' : '本轮球员 ' + s.names[a.hero];
  return '夺冠球员 ' + count + '/6  ·  ' + next;
}

function prizes(p: Paint, a: ArenaSave, length: number, y: number, upgraded = false) {
  p.panel(45, y, 810, 151, 38, '#061b44ed', '#75d2ff', 4);
  p.rect(452, y + 26, 3, 99, '#4983c7');
  for (const i of [0, 1]) {
    const done = i ? a.crown : a.wins >= 3;
    const locked = i === 1 && !done && length === 3 && !upgraded;
    const x = 245 + i * 406;
    if (locked) icon(p, 'sys', 8, x - 111, y + 43, 57);
    p.ink(i ? '本周六场夺冠' : '本周累计胜利 ' + a.wins + '/3', x + (locked ? 30 : 0), y + 42, 33, ice, 360);
    icon(p, 'sys', done ? 7 : 0, x - 88, y + 103, 76, locked ? .6 : 1);
    p.ink(done ? '已领取' : '×' + arenaPrize, x + 40, y + 99, 44, done ? '#b9ff87' : locked ? ice : yellow, 204);
  }
  if (length === 3) p.ink(upgraded ?
    a.phase === 'loss' ? '本轮仍是三场，免费重开进六场' : '本轮仍是三场，下轮进入六场冠军赛' :
    '通关星辉岛，解锁六场冠军赛', 450, y + 190, 31, ice, 787);
}

export class ArenaScreen {
  visible = false;
  private selected = -1;
  private confirm: false | 'end' | 'restart' = false;
  private inspect = -1;
  private shown: ArenaSave | null = null;
  private since = 0;
  private blockedUntil = 0;
  // A held button captures its press-time Paint. Guard from the latest draw at release.
  private lastDraw = 0;
  private entryArea?: Pick<Button, 'x' | 'y' | 'w' | 'h'>;
  dismissConfirm() {
    if (!this.visible || !this.confirm) return false;
    this.confirm = false;
    return true;
  }
  open(source?: Button) {
    this.visible = true;
    this.shown = null;
    this.entryArea = source ? { x: source.x, y: source.y, w: source.w, h: source.h } : undefined;
  }
  pending(s: ScreenState) {
    const a = s.islands.arena;
    return running(a) && a.week >= arenaWeek();
  }
  entry(p: Paint, s: ScreenState, enter: (source: Button) => void) {
    const down = p.hit(706, 8, 172, 148, () => enter(trigger));
    const trigger = p.targets[p.targets.length - 1];
    p.shiftY(down ? 5 : 0, () => {
      icon(p, 'trophy', 5, 791, 61, 111);
      const pending = this.pending(s);
      p.ink(pending ? s.islands.arena.phase === 'pick' ? '擂台选卡' : '继续擂台' : '冠军擂台',
        791, 126, 33, yellow, 178);
      if (!arenaLength(s.islands)) icon(p, 'sys', 8, 845, 63, 52);
      else if (pending) p.circle(837, 31, 13, '#ff3545', white, 4);
    });
  }
  draw(p: Paint, s: ScreenState, act: Command, back: () => void) {
    this.lastDraw = p.now;
    const a = openArena(s), run = nextArena(s, a), rival = arenaRival(run);
    const locked = !run.length, failed = a.phase === 'loss', pick = a.phase === 'pick';
    const [title, event] = themes[a.week % themes.length];
    const leftMs = weekEnds(a.week) - Date.now(), closing = leftMs <= closingWindow;
    // Pointer-up can still dispatch a button captured before Monday's redraw.
    const current = () => this.visible && this.shown === a && s.mode === 'home' &&
      s.islands.arena === a && arenaWeek() <= a.week;
    if (a !== this.shown) {
      if (this.shown) this.entryArea = undefined;
      else if (!this.entryArea && s.score?.[s.lastWin] === 3) {
        // The match result's Return button overlaps both the next start and swap actions.
        this.entryArea = { x: 112, y: 1422 + p.edge * .72, w: 676, h: 133 };
      }
      if (this.shown && a.week !== this.shown.week) this.blockedUntil = p.now + 350;
      this.shown = a;
      this.since = p.now;
      this.selected = this.inspect = -1;
      this.confirm = false;
    }
    const { left, top, width, height } = p.view, e = p.edge;
    const age = p.motion ? p.now - this.since : 1000;
    const lift = 19 * Math.max(0, 1 - age / 230) ** 3;
    p.image('m1Horizon' + rival, left, top, width, height);
    p.fillScreen(p.grad(0, top, 0, top + height, '#021e62dc', '#0525693f', '#021b48f9'));
    p.shiftY(-e, () => {
      p.backButton(() => { if (!this.dismissConfirm()) back(); });
      p.actionText('冠军擂台', 450, 83, 68, 500);
      if (running(a) && !this.confirm && !s.islandDirty)
        p.button(691, 34, 175, 100, '结束本轮', () => { if (current()) this.confirm = 'end'; }, 'dark', 31);
    });
    const footer = 1413 + e * 0.83;
    if (this.confirm) {
      const restart = this.confirm === 'restart';
      const upgrade = a.length === 3 && arenaLength(s.islands) === 6;
      icon(p, 'trophy', 5, 450, 555, 392);
      p.ink(restart ? '用' + s.names[s.hero] + '从第一场重开？' : '结束本轮？', 450, 864, 68, yellow, 740);
      p.ink(upgrade ? (restart ? '转入六场冠军赛，本轮能力清除' : '清除本轮能力，下轮可挑战六场') :
        closing ? '将清除本轮能力，已领奖励保留' : '将清除本轮能力，保留本周胜场和奖励',
        450, 978, 38, white, 808);
      if (closing) p.ink(remaining(leftMs) + ' · 跨周不计胜场', 450, 1062, 36, yellow, 808);
      else if (upgrade) {
        if (a.wins >= 3) p.ink('本周三胜奖已领取', 450, 1062, 36, yellow, 808);
        else {
          const x = a.wins ? 655 : 548;
          const progress = a.wins ? '本周 ' + a.wins + ' 胜保留 · 再赢 ' + (3 - a.wins) : '本周赢满 3';
          p.ink(progress + ' 场领', 370, 1062, 36, white, 498);
          icon(p, 'sys', 0, x, 1064, 72);
          p.ink('×' + arenaPrize, x + 79, 1062, 40, yellow, 105);
        }
      }
      p.button(43, footer, 395, 137, restart ? '免费重开' : '结束本轮', () => {
        if (p.now < this.blockedUntil || !current() ||
          this.confirm !== (restart ? 'restart' : 'end') || !retire(s, a)) return;
        if (restart) act('arena', arenaSlot(nextArena(s)));
        else this.open(endButton); // Same thumb position would start a new run or switch players.
      }, 'blue', 49);
      const endButton = p.targets[p.targets.length - 1];
      p.button(462, footer, 395, 137, restart ? '取消重开' : '保留本轮', () => {
        // This footer sits on top of start, restore or revive. Back is elsewhere.
        if (current() && this.dismissConfirm()) this.blockedUntil = this.lastDraw + 350;
      }, 'gold', 49);
      return;
    }
    if (pick) {
      const round = arenaRound(a.length, a.stage);
      p.ink(round === '晋级赛' ? '晋级！选一项能力' : round + ' · 选一项能力',
        450, 264 - e * .72, 64, yellow, 786);
      p.ink(s.names[a.hero] + '带队 · ' + (closing ? remaining(leftMs) + ' · 跨周不计胜场' :
        '能力仅本轮有效 · 本周可续选'), 450, 355 - e * .5, 36, closing ? yellow : white, 750);
      const options = choices(a);
      for (const [i, id] of options.entries()) {
        const [name, detail, sprite] = cards[id], active = this.selected === id;
        const y = 442 + i * 276 + (i - 1) * e * .3 + lift;
        const down = p.hit(62, y, 776, 236, () => { if (current()) this.selected = id; });
        p.shiftY(down ? 5 : 0, () => {
          p.panel(62, y + 11, 776, 236, 44, deep, '#03112d', 7);
          p.panel(62, y, 776, 236, 44, p.grad(0, y, 0, y + 236, '#ffffff', active ? '#fff4ae' : '#bbebff'),
            active ? yellow : '#6ebfff', active ? 10 : 5);
          mark(p, sprite, 177, y + 116, 172);
          p.text(name, 294, y + 76, 53, deep, 418, 'left', 900);
          p.text(detail, 294, y + 161, 34, '#164582', 506, 'left', 800);
          if (active) icon(p, 'sys', 7, 763, y + 60, 85);
        });
      }
      const id = this.selected;
      const toGo = a.length - a.stage;
      const goalLine = '再赢 ' + toGo + ' 场' + (a.length === 3 ? '通关' : '夺冠');
      const nextY = 1311 + e * .5;
      if (a.wins > 0 && a.wins < 3 && toGo > 1) {
        p.ink('下场 ' + s.names[rival] + ' · 本周再赢 ' + (3 - a.wins) + ' 场领', 365, nextY, 38, white, 558);
        icon(p, 'sys', 0, 673, nextY + 2, 76);
        p.ink('×' + arenaPrize, 757, nextY, 41, yellow, 105);
      } else p.ink((toGo === 1 ? '决赛对手 ' : '下场对手 ') + s.names[rival] + ' · ' + goalLine,
        450, nextY, 38, white, 750);
      p.button(103, footer, 694, 137, id < 0 ? '请点选一项' : '确认 · ' + cards[id][0],
        () => {
          // The start button occupies the same spot on the next screen.
          if (id >= 0 && current() && pickCard(s, a, id)) this.blockedUntil = this.lastDraw + 350;
        }, id < 0 ? 'dark' : 'gold', 54);
    } else {
      const winner = a.phase === 'won', out = a.phase === 'out';
      const round = arenaRound(a.length, a.stage);
      p.ink(locked ? '挑战冠军之路' : failed ?
        (round === '晋级赛' ? '第 ' + (a.stage + 1) + ' 场' : round) + '惜败' :
        winner ? a.length === 3 ? (run.length === 6 ? s.names[a.hero] + ' · ' : '') + '体验赛通关！' : s.names[a.hero] + '夺冠！' :
        out ? '本轮结束 · 赢下 ' + a.stage + ' 场' : a.phase === 'expired' ? '上周已结束 · 新赛开幕' :
        a.phase === 'ready' ? title + ' · ' + round : title,
        450, 207 - e * .87, 57, yellow, 815);
      p.ink(remaining(leftMs) + (closing && !locked ? '   ·   跨周不计胜场' : '   ·   最佳 ' + a.best + ' 胜'),
        450, 281 - e * .76, 33, closing && !locked ? yellow : white, 767);
      const y = 815 + e * .23 + lift;
      if (winner || locked) icon(p, 'trophy', 5, 450, y - 265 - e * .35, 460 + e * .65);
      else {
        const h = 455 + e * .88;
        const bob = p.motion ? Math.sin(age / 440) * 6 : 0;
        if (!p.athlete(rival, 450, y - 28 + bob, h)) p.avatar(rival, 205, y - 501, 490);
      }
      p.fillScreen(p.grad(0, y - 101, 0, y + 324, '#02184300', '#022050ea', '#071842fa'));
      if (locked) {
        p.ink('通关冰晶岛后开启', 450, y + 50, 55, yellow, 756);
        p.ink('每场抢 3 分，晋级后挑选新能力', 450, y + 150, 38, white, 808);
        prizes(p, a, 3, y + 267);
        p.button(116, footer, 668, 137, '返回海图', back, 'gold', 54);
        return;
      }
      const gap = run.length === 6 ? 126 : 157;
      for (let i = 0; i < run.length; i++) {
        const x = 450 + (i - (run.length - 1) / 2) * gap;
        const selected = i === run.stage;
        if (i) p.rect(x - gap + 30, y - 4, gap - 60, 9, i <= run.stage ? yellow : '#90caff');
        p.circle(x, y, selected ? 59 : 48, deep, selected ? yellow : '#0c336b', selected ? 9 : 4);
        p.face(arenaRival(run, i), x, y, selected ? 104 : 86, '#4da4ff');
        if (i < run.stage) icon(p, 'sys', 7, x, y + 11, 86);
      }
      mark(p, eventMark(event), 132, y + 133, 88);
      p.ink('对手 ' + s.names[rival] + '   ·   ' + s.events[event][0] + '   ·   抢 3 分', 501,
        y + 129, 38, white, 634);
      const challenger = nextChallenger(s, a);
      if (a.skills.length) {
        for (const [i, skill] of a.skills.entries()) {
          const x = 450 + (i - (a.skills.length - 1) / 2) * 138;
          if (this.inspect === skill) p.circle(x, y + 227, 54, yellow);
          mark(p, cards[skill][2], x, y + 227, 107);
          p.hit(x - 61, y + 170, 122, 115, () => {
            if (current()) this.inspect = this.inspect === skill ? -1 : skill;
          });
        }
      } else p.ink(goal(s, a, challenger), 450, y + 226, 34, ice, 788);
      prizes(p, a, run.length, y + 295, arenaLength(s.islands) === 6);
      const mismatch = run.hero !== s.hero;
      const available = failed ? offerLabel(s, 'revive') : '';
      const offer = !mismatch && available;
      const canReturn = mismatch && canField(s, a.hero) && !s.islandDirty;
      const splitFooter = offer || (canReturn && available);
      const restore = () => {
        if (p.now < this.blockedUntil || !canReturn || !current() || s.islandDirty || !canField(s, a.hero)) return;
        this.blockedUntil = this.lastDraw + 350;
        act('hero', a.hero);
      };
      const hint = mismatch && (!failed || available) ?
        !canReturn ? '本轮球员暂不可用，可结束本轮' :
          failed ? '换回' + s.names[a.hero] + '后可复活' + (a.length === 3 && arenaLength(s.islands) === 6 ? '' : '，或免费重开') :
          '本轮由' + s.names[a.hero] + '带队，换回后可继续' :
        this.inspect >= 0 ? cards[this.inspect][0] + ' · ' + cards[this.inspect][1] :
        failed ? offer ? '复活保留能力，每轮一次 · 今日共享剩余 ' + offersLeft(s.islands, 'revive') + ' 次' :
          offersLeft(s.islands, 'revive') ? '复活暂不可用 · 可免费重开' : '今日激励已用完 · 可免费重开' :
        a.revived ? a.stage === 5 ? '本轮已复活 · 回击先回中，见圈就动 · 退赛算负' :
          '本轮已复活 · 退赛算负' : a.phase === 'ready' && a.stage === 5 ?
          '赛间可离开 · 回击先回中，见圈就动 · 开赛后退出算负' : a.phase === 'ready' ?
          '赛间可离开，开赛后退出或关闭游戏算负' : '暂停可继续，开赛后退出或关闭游戏算负';
      p.ink(hint, 450, footer - 47, 32, white, 824);
      if (failed) {
        if (s.islandDirty) p.button(45, footer, 810, 137, '返回海图', back, 'blue', 48);
        else p.button(45, footer, splitFooter ? 347 : 810, 137, '免费重开', () => {
          if ((!splitFooter && p.now < this.blockedUntil) || !current()) return;
          this.confirm = 'restart';
          this.blockedUntil = this.lastDraw + 350;
        }, 'gold', 48);
        if (canReturn && available) p.button(418, footer, 437, 137, '换回' + s.names[a.hero], restore, 'blue', 48);
        else if (offer && !s.islandDirty) p.button(418, footer, 437, 137, offer, () => {
          if (p.now < this.blockedUntil || p.now - this.since < 350 || !current() || s.hero !== a.hero) return;
          void runOffer(s, 'revive', () => revive(s, a)).then(ok => {
            if (ok && this.visible && s.mode === 'home') act('arena', arenaSlot(s.islands.arena));
          });
        }, 'blue', 48);
      } else if (canReturn) p.button(103, footer, 694, 137, '换回' + s.names[a.hero], restore, 'gold', 50);
      else if (mismatch) p.button(103, footer, 694, 137, '返回海图', back, 'blue', 50);
      else {
        const swap = challenger >= 0;
        if (swap) {
          const down = p.hit(45, footer, 347, 137, () => {
            if (p.now < this.blockedUntil || !current() || run.hero !== s.hero ||
              nextChallenger(s, a) !== challenger) return;
            this.blockedUntil = this.lastDraw + 350;
            act('hero', challenger);
          });
          const top = footer + (down ? 7 : 0);
          p.keyFace(45, top, 347, down ? 130 : 137, '#46caff', '#0674f4', '#053caa', down);
          p.face(challenger, 114, top + 62, 93, '#4da4ff');
          p.actionText('换' + s.names[challenger], 265, top + 62, 49, 186);
        }
        p.button(swap ? 418 : 103, footer, swap ? 437 : 694, 137,
          a.phase === 'ready' ? '开始第 ' + (run.stage + 1) + ' 场' :
            run.length === 3 ? '体验三场擂台' : swap ? s.names[s.hero] + '再战' : '挑战六场擂台', () => {
            if (p.now >= this.blockedUntil && current() && run.hero === s.hero) act('arena', arenaSlot(run));
          }, 'gold', swap ? 47 : 52, 100);
      }
    }
    const warning = s.islandDirty ? '暂时无法保存，请稍候' : sponsor.message;
    if (warning) {
      p.panel(91, footer - 88, 718, 76, 34, deep);
      p.ink(warning, 450, footer - 50, 32, yellow, 689);
    }
    if (this.entryArea && p.now - this.since < 240) {
      const { x, y, w, h } = this.entryArea;
      p.hit(x, y, w, h, () => {});
    } else this.entryArea = undefined;
  }
}
