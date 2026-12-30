import {
  choices,
  claimRoute,
  daysOpen,
  prizeBalls,
  prizeName,
  prizeSteps,
  type Step,
  type Track,
} from '../core/passport';
import { gearEffects, gearSet, itemTechnique } from '../equipment/gear';
import { rawGear, burst } from '../equipment/showcase';
import { icon } from './m1Style';
import { Paint, white, yellow } from './paint';
import type { ScreenState } from './types';

const ink = '#071941',
  ice = '#bcf6ff';
export class PassportView {
  private track: Track = 'week';
  private index = 0;
  private look = 0;
  private previews: number[][][] = [];
  private previewKey = '';
  private receipt?: { items: number[]; time: number; shards: number };
  private error = false;
  start(s: ScreenState, track: Track) {
    this.track = track;
    const rows = prizeSteps(s.islands, track);
    this.previewKey = '';
    const target =
      rows.find((r) => r.ready && !r.taken) ?? rows.find((r) => !r.taken) ?? rows[rows.length - 1];
    this.choose(rows.indexOf(target));
  }
  private choose(i: number) {
    this.index = i;
    this.look = 0;
    this.receipt = undefined;
    this.error = false;
  }
  private node(p: Paint, r: Step, i: number, n: number, items: number[]) {
    const week = n === 7,
      gap = week ? 116 : 185,
      x = 450 + (i - (n - 1) / 2) * gap;
    const active = this.index === i,
      color = r.taken ? '#67ffc5' : r.ready ? yellow : r.open ? ice : '#b6cce5';
    const y = 1058;
    const w = week ? 94 : 141;
    p.panel(x - w / 2, y - 55, w, 103, 23, ink, ink, 8);
    p.panel(
      x - w / 2,
      y - 61,
      w,
      100,
      23,
      p.grad(x, y - 61, x, y + 39, ...(active ? ['#fff9ac', '#ffa227'] : ['#4c92df', '#153975'])),
      active ? '#fffba1' : '#80beff',
      active ? 6 : 3,
    );
    if (r.taken && !items.length) icon(p, 'sys', 7, x, y - 12, 76);
    else if (!items.length) icon(p, 'sys', 0, x, y - 12, 80);
    else if (r.part === 3) {
      rawGear(p, items[0], x - 13, y - 22, 73);
      rawGear(p, items[2], x + 10, y + 5, 60);
    } else rawGear(p, items[0], x, y - 12, 85);
    if (active)
      p.shape(
        [
          [x - 17, y - 88],
          [x + 17, y - 88],
          [x, y - 69],
        ],
        yellow,
        ink,
        4,
      );
    if (r.taken ? items.length > 0 : r.ready || !r.open)
      icon(p, 'sys', r.taken ? 7 : r.ready ? 6 : 8, x + w * 0.37, y + 23, 53);
    p.ink(
      week ? '第' + (i + 1) + '天' : r.title,
      x,
      y + 89,
      week ? 29 : 31,
      active ? yellow : color,
      gap - 5,
    );
    p.hit(x - gap / 2 + 2, y - 73, gap - 4, 185, () => this.choose(i));
  }
  draw(p: Paint, s: ScreenState, back: () => void, go: () => void, wear: (id: number) => void) {
    const week = this.track === 'week',
      rows = prizeSteps(s.islands, this.track);
    const r = rows[this.index],
      receipt = this.receipt;
    // A nested trip to the map can add gear or change the wish before returning.
    const key = [this.track, s.islands.passport.claimed, s.islands.m1.wish, ...s.gear.owned].join(',');
    if (key !== this.previewKey) {
      this.previews = rows.map((row) => (row.taken ? [] : choices(s, row)));
      this.previewKey = key;
    }
    const options = this.previews[this.index] ?? [];
    const items = receipt?.items ?? (options.length ? options[this.look % options.length] : []);
    const balls = prizeBalls(r, items),
      set = items.length === 3;
    const { left, top, width, height } = p.view;
    p.image(week ? 'm1Horizon0' : 'm1Horizon5', left, top, width, height);
    p.fillScreen(p.grad(0, top, 0, top + height, '#00296dbd', '#00326210', '#002352ea'));
    p.shiftY(-p.edge, () => {
      p.backButton(back);
      p.actionText(week ? '七日航线' : this.track === 'cups' ? '主岛夺杯礼' : '精英夺杯礼', 450, 86, 67, 565);
      p.veil(15, 168, 870, 80);
      p.ink(
        week
          ? !s.islands.passport.start
            ? '首场道馆赛结束起算 · 第七天选史诗套装'
            : '每天开放一站 · 错过可补做 · 第七天选史诗套装'
          : '夺杯永久加成 · 木 / 银 / 金箱多 1 / 2 / 4 球，满星翻倍',
        450,
        207,
        34,
        white,
        797,
      );
    });
    const y = 489 - p.edge * 0.12;
    const age = receipt ? p.now - receipt.time : p.now;
    burst(p, 450, y, receipt ? 452 : 356, set ? '#ff9efb' : '#ffe777', age);
    const bob = p.motion ? Math.sin(p.now / 430) * 7 : 0;
    const show = receipt || !r.taken;
    if (show && items.length) {
      items.forEach((id, k) =>
        rawGear(
          p,
          id,
          450 + (set ? (k - 1) * 195 : 0),
          y + bob + (set && k === 1 ? -32 : 0),
          set ? 202 : 316,
        ),
      );
      if (!r.taken && options.length > 1) {
        for (const d of [-1, 1])
          p.button(
            d < 0 ? 24 : 775,
            y - 52,
            101,
            105,
            d < 0 ? '‹' : '›',
            () => {
              this.look = (this.look + d + options.length) % options.length;
            },
            'blue',
            68,
          );
        p.ink('自选 ' + ((this.look % options.length) + 1) + '/' + options.length, 450, y + 178, 31, white);
      }
    } else icon(p, 'sys', show ? 0 : 7, 450, y + bob, 255);
    const title = receipt ? '获得 ' + prizeName(r, items) : r.taken ? '奖励已领取' : prizeName(r, items);
    const desc = set
      ? '3 件套 · ' + gearEffects[gearSet(items[0])][1]
      : items.length
        ? itemTechnique(items[0])
        : '可在冠军商店兑换外观';
    p.shiftY(p.edge * 0.5, () => {
      p.panel(43, 724, 814, 638, 49, ink, ink, 8);
      p.panel(43, 711, 814, 636, 49, p.grad(0, 711, 0, 1347, '#135797', '#092055', '#071735'), '#98deff', 5);
      p.shape(
        [
          [76, 701],
          [842, 701],
          [813, 788],
          [51, 788],
        ],
        p.grad(0, 701, 0, 788, '#467bff', '#223abc'),
        ink,
        7,
      );
      p.ink(title, 450, 744, 45, yellow, 689);
      if (show) {
        icon(p, 'sys', 0, 321, 842, 76);
        p.ink('冠军网球 ×' + balls, 497, 841, 39, white, 285);
        p.text(receipt?.shards ? '重复装备转为 ' + receipt.shards + ' 碎片' : desc, 450, 916, 32, ice, 742);
      } else {
        p.ink('已收入背包', 450, 843, 41, '#9affc8');
        p.text('选择其他节点，查看下一份奖励', 450, 914, 33, ice);
      }
      rows.forEach((row, i) =>
        this.node(p, row, i, rows.length, i === this.index ? items : this.previews[i]?.[0] ?? []),
      );
      p.panel(78, 1195, 744, 114, 26, p.grad(0, 1195, 0, 1309, white, '#c4eaff'));
      const backup = r.backup >= 0 && !r.taken && r.open;
      p.text(r.task, 389, backup ? 1230 : 1251, 38, ink, 534);
      if (backup) p.text('或完成 4 场道馆赛  ' + r.backup + '/4', 389, 1278, 30, '#2457a5', 532);
      p.text(
        r.taken ? '已领' : r.ready ? '达成' : !r.open ? '未开放' : r.value + '/' + r.goal,
        721,
        1251,
        40,
        r.ready ? '#087557' : '#234ca0',
        138,
      );
    });
    const foot = 1426 + p.edge * 0.8;
    const claim = r.ready && !r.taken,
      gear = receipt && items.length;
    const tag = this.error
      ? '保存失败，请重试'
      : !r.open
        ? '航线第 ' + (this.index + 1) + ' 天开放'
        : week && r.taken
          ? '已完成 ' + rows.filter((x) => x.taken).length + '/7 · 第 ' + daysOpen(s.islands.passport) + ' 天'
          : '';
    if (tag) p.ink(tag, 450, foot - 47, 32, white, 738);
    p.button(54, foot, 246, 119, '返回', back, 'blue', 45);
    const next = rows.findIndex((row) => row.ready && !row.taken);
    const equip =
      week &&
      !r.taken &&
      r.open &&
      !claim &&
      r.id === 4 &&
      !s.gear.slots[s.hero].some((id) => id >= 0) &&
      s.islands.offers.loan?.hero !== s.hero;
    p.button(
      320,
      foot,
      527,
      119,
      claim
        ? '领取奖励'
        : gear || equip
          ? '前往穿戴'
          : next >= 0
            ? '下一份奖励'
            : week
              ? '前往道馆'
              : '返回奖杯',
      () => {
        if (claim) {
          const old = s.gear.shards;
          this.error = !claimRoute(s, this.track, r.id, items[0] ?? -1);
          if (!this.error) {
            this.receipt = { items, time: p.now, shards: s.gear.shards - old };
          }
        } else if (gear || equip)
          wear(gear ? (items.find((id) => !s.gear.slots.some((a) => a.includes(id))) ?? items[0]) : -1);
        else if (next >= 0) this.choose(next);
        else if (week) go();
        else back();
      },
      'gold',
      49,
    );
  }
}
