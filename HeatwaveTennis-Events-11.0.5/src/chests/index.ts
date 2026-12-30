import {
  chestPayout, chestSeconds, chestClock, type Chest, skipChestWait, supplyChest,
  cupBalls,
  partyBalls,
  silverRemaining,
  silverPreview,
  upgradeSilverChest,
} from '../core/islandTour';
import { remaining } from '../core/m1Cosmetics';
import { unlockedPrize } from '../core/m1';
import { localDate } from '../core/m4Offers';
import { offerLabel, sponsor } from '../platform/rewarded';
import type { ScreenState } from '../ui/types';
import { icon, ui } from '../ui/m1Style';
import { navIcon } from '../ui/profileArt';
import { gearPrice, gearTier, gearTiers, gearSet, gearName, setLoadout } from '../equipment/gear';
import { GearShowcase, gearCell, rawGear } from '../equipment/showcase';
import type { Paint } from '../ui/paint';
import { action, OPEN_MS, REWARD_START } from './motion';
import { drawChest } from './stage';
export { drawChest, disposeChestStage } from './stage';
export interface ChestReward {
  id?: number;
  shards?: number;
  name: string;
  color?: string;
  icon?: (p: Paint, x: number, y: number, size: number) => void;
}
export interface ChestView {
  state?: ScreenState;
  resume?: () => void;
  slots: readonly number[];
  slot: number;
  tier: number;
  score?: readonly number[];
  stage?: string;
  open: (index: number) => readonly ChestReward[];
  close: () => void;
  drawIcon?: (p: Paint, index: number, x: number, y: number, size: number) => void;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const soft = (x: number) => 1 - (1 - clamp(x)) ** 3;
const TAU = 2 * Math.PI;
const accents = ['#fff', '#ffbc61', '#aaf3ff', '#ffdf28'];
const tiers = ['', '木质宝箱', '白银宝箱', '黄金宝箱'];
const outline = '#041337';

/** Both navigation buttons share this exact icon. Hit areas belong to their host page. */
export function drawChestEntry(p: Paint, x: number, y: number, size: number, count: number, drawTile = true, ready = true) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.scale(size / 128, size / 128);
  // The lobby already paints its slanted white side button.
  if (drawTile) {
    p.panel(-64, -59, 128, 123, 32, '#41689e61');
    p.panel(-64, -62, 128, 124, 32, '#b5c9ed');
    p.panel(-64, -64, 128, 120, 32, p.grad(0, -64, 0, 56, '#ffffff', '#ffffff', '#f0f5ff'));
  }
  navIcon(p, 'boxes', 0, drawTile ? -4 : 0, 110);
  if (count > 0) {
    p.circle(48, -48, 22, ready ? '#9e1441' : '#f32f44', '#fff', 4);
    if (ready) p.circle(48, -50, 20, p.grad(0, -66, 0, -36, '#ff8362', '#ff2b26', '#f01834'));
    p.text(count, 48, -51, 31, '#fff', 33, 'center', 900);
  }
  g.restore();
}

/** Non-interactive victory flourish. The caller has already deposited the chest. */
export function drawEarned(p: Paint, tier: number, x: number, y: number, size: number, elapsedMs: number) {
  if (tier < 1 || tier > 3 || elapsedMs < 0) return;
  const t = p.motion ? clamp(elapsedMs / 530) : 1;
  const g = p.g;
  const pop = soft(t) + Math.sin(t * Math.PI * 2) * 0.23 * (1 - t);
  const bounce = Math.sin(Math.PI * t);
  g.save();
  g.globalAlpha *= soft(t * 3);
  g.translate(x, y - size * (0.32 * (1 - t) - 0.11 * bounce));
  g.rotate(-0.12 * (1 - pop));
  g.scale(0.52 + 0.48 * pop + 0.12 * bounce, 0.52 + 0.48 * pop + 0.06 * bounce);
  halo(p, 0, 0, size * 0.7, accents[tier], 0.35 + 0.44 * bounce);
  drawChest(p, tier, -size / 2, -size / 2, size, t === 1 ? undefined : 0, -0.36 + 0.72 * (1 - pop));
  if (bounce > 0.001) {
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.6) * TAU) / 6;
      const r = size * (0.3 + 0.41 * t);
      star(p, Math.cos(a) * r, Math.sin(a) * r * 0.84, size * 0.09 * bounce, 4, '#fffdee');
    }
  }
  g.restore();
}

function star(p: Paint, x: number, y: number, size: number, n: number, fill: string, stroke?: string) {
  const points: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n,
      r = size * (i % 2 ? (n === 4 ? 0.24 : 0.55) : 1);
    points.push([x + r * Math.sin(a), y - r * Math.cos(a)]);
  }
  p.shape(points, fill, stroke, 3);
}

function halo(p: Paint, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha <= 0) return;
  const g = p.g,
    h = g.createRadialGradient(x, y, 0, x, y, r);
  g.save();
  g.globalAlpha *= clamp(alpha);
  h.addColorStop(0, '#ffffff');
  h.addColorStop(0.52, color);
  h.addColorStop(1, color + '00');
  p.circle(x, y, r, h);
  g.restore();
}

function chestBackdrop(p: Paint, t: number, tier: number, cy: number, opening: boolean) {
  p.backplate();
  const g = p.g;
  p.fillScreen(p.grad(0, 0, 0, 1600, '#034eb378', '#0056b751', '#0041a6c9', '#002574e9'));
  halo(p, 450, cy, 560, '#c3f5ff', 0.32);
  if (tier) halo(p, 450, cy, opening ? 392 : 465, accents[tier], opening ? 0.52 : 0.69);
  if (!p.motion || !tier || !opening) return;
  for (let i = 0; i < 28; i++) {
    const y = ((i * 397 + t * (0.136 + 0.024 * (i % 8))) % 1450) - 100;
    const x = ((i * 313) % 930) + Math.sin(i + t * 0.004) * 32;
    if (y > 795 || (x > 225 && x < 675)) continue;
    g.save();
    g.translate(x, y);
    g.rotate(i + t * 0.003);
    p.rect(-6, -8, 11, 11 + (i % 10), ['#ffec39', '#29ffda', '#ff5f9f', '#fff', '#98ff52'][i % 5]);
    g.restore();
  }
}

import { drawRibbon } from './ribbon';
export { drawRibbon } from './ribbon';
function header(p: Paint, tier: number, opening: boolean, time: number) {
  const g = p.g;
  g.save();
  const f = p.motion ? clamp(time / 328) : 1;
  const size = 0.86 * (1 - 0.115 * (1 - f) ** 3 + 0.045 * Math.sin(f * Math.PI));
  g.translate(450, 121 - 32 * (1 - f) ** 3);
  g.scale(size, size);
  g.rotate(-0.074);
  for (const s of [-1, 1]) {
    const x = 320 * s;
    star(p, x, 9, 39, 5, '#ffd72b', '#07173d');
    star(p, x, 4, 32, 5, '#ffda3e');
    star(p, x - 8, -4, 13, 4, '#fff9b4');
    p.shape(
      [
        [x + 20 * s, -29],
        [x + 46 * s, -69],
        [x + 57 * s, -58],
      ],
      '#ffe540',
    );
    p.shape(
      [
        [x + 35 * s, -19],
        [x + 68 * s, -40],
        [x + 72 * s, -28],
      ],
      '#ffed5d',
    );
  }
  g.transform(1, 0, -0.115, 1, 0, 0);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 ' + Math.round(ui.score / 0.86) + 'px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
  g.lineJoin = 'round';
  const title = opening ? '获得奖励!' : '我的宝箱';
  g.lineWidth = 26;
  g.strokeStyle = '#041030';
  g.strokeText(title, 0, 11, 544);
  g.strokeText(title, 0, 0, 544);
  g.fillStyle = p.grad(0, -70, 0, 68, '#fffca2', '#ffed42', '#ffce0a', '#ff9515');
  g.fillText(title, 0, 0, 544);
  g.restore();
  if (!opening) drawRibbon(p, tier ? tiers[tier] : '道馆获胜得宝箱', 450, 260, tier ? 495 : 655);
}

function preview(p: Paint, tier: number, t: number, enter: number, reveal: number) {
  const g = p.g;
  const active = reveal >= 0;
  const state = action(reveal);
  const { open, glow, lifted } = state;
  const idle = p.motion ? t : 0;
  const rise = soft(enter / 460);
  const breath = Math.sin(idle * 0.0033) * 10;
  // Compact devices need a gap between the closed lid and the header ribbon.
  const idleSize = 588 + 42 * Math.min(1, p.edge / 110);
  const scale = 0.85;
  const size = scale * (idleSize + 25 * Math.sin(rise * Math.PI)) * (0.68 + 0.32 * rise) * (1 - 0.3 * open);
  const cy = 522 + breath * (1 - open) + 26 * (1 - rise) - 34 * open;
  const orbit = -0.36 + 0.069 * Math.sin(idle * 0.0023);
  const yaw = orbit * (1 - open) - 0.082 * open + 0.45 * (1 - rise);
  const pop = clamp((reveal - 900) / 645);
  g.save();
  g.translate(450, cy + scale * (223 - 30 * open));
  g.scale(scale, scale * 0.125);
  halo(p, 0, 0, 337, accents[tier], 0.55);
  g.beginPath();
  g.ellipse(0, 0, 238 + breath, 202, 0, 0, TAU);
  p.finish('#001b5350');
  g.restore();
  if (glow > 0) halo(p, 450, cy, 487, '#fff091', 0.68 * glow);
  drawChest(p, tier, 450 - size / 2, cy - size / 2, size, lifted, yaw, reveal);
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.36;
    const x = 450 + size * 0.535 * Math.cos(a),
      y = cy + size * 0.36 * Math.sin(a);
    const k = (Math.sin(idle * (0.003 + (i % 3) * 0.0007) + i * i * 2.3) + 1) / 2;
    halo(p, x, y, k * 31 + 10, accents[tier], 0.56);
    star(p, x, y, 4 + 17 * k, 4, '#fff');
  }
  if (!active) return;
  if (glow > 0) {
    const flare = clamp((reveal - 600) / 290) * (1 - soft((reveal - 950) / 353));
    g.save();
    g.translate(450 + scale * 147 * Math.sin(yaw), cy + size * (0.041 - 0.122 * open));
    g.rotate(-0.21 * Math.sin(yaw));
    g.scale(1, 0.104 + open * 0.37);
    halo(p, 0, 0, size * 0.52, '#ffdf39', 0.85 * flare);
    halo(p, 0, 0, size * 0.37, '#fffbd9', 0.81 * flare);
    g.restore();
  }
  if (pop > 0 && pop < 1) {
    halo(p, 450, cy - 20, 491 * Math.sqrt(pop), '#fff790', 1.6 * (1 - pop) ** 2);
    for (let i = 0; i < 37; i++) {
      const theta = TAU * ((i * 0.618) % 1),
        sp = 287 + (i % 5) * 54;
      const x = 450 + Math.cos(theta) * sp * pop;
      const y = cy + Math.sin(theta) * sp * pop - pop * 559 + 427 * pop ** 2;
      star(p, x, y, 23 * (1 - pop), i % 2 ? 4 : 5, i % 2 ? '#fffda3' : '#fff');
    }
  }
}
function tray(p: Paint, slots: readonly number[], index: number, select?: (i: number) => void, boxes?: readonly Chest[]) {
  const g = p.g;
  p.panel(33, 1116, 834, 287, 42, '#001139', outline, 9);
  p.panel(33, 1116, 834, 280, 42, p.grad(0, 1116, 0, 1396, '#075bbb', '#04286b'), '#97e6ff', 5);
  p.ink('宝箱栏', 79, 1151, ui.body, '#fff', 273, 'left');
  p.ink(slots.length + ' / 4', 811, 1151, ui.body, '#fff', 195, 'right');
  p.panel(40, 1181, 820, 207, 28, '#05183a');
  for (let i = 0; i < 4; i++) {
    const x = 75 + i * 193,
      y = 1203;
    const selected = index === i;
    const tier = slots[i];
    const press = !!(tier && select && p.hit(x - 8, y - 7, 185, 181, () => select(i)));
    g.save();
    if (selected) {
      g.shadowColor = '#ffc000';
      g.shadowBlur = 18;
    }
    p.panel(
      x,
      y,
      170,
      163,
      25,
      p.grad(0, y, 0, y + 163, selected ? '#624713' : '#174274', '#0c2348'),
      selected ? '#ffec45' : '#427ab7',
      selected ? 6 : 4,
    );
    g.restore();
    if (tier) {
      if (p.art.m1Art) icon(p, 'sys', tier + 9, x + 85, y + 60 + (press ? 6 : 0), 108);
      else drawChest(p, tier, x + 30, y + 5 + (press ? 6 : 0), 110);
      const left = chestSeconds(boxes?.[i]);
      p.ink(left ? chestClock(left) : '可开启', x + 85, y + 132, 30, left ? '#fff' : '#aeff62', 155);
    } else {
      g.save();
      g.setLineDash?.([16, 14]);
      p.panel(x + 18, y + 17, 134, 128, 20, '#05204c', '#4872a0', 5);
      g.restore();
    }
  }
}

export class ChestScreen {
  private showcase = new GearShowcase();
  private wish = -1;
  private balls = 0;
  private sticker = 0;
  private bonus = 0;
  private perk = '';
  private selectedReward = -1;
  private stickerTip = '';
  private receipt?: { x: number; width: number; since?: number };
  private guardReceipt(p: Paint) {
    const area = this.receipt;
    if (!area) return;
    area.since ??= p.now;
    if (p.now - area.since >= 240) this.receipt = undefined;
    else p.hit(area.x, ui.footerY + p.edge * .80, area.width, ui.buttonH, () => {});
  }
  private showLoot(p: Paint, page: ChestView, reveal: number) {
    const g = p.g,
      s = page.state;
    const ready = reveal >= OPEN_MS;
    const selected = this.rewards[this.selectedReward];
    const inspect = (id: number) => {
      if (!s || id === undefined) return;
      this.showcase.show(id, this.wish === id ? 'wish' : 'ready', p.now);
    };
    this.rewards.forEach((r, i) => {
      const u = clamp(
        (reveal - REWARD_START - i * 70) / (OPEN_MS - REWARD_START - (this.rewards.length - 1) * 70),
      );
      if (!u) return;
      const x = 450 + (i - (this.rewards.length - 1) / 2) * 270;
      const y = 508 + 461 * soft(u) - 232 * Math.sin(Math.PI * u);
      const k = 0.28 + 0.72 * soft(u) + 0.15 * Math.sin(Math.PI * u);
      const fresh = r.id !== undefined && !r.shards;
      const highlight = this.selectedReward === i;
      g.save();
      g.globalAlpha *= soft(u * 3);
      g.translate(450 + (x - 450) * soft(u), y);
      g.scale(k, k);
      g.rotate((1 - u) * (0.2 - i * 0.15));
      p.box(-122, -136, 244, 285, '#194993', '#061b4d', 31);
      p.panel(
        -120,
        -135,
        240,
        274,
        27,
        '#00000000',
        highlight ? '#ffe645' : r.color || '#91ceff',
        highlight ? 7 : 3,
      );
      if (r.id !== undefined) gearCell(p, r.id, 0, -30, false);
      else r.icon ? r.icon(p, -66, -96, 132) : page.drawIcon?.(p, i, -66, -96, 132);
      if (r.id !== undefined) {
        const wished = r.id === this.wish;
        p.panel(7, -152, 109, 44, 20, fresh ? '#eb2c4a' : '#22597a', '#e4fcff', 3);
        p.ink(wished ? '心愿' : fresh ? '全新' : '重复', 61, -130, ui.note, '#fff', 100);
      }
      p.ink(
        r.id === undefined ? r.name : gearName(r.id).replace(' · ', ''),
        0,
        64,
        ui.note,
        r.color || '#fff',
        221,
      );
      p.text(
        r.shards ? '碎片 +' + r.shards : fresh ? gearTiers[gearTier(r.id)] : '已入库',
        0,
        107,
        ui.note,
        '#bcf2ff',
        211,
      );
      g.restore();
      if (ready && fresh && s)
        p.hit(x - 123, 821, 246, 292, () => {
          this.selectedReward = i;
          inspect(r.id);
        });
    });
    const f = soft((reveal - REWARD_START - 222) / 350);
    if (!f) return;
    g.save();
    g.globalAlpha *= f;
    g.translate(0, 41 * (1 - f) + .25 * p.edge);
    p.veil(-75,1152,1050,206);
    const shards = this.rewards.reduce((a, r) => a + (r.shards || 0), 0);
    const icons = [
      [3, shards],
      [0, this.balls],
    ].filter((v) => v[1]);
    if (this.sticker) icons.push([this.sticker, 1]);
    icons.forEach(([id, v], i) => {
      const x = 450 + (i - (icons.length - 1) / 2) * 246;
      icon(p, id > 3 ? 'sticker' : 'sys', id > 3 ? id - 48 : id, x - 57, 1216, 82);
      p.ink(id > 3 ? '贴纸' : '+' + v, x + 36, 1216, ui.body, '#fff', 131);
    });
    if (!icons.length) p.ink('装备已入库', 450, 1216, ui.body, '#fff');
    const wish = s?.islands.m1.wish;
    const due = wish >= 0 ? gearPrice[gearTier(wish)] - s.gear.shards : 0;
    p.rect(79, 1265, 742, 2, '#4285b0');
    const hint =
      this.wish >= 0
        ? '心愿达成 · ' + gearName(this.wish)
        : wish >= 0
          ? gearName(wish) + (due > 0 ? ' · 还差 ' + due + ' 碎片' : ' · 可兑换')
          : this.bonus
            ? '重复贴纸转为 3 球'
            : this.stickerTip || (selected
              ? '点击新装备查看套装搭配'
              : shards
                ? '换人 → 装备 → 碎片工坊'
                : '已存入背包');
    p.ink(this.perk ? this.perk + ' · ' + hint : hint, 450, 1312, ui.note, '#c8faff', 758);
    g.restore();
    if (!ready) return;
    const y = ui.footerY + p.edge * .80;
    const receive = (x: number, width: number) => {
      this.reset();
      this.receipt = { x, width };
    };
    if (selected && s) {
      p.button(ui.margin, y, 364, ui.buttonH, '收下奖励', () => receive(ui.margin, 364), 'blue', ui.button);
      const n = setLoadout(s, s.hero, gearSet(selected.id), selected.id).filter((i) => i >= 0).length;
      p.button(
        416,
        ui.footerY + p.edge * .80,
        448,
        ui.buttonH,
        this.wish === selected.id ? '心愿达成' : n >= 2 ? '查看套装' : '查看装备',
        () => inspect(selected.id),
        'gold',
        ui.button,
      );
    } else {
      // The wide receipt sits over both Back and the next chest. Guard only
      // its tapped region so a deliberate tap on the opposite button works.
      p.button(111, y, 678, ui.buttonH, '收下奖励', () => receive(240, 420), 'gold', ui.button);
      p.hit(111, y, 225, ui.buttonH, () => receive(ui.margin, 396));
      p.hit(564, y, 225, ui.buttonH, () => receive(468, 396));
    }
  }

  private selected?: number;
  private offer?: {box:object; preview:ReturnType<typeof silverPreview>};
  private entry = -1;
  private started = -1;
  private rewards: readonly ChestReward[] = [];
  private tier = 0;
  private committing = false;
  private lockedUntil = -1;
  get atTray() {
    return this.started < 0 && !this.showcase.visible && !this.committing && !sponsor.busy && !this.receipt;
  }
  blockBack(now: number) {
    if (sponsor.busy || this.committing || now < this.lockedUntil || this.showcase.dismiss()) return true;
    if (this.started < 0) return false;
    // Loot is a layer within the chest screen. Keep the original navigation stack.
    this.reset();
    return true;
  }
  reset() {
    this.showcase.clear();
    this.receipt = undefined;
    this.stickerTip = '';
    this.wish = this.selectedReward = -1;
    this.balls = this.sticker = this.bonus = 0;
    this.perk = '';
    this.selected = undefined;
    this.offer = undefined;
    this.entry = this.started = this.lockedUntil = -1;
    this.rewards = [];
    this.tier = 0;
    this.committing = false;
  }
  draw(p: Paint, page: ChestView) {
    if (this.showcase.visible) {
      this.showcase.draw(
        p,
        page.state,
        () => {},
        page.resume
          ? () => {
              this.reset();
              page.resume();
            }
          : undefined,
      );
      return;
    }
    if (this.entry < 0) this.entry = p.now;
    const opening = this.started >= 0;
    const overflow = page.slot < 0 && page.tier > 0;
    const index = overflow ? -1 : (this.selected ?? Math.max(0, page.slot));
    if (!opening && !overflow) this.selected = index;
    const slots = page.slots;
    const tier = opening ? this.tier : overflow ? page.tier : slots[index] || 0;
    const t = p.motion ? p.now : 0;
    const reveal = opening ? (p.motion ? p.now - this.started : 3000) : -1;
    const lightY = !tier ? 643 : 553 - 34 * action(reveal).open;
    chestBackdrop(p, t, tier, lightY, opening);
    if (!opening) p.shiftY(-p.edge, () => header(p, tier, false, p.now - this.entry));
    const close = () => {
      if (sponsor.busy) return;
      page.close();
    };
    const choose = (i: number) => {
      if (sponsor.busy) return;
      this.entry = p.now;
      this.selected = i;
    };
    const s = page.state;
    const box = index === -1 ? s?.islands.pending : s?.islands.boxes[index];
    if (!tier) {
      for (let j = 1; j <= 3; j++) {
        const x = 450 + (j - 2) * 276;
        const f = p.motion ? soft((p.now - this.entry - 55 * (j - 1)) / 300) : 1;
        p.g.save();
        p.g.translate(0, 52 * (1 - f));
        p.g.globalAlpha *= f;
        halo(p, x, 660, 185, accents[j], 0.48);
        drawChest(p, j, x - 118, 530 + Math.sin(t * 0.003 + j) * 8, 236);
        p.ink(tiers[j], x, 836, ui.body, accents[j], 225);
        p.ink(j + ' 件装备', x, 899, ui.note, '#fff', 194);
        p.g.restore();
      }
      const label = s?.mode === 'home' && !s.islands.boxes.length && !s.islands.pending && offerLabel(s, 'supply');
      p.ink(sponsor.message || (label ? '每日补给 · 木箱即领即开' : '暂无宝箱'), 450, 1030, ui.section, '#fff', 742);
      p.shiftY(p.edge * 0.46, () => tray(p, [], -1));
      const y = ui.footerY + p.edge * .80;
      if (label) {
        const day = localDate(), save = s.islands;
        p.button(ui.margin, y, 300, ui.buttonH, '返回', close, 'blue', ui.button);
        p.button(358, y, 506, ui.buttonH, label, () => {
          if (sponsor.busy || p.now - this.entry < 300) return;
          void sponsor.run('supply', () => {
            if (save !== s.islands || !supplyChest(s, day)) return false;
            this.reset();
            this.receipt = { x: 358, width: 506 };
            return true;
          });
        }, 'gold', 44);
      } else p.button(125, y, 650, ui.buttonH, '返回', close, 'blue', ui.button);
      this.guardReceipt(p);
      return;
    }
    preview(p, tier, t, p.motion ? p.now - this.entry : 1000, reveal);
    if (opening) {
      p.shiftY(-p.edge, () => header(p, tier, true, reveal));
      this.showLoot(p, page, reveal);
      return;
    }
    const benefit = [
      box?.cup ? '奖杯 +' + box.cup * cupBalls[tier] + ' 球' : '',
      box?.party ? '庆典 +' + partyBalls + ' 球' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const take = () => {
      if (sponsor.busy || this.committing || this.started >= 0) return;
      this.committing = true;
      try {
        const m = s?.islands.m1;
        const before = m?.balls,
          wish = m?.wish;
        const duplicate = !!(box?.sticker && m?.stickers.includes(box.sticker));
        const result = page.open(index);
        if (!result?.length) return;
        this.rewards = result;
        this.perk = benefit;
        if (m) {
          this.balls = s.islands.m1.balls - before;
          this.sticker = (!duplicate && box?.sticker) || 0;
          this.bonus = duplicate ? 3 : 0;
          const after = s.islands.m1;
          if (this.sticker) this.stickerTip = '新贴纸 · 到大厅「贴纸」设置';
          else if (after.tickets && remaining(s).length) this.stickerTip = '有抽取券 · 到大厅「贴纸」用券抽取';
          else if (!after.stickers.length && after.claimed.some((_, gym) => unlockedPrize(after, gym).includes(5)))
            this.stickerTip = '大厅星级奖励可领贴纸抽取券';
          this.wish = wish >= 0 && s.islands.m1.wish < 0 ? wish : -1;
          let score = -1;
          result.forEach(({ id, shards }, i) => {
            if (shards || id === undefined) return;
            const n = setLoadout(s, s.hero, gearSet(id), id).filter((i) => i >= 0).length;
            const v = (id === this.wish ? 100 : 0) + n * 4 + gearTier(id);
            if (v > score) {
              this.selectedReward = i;
              score = v;
            }
          });
        }
        this.tier = tier;
        this.started = p.now;
        this.lockedUntil = p.motion ? p.now + OPEN_MS : -1;
      } finally {
        this.committing = false;
      }
    };
    const left = chestSeconds(box);
    if (!left) p.hit(156, 356, 588, 438, take);
    else {
      p.veil(165, 735, 570, 70);
      p.ink('剩余 ' + chestClock(left), 450, 769, 40, '#fff39a', 455);
    }
    const hasCoins = !!box?.seq;
    const sticker = hasCoins && box.sticker && s
      ? s.islands.m1.stickers.includes(box.sticker) ? '重复贴纸将转为 3 球' : '本箱已预留收藏贴纸'
      : '';
    const label =
      s?.mode === 'home' && hasCoins && !overflow && tier === 1 && silverRemaining(s.islands) > 0
        ? offerLabel(s, 'silver')
        : '';
    const f = p.motion ? soft((p.now - this.entry) / 245) : 1;
    p.g.save();
    p.g.globalAlpha *= f;
    p.g.translate(0, 34 * (1 - f));
    p.veil(-54,893,1008,119);
    icon(p, 'sys', 6, 161, 951, 85);
    p.ink('装备 ×' + tier, 313, 953, ui.body, '#fff', 185);
    p.rect(449,921,3,61,'#89daff9e');
    icon(p, 'sys', hasCoins ? 0 : 9, 532, 951, 85);
    p.ink(hasCoins ? '×' + chestPayout(box) : '旧版宝箱', 686, 953, ui.body, '#fff', 185);
    const perks = [benefit, label && sticker].filter(Boolean).join(' · ');
    if (perks) {
      p.veil(62,808,776,69);
      p.ink(perks, 450, 842, 32, '#ffef74', 742);
    }
    if (label) {
      const plus = chestPayout(box, 2) - chestPayout(box);
      p.veil(-12,1021,512,84);
      if (this.offer?.box !== box) this.offer = {box, preview:silverPreview(s,box)};
      const {id, wish, complete, duplicate} = this.offer.preview;
      rawGear(p, id, 91, 1062, 78);
      const kind = wish ? '稀有心愿' : complete ? '凑齐套装' : '稀有';
      const piece = duplicate ? '重复稀有转 3 碎片' : kind + ' · ' + gearName(id).replace(' · ', '');
      p.ink(piece, 285, 1045, 29, '#ffef74', 302);
      p.ink(left ? '升级后等待增加 25 分钟' : '球 +' + plus + (sticker ? ' · 保留贴纸奖励' : ' · 贴纸 5% → 15%'), 285, 1081, 27, '#dffaff', 305);
      const seq = box.seq;
      p.button(
        451,
        1020,
        404,
        85,
        sponsor.busy ? label : label + ' · 今日余' + silverRemaining(s.islands) + '次',
        () => {
          if (sponsor.busy || this.committing || this.started >= 0 || !silverRemaining(s.islands)) return;
          void sponsor.run('silver', () => {
            if (!upgradeSilverChest(s, index, seq, Math.random, id)) return false;
            this.entry = -1;
            return true;
          });
        },
        sponsor.busy ? 'dark' : 'aqua',
        34,
      );
    } else
      p.ink(
        s?.islandDirty
          ? '存档失败 · 请重试'
          : sticker || (overflow
            ? '额外宝箱 · 直接开启本次奖励'
            : !hasCoins
              ? '旧版奖励已保留'
              : tier === 3
                ? '至少一件稀有或以上 · 50% 额外贴纸'
                : (tier === 2 ? '15%' : '5%') + ' 概率额外获得收藏贴纸'),
        450,
        1064,
        ui.note,
        s?.islandDirty ? '#ffdf45' : '#dffaff',
        795,
      );
    p.g.restore();
    p.shiftY(p.edge * 0.46, () => tray(p, slots, index, overflow ? undefined : choose, s?.islands.boxes));
    if (sponsor.message || (label && s?.islandDirty)) {
      p.panel(118, 348, 664, 88, 42, '#071b3af0', '#ffdc68', 3);
      p.ink(sponsor.message || '存档失败 · 请重试', 450, 392, 34, '#ffec8c', 617);
    }
    if (overflow) {
      p.button(100, ui.footerY + p.edge * .80, 700, ui.buttonH, '立即开启', take, 'gold', ui.button);
    } else {
      p.button(ui.margin, ui.footerY + p.edge * .80, 356, ui.buttonH, '返回', close, 'blue', ui.button);
      const y = ui.footerY + p.edge * .80;
      if (!left) p.button(408, y, 456, ui.buttonH, '立即开启', take, 'gold', ui.button);
      else {
        const skip = offerLabel(s, 'skipChest');
        if (!skip) p.ink('等待开启', 636, y + 55, 42, '#cee5ff');
        else p.button(408, y, 456, ui.buttonH, skip, () => {
          if (sponsor.busy || !chestSeconds(box) || s.islands.boxes[index] !== box) return;
          void sponsor.run('skipChest', () => skipChestWait(s, index, box));
        }, sponsor.busy ? 'dark' : 'gold', 44);
      }
    }
    this.guardReceipt(p);
  }
}
