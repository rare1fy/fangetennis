import { exclusiveGoods, hasLook, shopGoods, surfTrail, wearLook, type Cosmetic } from '../core/m1Cosmetics';
import { hasVenue, venues } from '../core/circuit';
import { rawGear } from '../equipment/showcase';
import { art, displayBall } from './m1Shop';
import { paintContrail } from '../effects/m1Skins';
import { icon, itemBox, ui } from './m1Style';
import { Paint, white, yellow } from './paint';
import type { Command, ScreenState } from './types';

const slots = ['trail', 'ball', 'racket', 'venue'] as const;
type Slot = (typeof slots)[number];
const labels = { trail: '特效拖尾', ball: '网球', racket: '球拍', venue: '光照' };
const catalog = [surfTrail, ...shopGoods, ...exclusiveGoods];
const pageSize = 8;
const aqua = '#beeaff';
const clock = (p: Paint) => (p.motion ? p.now * 0.001 : 0);
const active = (s: ScreenState, slot: Slot) => catalog.find((item) => item.id === s.islands.m1.wear[slot]);

function court(p: Paint, light: number) {
  const { left, top, width, height } = p.view,
    g = p.g;
  if (p.art.island) {
    p.fillScreen('#115bc5');
    p.image('island', left, -390 - p.edge * 0.6, width, 1400 + p.edge * 0.5);
  } else p.backplate();
  const sky = [
    ['#003b9622', '#005ba211', '#004aa866'],
    ['#44156abf', '#ff635897', '#ffab376b'],
    ['#030e41fc', '#0f176ddf', '#4b26939a'],
  ][light];
  p.fillScreen(p.grad(0, top, 0, 598, ...sky));
  if (light) {
    const night = light === 2;
    const x = 735,
      y = (night ? 118 : 245) - p.edge * 0.86;
    const shine = g.createRadialGradient(x, y, 30, x, y, night ? 158 : 292);
    shine.addColorStop(0, night ? '#bbf5ffb9' : '#fff799e7');
    shine.addColorStop(1, night ? '#acdaff00' : '#ffbb3800');
    p.circle(x, y, night ? 158 : 292, shine);
    p.circle(x, y, night ? 39 : 64, night ? '#d9f7ff' : '#fff6b1');
    if (night) {
      p.circle(x + 16, y - 13, 34, '#132670');
      for (let i = 0; i < 61; i++)
        p.circle(
          (i * 197) % 900,
          top + ((i * 91) % 513),
          1.5 + Math.sin(clock(p) * 2 + i),
          i % 3 ? '#f4fdff' : '#edccff',
        );
    }
  }
  p.rect(left, 488, width, top + height - 488, p.grad(0, 488, 0, 1040, '#004dae00', '#04499c66', '#0e4fac'));
}
function swatch(p: Paint, cx: number, y: number, light: number, w: number) {
  const palettes = [
    ['#1685f8', '#87faff', '#0365b0'],
    ['#753dd7', '#ff984e', '#c94f48'],
    ['#101356', '#425dd6', '#182269'],
  ];
  const x = cx - w / 2,
    top = y - w / 2;
  p.g.save();
  p.panel(x, top, w, w, w * 0.15, p.grad(0, top, 0, top + w, ...palettes[light]));
  p.g.clip();
  if (p.art.island) {
    p.g.globalAlpha = light === 0 ? 1 : light === 1 ? 0.44 : 0.13;
    p.image('island', x, top - w * 0.52, w, w * 1.9);
    p.g.globalAlpha = 1;
  }
  if (light === 2)
    for (let i = 0; i < 11; i++)
      p.circle(x + 11 + ((i * 17) % (w - 20)), top + 10 + ((i * 23) % (w * 0.47)), 2, '#fff');
  p.circle(cx + w * 0.14, y - w * 0.17, w * 0.15, light === 2 ? '#efffff' : '#fff374');
  if (light === 2) p.circle(cx + w * 0.2, y - w * 0.22, w * 0.13, '#21377e');
  p.g.restore();
}
// A continuous hoop and open throat, in the same blue as the starter kit.
// Render the strings under the rim so they never run through its highlights.
function teamRacket(p: Paint) {
  const g = p.g, navy = '#06163c', gold = '#ffb127';
  g.rotate(.67);
  g.lineCap = g.lineJoin = 'round';
  const enamel = p.grad(-106, -170, 90, 70, '#28e8ff', '#007bff', '#103cac', '#198eff', '#052175');
  const grip = p.grad(-21, 0, 21, 0, '#8da9d5', '#ffffff', '#e6f5ff', '#93abd8');
  const metal = p.grad(-22, 0, 22, 0, '#da6214', '#fff192', gold, '#cd5117');
  function stroke(color: string | CanvasGradient, width: number) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  g.beginPath();
  for (const d of [-1, 1]) {
    g.moveTo(6 * d, 141);
    g.bezierCurveTo(8 * d, 92, 52 * d, 79, 85 * d, 28);
  }
  stroke(navy, 24);
  stroke(enamel, 14);
  stroke('#69defd', 3);

  // Braided string bed and the darker rear bevel on the lower right.
  g.save();
  g.beginPath();
  g.ellipse(0, -58, 104, 128, 0, 0, Math.PI * 2);
  g.fillStyle = '#06246547';
  g.fill();
  g.clip();
  g.beginPath();
  for (let j = -7; j <= 7; j++) {
    g.moveTo(j * 15, -188);
    g.lineTo(j * 15, 73);
    g.moveTo(-104, j * 15 - 58);
    g.lineTo(104, j * 15 - 58);
  }
  stroke('#05235899', 5);
  stroke('#edfaff', 2.6);
  g.restore();
  const hoop = (dx: number, dy: number, from=0, to=Math.PI * 2) => {
    g.beginPath();
    g.ellipse(dx, -58 + dy, 104, 128, 0, from, to);
  };
  hoop(5, 4);
  stroke(navy, 33);
  hoop(0, 0);
  stroke(navy, 32);
  stroke(enamel, 23);
  for (const [a, b] of [[-2.22,-.93], [.04,.72], [2.42,3.1]]) {
    hoop(0, 0, a, b);
    stroke('#0fd3fb', 21);
    hoop(-3, -4, a + .04, b - .1);
    stroke('#a1f8ff', 6);
  }
  for (const a of [-2.4, -.83, .81, 2.23]) {
    hoop(0, 0, a, a + .11);
    stroke(gold, 21);
    hoop(-3, -4, a, a + .1);
    stroke('#fff6b9', 5);
  }
  hoop(-5, -6, -3.05, -1.62);
  stroke('#f0ffff', 4);
  hoop(4, 5, .99, 2.06);
  stroke('#10285f', 5);
  // Gold ferrule, wrapped white overgrip and blue flared butt cap.
  p.panel(-20, 119, 40, 31, 7, metal, navy, 6);
  p.panel(-22, 137, 44, 97, 8, grip, navy, 7);
  g.beginPath();
  for (let y=144; y<225; y+=15) {
    g.moveTo(-18, y + 10);
    g.lineTo(18, y);
  }
  stroke('#5879af', 3.6);
  g.translate(0, 2);
  stroke('#ffffff', 1.5);
  p.panel(-25, 222, 50, 19, 7, '#1c83f7', navy, 6);
  p.panel(-18, 225, 26, 4, 2, '#84e8ff');
}

function preview(
  p: Paint,
  s: ScreenState,
  trail: Cosmetic | undefined,
  ball: Cosmetic | undefined,
  racket: Cosmetic | undefined,
  since: number,
) {
  const t = clock(p),
    g = p.g;
  const progress = p.motion ? Math.min(1, Math.max(0, (p.now - since) / 440)) : 1;
  const swing = 1 - (1 - progress) ** 3;
  const impact = Math.sin(progress * Math.PI);
  const shake = 8 * Math.sin(t * 2.1);
  const cy = 358 + shake;
  const x = 369 + swing * (303 + 26 * Math.sin(t * 1.65)),
    y = cy - 18 - 108 * swing + 16 * Math.sin(t * 1.77);
  g.save();
  g.translate(268, cy + 15);
  const fit = 0.85 + 0.15 * Math.min(1, p.edge / 110);
  g.scale(fit, fit);
  g.rotate(-0.17 + 0.053 * Math.sin(t * 1.8) + impact * 0.22);
  if (racket) art(p, s, racket, 0, 0, 398);
  else if (s.gear.slots[s.hero][0] >= 0) rawGear(p, s.gear.slots[s.hero][0], 0, 0, 500);
  else teamRacket(p);
  g.restore();
  if (trail && swing > 0.03) {
    const path = Array.from({ length: 32 }, (_, i): [number, number] => {
      const u = i / 31;
      return [
        x - (x - 340) * u * swing,
        y + (cy + 5 - y) * swing * u * (0.8 + 0.2 * u),
      ];
    });
    paintContrail(g, trail.id, path, 34 * swing, t, p.motion);
  }
  displayBall(p, ball?.id || '', x, y, 75 + 13 * swing + 12 * impact, t);
}

export class CourtLooks {
  private slot: Slot = 'trail';
  private selected = 0;
  private list: Cosmetic[] = [];
  // In-session previews are independent of owned/equipped state, even across a shop visit.
  private trying: Partial<Record<Slot, Cosmetic>> = {};
  private light?: number;
  private restored = false;
  private since = -1;
  private error = false;
  reset() {
    this.trying = {};
    this.light = undefined;
    this.restored = false;
    this.list = [];
    this.since = -1;
    this.error = false;
  }
  private pick(i: number, now: number) {
    this.restored = false;
    if (this.slot === 'venue') this.light = i;
    else this.trying[this.slot] = this.list[i];
    this.selected = i;
    this.since = now;
    this.error = false;
  }
  private open(s: ScreenState, slot: Slot, now: number) {
    this.slot = slot;
    this.list = catalog
      .filter((item) => item.slot === slot)
      .sort((a, b) => Number(hasLook(s, b)) - Number(hasLook(s, a)));
    const candidate = this.trying[slot] || active(s, slot);
    this.pick(
      slot === 'venue' ? (this.light ?? s.circuit.venue) : candidate ? this.list.indexOf(candidate) : 0,
      now,
    );
  }
  draw(
    p: Paint,
    s: ScreenState,
    act: Command,
    back: () => void,
    exchange: () => void,
    shop?: (id: string) => void,
    challenge?: () => void,
  ) {
    if (this.since < 0) this.open(s, 'trail', p.now);
    const slot = this.slot,
      venue = slot === 'venue',
      item = this.list[this.selected],
      m = s.islands.m1;
    const current = active(s, slot),
      own = venue ? hasVenue(s.circuit, this.selected, s.islands.cleared[0]) : hasLook(s, item);
    const using = venue ? s.circuit.venue === this.selected : current === item;
    const name = venue ? venues[this.selected] : item.name;
    const lights = this.light ?? s.circuit.venue;
    const chosen = (key: Slot) => this.trying[key] || active(s, key);
    const page = Math.floor(this.selected / pageSize),
      pages = Math.ceil(this.list.length / pageSize);
    const visible = venue ? venues : this.list.slice(page * pageSize, (page + 1) * pageSize);
    court(p, lights);
    p.shiftY(-p.edge - 32 * p.entry(), () => {
      p.backButton(back);
      p.actionText('我的球场', 450, 86, ui.title, 535);
    });
    p.shiftY(-p.edge * 0.58 + 55 * p.entry(15, 320), () =>
      preview(p, s, chosen('trail'), chosen('ball'), chosen('racket'), this.since),
    );
    const from = venue
      ? this.selected === 1
        ? '赢下熔岩岛第 5 关'
        : '夺得熔岩岛奖杯'
      : item.source || '冠军商店 · ' + item.price + ' 冠军网球';
    const hint = this.error
      ? '保存失败，请重试'
      : !own
        ? '试搭 · ' + from
        : slot === 'trail' && m.party
          ? '彩虹庆典优先 · 海岛剩 ' + m.party + ' 胜'
          : venue && m.aurora
            ? '极光球场优先 · 海岛剩 ' + m.aurora + ' 胜'
            : slot === 'racket'
              ? '保留装备属性与特效'
              : slot === 'trail'
                ? '自己的常规回球显示特效'
                : venue
                  ? '切换球场光照与氛围'
                  : '替换比赛中的网球外观';
    p.shiftY(-p.edge * 0.06, () => {
      p.veil(28, 582, 844, 123);
      p.ink(this.restored ? '已恢复默认' : name, 450, 622, 44, using ? yellow : white, 566);
      p.ink(this.restored ? '点击下方外观预览' : hint, 450, 670, 29, own ? aqua : yellow, 614);
    });
    p.shiftY(p.edge * 0.49 + 34 * p.entry(55), () => {
      p.box(36, 737, 828, 654, '#154385', '#091c46', 35);
      slots.forEach((key, i) =>
        p.button(
          58 + i * 199,
          758,
          188,
          95,
          labels[key],
          () => this.open(s, key, p.now),
          key === slot ? 'gold' : 'dark',
          36,
        ),
      );

      const owned = venue
        ? venues.filter((_, i) => hasVenue(s.circuit, i, s.islands.cleared[0])).length
        : this.list.filter((a) => hasLook(s, a)).length;
      const total = venue ? venues.length : this.list.length;
      p.text('已收集 ' + owned + ' / ' + total, 89, 928, 31, aqua, 272, 'left');
      if (pages > 1) {
        for (const d of [-1, 1])
          p.button(
            623 + d * 129 - 48,
            888,
            96,
            83,
            d < 0 ? '‹' : '›',
            () => this.pick(((page + d + pages) % pages) * pageSize, p.now),
            'blue',
            49,
          );
        p.text(page + 1 + ' / ' + pages, 623, 926, 32, white, 128);
      } else
        p.text(
          '当前 · ' +
            (venue
              ? venues[s.circuit.venue]
              : current?.name || (slot === 'racket' ? '随装备变化' : '经典网球')),
          803,
          928,
          31,
          white,
          423,
          'right',
        );
      // A partial page uses exactly the same slots as a full page.
      const size = 126, gap = 191;
      visible.forEach((look, i) => {
        const ix = page * pageSize + i,
          sel = ix === this.selected && !this.restored;
        const row = Math.floor(i / 4);
        const x = 450 + (i % 4 - 1.5) * gap;
        const cy = 1045 + row * 192;
        const down = p.hit(x - gap / 2 + 3, cy - size / 2 - 5, gap - 6, size + 57, () =>
          this.pick(ix, p.now),
        );
        const y = cy + (down ? 5 : 0);
        const have =
          typeof look === 'string' ? hasVenue(s.circuit, i, s.islands.cleared[0]) : hasLook(s, look);
        const inUse = typeof look === 'string' ? s.circuit.venue === i : look === current;
        itemBox(p, x, y, have ? 1 : -1, sel, size);
        if (typeof look === 'string') swatch(p, x, y, i, size - 17);
        else art(p, s, look, x, y, size * (slot === 'trail' && look.skin === undefined ? 0.9 : 0.81));
        if (!have) icon(p, 'sys', 8, x + size * 0.35, y + size * 0.31, 46);
        else if (inUse) icon(p, 'sys', 7, x + size * 0.35, y + size * 0.31, 55);
        p.text(
          typeof look === 'string' ? look : look.name,
          x,
          y + size / 2 + 31,
          28,
          sel ? yellow : have ? white : aqua,
          gap - 14,
        );
      });
    });
    p.shiftY(p.edge + 42 * p.entry(85), () => {
      p.button(36, ui.footerY, 352, ui.buttonH, '碎片兑换', exchange, 'blue', 45);
      const reset = using && !venue;
      const apply = () => {
        if (venue) {
          act('venue', this.selected);
          return;
        }
        this.error = !wearLook(s, item.id, !reset);
        if (!this.error) {
          if (reset) {
            delete this.trying[slot];
            this.restored = true;
          }
          this.since = p.now;
          act('cue', reset ? 'pick' : 'upgrade');
        }
      };
      if (this.restored) p.button(408, ui.footerY, 456, ui.buttonH, '返回大厅', back, 'blue', ui.button);
      else if (!own && !venue && item.price > 0 && shop)
        p.button(408, ui.footerY, 456, ui.buttonH, '去商店', () => shop(item.id), 'gold', ui.button);
      else if (!own && challenge)
        p.button(408, ui.footerY, 456, ui.buttonH, '去挑战', challenge, 'gold', ui.button);
      else if (!own || (venue && using)) {
        p.box(408, ui.footerY, 456, ui.buttonH, '#6b88b0', '#31477a', 28);
        if (!own) icon(p, 'sys', 8, 521, ui.footerY + 54, 56);
        p.ink(own ? '使用中' : '未获得', own ? 636 : 678, ui.footerY + 53, 45, '#e1f1ff', 315);
      } else
        p.button(
          408,
          ui.footerY,
          456,
          ui.buttonH,
          reset ? '恢复默认' : '立即使用',
          apply,
          reset ? 'aqua' : 'gold',
          ui.button,
        );
    });
  }
}
