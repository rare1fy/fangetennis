import { drawScenery } from './scenery';
import { giftBalls, localDate, offersLeft, perfectRadius, scoreServe, serveRound, shopOffer } from '../core/m4Offers';
import { offerLabel, sponsor } from '../platform/rewarded';
import { collectionEnd } from '../core/stickers';
import { drawRibbon } from '../chests/ribbon';
import {
  buyLook,
  drawStickerPack, drawPrice,
  exclusiveGoods,
  hasLook,
  remaining,
  shopGoods,
  shopStickers,
  usable,
  wearLook,
  type Cosmetic,
} from '../core/m1Cosmetics';
import { iceFelt, paintContrail, trailChip } from '../effects/m1Skins';
import { Paint, white, yellow } from './paint';
import { drawSticker } from './stickerArt';
import { tideIcon, icon, accountPortrait, stickerCase, itemBox, ui } from './m1Style';
import type { ScreenState } from './types';

const navy = '#071937',
  aqua = '#b5e9ff',
  tau = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const rise = (n: number) => 1 - Math.pow(1 - clamp(n), 3);
const clock = (p: Paint) => (p.motion ? p.now * 0.001 : 0);
function oval(
  p: Paint,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
  edge?: string,
  border = 3,
) {
  const g = p.g;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, tau);
  p.finish(fill, edge, border);
}
function deck(p: Paint, x: number, y: number, w: number, h: number) {
  p.panel(x, y + 8, w, h, 33, '#061740', navy, 9);
  p.panel(x, y, w, h, 33, p.grad(x, y, x + w * 0.72, y + h, '#235cba', '#123875', '#0a245b'), '#61bcff', 5);
  p.panel(x + 7, y + 7, w - 14, h - 14, 27, '#16327615', '#caeaff66', 2);
}
// Light the display from behind. Keep the horizon visible and the rays off the awning.
function halo(p: Paint, x: number, y: number, size: number, cool = false) {
  const g = p.g;
  const pulse = Math.sin(clock(p) * 2.5);
  const radius = size * (1 + pulse * 0.035);
  g.save();
  g.translate(x, y);
  g.scale(1.08, 0.87);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, radius);
  light.addColorStop(0, '#fffff4f5');
  light.addColorStop(0.42, cool ? '#cbffffe5' : '#fff8b9df');
  light.addColorStop(0.7, cool ? '#77fcff68' : '#ffde655b');
  light.addColorStop(1, cool ? '#6fecff00' : '#ffca2f00');
  g.globalAlpha *= 0.94 + 0.06 * pulse;
  p.circle(0, 0, radius, light);
  g.restore();
}

// Fixed highlights bloom one after another, with an independent secondary sparkle.
const glints = [
  [-1, -0.34, 23, 0.12],
  [-0.84, -0.58, 10, 0.19],
  [0.84, -0.74, 19, 0.51],
  [1, 0.24, 13, 0.91],
  [-0.76, 0.77, 11, 0.62],
  [0.66, 0.65, 17, 0.31],
];
function twinkle(p: Paint, x: number, y: number, rx: number, ry: number, age: number) {
  const t = clock(p);
  glints.forEach(([dx, dy, r, lag], i) => {
    const phase = (t * 0.54 + lag) % 1;
    const wave = p.motion ? Math.pow(Math.sin(phase * Math.PI), 6) : i % 3 === 0 ? 0.9 : 0.38;
    const pop = p.motion ? Math.sin(Math.PI * clamp((age - lag * 260) / 460)) : 0;
    const size = r * Math.max(wave, pop);
    if (size > 3) shine(p, x + dx * rx, y + dy * ry - 10 * wave, size, i);
  });
}
function burst(p: Paint, age: number) {
  if (!p.motion || age < 115 || age > 1040) return;
  for (let i = 0; i < 12; i++) {
    const u = clamp((age - 115 - (i % 4) * 44) / 775);
    if (u <= 0 || u >= 1) continue;
    const x = 450 + (i % 2 ? 1 : -1) * (115 + (i % 3) * 44 + 142 * rise(u));
    const y = 563 - (144 + (i % 5) * 37) * Math.sin(Math.PI * u * 0.86) + u * 208;
    const radius = (i % 3 === 0 ? 21 : 10) * Math.sin(Math.PI * u);
    if (i % 3 === 0) shine(p, x, y, radius, i);
    else p.circle(x, y, radius * 0.65, i % 2 ? '#fff394' : '#d0ffff', '#fff', 2);
  }
}

// Keep the native 9:16 artwork for previews. Shift the counter up for the two-row catalogue.
function shopScene(p: Paint, catalogue: boolean) {
  const src = p.art.shopStand as HTMLImageElement;
  if (!src) return;
  const { top, height } = p.view;
  const bands = catalogue
    ? [
        [0, top],
        [140, 132 - p.edge * 0.42],
        [300, 275],
        [745, 533],
        [966, 668],
        [1328, 1358 + p.edge * 0.55],
        [1450, 1450 + p.edge * 0.62],
        [1600, top + height],
      ]
    : [
        [0, top],
        [135, 135 - p.edge * 0.45],
        [966, 966],
        [1328, 1328 + p.edge * 0.55],
        [1450, 1450 + p.edge * 0.62],
        [1600, top + height],
      ];
  drawScenery(p, src, bands, 247, 0.4);
}
function shine(p: Paint, x: number, y: number, r: number, phase = 0) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.rotate(0.11 * Math.sin(phase));
  const a = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.7);
  a.addColorStop(0, '#fff58eed');
  a.addColorStop(1, '#ffbb2200');
  p.circle(0, 0, r * 1.7, a);
  const c = 0.27 * r;
  p.shape(
    [
      [0, -r],
      [c, -c],
      [r, 0],
      [c, c],
      [0, r],
      [-c, c],
      [-r, 0],
      [-c, -c],
    ],
    '#fffff3',
    '#ffe154',
    r * 0.08,
  );
  g.restore();
}
export function displayBall(p: Paint, id: string, x: number, y: number, r: number, t: number) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  g.lineCap = 'round';
  if (id) iceFelt(g, id, t * 0.35);
  else {
    const a = g.createRadialGradient(-0.3, -0.47, 0.01, -0.1, -0.14, 1.2);
    a.addColorStop(0, '#ffffaf');
    a.addColorStop(0.39, '#d5f422');
    a.addColorStop(0.83, '#83b808');
    a.addColorStop(1, '#447f08');
    p.circle(0, 0, 1, a, white, 0.066);
    g.clip();
    g.rotate(t * 1.9 - 0.45);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(-0.85, s * 0.9);
      g.bezierCurveTo(-0.6, s * 0.17, 0.6, s * 0.17, 0.85, s * 0.9);
      g.strokeStyle = white;
      g.lineWidth = 0.14;
      g.stroke();
    }
  }
  g.restore();
}
export function meteor(p: Paint, id: string, x: number, y: number, w: number, flight = false, ball = '') {
  const t = clock(p),
    g = p.g;
  g.save();
  g.translate(x, y);
  const segments = w > 210 ? 28 : 15;
  const path: [number, number][] = Array.from({ length: segments + 1 }, (_, i) => {
    const u = i / segments;
    return [w * (0.38 - u * 0.84), w * (-0.15 + 0.38 * u * u + 0.036 * u * Math.sin(4 * t))];
  });
  paintContrail(g, id, path, w * 0.071, t, p.motion && w > 150);
  if (flight) displayBall(p, ball, path[0][0], path[0][1], w * 0.093, t);
  else {
    const [mx, my] = path[0];
    halo(p, mx, my, w * 0.16);
    g.translate(mx - w * 0.035, my);
    trailChip(g, id, w * 0.145, 0, 0);
  }
  g.restore();
}
export function art(p: Paint, s: ScreenState, item: Cosmetic, x: number, y: number, size: number) {
  const tide = ['racket-tide','boat-tide','trail-tide'].indexOf(item.id);
  if (tide >= 0) tideIcon(p,tide,x,y,size*1.08);
  else if (item.slot === 'ball') displayBall(p, item.id, x, y, size * 0.43, 0);
  else if (item.skin !== undefined) icon(p, 'skin', item.skin, x, y, size);
  else if (item.sticker !== undefined) drawSticker(p, item.sticker, x, y, size);
  else if (item === drawStickerPack) stickerCase(p, x, y, size);
  else if (item.slot === 'boat') icon(p, 'goods', 1, x, y, size);
  else if (item.id === 'trail-star') icon(p, 'goods', 2, x, y, size);
  else if (item.slot === 'trail') meteor(p, item.id, x, y, size);
  else if (item.slot === 'frame') {
    accountPortrait(p, s.identity.avatar, item.id, x, y, size);
  }
}

function wallet(p: Paint, s: ScreenState) {
  p.panel(664, 32, 210, 83, 26, p.grad(0, 31, 0, 102, '#183978', '#081942'), navy, 5);
  icon(p, 'sys', 0, 711, 70, 83);
  p.ink(s.islands.m1.balls, 806, 72, 40, white, 104);
}
function shopTitle(p: Paint, s: ScreenState, title: string, back: () => void, home = false) {
  p.shiftY(-p.edge - 32 * p.entry(), () => {
    p.backButton(back);
    p.ink(
      title,
      home ? 450 : 402,
      81,
      ui.title,
      home ? p.grad(0, -24, 0, 26, white, '#fffdaa', yellow) : white,
      home ? 373 : 464,
    );
    wallet(p, s);
  });
}
function badge(p: Paint, s: ScreenState, item: Cosmetic, x: number, y: number, w: number, h: number) {
  const state =
      item.sticker !== undefined && s.stickerSlots.includes(item.sticker) ? 'using' : usable(s, item),
    owned = state === 'owned' || state === 'using';
  const buy = state === 'buy' || state === 'short' || state === 'locked';
  const status = state === 'using' ? '使用中' : owned ? '已拥有' : state === 'sold'
    ? s.islands.m1.stickers.length < collectionEnd ? '宝箱待领' : '已集齐'
    : item.source;
  if (!buy && h < 80) {
    p.ink(
      status,
      x,
      y + h * 0.48,
      30,
      owned ? '#afff9c' : aqua,
      w - 10,
    );
    return;
  }
  const colors = buy
    ? ['#fff96a', '#ffd019', '#e18711']
    : owned
      ? ['#46eab9', '#089ea6', '#066089']
      : ['#4481c1', '#285284', '#193a68'];
  p.keyFace(x - w / 2, y, w, h, colors[0], colors[1], colors[2]);
  const ty = y + h * 0.44;
  if (item === drawStickerPack && buy && !drawPrice(s)) p.ink('用券抽取', x, ty, 35, white, w-20);
  else if (buy) {
    icon(p, 'sys', 0, x - 60, ty, h * 0.8);
    p.text(item.price, x + 36, ty, h * 0.62, navy, 93, 'center', 900, undefined, true);
  } else
    p.ink(
      status,
      x,
      ty,
      h * 0.48,
      white,
      w - 27,
    );
}
const description = {
  trail: '普通回球飞过球场时显示',
  ball: '替换比赛中的网球外观',
  frame: '同步展示在大厅与战绩头像上',
  boat: '在海岛巡回赛和道馆航行',
  racket: '更换手中球拍，保留装备效果',
  sticker: '放入贴纸槽，比赛时自动展示',
};
type View = 'browse' | 'detail' | 'success';
type SetSticker = (id?: number) => void;

export class M1Shop {
  private hit?: { position: number; balls: number; at: number };
  private view: View = 'browse';
  private tab = 0;
  private page = 0;
  private since = -1;
  private sameButtonDraw = false;
  private pick = shopGoods[0];
  private error = false;
  private paid = 0;
  private equipped = '';
  private returnToCaller?: () => void;
  private returnLabel = '返回球场';
  fromAlbum(item: Cosmetic, back: () => void) {
    this.init(1);
    this.returnToCaller = back;
    this.returnLabel = '回收藏册';
    this.open(item);
  }
  fromCourt(id: string, back: () => void) {
    const item = shopGoods.find((v) => v.id === id && (v.slot === 'trail' || v.slot === 'ball'));
    if (!item) return;
    this.returnToCaller = back;
    this.returnLabel = '返回球场';
    this.open(item);
  }
  private finish(equipped = '') {
    if (this.returnToCaller) this.returnToCaller();
    else this.switch('browse', equipped);
  }
  init(tab = 0) {
    this.returnToCaller = undefined;
    this.hit = undefined;
    this.tab = tab;
    this.page = 0;
    this.switch('browse');
  }
  private switch(view: View, equipped = '') {
    this.equipped = equipped;
    this.view = view;
    this.since = -1;
    this.sameButtonDraw = false;
    this.error = false;
  }
  back() {
    if (this.returnToCaller) {
      this.returnToCaller = undefined;
      return false;
    }
    if (this.view === 'browse') return false;
    this.switch('browse');
    return true;
  }
  openDraw(back: () => void) {
    this.init(2);
    this.returnToCaller = back;
    this.returnLabel = '返回贴纸';
    this.open(drawStickerPack);
  }
  private open(item: Cosmetic) {
    this.pick = item;
    this.switch('detail');
  }
  private browse(p: Paint, s: ScreenState, close: () => void, age: number) {
    shopTitle(p, s, '冠军商店', close, true);
    this.tabs(p, s);
    if (this.tab === 3) return this.serve(p, s);
    const unlocked = s.islands.cleared[0] >= 10;
    const list =
      this.tab === 0
        ? shopGoods
        : this.tab === 1
          ? [...exclusiveGoods].sort((a, b) => Number(hasLook(s, b)) - Number(hasLook(s, a)))
          : [drawStickerPack, ...shopStickers];
    const perPage = this.tab === 2 ? 12 : 4;
    const pages = Math.ceil((list.length - 1) / perPage);
    const top = list[0],
      y = 412 + Math.sin(clock(p) * 2.5) * 5;
    const enter = rise(age / 330);
    const hero = 0.86 + 0.14 * enter + 0.06 * Math.sin(enter * Math.PI);
    const isBoat = top.id === 'boat-orange';
    halo(p, 450, y, 202);
    oval(p, 450, 541, 116 + (y - 412) * 0.8, 13, '#66343444');
    art(p, s, top, 450, y, (isBoat ? 421 : top === drawStickerPack ? 235 : top.id.startsWith('bonus-') ? 282 : 208) * hero);
    twinkle(p, 450, y, isBoat ? 226 : 150, 128, age);
    badge(p, s, top, 450, 559, 353, 90);
    p.hit(181, 298, 538, 354, () => this.open(top));
    if (this.tab > 0) {
      p.veil(45, 366, 284, 110);
      p.ink(top.name, 187, 399, 28, white, 173);
      p.ink(this.tab === 1 ? '海岛限定' : '不重复获得', 187, 442, 28, aqua, 168);
      p.veil(620, 370, 225, 97);
      p.ink(this.tab === 1 ? '已收藏' : '待抽取', 733, 397, 28, aqua, 123);
      p.ink(
        this.tab === 1
          ? list.filter((item) => hasLook(s, item)).length + '/' + list.length
          : remaining(s).length + '/' + collectionEnd,
        733,
        436,
        31,
        white,
        113,
      );
    }
    if (!unlocked && this.tab !== 2) {
      p.veil(115, 187, 670, 56);
      p.text('通关熔岩岛开放购买 · 收藏可穿用', 450, 215, 26, white, 473);
    }
    const small = pages > 1,
      h = (small ? 264 : 312) + p.edge * 0.22;

    const cards = list.slice(1 + this.page * perPage, 1 + (this.page + 1) * perPage);
    if (this.tab === 2) {
      const row = (small ? 186 : 218) + p.edge * .16;
      cards.forEach((item, i) => {
        const x = 156 + (i % 4) * 196, top = 691 + Math.floor(i / 4) * row;
        const down = p.hit(x - 91, top, 182, row - 10, () => this.open(item));
        const cy = top + (down ? 5 : 0);
        const owned = hasLook(s, item);
        p.panel(x - 90, cy, 180, row - 13, 24, p.grad(0, cy, 0, cy + row, '#3162be', '#112555'),
          owned ? '#91f6cb' : '#79b7ff', 3);
        art(p, s, item, x, cy + (row - 55) / 2, Math.min(158, row - 61));
        p.ink(item.name, x, cy + row - 42, 30, white, 165);
        if (owned) icon(p, 'sys', 7, x + 65, cy + 22, 46);
      });
    } else cards.forEach((item, i) => {
      const x = 67 + 391 * (i % 2),
        cy = 689 + (h + 17) * Math.floor(i / 2) + (cards.length <= 2 ? 136 : 0);
      const v = rise((age - 48 * i) / 325),
        g = p.g;
      const pressed = p.hit(x, cy + (1 - v) * 49, 375, h, () => this.open(item));
      g.save();
      // Keep the catalogue visible and tappable on the first presented frame.
      g.globalAlpha *= 0.58 + 0.42 * v;
      g.translate(0, (1 - v) * 49 + (pressed ? 6 : 0));
      p.panel(x, cy, 375, h, 28, p.grad(0, cy, 0, cy + h, '#13418ee8', '#071f56ed'), '#65adfc', 3);
      p.ink(item.name, x + 188, cy + 40, 36, white, 330);
      const size = (small ? 103 : 137) + p.edge * 0.13;
      art(
        p,
        s,
        item,
        x + 188,
        cy + h * 0.458,
        item.id === 'trail-star' ? size * 1.28 : item.slot === 'trail' && item.skin == null ? size * 1.64 : size,
      );
      badge(p, s, item, x + 188, cy + h - 85, 310, 70);
      if (this.equipped === item.id && age < 900) {
        const pulse = Math.sin(clamp((age - 150) / 750) * Math.PI);
        p.panel(x + 3, cy + 3, 369, h - 6, 31, '#0000', `rgba(113,255,223,${pulse})`, 7);
        if (pulse > 0) shine(p, x + 333, cy + 34, 20 * pulse);
      }
      g.restore();
    });
    if (small) {
      const dy = p.edge * 0.48;
      for (const i of [-1, 1])
        p.button(
          450 + i * 296 - 91,
          1257 + dy,
          182,
          90,
          i < 0 ? '上一页' : '下一页',
          () => {
            this.page = (this.page + i + pages) % pages;
            this.since = -1;
          },
          'blue',
          31,
        );
      p.ink(this.page + 1 + ' / ' + pages, 450, 1298 + dy, 36, white, 139);
    }
  }
  private tabs(p: Paint, s: ScreenState) {
    const y = ui.footerY + p.edge;
    [0, 1, 3, 2].forEach((i, index) => {
      const x = 29 + index * 214;
      p.button(
        x,
        y + 42 * p.entry(65 + 30 * index),
        199,
        ui.buttonH,
        ['精选', '限定', '贴纸', '击球赢奖'][i],
        () => {
          if (this.tab === i) return;
          this.hit = undefined;
          this.tab = i;
          this.page = 0;
          this.since = -1;
        },
        i === this.tab ? 'gold' : 'blue',
        41,
      );
      if (i === 3 && this.tab !== i && serveRound(s.islands) === 'first') {
        p.circle(x + 183, y + 6, 15, '#ff3048', white, 4);
      }
    });
  }
  private serve(p: Paint, s: ScreenState) {
    const save = s.islands, day = localDate(), phase = serveRound(save, day);
    const live = phase === 'first' || phase === 'second';
    if (live) this.hit = undefined;
    const age = Math.max(0, p.now - this.since);
    const result = this.hit;
    const hit = result?.balls === 15;
    const retry = phase === 'offer' && offerLabel(s, 'replay');
    const gift = offerLabel(s, 'gift');
    const message = s.islandDirty ? '保存失败，稍后重试' : sponsor.message;
    const t = clock(p);
    const ry = 419 + 7 * Math.sin(t * 2.2);
    halo(p, 450, ry, 208);
    oval(p, 450, 546, 110, 11, '#58373850');
    icon(p, 'sys', 0, 450, ry, 234);
    twinkle(p, 450, ry, 149, 109, age);
    if (result) burst(p, p.now - result.at);
    p.veil(90, 171, 720, 95);
    p.ink(live ? phase === 'first' ? '每日免费击球' : '再战一球' : result ?
      (hit ? '完美击球！' : '击球成功！') : '今日击球完成', 450, 217, 49, white, 624);
    if (!message) p.ink(result ? '冠军网球 +' + result.balls : live ? '瞄准金区赢 15 球' : '今日奖励已到账', 450, 604, 46, yellow, 633);

    const y = 692 + p.edge * .19;
    deck(p, 68, y, 764, 408);
    p.ink(live ? '球到金区时，点下方按钮' : retry ? '再挑战一次，保留上次奖励' : '明天再来挑战金区', 450, y + 56, 37, white, 703);
    const cy = y + 162, w = 600;
    // Read the marker position captured when the player pressed, not when
    // their thumb left the screen. Motion-off suppresses effects, not timing.
    const progress = live ? 1 - Math.abs((age / 1270) % 2 - 1) : result?.position ?? .5;
    p.panel(134, cy - 34, 632, 68, 34, '#05153d', '#97dcff', 4);
    p.panel(143, cy - 24, 614, 48, 24, p.grad(0, cy - 24, 0, cy + 24, '#72dfff', '#2079ed'));
    p.panel(450 - w * perfectRadius, cy - 28, 2 * w * perfectRadius, 56, 11,
      p.grad(0, cy - 28, 0, cy + 28, '#fff970', '#ffa515'), '#fffec4', 4);
    const cx = 150 + w * progress;
    p.circle(cx, cy, 38, navy);
    displayBall(p, '', cx, cy, 32, t);
    p.ink('普通 +5', 246, cy + 69, 32, aqua, 172);
    p.ink('金区 +15', 450, cy + 69, 34, yellow, 171);
    p.ink('普通 +5', 654, cy + 69, 32, aqua, 172);

    if (live) {
      p.button(159, y + 273, 582, 105, '击球', () => {
        if (age < 270 || s.islandDirty || save !== s.islands) return;
        const balls = scoreServe(s, day, phase, progress);
        if (balls) this.hit = { balls, position: progress, at: p.now };
      }, 'gold', 53);
    } else if (retry) {
      p.button(159, y + 273, 582, 105, retry, () => {
        if (age < 380 || (result && p.now - result.at < 550)) return;
        void sponsor.run('replay', () => {
          if (save !== s.islands || !shopOffer(s, 'replay', day)) return false;
          this.since = -1;
          return true;
        });
      }, 'aqua', 43);
    } else p.ink('今日已完成', 450, y + 324, 44, '#afff9c');

    if (message) {
      p.veil(0, 556, 900, 101);
      p.ink(message, 450, 605, 39, yellow, 618);
    }
    const fy = 1165 + p.edge * .45;
    deck(p, 68, fy, 764, 169);
    if (!sponsor.label('gift')) {
      icon(p, 'sys', 0, 172, fy + 83, 110);
      p.ink('赢来的球可以在精选里换外观', 509, fy + 60, 35, yellow, 520);
      p.ink('也可以去贴纸页抽取新贴纸', 509, fy + 113, 30, white, 520);
      return;
    }
    icon(p, 'sys', 6, 154, fy + 83, 115);
    p.ink('每日礼包', 321, fy + 53, 41, white, 191);
    p.ink('冠军网球 ×' + giftBalls, 321, fy + 111, 30, yellow, 196);
    if (gift) p.button(458, fy + 33, 333, 100, gift, () => {
      if (age < 330) return;
      void sponsor.run('gift', () => save === s.islands && shopOffer(s, 'gift', day));
    }, 'aqua', 39);
    else {
      const claimed = save.offers.date >= day && save.offers.gift;
      const status = claimed ? '已领取' : !offersLeft(save) ? '今日次数已用完' : '暂不可用';
      p.ink(status, 628, fy + 85, 39, claimed ? '#afff9c' : aqua, 317);
    }
  }
  private preview(p: Paint, s: ScreenState, item: Cosmetic, age: number) {
    const t = clock(p),
      g = p.g,
      dy = 9 * Math.sin(t * 2.9);
    const scale = rise(age / 286);
    g.save();
    g.translate(450, 648);
    g.scale(scale, scale);
    g.translate(-450, -648);
    if (item.slot === 'trail') {
      const x = 444 + 33 * Math.sin(t * 2),
        y = 538 + 23 * Math.cos(t * 2);
      halo(p, x + 217, y - 86, 118);
      meteor(p, item.id, x, y, 572, true);
    } else if (item.slot === 'ball') {
      halo(p, 450, 553 + dy, 251, true);
      oval(p, 450, 747, 91 + 0.85 * dy, 13, '#7039214d');
      displayBall(p, item.id, 450, 553 + dy, 130, t);
      twinkle(p, 450, 553 + dy, 151, 145, age);
    } else if (item.slot === 'frame') {
      halo(p, 450, 515 + dy, 198);
      art(p, s, item, 450, 523 + dy, 371);
    } else if (item === drawStickerPack) {
      const pool = remaining(s);
      deck(p, 65, 318, 770, 462);
      p.ink(pool.length ? '可抽取  ' + pool.length + ' / ' + collectionEnd + ' · 部分预览' : '贴纸', 450, 373, 37, yellow, 685);
      if (!pool.length) {
        const left = collectionEnd - s.islands.m1.stickers.length;
        p.ink(left ? '剩余 ' + left + ' 张贴纸在宝箱中' : '已集齐全部 ' + collectionEnd + ' 张贴纸', 450, 598, 46, yellow, 675);
      }
      pool.slice(0, 6).forEach((q, i) =>
        art(
          p,
          s,
          q,
          450 + 236 * ((i % 3) - (Math.min(3, pool.length - 3 * Math.floor(i / 3)) - 1) / 2),
          pool.length > 3 ? 496 + 169 * Math.floor(i / 3) + dy : 600 + dy,
          150,
        ),
      );
    } else if (item.sticker !== undefined) {
      halo(p, 450, 544 + dy, 302);
      drawSticker(p, item.sticker, 450, 544 + dy, 345, (age / 1000) % 2.7);
    } else {
      const boat = item.id === 'boat-orange';
      halo(p, 450, 544 + dy, 316);
      oval(p, 450, 747, 128 + 0.75 * dy, 15, '#7039214d');
      art(p, s, item, 450, 544 + dy, boat ? 595 : 354);
      twinkle(p, 450, 544 + dy, boat ? 307 : 216, 188, age);
    }
    g.restore();
  }
  private detail(p: Paint, s: ScreenState, age: number, goStickers: SetSticker, goChallenge: (tide?: boolean, honor?: boolean) => void) {
    const item = this.pick,
      state = usable(s, item);
    const price = item === drawStickerPack ? drawPrice(s) : item.price;
    const drawOnly = !hasLook(s, item) && item.sticker !== undefined;
    const cancel = () => this.finish();
    const owned = state === 'owned' || state === 'using';
    shopTitle(p, s, '外观预览', cancel);
    this.preview(p, s, item, age);
    drawRibbon(p, item === drawStickerPack ? '不重复获得' : item.name, 450, 854, 575);
    p.shiftY(p.edge * 0.26, () => {
      p.veil(6, 1027, 888, 267);
      art(p, s, item, 190, 1161, item.id === 'boat-orange' ? 172 : 150);
      p.ink(
        item === drawStickerPack
          ? '随机贴纸'
          : item.slot === 'sticker'
            ? '抽取贴纸'
            : item.source
              ? '海岛限定'
              : '冠军商店',
        322,
        1089,
        ui.section,
        white,
        487,
        'left',
      );
      p.text(
        item === drawStickerPack ? state === 'sold' ? '当前没有可抽取的贴纸' :
          '未拥有的贴纸等概率抽取，宝箱预留除外' : description[item.slot],
        322,
        1156,
        ui.note,
        aqua,
        475,
        'left',
      );
      const balls = s.islands.m1.balls;
      const hint =
        state === 'short'
          ? '还差 ' + (price - balls) + ' 冠军网球'
          : state === 'exclusive'
            ? item.source + '可获得'
            : state === 'sold'
              ? s.islands.m1.stickers.length < collectionEnd ? '开箱后可装备' : '已集齐'
              : state === 'locked'
                ? '通关熔岩岛后可购买'
                : state === 'using' || s.stickerSlots.includes(item.sticker)
                  ? '使用中'
                  : '已拥有';
      if (state === 'buy' && price === 0) {
        p.ink('贴纸抽取券 ×' + s.islands.m1.tickets + ' · 消耗 1 张', 322, 1224, 36, yellow, 478, 'left');
      } else if (state === 'buy') {
        icon(p, 'sys', 0, 361, 1223, 73);
        p.ink(balls + '   →   ' + (balls - price), 426, 1225, 44, white, 367, 'left');
      } else p.ink(hint, 322, 1224, 37, state === 'short' ? yellow : white, 478, 'left');
    });
    if (state === 'sold' && this.returnToCaller) {
      p.button(94, ui.footerY + p.edge * 0.72, 712, ui.buttonH, this.returnLabel, cancel, 'gold', ui.button);
      return;
    }
    p.button(
      36,
      ui.footerY + p.edge * 0.72,
      270,
      ui.buttonH,
      this.returnToCaller ? this.returnLabel : '返回',
      cancel,
      'blue',
      ui.button,
    );
    const label =
      state === 'buy'
        ? !price ? '用券抽取' : item === drawStickerPack ? '抽取　　　 ' + price : '购买　　　 ' + price
        : state === 'sold'
          ? '设置贴纸'
          : drawOnly ? '去抽取' : !owned
            ? item.id.endsWith('-tide') ? '去回访' : item.id==='frame-legend' ? '查看荣誉' : '去挑战'
            : item.slot === 'sticker'
              ? '设置贴纸'
              : state === 'using'
                ? '恢复默认'
                : '立即使用';
    p.button(
      324,
      ui.footerY + p.edge * 0.72,
      540,
      ui.buttonH,
      label,
      () => {
        // Reduced motion skips animation only. A second tap at the same
        // position must not confirm a purchase on a freshly opened page.
        if (this.view !== 'detail' || this.pick !== item || p.now - this.since < (this.sameButtonDraw ? 300 : 220)) return;
        if (state === 'buy') {
          if (item === drawStickerPack && price !== drawPrice(s)) return;
          const result = buyLook(s, item.id);
          if (!result) {
            this.error = true;
            return;
          }
          this.paid = price;
          this.pick = result;
          this.switch('success');
        } else if (state === 'sold') goStickers();
        else if (drawOnly) {
          this.open(drawStickerPack);
          this.sameButtonDraw = true;
        }
        else if (!owned) goChallenge(item.id.endsWith('-tide'),item.id==='frame-legend');
        else if (item.slot === 'sticker') goStickers(item.sticker);
        else if (wearLook(s, item.id, state !== 'using')) this.finish(item.id);
        else this.error = true;
      },
      state === 'short' ? 'aqua' : 'gold',
      ui.button,
    );
    if (state === 'buy' && price) icon(p, 'sys', 0, 604, ui.footerY + p.edge * 0.72 + 52, 82);
  }
  private success(p: Paint, s: ScreenState, age: number, goStickers: SetSticker) {
    p.shiftY(-p.edge, () => wallet(p, s));
    const t = clock(p),
      v = rise(age / 410),
      j = 8 * Math.sin(t * 3);
    halo(p, 450, 555, 302 + 35 * Math.sin(Math.PI * v), this.pick.slot === 'ball');
    const g = p.g;
    if (this.paid && p.motion && age < 1280) {
      const amount = rise(age / 285);
      g.save();
      g.globalAlpha *= amount * clamp((1280 - age) / 310);
      p.ink('−' + this.paid, 796, 137 - p.edge + 31 * amount, 40, yellow, 127);
      g.restore();
    }
    burst(p, age);
    g.save();
    g.translate(450, 266 - p.edge * 0.5);
    const bounce = v + 0.18 * Math.sin(v * Math.PI);
    g.scale(bounce, bounce);
    p.ink(this.pick.sticker !== undefined ? '抽取成功！' : '购买成功！', 10, 0, 91, p.grad(0, -40, 0, 42, '#fffb9b', '#ffed51', '#ffbc17'), 444);
    for (const dx of [-1, 1]) icon(p, 'sys', 1, dx * 278, 14, 86);
    g.restore();
    const item = this.pick;
    const reveal = rise((age - 99) / 336);
    oval(p, 450, 753, 130 + j, 15, '#70392152');
    g.save();
    g.translate(450, 548 + j);
    const scale = reveal + 0.095 * Math.sin(Math.PI * reveal);
    g.scale(scale, scale);
    if (item.id === 'trail-star') icon(p, 'goods', 0, 0, 0, 443);
    else art(p, s, item, 0, 0, item.id === 'boat-orange' ? 581 : 352);
    g.restore();
    twinkle(p, 450, 555, item.id === 'boat-orange' ? 300 : 237, 188, age - 215);
    drawRibbon(p, item.name, 450, 853, 577);
    // The first slot confirms the purchase. The other two open real same-slot previews.
    const peers = (item.slot === 'sticker' ? shopStickers : [...exclusiveGoods, ...shopGoods]).filter(
      (q) => q.slot === item.slot && q.id !== item.id,
    );
    const choices = [
      item,
      ...peers.sort((a, b) => Number(hasLook(s, b)) - Number(hasLook(s, a))).slice(0, 2),
    ];
    choices.forEach((q, i) => {
      const x = 450 + (i - (choices.length - 1) / 2) * 274,
        y = 1152 + p.edge * 0.27;
      const r = rise((age - 205 - i * 52) / 288);
      g.save();
      g.translate(0, (1 - r) * 43);
      g.globalAlpha *= r;
      itemBox(p, x, y, -1, i === 0, 248);
      art(p, s, q, x, y, q.id === 'trail-star' ? 205 : 186);
      if (i === 0 || !hasLook(s, q)) {
        p.circle(x + 85, y - 82, 32, navy);
        icon(p, 'sys', i === 0 ? 7 : 8, x + 85, y - 82, i === 0 ? 61 : 46);
      }
      g.restore();
      if (i > 0) p.hit(x - 125, y - 125, 250, 250, () => this.open(q));
    });
    p.button(
      31,
      1410 + p.edge,
      354,
      149,
      this.returnToCaller ? this.returnLabel : '返回商店',
      () => this.finish(),
      'blue',
      53,
    );
    p.button(
      403,
      1410 + p.edge,
      467,
      149,
      item.slot === 'sticker' ? '设置贴纸' : '立即使用',
      () => {
        if (p.now - this.since < 380 || this.view !== 'success') return;
        if (item.slot === 'sticker') goStickers(item.sticker);
        else if (wearLook(s, item.id)) this.finish(item.id);
        else this.error = true;
      },
      'gold',
      58,
    );
  }
  draw(p: Paint, s: ScreenState, close: () => void, goStickers: SetSticker, goChallenge: (tide?: boolean, honor?: boolean) => void) {
    if (this.since < 0) this.since = p.now;
    const age = p.motion ? p.now - this.since : 1e5;
    // The opaque stall covers the full viewport, including the safe area.
    if (p.art.shopStand) shopScene(p, this.view === 'browse');
    else p.backplate();
    if (this.view === 'browse') this.browse(p, s, close, age);
    else if (this.view === 'detail') this.detail(p, s, age, goStickers, goChallenge);
    else this.success(p, s, age, goStickers);
    if (this.error) p.ink('保存失败，未发生变更', 450, 1391, ui.body, yellow);
  }
}
