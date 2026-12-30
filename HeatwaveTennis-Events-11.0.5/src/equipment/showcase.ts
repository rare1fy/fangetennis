import { borrowedGear } from '../core/m4Offers';
import { drawRibbon } from '../chests/ribbon';
import { spark } from '../ui/bookArt';
import { ui, icon, itemBox } from '../ui/m1Style';
import { white, yellow, ice, mint, type Paint } from '../ui/paint';
import type { ScreenState } from '../ui/types';
import {
  gearName,
  gearOwner,
  gearSets,
  gearSet,
  gearEffects,
  itemTechnique,
  gearTier,
  setLoadout,
  wearLoadout,
} from './gear';
import { gradeColors } from './art';

export function rawGear(p: Paint, id: number, cx: number, cy: number, size: number) {
  if (id < 0 || !p.art.gear) return;
  const k = id % 30,
    side = size * (k % 3 === 1 ? 0.9 : 1);
  p.g.drawImage(
    p.art.gear,
    (k % 6) * 256,
    Math.floor(k / 6) * 256,
    256,
    256,
    cx - side / 2,
    cy - side / 2,
    side,
    side,
  );
}
export function gearCell(p: Paint, id: number, cx: number, cy: number, selected = false) {
  itemBox(p, cx, cy, gearTier(id), selected);
  if (id < 0) p.ink('＋', cx, cy, ui.section, ice);
  else rawGear(p, id, cx, cy, ui.slot);
}
const highlights = [
  [-0.47, -0.25, 0.13],
  [0.54, 0.07, 0.59],
  [0.39, -0.29, 0.82],
  [-0.57, 0.09, 0.39],
  [-0.32, -0.33, 0.73],
  [0.34, 0.29, 0.21],
] as const;
export function burst(p: Paint, cx: number, cy: number, r: number, color: string, t: number) {
  const pulse = p.motion ? Math.sin(Math.min(1, t / 720) * Math.PI) : 0;
  const radius = r * (0.9 + 0.1 * pulse);
  const h = p.g.createRadialGradient(cx, cy, 0, cx, cy, radius);
  h.addColorStop(0, '#fff');
  h.addColorStop(0.23, '#fffbeaef');
  h.addColorStop(0.52, color + 'bd');
  h.addColorStop(1, color + '00');
  p.circle(cx, cy, radius, h);
  for (const [dx, dy, lag] of highlights) {
    const light = p.motion ? Math.sin(Math.PI * (t / 2240 + lag)) ** 6 : 0.65;
    const size = r * (0.008 + 0.029 * light);
    spark(p, cx + dx * r, cy + dy * r, size, white);
  }
}
function court(p: Paint, set: number, n: number, t: number) {
  const g = p.g;
  p.panel(50, 1034, 800, 339, 42, p.grad(0, 1034, 0, 1373, '#194799', '#041b4b'), '#77d6ff', 4);
  p.shape(
    [
      [88, 1260],
      [181, 1128],
      [719, 1128],
      [812, 1260],
    ],
    p.grad(0, 1128, 0, 1260, '#159585', '#2fca94'),
    '#d6ffff',
    4,
  );
  p.shape(
    [
      [219, 1260],
      [273, 1128],
      [627, 1128],
      [681, 1260],
    ],
    '#c3ffff1f',
    '#ffffffb0',
    3,
  );
  p.rect(180, 1190, 540, 4, '#ffffffb5');
  p.panel(445, 1089, 11, 177, 4, '#043384', white, 3);
  const track = (u: number, alt: boolean): [number, number] => {
    const split = set === 1 || set === 9;
    const sine = Math.sin(Math.PI * u);
    const x = 180 + 540 * u;
    const y =
      1197 - 91 * sine + (set === 5 ? 74 * sine : 0) + (set === 2 && u > 0.76 ? (u - 0.76) * -170 : 0);
    if (alt && split) return [x, y + Math.max(0, u - 0.45) * (n === 3 ? 98 : 54)];
    if (set === 0 || set === 6) return [x, y + 31 * Math.sin(u * Math.PI * 2)];
    if (set === 7) return [x, 1230 - 128 * Math.min(1, sine * 1.7)];
    return [x, y];
  };
  const time = p.motion ? (t % 2100) / 2100 : 0.82;
  const u = Math.min(1, time * 1.22);
  for (const alt of set === 1 || set === 9 ? [true, false] : [false]) {
    g.save();
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.setLineDash?.([13, 15]);
    g.strokeStyle = alt ? '#e795ff' : '#ffe758';
    g.beginPath();
    for (let i = 0; i <= 50; i++) {
      const [x, y] = track(i / 50, alt);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    g.restore();
    const [x, y] = track(u, alt);
    if (alt && u < 0.45) continue;
    p.circle(x, y, 20, alt ? '#db83ff' : '#ffd92f', '#06173d', 4);
    if (alt && set === 1) {
      p.circle(x - 7, y - 5, 3, white);
      p.circle(x + 7, y - 5, 3, white);
      p.circle(x, y + 6, 5, white);
    } else {
      g.save();
      g.translate(x, y);
      g.rotate(u * 8);
      g.beginPath();
      g.arc(-19, 0, 16, -1.2, 1.2);
      g.strokeStyle = white;
      g.lineWidth = 3;
      g.stroke();
      g.restore();
    }
  }
  if ([3, 4, 8].includes(set)) {
    const x = 590 + 110 * u;
    p.circle(x, 1228, 29, '#4feaff3d', '#a3ffff', 3);
    rawGear(p, set * 3, x, 1228, 60);
  }
  p.ink(gearEffects[set][n - 2], 450, 1315, ui.body, white, 732);
}

export class GearShowcase {
  private id = -1;
  private start = 0;
  private transfer = false;
  private transferTime = -1;
  private kind: 'wish' | 'ready' | 'active' = 'ready';
  private failed = false;
  get visible() {
    return this.id >= 0;
  }
  show(id: number, kind: 'wish' | 'ready' | 'active', now: number) {
    this.id = id;
    this.kind = kind;
    this.start = now;
    this.transfer = false;
    this.failed = false;
  }
  clear() {
    this.id = -1;
    this.transfer = false;
  }
  dismiss() {
    if (!this.visible) return false;
    if (this.transfer) this.transfer = false;
    else this.clear();
    return true;
  }
  draw(p: Paint, s: ScreenState, back: () => void, resume?: () => void) {
    const id = this.id,
      set = gearSet(id),
      g = p.g;
    const onHero = gearOwner(s, id) === s.hero;
    const wish = this.kind === 'wish' && !onHero,
      active =
        this.kind === 'active' ||
        (onHero && s.gear.slots[s.hero].filter((i) => gearSet(i) === set).length >= 2);
    const slots = s.gear.slots[s.hero];
    const group = active ? slots.map((i) => (gearSet(i) === set ? i : -1)) : setLoadout(s, s.hero, set, id);
    const n = group.filter((i) => i >= 0).length,
      single = n === 1 || wish;
    const liveCount = active && s.islands.offers.loan?.hero === s.hero
      ? borrowedGear(s).filter(i => gearSet(i) === set).length : n;
    const ids = single ? [id] : group.filter((i) => i >= 0);
    const worn = ids.every((i) => gearOwner(s, i) === s.hero);
    const owners = Array.from(new Set(ids.map((i) => gearOwner(s, i)).filter((i) => i >= 0 && i !== s.hero)));
    const t = p.motion ? Math.max(0, p.now - this.start) : 1000;
    const k = Math.min(1, t / 410);
    const stop = (done = false) => {
      this.clear();
      (done && resume ? resume : back)();
    };
    p.targets.length = 0;
    p.backplate();
    p.fillScreen(p.grad(0, 0, 0, 1600, '#0264d31a', '#0044bf52', '#0157cfda'));
    const cy = 559;
    const theme = [
      '#ffe054',
      '#e883ff',
      '#ff9561',
      '#5daeff',
      '#ffde51',
      '#54e5ff',
      '#fe71bf',
      '#a180ff',
      '#ff8a5a',
      '#ffabfa',
    ][set];
    const glow = single ? gradeColors[gearTier(id)] : theme;
    burst(p, 450, cy, 560, glow, p.motion ? t : 0);
    g.save();
    g.translate(450, 124);
    g.rotate(-0.06);
    const scale = 1 - 0.35 * (1 - k) ** 3 + 0.12 * Math.sin(Math.PI * k);
    g.scale(scale, scale);
    const title = wish
      ? '心愿达成！'
      : active
        ? (liveCount === n ? '套装激活！' : '常驻套装')
        : single
          ? '获得装备！'
          : n === 3
            ? '套装集齐！'
            : '集齐两件！';
    for (const i of [-1, 1]) icon(p, 'sys', 1, i * 333, 0, 66);
    p.ink(
      title,
      0,
      0,
      ui.score,
      p.grad(0, -50, 0, 45, '#fff', active ? '#9af9ff' : '#fff95c', active ? '#0db2fc' : '#ffad1a'),
      568,
    );
    g.restore();
    drawRibbon(p, single ? gearName(id) : gearSets[set] + ' ' + n + '/3', 450, 264, 573);
    const side = 490 * (1 - 0.55 * (1 - k) ** 3);
    rawGear(
      p,
      !single && group[0] >= 0 ? group[0] : id,
      450,
      cy + (p.motion ? Math.sin(t * 0.003) * 10 : 0),
      side,
    );
    const lift = 1 - Math.max(0, Math.min(1, (t - 110) / 300));
    g.save();
    g.translate(0, lift ** 3 * 68);
    g.globalAlpha *= 1 - lift ** 2;
    if (single) {
      const prev = slots[id % 3];
      p.veil(0, 800, 900, 397);
      gearCell(p, prev, 307, 925, false);
      p.ink('→', 450, 925, ui.title, yellow);
      gearCell(p, id, 593, 925, true);
      p.ink(
        s.names[s.hero] + ' · ' + (worn ? '已装备' : prev >= 0 ? '替换当前装备' : '装备到空位'),
        450,
        1066,
        ui.body,
        white,
      );
      p.ink(
        worn ? gearName(id) : (prev >= 0 ? gearName(prev) : '未装备') + '  →  ' + gearName(id),
        450,
        1130,
        ui.note,
        ice,
        780,
      );
      p.ink(itemTechnique(id), 450, 1216, 34, yellow, 785);
      p.ink(
        n >= 2 ? '同套已收集 ' + n + '/3 · 可在装备页搭配' : '同套两件即可激活特殊效果',
        450,
        1280,
        ui.note,
        white,
      );
    } else {
      group.forEach((i, j) => {
        const cx = 450 + (j - 1) * 244;
        gearCell(p, i, cx, 890, false);
        if (active && i >= 0) icon(p, 'sys', 7, cx + 51, 940, 47);
      });
      court(p, set, n, p.motion ? t : 1370);
      if (liveCount !== n) {
        const note = liveCount >= 2 ? '按 ' + liveCount + ' 件生效' : '套装暂不生效';
        p.ink('试用期间 · 道馆' + note, 450, 1406, ui.body, yellow, 720);
      }
    }
    g.restore();
    const equip = () => {
      if (active || s.mode !== 'home' || !this.visible) return;
      if (owners.length && !this.transfer) {
        this.transferTime = p.now;
        this.transfer = true;
        return;
      }
      const old = s.gear.slots;
      s.gear.slots = old.map((r) => r.slice());
      if (!wearLoadout(s, s.hero, ids, this.transfer) || !s.saveIsland()) {
        s.gear.slots = old;
        this.failed = true;
        this.transfer = false;
        return;
      }
      const count = s.gear.slots[s.hero].filter((i) => gearSet(i) === set).length;
      if (count >= 2) this.show(id, 'active', p.now);
      else stop();
    };
    if (this.failed) p.ink('存档失败 · 请重试', 450, 1406, ui.note, yellow);
    const buttons = ui.footerY + p.edge*.64;
    if (!(active || worn) || resume)
      p.button(
        ui.margin,
        buttons,
        366,
        ui.buttonH,
        active || worn ? '完成' : '稍后',
        () => stop(),
        'blue',
        ui.button,
      );
    if ((active || worn) && !resume) {
      p.button(ui.margin, buttons, 828, ui.buttonH, '返回装备', () => stop(), 'gold', ui.button);
    } else if (active || worn || s.mode !== 'home') {
      p.button(
        418,
        buttons,
        446,
        ui.buttonH,
        resume ? '继续挑战' : '返回装备',
        () => stop(true),
        'gold',
        ui.button,
      );
    } else
      p.button(418, buttons, 446, ui.buttonH, single ? '立即装备' : '装备套装', equip, 'gold', ui.button);
    if (this.transfer) {
      p.targets.length = 0;
      g.save();
      const k = p.motion ? Math.min(1, Math.max(0, (p.now - this.transferTime) / 244)) : 1;
      g.globalAlpha *= 1 - (1 - k) ** 3;
      p.fillScreen('#001329bc');
      g.translate(0, 52 * (1 - k) ** 3 - 5 * Math.sin(Math.PI * k));
      p.box(71, 510, 758, 521, '#207fdc', '#082862', 34);
      p.ink('转移装备', 450, 593, ui.section, white);
      p.text('以下球员将卸下对应装备', 450, 710, ui.body, white);
      p.ink(
        owners.map((i) => s.names[i]).join('、') + '  →  ' + s.names[s.hero],
        450,
        794,
        ui.section,
        yellow,
        660,
      );
      p.button(
        100,
        875,
        302,
        109,
        '取消',
        () => {
          this.transfer = false;
        },
        'blue',
        ui.button,
      );
      p.button(418, 875, 382, 109, '确认转移', equip, 'gold', ui.button);
      g.restore();
    }
  }
}
