import { rankIcon } from './rankArt';
import type { Paint } from './paint';
import type { Command, ScreenState } from './types';
import { soloSeasonMs, soloTier, soloTiers } from '../core/progress';
import {
  changes,
  createPanelState,
  footer,
  framedHead,
  gold,
  ink,
  mark,
  modal,
  panelHeader,
  phase,
  rays,
  showPopup,
  spark,
  type PanelState,
} from './bookArt';

const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
const seasonGames = (n: number) => (n < 10 ? n + ' / 10' : n + ' 场');
const rate = (wins: number, played: number) => (played ? ((100 * wins) / played).toFixed(1) + '%' : '—');
function season(p: Paint, s: ScreenState, state: PanelState) {
  const score = s.rank10();
  const tier = soloTier(score);
  const start = soloTiers[tier].minimum;
  const next = soloTiers[tier + 1]?.minimum;
  const progress = next ? (score - start) / (next - start) : 1;
  const bob = p.motion ? Math.sin(p.now * 0.003) * 5 : 0;
  const x = 184,
    y = 304 + bob;
  p.veil(-90, 166, 1080, 251);
  rankIcon(p, tier + 3, x, y - 13, 226);
  const pressed = p.hit(40, 166, 820, 251, () => showPopup(p, state, -1));
  p.panel(619, 179, 211, 44, 19, pressed ? '#3b8de1' : '#0b347a', '#82d6ff', 2);
  p.ink('段位规则  ›', 725, 201, 30, '#c3f5ff', 192);
  spark(p, 84, 204, 10 + bob);
  spark(p, 293, 341, 14 - bob, gold);
  p.ink('单打段位', 329, 202, 32, '#fff', 259, 'left');
  p.ink(s.levels10[tier], 329, 260, 56, '#fff', 263, 'left');
  p.ink(String(score), 830, 265, 57, gold, 244, 'right');
  p.panel(334, 306, 496, 29, 15, '#163271', ink, 5);
  const width = 486 * Math.max(0, progress) * (1 - (1 - phase(p, p.elapsed, 580)) ** 3);
  if (width > 0) p.panel(339, 310, width, 20, 10, '#7af22f');
  p.ink(
    next ? '再得 ' + (next - score) + ' 分晋级' + s.levels10[tier + 1] : '已达到最高段位',
    330,
    377,
    34,
    '#fff',
    504,
    'left',
  );
}

function medal(p: Paint, i: number, y: number) {
  if (i < 3) rankIcon(p, i, 136, y, 103);
  else p.text(i + 1, 136, y, 45, '#435c85');
}

function rankRules(p: Paint, s: ScreenState, state: PanelState) {
  const tier = soloTier(s.rank10());
  modal(p, state, 131, 1328, (close) => {
    p.box(56, 131, 788, 1328, '#1157b5', '#071c41', 42);
    p.ink('单打段位', 450, 208, 61, '#fff', 540);
    p.text('以标准难度、抢 7 分为例', 450, 277, 32, '#cbf5ff', 647);
    ['段位', '门槛', '胜利', '失利'].forEach((heading, j) =>
      p.ink(heading, [290, 485, 620, 750][j], 337, 31, '#daf5ff', 107),
    );
    soloTiers.forEach((t, j) => {
      const cy = 426 + 122 * j,
        current = j === tier;
      p.panel(84, cy - 56, 732, 112, 22, current ? '#ffeb7b' : '#093b8a', current ? '#fff9c7' : '#3779ce', 3);
      rankIcon(p, j + 3, 153, cy, 111);
      p.text(s.levels10[j], 297, cy, 36, current ? '#082654' : '#fff', 173);
      p.text(t.minimum, 485, cy, 37, current ? '#082654' : '#cbf5ff', 122);
      p.text('+' + t.win, 620, cy, 39, current ? '#07583a' : '#6bffc7', 104);
      p.text(t.loss ? '−' + t.loss : '不扣', 750, cy, 34, current ? '#894114' : '#ffd1ac', 107);
    });
    p.ink('赛季内保段 · 难度和局长影响积分', 450, 1159, 33, '#fff', 690);
    p.text('道馆首通按宝箱档位加 8 / 12 / 20 分', 450, 1216, 32, '#ffef90', 711);
    p.text('重打和失败不扣分，也不重复加分', 450, 1263, 31, '#d4eeff', 682);
    p.button(126, 1310, 648, 105, '返回榜单', close, 'gold', 47);
  });
}

import {frameArt} from './m1Style';
function profile(p: Paint, s: ScreenState, id: number, state: PanelState) {
  const t = s.tour;
  const games = t.appearances[id];
  const data = [t.elo[id], t.mp[id], games, t.wins[id], rate(t.wins[id], games), t.perfect[id]];
  modal(p, state, 418, 756, (close) => {
    p.box(56, 418, 788, 756, '#165bd4', '#124ba9', 30);
    framedHead(p, id, s.colors[id], 289, 535, 149);
    if(id===s.hero)frameArt(p,s.islands.m1.wear.frame,289,535,149);
    p.ink(s.names[id], 407, 504, 61, '#fff', 302, 'left');
    p.text(s.role[id] + ' · ' + seasonGames(t.games[id]), 407, 575, 35, '#fff', 322, 'left');
    p.panel(94, 668, 712, 300, 28, '#10377e');
    ['角色分', '熟练度', '出场', '胜场', '胜率', '精准回击'].forEach((label, j) => {
      const x = 215 + (j % 3) * 236,
        y = 718 + Math.floor(j / 3) * 136;
      p.text(label, x, y, 32, '#b7efff', 202);
      p.text(data[j], x, y + 59, 48, '#fff', 219);
    });
    const islandGames = s.playerBook.island.reduce((n, row) => n + row.games, 0);
    const islandPerfect = s.playerBook.island.reduce((n, row) => n + row.perfect, 0);
    if (total(t.appearances) + islandGames < s.records[0] || total(t.perfect) + islandPerfect < s.records[2]) {
      p.text('旧版存档缺少部分球员记录', 450, 991, 25, '#fff');
    }
    p.button(100, 1012, 700, 111, '返回榜单', close, 'gold', 52);
  });
}

export function ranking(
  p: Paint,
  s: ScreenState,
  more: boolean,
  toggle: () => void,
  back: () => void,
  state = createPanelState(),
) {
  panelHeader(p, more ? '生涯数据' : '本机角色榜', more ? 4 : 1, more ? toggle : back);
  const lift = p.edge * 0.69;
  p.shiftY(-lift, () => season(p, s, state));
  const t = s.tour;
  const days = Math.max(0, Math.ceil((t.start + soloSeasonMs - Date.now()) / 86400000));
  const detail = more
    ? '生涯 ' + total(t.appearances) + ' 场　' + total(t.wins) + ' 胜　最长 ' + t.best + ' 拍'
    : 'S' + (t.history.length + 1) + '  海岛赛季　剩余 ' + days + ' 天';
  const pitch = 120 + lift / 3;
  p.veil(-56, 448 - lift, 1012, 156);
  p.ink(detail, 450, 494 - lift, 43, '#fff', 770);
  ['名次', '角色', more ? '熟练度' : '胜场', more ? '赛季出场' : '角色分'].forEach((label, j) =>
    p.ink(label, [136, 310, 517, 696][j], 567 - lift, 33, '#d5ebff'),
  );
  const order = s.names.map((_, i) => i).sort((a, b) => t.elo[b] - t.elo[a] || t.mp[b] - t.mp[a]);
  const a = changes(p, state, 'rank', Number(more));
  order.forEach((id, j) => {
    const top = 618 - lift + j * pitch;
    const press = p.hit(64, top, 773, pitch - 14, () => showPopup(p, state, id));
    const y = top + (pitch - 14) / 2 + (press ? 4 : 0);
    const half = (pitch - 14) / 2;
    const reveal = phase(p, p.elapsed - j * 28, 205);
    p.g.save();
    p.g.globalAlpha *= 1 - 0.6 * (1 - reveal) ** 2;
    p.panel(64, y - half + 5, 773, pitch - 16, 17, ink);
    p.panel(
      64,
      y - half,
      773,
      pitch - 14,
      17,
      press ? '#aaddff' : j ? (j % 2 ? '#eff8ff' : '#d7ebff') : '#ffe879',
      ink,
      4,
    );
    medal(p, j, y);
    const size = 81 + lift * 0.16;
    framedHead(p, id, s.colors[id], 260, y - 2, size);
    if(id===s.hero)frameArt(p,s.islands.m1.wear.frame,260,y - 2,size,true);
    p.text(s.names[id], 368, y, 39, '#0a1424', 115);
    const offset = 10 * (1 - a.t) ** 3;
    p.text(more ? t.mp[id] : t.wins[id], 517 + offset, y, 45, '#0a1424', 159);
    const active = more && t.games[id] >= 10;
    p.text(
      more ? seasonGames(t.games[id]) : t.elo[id],
      696 + offset,
      y,
      more ? 35 : 44,
      active ? '#007842' : '#0850af',
      171,
    );
    p.shape(
      [
        [795, y - 14],
        [805, y - 14],
        [815, y],
        [805, y + 14],
        [795, y + 14],
        [804, y],
      ],
      '#0850af',
    );
    p.g.restore();
  });
  if (s.disk10 === false) p.ink('本机存储不可用，进度仅本次有效', 450, 1381 + lift, 28, gold);
  else p.ink(more ? '换季保留生涯记录与熟练度' : '所有角色共享单打段位', 450, 1381 + lift, 29, '#fff');
  footer(p, '我的战绩', () => state.open?.('stats'), more ? '返回角色榜' : '生涯数据', toggle);
  if (state.popup === -1) rankRules(p, s, state);
  else if (typeof state.popup === 'number') profile(p, s, state.popup, state);
}

export function stats(p: Paint, s: ScreenState, back: () => void, act: Command, state = createPanelState()) {
  panelHeader(p, '我的战绩', 4, back);
  const [played, wins, perfect] = s.records;
  const a = phase(p, p.elapsed, 390);
  const bob = p.motion ? Math.sin(p.now * 0.003) * 7 : 0;
  p.g.save();
  p.g.translate(0, -p.edge * 0.58);
  rays(p, 449, 395, 305, '#ffffff21');
  p.g.save();
  p.g.translate(450, 561);
  p.g.scale(1, 0.11);
  p.circle(0, 0, 202, '#11367a44');
  p.g.restore();
  mark(p, 1, 450, 379 + bob, 387 * (1 - 0.34 * (1 - a) ** 3));
  for (let j = 0; j < 7; j++) {
    const angle = j * 2.4,
      t = p.motion ? p.now * 0.004 + j : 0;
    spark(
      p,
      449 + 317 * Math.cos(angle),
      390 + 186 * Math.sin(angle),
      10 + 6 * Math.cos(t),
      j % 2 ? '#fff' : gold,
    );
  }
  p.g.restore();
  const w1 = Math.min(265, String(wins).length * 69),
    w2 = Math.min(214, String(played).length * 53);
  const x = 450 - (w1 + w2 + 254) / 2;
  const baseline = 664 - p.edge * 0.24;
  p.ink(String(wins), x + w1, baseline - 13, 111, gold, w1, 'right');
  p.ink('胜 /', x + w1 + 83, baseline, 67, '#fff', 140);
  p.ink(String(played), x + w1 + 166, baseline - 3, 84, '#fff', w2, 'left');
  p.ink('场', x + w1 + w2 + 216, baseline, 67);
  const extra = p.edge * 0.73;
  p.veil(-116, 758, 1132, 583 + extra);
  p.ink('本机总战绩', 450, 804, 45, '#fff', 683);
  ['胜率', '累计精准回击', '最长回合'].forEach((label, j) => {
    const y = 918 + j * 131 + ((j + 0.5) * extra) / 3;
    mark(p, [8, 10, 0][j], 132, y, 91);
    p.ink(label, 208, y, 43, '#fff', 342, 'left');
    const value = [rate(wins, played), perfect + ' 次', s.recordsBest + ' 拍'][j];
    p.ink(value, 817, y, 53, gold, 264, 'right');
    p.rect(86, y + 64 + extra / 6, 728, 3, '#ffffff36');
  });
  p.ink(
    s.disk10 === false ? '本机存储不可用，进度仅本次有效' : '本机单打与道馆 · 含历史总战绩',
    450,
    1294 + extra,
    31,
    '#d1f5ff',
  );
  footer(
    p,
    '角色榜',
    () => state.open?.('rank'),
    '详细数据',
    () => state.open?.('recordsDetail'),
  );
}
