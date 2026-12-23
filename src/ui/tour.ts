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
  shell,
  showPopup,
  spark,
  type PanelState,
} from './bookArt';

const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
const seasonGames = (n: number) => (n < 10 ? n + ' / 10' : n + ' 场');
const rate = (wins: number, played: number) => (played ? ((100 * wins) / played).toFixed(1) + '%' : '—');
const metal = ['#ef9a4f', '#cadbf2', '#ffe663', '#98f7eb', '#65deff', '#ea9aff', '#fdb844', '#ff656a'];
function season(p: Paint, s: ScreenState) {
  const score = s.rank10();
  const tier = soloTier(score);
  const start = soloTiers[tier].minimum;
  const next = soloTiers[tier + 1]?.minimum;
  const progress = next ? (score - start) / (next - start) : 1;
  const bob = p.motion ? Math.sin(p.now * 0.003) * 5 : 0;
  const x = 184,
    y = 304 + bob;
  p.shape(
    [
      [x - 99, y - 54],
      [x - 57, y - 30],
      [x + 57, y - 30],
      [x + 99, y - 54],
      [x + 93, y + 4],
      [x + 55, y + 40],
      [x - 55, y + 40],
      [x - 93, y + 4],
    ],
    '#d7ebff',
    ink,
    13,
  );
  const g = p.g;
  g.beginPath();
  g.moveTo(x, y - 83);
  g.lineTo(x + 64, y - 50);
  g.quadraticCurveTo(x + 70, y + 49, x, y + 85);
  g.quadraticCurveTo(x - 70, y + 49, x - 64, y - 50);
  p.finish(metal[tier], ink, 15);
  p.shape(
    [
      [x - 56, y - 44],
      [x, y - 72],
      [x, y + 72],
      [x - 45, y + 24],
    ],
    '#ffffff48',
  );
  p.shape(
    [
      [x, y - 44],
      [x + 14, y - 15],
      [x + 44, y - 10],
      [x + 22, y + 10],
      [x + 28, y + 41],
      [x, y + 27],
      [x - 28, y + 41],
      [x - 22, y + 10],
      [x - 44, y - 10],
      [x - 14, y - 15],
    ],
    '#fff',
    ink,
    9,
  );
  spark(p, 84, 204, 10 + bob);
  spark(p, 293, 341, 14 - bob, gold);
  p.ink('单打段位', 329, 184, 32, '#fff', 259, 'left');
  p.ink(s.levels10[tier], 329, 251, 56, '#fff', 263, 'left');
  p.ink(String(score), 830, 251, 65, gold, 191, 'right');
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
  const x = 136;
  if (i < 3) {
    p.shape(
      [
        [x - 24, y + 7],
        [x - 34, y + 47],
        [x, y + 35],
        [x + 34, y + 47],
        [x + 24, y + 7],
      ],
      '#f53253',
    );
    p.circle(x, y - 4, 33, ['#ffce07', '#c4d8ee', '#d98553'][i], ink, 4);
    p.circle(x - 1, y - 6, 26, '#ffffff30', '#fff9cb', 3);
    p.ink(String(i + 1), x, y - 5, 40, '#fff', 50);
  } else p.text(i + 1, x, y, 45, '#435c85');
}

function profile(p: Paint, s: ScreenState, id: number, state: PanelState) {
  const t = s.tour;
  const games = t.appearances[id];
  const data = [t.elo[id], t.mp[id], games, t.wins[id], rate(t.wins[id], games), t.perfect[id]];
  modal(p, state, 418, 756, (close) => {
    p.box(56, 418, 788, 756, '#165bd4', '#124ba9', 30);
    framedHead(p, id, s.colors[id], 330, 546, 163);
    p.ink(s.names[id], 448, 522, 61, '#fff', 302, 'left');
    p.text(s.role[id] + ' · ' + seasonGames(t.games[id]), 448, 598, 35, '#fff', 322, 'left');
    p.panel(94, 668, 712, 300, 28, '#10377e');
    ['角色分', '熟练度', '出场', '胜场', '胜率', '精准回击'].forEach((label, j) => {
      const x = 215 + (j % 3) * 236,
        y = 718 + Math.floor(j / 3) * 136;
      p.text(label, x, y, 32, '#b7efff', 202);
      p.text(data[j], x, y + 59, 48, '#fff', 219);
    });
    if (total(t.appearances) < s.records[0] || total(t.perfect) < s.records[2]) {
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
  season(p, s);
  const t = s.tour;
  const days = Math.max(0, Math.ceil((t.start + soloSeasonMs - Date.now()) / 86400000));
  const detail = more
    ? '生涯 ' + total(t.appearances) + ' 场　' + total(t.wins) + ' 胜　最长 ' + t.best + ' 拍'
    : 'S' + (t.history.length + 1) + '  海岛赛季　剩余 ' + days + ' 天';
  shell(p, 40, 448, 820, 902, detail);
  ['名次', '角色', more ? '熟练度' : '胜场', more ? '赛季出场' : '角色分'].forEach((label, j) =>
    p.text(label, [136, 310, 517, 696][j], 581, 31),
  );
  const order = s.names.map((_, i) => i).sort((a, b) => t.elo[b] - t.elo[a] || t.mp[b] - t.mp[a]);
  const a = changes(p, state, 'rank', Number(more));
  order.forEach((id, j) => {
    const press = p.hit(64, 618 + j * 120, 773, 105, () => showPopup(p, state, id));
    const y = 671 + j * 120 + (press ? 4 : 0);
    p.panel(64, y - 48, 773, 104, 17, ink);
    p.panel(64, y - 53, 773, 106, 17, press ? '#aaddff' : j ? '#eff8ff' : '#ffe879', ink, 4);
    medal(p, j, y);
    framedHead(p, id, s.colors[id], 260, y, 89);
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
  });
  if (s.disk10 === false) p.ink('本机存储不可用，进度仅本次有效', 450, 1381, 28, gold);
  else p.ink(more ? '换季保留生涯记录与熟练度' : '所有角色共享单打段位', 450, 1381, 29, '#fff');
  footer(p, '我的战绩', () => state.open?.('stats'), more ? '返回角色榜' : '生涯数据', toggle);
  if (typeof state.popup === 'number') profile(p, s, state.popup, state);
}

export function stats(p: Paint, s: ScreenState, back: () => void, act: Command, state = createPanelState()) {
  panelHeader(p, '我的战绩', 4, back);
  const [played, wins, perfect] = s.records;
  const a = phase(p, p.elapsed, 390);
  const bob = p.motion ? Math.sin(p.now * 0.003) * 7 : 0;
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
  const w1 = Math.min(265, String(wins).length * 69),
    w2 = Math.min(214, String(played).length * 53);
  const x = 450 - (w1 + w2 + 254) / 2;
  p.ink(String(wins), x + w1, 651, 111, gold, w1, 'right');
  p.ink('胜 /', x + w1 + 83, 665, 67, '#fff', 140);
  p.ink(String(played), x + w1 + 166, 662, 84, '#fff', w2, 'left');
  p.ink('场', x + w1 + w2 + 216, 665, 67);
  shell(p, 40, 758, 820, 583, '海岛单打');
  ['胜率', '累计精准回击', '最长回合'].forEach((label, j) => {
    const y = 918 + j * 131;
    mark(p, [8, 10, 0][j], 132, y, 91);
    p.text(label, 208, y, 43, '#fff', 342, 'left');
    const value = [rate(wins, played), perfect + ' 次', s.tour.best + ' 拍'][j];
    p.ink(value, 817, y, 53, gold, 264, 'right');
    p.rect(86, y + 64, 728, 3, '#08378388');
  });
  p.text(
    s.disk10 === false ? '本机存储不可用，进度仅本次有效' : '仅统计本机已完成的单打比赛',
    450,
    1294,
    31,
    '#d1f5ff',
  );
  footer(
    p,
    '角色榜',
    () => state.open?.('rank'),
    '开始比赛',
    () => act('play'),
  );
}
