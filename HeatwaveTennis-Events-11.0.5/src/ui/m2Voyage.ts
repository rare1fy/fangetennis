import { courtHint, courtLabel, type CourtKind } from '../core/m2Court';
import { voyageBoard, openVoyage, ignoreEncounter, seasonDay, type VoyageKind } from '../core/m2Voyage';
import { mark } from './bookArt';
import { ArenaScreen } from './m3Arena';
import { icon, ui } from './m1Style';
import { type Paint, white, yellow } from './paint';
import type { ScreenState, Command, Button } from './types';

const tabs: VoyageKind[] = ['special', 'encounter', 'revenge'];
const titles = { special: '每日挑战', encounter: '海上奇遇', revenge: '馆主复仇' };
const sprites: Record<CourtKind, number> = { lava: 10, boost: 5, ice: 33, wind: 39, phantom: 40, star: 41 };
const lines = [
  '脚下冒烟啦！这回可不是我的球拍。',
  '追不上？借你一道闪电，记得还我！',
  '球场刚打过蜡。好吧，是结冰了。',
  '风把我的帽子吹跑了。小心你的球！',
  '两个球？放心，计分员只认一个。',
  '我数到三，看看谁先变成流星！',
];
const navy = '#061838';
const entryGuardMs = 240;

// Measure with the same family used by Paint so the whole icon/label pair
// stays centered for short hints, dual mechanics and numeric reward amounts.
function iconCenter(p: Paint, text: string, size: number, max: number, iconWidth: number, outlined=false) {
  const g=p.g;
  g.save();
  g.font='900 '+size+(outlined?'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif':'px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif');
  const width=Math.min(max,g.measureText?.(text)?.width ?? max);
  g.restore();
  return 450-(width+iconWidth)/2;
}

function tabIcon(p: Paint, kind: VoyageKind, x: number, y: number, size: number) {
  if (kind === 'encounter') icon(p, 'goods', 1, x, y, size);
  else mark(p, kind === 'special' ? 29 : 4, x, y, size);
}

export class SeaChallenges {
  private arena = new ArenaScreen();
  showArena(source?: Button) {
    this.active ??= 'special';
    this.arena.open(source);
  }
  active: VoyageKind | null = null;
  private since?: number;
  private error = '';
  private entryArea?: Pick<Button, 'x' | 'y' | 'w' | 'h'>;
  show(kind: VoyageKind, source?: Button) {
    this.entryArea = source && { x:source.x, y:source.y, w:source.w, h:source.h };
    this.active = kind;
    this.since = undefined;
    this.error = '';
  }
  back() {
    if (!this.arena.dismissConfirm()) this.close();
  }
  close() {
    this.entryArea = undefined;
    this.arena.visible = false;
    this.active = null;
  }
  available(s: ScreenState, stage: boolean) {
    const board = voyageBoard(s.islands);
    if (board.encounter) return true;
    if (!stage) return !!board.special || !!board.count;
    return board.special?.claimed === false || board.revenge?.claimed === false;
  }
  entry(p: Paint, s: ScreenState, x: number, y: number, portrait?: () => void) {
    const board = voyageBoard(s.islands);
    const surprise = !!board.encounter;
    const kind = surprise || !board.special ? 'encounter' : !board.special.claimed ? 'special' :
      board.revenge && !board.revenge.claimed ? 'revenge' : 'special';
    const unclaimed = board[kind]?.claimed === false;
    const label = surprise ? '奇遇' : !unclaimed ? '挑战' : kind === 'special' ? '每日' : '复仇';
    const down = p.hit(x - 78, y - 77, 156, 152, () => this.show(kind, trigger));
    // The map and stage apply different safe-area and entrance offsets.
    const trigger = p.targets[p.targets.length - 1];
    if (portrait && !surprise) {
      p.shiftY(down ? 5 : 0, () => {
        portrait();
        p.panel(x - 53, y + 30, 106, 45, 20, '#102659', '#a4dcff', 3);
        p.ink(label, x, y + 52, 32, yellow, 96);
        icon(p, 'sys', 0, x + 45, y - 45, 54);
      });
      return;
    }
    p.shiftY(down ? 5 : 0, () => {
      p.panel(x - 66, y - 60, 132, 126, 34, '#122558', navy, 6);
      p.panel(x - 66, y - 67, 132, 122, 34, p.grad(0, y - 65, 0, y + 51,
        surprise ? '#fff9a3' : '#ffffff', surprise ? '#ffae2b' : '#bee2ff'), surprise ? '#fff79b' : '#7baef2', 4);
      const pending = surprise || this.arena.pending(s);
      const badge = !pending && !!board[kind];
      tabIcon(p, kind, badge ? x - 6 : x, y - 24, surprise ? 112 : badge ? 88 : 100);
      if (surprise) p.panel(x-55,y+8,110,45,19,'#082258');
      p.ink(label, x, y + 30, surprise ? 38 : 36, white, 114);
      if (pending) p.circle(x + 55, y - 57, 16, '#ff2652', white, 4);
      else if (badge) icon(p, 'sys', unclaimed ? 0 : 7, x + 54, y - 55, 48);
    });
  }
  draw(p: Paint, s: ScreenState, act: Command, back: () => void) {
    if (this.arena.visible) return this.arena.draw(p, s, act, back);
    const board = openVoyage(s);
    const active = this.active, card = board[active];
    const rollback = board.day > seasonDay();
    const rival = card?.rival ?? (active === 'revenge' ? 4 : 1);
    const { left, top, width, height } = p.view;
    const atlas = p.art.voyageScenes;
    if (atlas && 'width' in atlas) {
      // Keep each location's horizon and floor aligned with the player.
      const column = Number(atlas.width) / tabs.length;
      const w = Math.max(width, height * .49);
      p.g.drawImage(atlas, column * tabs.indexOf(active) + 1, Number(atlas.height) * .10, column - 2, Number(atlas.height) * .90,
        left + (width - w) / 2, top, w, height);
    } else p.image('m1Horizon0', left, top, width, height);
    p.fillScreen(p.grad(0, top, 0, top + height, '#00236fc9', '#051e4900', '#001745de'));
    // Mini-game frame times can be negative after a system clock change.
    if (this.since === undefined) this.since = p.now;
    else if (p.now < this.since) this.since = p.now - entryGuardMs;
    const age = p.motion ? p.now - this.since : 1000;
    const rise = 1 - Math.max(0, 1 - age / 230) ** 3;
    p.shiftY(-p.edge, () => {
      p.backButton(back);
      p.actionText('海上挑战', 450, 83, ui.title, 472);
      this.arena.entry(p, s, source => this.showArena(source));
      tabs.forEach((kind, i) => {
        const x = 31 + 283 * i, lit = active === kind;
        p.button(x, 175, 270, 113, '', () => this.show(kind), lit ? 'gold' : 'dark');
        tabIcon(p, kind, x + 53, 224, 87);
        p.ink(titles[kind], x + 171, 225, 36, white, 158);
        if (!board[kind] && kind !== 'encounter') icon(p, 'sys', 8, x + 243, 184, 48);
        if (board[kind]?.claimed) icon(p, 'sys', 7, x + 243, 184, 54);
        else if (!lit && kind !== 'encounter' && board[kind]) icon(p, 'sys', 0, x + 243, 184, 54);
        if (kind === 'encounter' && card !== board.encounter && board.encounter)
          p.circle(x + 243, 184, 16, '#ff2f41', white, 4);
      });
    });
    const y = 1038 + p.edge * 0.45;
    const title = card ? active === 'revenge' ? s.names[rival] + '的战书' : card.title :
      active === 'encounter' ? '海上寻踪' : titles[active];
    p.ink(title, 450, 395 - p.edge * .64, 72, yellow, 788);
    const h = 553 + p.edge * .79 + 34 * rise;
    const bob = p.motion ? Math.sin(age / 430) * 5 : 0;
    p.g.beginPath();
    p.g.ellipse(450, y - 24, 176, 20, 0, 0, Math.PI * 2);
    p.finish('#15165552');
    if (!p.athlete(rival, 450, y - 17 + bob, h - 26)) p.avatar(rival, 200, y - 475, 500);
    p.panel(34, y + 9, 832, 345, 42, '#041436', navy, 7);
    p.panel(34, y, 832, 340, 42, p.grad(0, y, 0, y + 340, '#224f9c', '#081739'), '#84d9ff', 5);
    if (card) {
      p.ink('对手  ' + s.names[rival] + '   ·   ' + card.length + ' 分制' + (card.kinds.length > 1 ? '   ·   按分交替' : ''), 450, y + 48, 41, white, 738);
      const dual = card.kinds.length > 1;
      p.panel(59, y + 90, 782, 151, 28, p.grad(0, y + 90, 0, y + 241, '#f6feff', '#cbeaff'));
      if (!dual) {
        let hint = lines[rival];
        if (active === 'encounter') {
          const prefix = (rollback ? '本期 ' : '今日 ') + board.count + '/3 · ';
          hint = prefix + (board.remaining
            ? '再打 ' + board.remaining + ' 场主线就错过这次啦！'
            : rollback ? '最后一场，别让我白跑呀！' : '午夜我就溜啦，来一场？');
        }
        const urgent = active === 'encounter' && board.remaining === 1;
        p.text(hint, 450, y + 130, 32, urgent ? '#a9380c' : '#14489b', 734);
      }
      card.kinds.forEach((kind, i) => {
        const cy = y + (dual ? 129 + i * 69 : 194);
        const text=(dual ? (i ? '再' : '先') + ' · ' : '') + courtHint(kind);
        const x=iconCenter(p,text,34,648,76);
        if (kind === 'star') icon(p, 'sys', 1, x+31, cy, 56);
        else mark(p, sprites[kind], x+31, cy, 63);
        p.text(text, 488, cy, 34, navy, 648, 'center', 900);
      });
      const gift = card.claimed ? (rollback ? '时间回拨 · 首胜记录保留' : '今日首胜已领 · 可继续练习') :
        (active === 'encounter' ? '本次获胜' : rollback ? '本期首胜' : '今日首胜') + '  冠军网球 ×' + card.balls + (card.ticket ? '  + 贴纸抽取券' : '');
      const showBall=!card.claimed && !this.error;
      if (showBall) icon(p, 'sys', 0, iconCenter(p,gift,37,675,96,true)+40, y+290, 80);
      p.ink(this.error || gift, showBall ? 498 : 450, y+290, 37, yellow, 675);
      const fy = 1421 + p.edge * .82;
      if (active === 'encounter') p.button(38, fy, 255, 133, '略过', () => {
        if (ignoreEncounter(s, card.slot)) back();
        else this.error = '状态变化，请重试';
      }, 'blue', 46);
      p.button(active === 'encounter' ? 315 : 91, fy, active === 'encounter' ? 547 : 718, 133,
        card.claimed ? '再练一场' : '开始挑战', () => {
          if (voyageBoard(s.islands)[active]?.slot === card.slot) act(active, card.slot);
        }, 'gold', 57, 100);
    } else {
      let message: string;
      if (active === 'encounter') {
        message = board.remaining ? '再完成 ' + board.remaining + ' 场主线比赛，发现新奇遇' :
          rollback ? '时间回拨 · 本期奇遇已结束' : '今天的奇遇已结束，明天再来';
      } else {
        const gyms = active === 'special' ? 2 : 5;
        let stagesLeft = 0;
        for (let i = 0; i < gyms; i++) stagesLeft += 10 - s.islands.cleared[i];
        message = '再过 ' + stagesLeft + ' 关 · 通关' + (active === 'special' ? '雷霆岛' : '幻影岛') + '后开启';
      }
      tabIcon(p, active, 450, y + 87, 129);
      p.ink(message, 450, y + 192, 43, white, 754);
      p.ink(active === 'encounter' ? '主线胜负、重赛都算 · 每天最多 3 次' :
        active === 'special' ? '每天一种球场规则' : '两种球场规则按分交替', 450, y + 267, 34, '#96e8ff', 726);
      p.button(91, 1421 + p.edge * .82, 718, 133, '返回', back, 'gold', 55);
    }
    // The next screen puts Start or Arena under the thumb that opened it.
    // Cover only that old hit area, including when motion is disabled.
    if (this.entryArea && p.now - this.since < entryGuardMs) {
      const { x, y, w, h } = this.entryArea;
      p.hit(x, y, w, h, () => {});
    } else this.entryArea = undefined;
  }
}

export function courtBrief(kinds: readonly CourtKind[]) {
  return !kinds.length ? '' : kinds.length === 1 ? courtHint(kinds[0]) : kinds.length === 2
    ? kinds.map(courtLabel).join(' · ') + ' 按分交替' : '场内挑战每分轮换';
}
