import type { ScreenState } from '../ui/types';
import { white, yellow, mint, ice, type Paint } from '../ui/paint';
import { ui, icon } from '../ui/m1Style';
import { fields } from '../ui/bookArt';
import { gradeColors, gearIcon } from './art';
import {
  gearOwned,
  gearOwner,
  gearTier,
  gearName,
  gearSet,
  gearTiers,
  gearEffects,
  gearPrice,
  gearParts,
  pieceStats,
} from './gear';
import { gearCell, rawGear, burst, GearShowcase } from './showcase';

export class EquipmentPicker {
  selected = 0;
  modal = false;
  private modalTime = -1;
  private changed = -1;
  private showcase = new GearShowcase();
  begin(s: ScreenState, part: number, target?: number) {
    this.modal = false;
    this.showcase.clear();
    this.changed = -1;
    const wish = s.islands.m1.wish;
    const current = s.gear.slots[s.hero][part];
    this.selected =
      target >= 0 && target < 90 && target % 3 === part
        ? target
        : wish >= 0 && wish % 3 === part
          ? wish
          : current >= 0
            ? current
            : (s.gear.owned.find((id) => id % 3 === part) ?? part);
  }
  dismiss() {
    if (this.showcase.dismiss()) return true;
    const open = this.modal;
    this.modal = false;
    return open;
  }
  draw(p: Paint, s: ScreenState, back: () => void) {
    if (this.showcase.visible) {
      this.showcase.draw(p, s, () => {});
      return;
    }
    const hero = s.hero,
      slots = s.gear.slots[hero],
      id = this.selected;
    const tier = gearTier(id),
      set = gearSet(id),
      part = id % 3;
    const owned = gearOwned(s, id),
      owner = gearOwner(s, id),
      equipped = owner === hero;
    const count = slots.filter((i) => gearSet(i) === set).length;
    const price = gearPrice[tier],
      shards = s.gear.shards,
      afford = shards >= price;
    const m1 = s.islands.m1,
      wish = m1.wish,
      marked = wish === id;
    const select = (item: number) => {
      this.selected = item;
      this.changed = p.now;
    };
    const setWish = () => {
      if (gearOwned(s, id) || m1.wish !== wish) return;
      m1.wish = marked ? -1 : id;
      this.changed = p.now;
      if (!s.saveIsland()) m1.wish = wish;
    };
    const equip = () => {
      if (this.selected !== id || gearOwner(s, id) !== owner || !s.equipItem(id)) return;
      const after = s.gear.slots[hero].filter((i) => gearSet(i) === set).length;
      if (after >= 2 && after > count) this.showcase.show(id, 'active', p.now);
    };
    p.title('我的装备', back);
    p.shiftY(-p.edge * 0.62, () => {
      p.veil(-40, 171, 980, 209);
      p.portrait(hero, 61, 202, ui.slot, fields[hero]);
      p.ink(s.names[hero], 263, 243, ui.section, white, 112);
      p.ink('已装备', 263, 302, ui.note, ice);
      for (let j = 0; j < 3; j++) {
        const cx = 429 + j * 166;
        gearCell(p, slots[j], cx, 251, part === j);
        p.ink(gearParts[j], cx, 339, ui.note, j === part ? yellow : white, 128);
        p.hit(cx - 76, 182, 152, 174, () => this.begin(s, j, slots[j]));
      }
    });
    p.shiftY(-p.edge * 0.23, () => {
      p.box(ui.margin, 409, 828, 427, '#153a7b', '#061633', 36);
      const t = p.motion && this.changed >= 0 ? Math.min(1, (p.now - this.changed) / 280) : 1;
      const bounce = Math.sin(t * Math.PI);
      const side = 184 + 10 * bounce;
      gearIcon(p, id, 193 - side / 2, 586 - side / 2, side);
      const tag = marked
        ? '心愿装备'
        : equipped
          ? '已穿戴'
          : owner >= 0
            ? s.names[owner] + ' 穿戴中'
            : owned
              ? '可穿戴'
              : '未获得';
      if (marked) icon(p, 'sys', 4, 97, 454, 56);
      p.ink(tag, marked ? 204 : 193, 454, ui.note, marked ? yellow : ice, marked ? 153 : 211);
      p.ink(gearName(id), 337, 469, ui.section, white, 489, 'left');
      const attrs = pieceStats(id),
        prev = pieceStats(slots[part]);
      let n = 0;
      attrs.forEach((v, j) => {
        if (!v) return;
        const x = 339 + n++ * 242,
          delta = v - prev[j];
        p.text(['力量', '敏捷', '智力', '耐力', '技巧'][j] + ' +' + v, x, 531, ui.body, white, 146, 'left');
        if (delta)
          p.ink(
            (delta > 0 ? '↑' : '↓') + Math.abs(delta),
            x + 143,
            531,
            ui.note,
            delta > 0 ? mint : '#ffaa93',
            85,
            'left',
          );
      });
      if (!owned) {
        p.panel(362, 577, 446, 51, 21, '#061737', '#62cfff', 3);
        const w = 438 * Math.min(1, shards / price);
        if (w) p.panel(366, 581, w, 43, 18, p.grad(0, 581, 0, 624, '#88ffff', '#00c3ff', '#058cff'));
        icon(p, 'sys', 3, 358, 601, 74);
        p.ink(shards + ' / ' + price, 585, 602, ui.body, white, 352);
        p.ink(
          afford ? '碎片充足 · 可兑换' : '还差 ' + (price - shards) + ' 碎片',
          585,
          663,
          ui.note,
          afford ? mint : yellow,
        );
      } else {
        p.ink(gearTiers[tier], 340, 611, ui.body, gradeColors[tier], 118, 'left');
        if (count >= 2) {
          p.panel(563, 577, 256, 68, 22, '#134d95', '#75d6ff', 3);
          p.ink('套装 ' + count + '/3  ›', 691, 610, ui.body, yellow, 230);
          p.hit(548, 567, 286, 92, () =>
            this.showcase.show(
              slots.find((i) => gearSet(i) === set),
              'active',
              p.now,
            ),
          );
        } else p.text('套装 ' + count + ' / 3', 808, 611, ui.body, yellow, 226, 'right');
      }
      p.rect(65, 695, 770, 2, '#6495cf87');
      for (let j = 0; j < 2; j++) {
        const y = 731 + j * 56,
          active = count >= j + 2;
        p.panel(64, y - 21, 100, 42, 13, active ? '#108960' : '#284876', active ? mint : '#5072a7', 2);
        p.text(j + 2 + ' 件', 114, y, ui.note, active ? mint : ice);
        p.text(gearEffects[set][j], 187, y, ui.note, active ? mint : '#d5e9ff', 640, 'left');
      }
    });
    p.shiftY(p.edge * 0.2, () => {
      p.box(ui.margin, 863, 828, 483, '#174287', '#071b4a', 34);
      for (let j = 0; j < 3; j++) {
        const x = 63 + j * 174;
        p.panel(
          x,
          887,
          156,
          71,
          20,
          j === tier ? gradeColors[j] : '#08275e',
          j === tier ? white : '#4b93cc',
          3,
        );
        const qty = s.gear.owned.filter((i) => gearTier(i) === j && i % 3 === part).length;
        p.text(gearTiers[j] + ' ' + qty, x + 78, 922, ui.body, j === tier ? '#0b2345' : gradeColors[j], 143);
        if (wish >= 0 && gearTier(wish) === j && wish % 3 === part) icon(p, 'sys', 4, x + 148, 894, 46);
        p.hit(x, 876, 165, 90, () => select((id % 30) + j * 30));
      }
      icon(p, 'sys', 3, 648, 920, 68);
      p.ink(shards, 742, 920, ui.body, yellow, 144);
      for (let j = 0; j < 10; j++) {
        const cx = 134 + (j % 5) * 158,
          cy = 1055 + Math.floor(j / 5) * 168;
        const item = tier * 30 + j * 3 + part;
        gearCell(p, item, cx, cy, item === id);
        const who = gearOwner(s, item);
        if (who >= 0) {
          p.panel(
            cx - 56,
            cy + 45,
            112,
            35,
            10,
            who === hero ? '#078864' : '#123777',
            who === hero ? mint : ice,
            2,
          );
          p.ink(who === hero ? '穿戴中' : s.names[who], cx, cy + 62, ui.note, white, 102);
        } else if (gearOwned(s, item)) icon(p, 'sys', 7, cx + 46, cy + 45, 44);
        else if (item === wish) icon(p, 'sys', 4, cx + 46, cy - 48, 62);
        else if (item !== id) p.panel(cx - 62, cy - 62, 124, 124, 20, '#0213323f');
        p.hit(cx - 74, cy - 72, 148, 157, () => select(item));
      }
    });
    p.shiftY(p.edge * 0.49, () => {
      if (s.islandDirty) p.ink('存档失败 · 请重试', 450, 1392, ui.note, yellow);
      else if (wish >= 0 && !marked) {
        icon(p, 'sys', 4, 118, 1392, 54);
        p.ink(
          '心愿 · ' + gearName(wish) + '    ' + shards + '/' + gearPrice[gearTier(wish)] + '   查看 ›',
          470,
          1392,
          ui.note,
          white,
          648,
        );
        p.hit(70, 1354, 760, 73, () => select(wish));
      } else
        p.ink(
          owned
            ? '仅道馆生效 · 同套不同品质可混搭 · 六人通用'
            : marked
              ? '已标记心愿 · 收到装备时自动提醒'
              : '重复装备转为碎片 · 标记心愿不改变掉率',
          450,
          1392,
          ui.note,
          white,
          799,
        );
    });
    p.button(
      ui.margin,
      ui.footerY + p.edge * 0.78,
      365,
      ui.buttonH,
      owned ? '返回' : marked ? '取消心愿' : wish >= 0 ? '更换心愿' : '设为心愿',
      owned ? back : setWish,
      'blue',
      ui.button,
    );
    const action = equipped
      ? '卸下'
      : owner >= 0
        ? '转移装备'
        : owned
          ? '立即穿戴'
          : marked
            ? '兑换心愿'
            : '兑换';
    if (owned || afford)
      p.button(
        417,
        ui.footerY + p.edge * 0.78,
        447,
        ui.buttonH,
        action,
        () => {
          if (!owned || (owner >= 0 && !equipped)) {
            this.modalTime = p.now;
            this.modal = true;
          } else equip();
        },
        equipped ? 'blue' : 'gold',
        ui.button,
      );
    else {
      p.box(417, ui.footerY + p.edge * 0.78, 447, ui.buttonH, '#7796c0', '#37476c', 28);
      p.ink('兑换', 640, ui.footerY + p.edge * 0.78 + 52, ui.button, '#d2e3f0');
    }
    if (this.modal) {
      p.targets.length = 0;
      const g = p.g;
      g.save();
      const k = p.motion ? Math.max(0, Math.min(1, (p.now - this.modalTime) / 250)) : 1;
      g.globalAlpha *= 1 - (1 - k) ** 3;
      p.fillScreen('#00112dc5');
      g.translate(0, 68 * (1 - k) ** 3 - 6 * Math.sin(Math.PI * k));
      p.box(60, 333, 780, 965, '#24b7ff', '#0654c3', 44);
      p.ink(owned ? '转移装备' : marked ? '兑换心愿' : '兑换装备', 450, 420, ui.title, white, 609);
      p.panel(88, 500, 724, 593, 33, p.grad(0, 500, 0, 1093, '#033d8d', '#071942'), '#80deff', 3);
      g.save();
      g.clip();
      burst(p, 450, 707, 275, gradeColors[tier], p.motion ? p.now - this.modalTime : 0);
      g.restore();
      rawGear(p, id, 450, 707, 401 * (1 - 0.38 * (1 - k) ** 3 + 0.06 * Math.sin(Math.PI * k)));
      p.ink(gearName(id), 450, 929, ui.section, white, 620);
      p.panel(167, 982, 566, 81, 27, '#031538', '#5ac3ea', 3);
      if (!owned) icon(p, 'sys', 3, 236, 1023, 80);
      p.ink(
        owned ? s.names[owner] + '  →  ' + s.names[hero] : shards + '   →   ' + (shards - price),
        owned ? 450 : 489,
        1023,
        ui.section,
        white,
        405,
      );
      p.button(89, 1130, 316, ui.buttonH, '取消', () => this.dismiss(), 'blue', ui.button);
      p.button(
        425,
        1130,
        385,
        ui.buttonH,
        owned ? '确认转移' : '确认兑换',
        () => {
          if (!this.modal || id !== this.selected) return;
          this.modal = false;
          if (owned) equip();
          else if (s.redeemItem(id)) this.showcase.show(id, marked ? 'wish' : 'ready', p.now);
        },
        'gold',
        ui.button,
      );
      g.restore();
    }
  }
}
