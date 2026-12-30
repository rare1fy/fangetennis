import { icon, ui } from './m1Style';
import { collectionEnd } from '../core/stickers';
import { drawSticker, stickerIcon } from './stickerArt';
import type { Paint } from './paint';
import type { Command } from './types';

const pageOf = (i: number) => (i >= 66 ? 3 : Math.floor(i / 24));
const cx = 450,
  cy = 439;
const labels: [string, number, number, number][] = [
  ['进入比赛', 149, 210, 192],
  ['首次得分', 751, 210, 192],
  ['赛点', 144, 662, 150],
  ['获胜', 756, 662, 150],
  ['连胜', 450, 520, 151],
];
const centers = [
  [306, 298],
  [594, 298],
  [306, 580],
  [594, 580],
  [450, 422],
];
const navy = '#031b51';

function enter(p: Paint, at: number, duration: number, x: number, y: number, distance: number, twist = 0) {
  const g = p.g;
  g.save();
  if (!p.motion || p.elapsed >= at + duration) return;
  const t = Math.max(0, (p.elapsed - at) / duration),
    rest = (1 - t) ** 3;
  const s = 1 - 0.31 * rest + 0.074 * Math.sin(Math.PI * t) ** 2;
  g.globalAlpha *= Math.min(1, t * 3.6);
  g.translate(x, y + distance * rest);
  if (twist) g.rotate(twist * rest);
  g.scale(s, s);
  g.translate(-x, -y);
}
const cardStart = (n: number) => 145 + Math.floor(n / 6) * 48 + (n % 6) * 19;

function slotAt(x: number, y: number) {
  const d = Math.hypot(x - cx, y - cy);
  if (d > 311) return -1;
  if (d <= 116) return 4;
  return (x >= cx ? 1 : 0) + (y >= cy ? 2 : 0);
}

// The draft belongs to this visit. Closing the page never changes saved slots.
export class StickerPicker {
  private slots: number[] = [];
  private original: readonly number[] = [];
  private selected = 1;
  private page = 0;
  private picked = -Infinity;
  private turned = -Infinity;
  private direction = 1;

  private owned: readonly number[] = [];
  private lockedId = -1;
  private focusId = -1;
  private fromReceipt = false;
  private reserved: number[] = [];
  get pendingSticker() {
    if (this.reserved.includes(this.lockedId)) return this.lockedId;
    if (this.owned.length + this.reserved.length >= collectionEnd) return this.reserved[0];
  }
  private get hint() {
    return this.lockedId < 0 ? '' : this.pendingSticker !== undefined ? '开箱后可装备' : '抽取后可装备';
  }
  focus(id?: number) {
    if (id === undefined || !this.owned.includes(id)) return;
    this.page = pageOf(id);
    this.focusId = id;
    this.fromReceipt = true;
  }
  begin(saved: readonly number[], owned: readonly number[] = []) {
    this.owned = owned;
    this.lockedId = -1;
    this.fromReceipt = false;
    this.original = saved;
    this.focusId = owned.length && saved.every(id => id < 0) ? owned[owned.length - 1] : -1;
    this.slots = saved.slice();
    this.selected = 1;
    this.page = pageOf(this.slots[1] >= 0 ? this.slots[1] : owned[owned.length - 1] ?? 0);
    this.picked = this.turned = -Infinity;
  }
  resume(owned: readonly number[]) {
    const added = owned.find(id => !this.owned.includes(id));
    this.owned = owned;
    this.lockedId = -1;
    this.fromReceipt = false;
    this.focus(added);
    this.picked = this.turned = -Infinity;
  }
  flip(dir: number, now: number) {
    this.lockedId = -1;
    this.page = (this.page >= 2 ? 2 : 0) + ((this.page + dir + 2) % 2);
    this.direction = dir;
    this.turned = now;
  }
  private jump(next: number, now: number) {
    this.lockedId = -1;
    const dir = next - this.page;
    this.page = next;
    this.direction = dir;
    this.turned = now;
  }
  // Cancelling a previous draw can leave an empty wheel even after multiple
  // draws. Only offer a shortcut for a visible, owned card and an empty slot.
  private get quickChoice() {
    return this.focusId >= 0 && this.lockedId < 0 && this.slots[this.selected] < 0 &&
      this.owned.includes(this.focusId) && pageOf(this.focusId) === this.page;
  }
  confirm(act: Command, back: () => void) {
    if (this.quickChoice) this.slots[this.selected] = this.focusId;
    act('stickers', JSON.stringify(this.slots));
    back();
  }
  private select(i: number, now: number) {
    this.selected = i;
    this.fromReceipt = false;
    this.picked = now;
    // Keep the new card visible when selecting the trigger it should replace.
    if (this.focusId >= 0 && pageOf(this.focusId) === this.page) return;
    const next = pageOf(this.slots[i]);
    if (next >= 0 && next !== this.page) this.jump(next, now);
  }

  private wheel(p: Paint, lift: number) {
    const g = p.g;
    const gold = p.grad(450, 140, 450, 730, '#fff94d', '#ffe100', '#ffbc06');
    const rim = p.grad(cx, 126, cx, 751, '#abffff', '#1eaaff', '#0126a2');
    p.circle(cx, cy + 10, 311, '#02247a', navy, 5);
    p.circle(cx, cy, 311, p.grad(cx, 129, cx, 748, '#179bff', '#064fd0', '#0036ae'), rim, 5);
    p.circle(cx, cy, 300, '#001652');
    for (let i = 0; i < 4; i++) {
      g.save();
      g.translate(cx, cy);
      g.scale(i % 2 ? 1 : -1, i < 2 ? -1 : 1);
      g.beginPath();
      g.moveTo(5, 5);
      g.lineTo(295, 5);
      g.arc(0, 0, 295, 0.017, Math.PI / 2 - 0.017);
      g.lineTo(5, 5);
      const active = i === this.selected;
      p.finish(
        active ? gold : p.grad(0, 0, 245, 232, '#0073eb', '#169eff', '#46caff'),
        active ? '#fff798' : '#62d9ff',
        2,
      );
      g.clip();
      for (const [x, y] of [
        [-13, 347],
        [347, -13],
      ]) {
        g.beginPath();
        g.arc(x, y, 118, 0, 2 * Math.PI);
        g.strokeStyle = active ? '#fff9c777' : '#97eaff66';
        g.lineWidth = 7;
        g.stroke();
      }
      g.restore();
    }
    const pop = p.motion ? Math.max(0, 1 - (p.now - this.picked) / 310) : 0;
    for (let i = 0; i < 5; i++) {
      const [x, y] = centers[i];
      if (i === 4) {
        p.circle(cx, cy + 5, 116, navy);
        p.circle(cx, cy, 115, '#1263db', navy, 5);
        p.circle(
          cx,
          cy,
          108,
          i === this.selected ? gold : p.grad(cx, 330, cx, 536, '#06beff', '#0061de'),
          i === this.selected ? '#ffffae' : '#86eaff',
          4,
        );
      }
      const down = p.down && slotAt(p.down[0], p.down[1] + lift) === i;
      const scale = down ? 0.93 : i === this.selected ? 1 + 0.13 * Math.sin(2 * Math.PI * pop) * pop : 1;
      g.save();
      g.translate(x, y);
      enter(p, 75 + 33 * i, 283, 0, 0, 23, i % 2 ? 0.23 : -0.23);
      if (i === this.selected) g.rotate(-0.12 * pop);
      if (this.slots[i] < 0) p.ink('＋', 0, 0, 76, '#eefaff', 118);
      else drawSticker(
        p,
        this.slots[i],
        0,
        0,
        (i === 4 ? 174 : 181) * scale,
        i === this.selected ? (p.now - this.picked) / 1000 : undefined,
      );
      g.restore();
      g.restore();
      p.targets.push({
        x: cx - 311,
        y: cy - 311 - lift,
        w: 622,
        h: 622,
        contains: (xx, yy) => slotAt(xx, yy + lift) === i,
        tap: () => this.select(i, p.now),
      });
    }
    labels.forEach(([text, x, y, w], i) => {
      const active = i === this.selected;
      const h = i === 4 ? 51 : 61;
      const press = p.hit(x - w / 2 - 4, y - h / 2 - 6, w + 8, h + 12, () => this.select(i, p.now));
      if (press) y += 4;
      p.panel(x - w / 2, y - h / 2 + 6, w, h, h / 2, navy, navy, 4);
      p.panel(
        x - w / 2,
        y - h / 2,
        w,
        h,
        h / 2,
        active
          ? p.grad(x, y - 27, x, y + 27, '#fff94a', '#ffd900')
          : p.grad(x, y - 27, x, y + 27, '#103f86', '#041839'),
        active ? '#fff9ad' : '#3eaeff',
        3,
      );
      if (active) p.text(text, x, y, 38, navy, w - 16, 'center', 950, undefined, true);
      else p.actionText(text, x, y, 38, w - 16);
    });
  }
  private tray(p: Paint) {
    const g = p.g,
      selected = this.slots[this.selected];
    p.panel(17, 783, 866, 636, 42, '#042875', '#021339', 6);
    p.panel(19, 777, 862, 635, 41, p.grad(25, 778, 154, 1370, '#092963', '#063084', '#03183f'), '#2d95f3', 5);
    p.panel(32, 856, 836, 537, 26, '#00153e');
    p.actionText(this.page < 2 ? '我的贴纸' : '收藏贴纸', 163, 819, ui.section, 208);
    const tab = this.page >= 2;
    const ordinary = this.owned.reduce((n,id)=>n+Number(id<48),0);
    const go = p.hit(288, 786, 236, 68, () => this.jump(tab ? 0 : 2, p.now));
    p.panel(290, 792 + (go ? 3 : 0), 230, 54, 24, tab ? '#0076ce' : '#6645bf', '#7cdcff', 2);
    p.ink(
      (tab ? '普通 ' + ordinary + '/48'
        : '收藏 ' + (this.owned.length-ordinary) + '/' + (collectionEnd-48)) + ' ›',
      405,
      818 + (go ? 3 : 0),
      ui.note,
      '#fff',
    );
    p.ink(this.owned.length + '/' + collectionEnd, 577, 819, 26, '#bce8ff', 83);
    p.panel(677, 797, 102, 46, 22, '#00183f');
    p.text((this.page % 2) + 1 + '/2', 728, 820, ui.body, '#fff', 90, 'center', 900, undefined, true);
    for (const dir of [-1, 1]) {
      const x = 728 + dir * 83;
      const press = p.hit(x - 39, 780, 78, 75, () => this.flip(dir, p.now));
      const y = 820 + (press ? 4 : 0);
      p.keyFace(x - 27, y - 25, 54, 51, '#51cbff', '#0870e5', '#08429d', press);
      p.shape(
        [
          [x - dir * 10, y - 17],
          [x, y - 17],
          [x + dir * 14, y - 3],
          [x, y + 11],
          [x - dir * 10, y + 11],
          [x + dir * 3, y - 3],
        ],
        '#fff',
        navy,
        2,
      );
    }
    const t = p.motion ? Math.max(0, 1 - (p.now - this.turned) / 190) : 0;
    g.save();
    g.globalAlpha *= 1 - 0.5 * t * t;
    g.translate(22 * t * t * this.direction, 0);
    const first = this.page === 3 ? 66 : this.page * 24;
    for (let n = 0; n < (tab ? 18 : 24) && first + n < collectionEnd; n++) {
      const i = n + first;
      const locked = !this.owned.includes(i);
      const x = 111 + (n % 6) * 135.6;
      let y = 937 + Math.floor(n / 6) * 130;
      const down = p.hit(x - 67, y - 64, 134, 128, () => {
        this.lockedId = locked ? i : -1;
        if (locked) return;
        this.focusId = -1;
        this.slots[this.selected] = i;
        this.picked = p.now;
      });
      if (down) y += 4;
      enter(p, cardStart(n), 237, x, y, 52);
      p.panel(x - 64, y - 58, 128, 118, 21, '#013282', navy, 4);
      p.panel(
        x - 63,
        y - 60,
        126,
        116,
        20,
        p.grad(x, y - 60, x, y + 56, '#1b91fa', '#0558c3', '#0548a9'),
        '#247de8',
        3,
      );
      p.panel(x - 61, y - 58, 122, 110, 19, '#278dff18', '#65c5ff66', 2);
      if (locked) g.globalAlpha *= 0.46;
      drawSticker(p, i, x, y - 2, down ? 101 : 114);
      if (this.focusId === i && selected !== i)
        p.panel(x - 65, y - 62, 130, 121, 22, '#fff70012', '#ffe321', 7);
      if (locked) {
        g.globalAlpha /= 0.46;
        icon(p, 'sys', 8, x + 37, y + 32, 44);
      }
      g.restore();
    }
    if (tab) {
      const hint = this.pendingSticker !== undefined ? '贴纸已在宝箱中，开箱后可装备' :
        this.quickChoice ? '可点选转盘，改变展示时机' :
        pageOf(this.focusId) === this.page ? '点选金框贴纸，再确认装备' : '点选已抽到的贴纸，装入上方选中的时机';
      p.ink(this.hint || hint, 450, 1320, ui.note, '#d8f5ff', 725);
    }
    if (pageOf(selected) === this.page) {
      const x = 111 + (selected % 6) * 135.6,
        y = 937 + Math.floor((selected - first) / 6) * 130;
      enter(p, cardStart(selected - first), 237, x, y, 52);
      p.panel(x - 65, y - 62, 130, 121, 22, '#ffff330b', '#ffe321', 8);
      p.circle(x + 55, y - 46, 23, '#062637', navy, 3);
      p.circle(x + 55, y - 48, 21, p.grad(x, y - 68, x, y - 28, '#72f042', '#06a000'), '#fff', 3);
      p.shape(
        [
          [x + 41, y - 49],
          [x + 46, y - 54],
          [x + 53, y - 47],
          [x + 64, y - 59],
          [x + 70, y - 54],
          [x + 53, y - 37],
        ],
        '#fff',
      );
      g.restore();
    }
    g.restore();
  }
  draw(p: Paint, act: Command, back: () => void, drawPack: () => void, tickets: number,
    reserved: number[] = [], boxes?: () => void) {
    this.reserved = reserved;
    const { left, top, width, height } = p.view;
    p.image('island', left, top, width, height);
    p.fillScreen(p.grad(0, 0, 0, 1600, '#0468ff11', '#0061b617', '#005edf99'));
    p.shiftY(-p.edge, () => {
      p.backButton(back);
      enter(p, 0, 255, 450, 70, -63);
      stickerIcon(p.g, 349, 64, 102);
      p.actionText('贴纸', 508, 70, ui.title, 209);
      p.g.restore();
      if (this.slots[this.selected] >= 0) {
        p.button(650, 23, 222, 95, '卸下当前', () => {
          this.slots[this.selected] = -1;
          this.lockedId = this.focusId = -1;
          this.picked = p.now;
        }, 'blue', 37);
      }
    });
    const lift = p.edge * 0.55;
    p.shiftY(-lift, () => {
      enter(p, 0, 386, cx, cy, 34, -0.31);
      this.wheel(p, lift);
      p.g.restore();
    });
    if (p.edge >= 74) {
      const y = 764 - p.edge * 0.1;
      p.veil(0, y - 29, 900, 58);
      p.ink(this.quickChoice ? '选好展示时机，点下方金色按钮装备' :
        '点选下方贴纸，替换「' + labels[this.selected][0] + '」', 450, y, 32, '#fff', 615);
    }
    p.shiftY(p.edge * 0.36, () => {
      enter(p, 44, 311, 450, 1074, 138);
      this.tray(p);
      p.g.restore();
    });
    enter(p, 211, 312, 450, 1507, 90);
    const y = ui.footerY + p.edge * 0.68;
    if (this.owned.length === collectionEnd) p.ink('贴纸已集齐', 238, y + 54, 43, '#fff', 364);
    else if (this.pendingSticker !== undefined && boxes) p.button(ui.margin, y, 403, ui.buttonH, '查看宝箱', boxes, 'aqua', 44);
    else p.button(ui.margin, y, 403, ui.buttonH, this.hint ? '去抽取' : tickets ? '用券抽取 ×' + tickets : '抽取贴纸', drawPack,
      this.owned.length ? 'aqua' : 'gold', 44);
    const quick = this.quickChoice;
    const apply = () => {
      if (this.owned.length) this.confirm(act, back);
      else back();
    };
    if (quick) {
      p.button(459, y, 405, ui.buttonH, '', apply, 'gold');
      const cy = y + (p.down && p.down[0] >= 459 && p.down[1] >= y ? 57 : 51);
      drawSticker(p, this.focusId, 517, cy, 85);
      p.actionText(this.selected === 0 ? '入场时用' : '装到' + labels[this.selected][0], 701, cy, 43, 270);
    } else {
      const keep = this.focusId >= 0 && this.slots[this.selected] >= 0 && this.slots[this.selected] !== this.focusId;
      const removed = this.slots.some((id, i) => id < 0 && this.original[i] >= 0);
      const label = removed ? '保存更改' : keep ? '保留原搭配' : this.owned.length ? '确认' : '返回';
      p.button(459, y, 405, ui.buttonH, label, apply,
        this.owned.length ? 'gold' : 'blue', ui.button);
    }
    // Both Return and Set on the shop receipt overlap actions on this page.
    if (this.fromReceipt && this.focusId >= 0 && p.elapsed < 240)
      p.hit(ui.margin, y, 900 - 2 * ui.margin, ui.buttonH, () => {});
    p.g.restore();
  }
}
