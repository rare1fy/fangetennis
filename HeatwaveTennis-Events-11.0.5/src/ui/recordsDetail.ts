import { linesFor, type PlayerLine, type Scope } from '../core/playerBook';
import { framedHead, gold, ink, panelHeader, phase, shell } from './bookArt';
import type { Paint } from './paint';
import type { ScreenState } from './types';

const filters: [Scope, string][] = [
  ['all', '全部'],
  ['solo', '单打'],
  ['island', '道馆'],
];
const measures: [keyof PlayerLine, string][] = [
  ['longest', '最长回合'],
  ['perfect', '完美回击'],
  ['lobs', '高吊球'],
  ['casts', '导师融合'],
  ['ult', '大招'],
  ['fused', '融合大招'],
];

export class RecordsDetail {
  private player = 0;
  private scope: Scope = 'all';

  begin(s: ScreenState) {
    this.scope = 'all';
    this.player = s.hero;
  }

  draw(p: Paint, s: ScreenState, back: () => void) {
    panelHeader(p, '详细数据', 4, back);
    const lift = p.edge * 0.69;
    const pitch = 93 + lift * 0.21;
    p.panel(42, 169 - lift, 816, 102, 31, '#081937', ink, 5);
    filters.forEach(([mode, title], i) => {
      const x = 51 + i * 268;
      const down = p.hit(x, 175 - lift, 264, 90, () => {
        this.scope = mode;
      });
      if (mode === this.scope || down) {
        p.panel(x, 177 - lift, 262, 86, 23, p.grad(0, 177 - lift, 0, 263 - lift, '#83e4ff', '#3396ff', '#1657d9'), '#91ecff', 3);
      }
      p.ink(title, x + 131, 218 - lift + (down ? 4 : 0), 45, mode === this.scope ? '#fff' : '#8fb5e5', 220);
    });
    const lines = linesFor(s.playerBook, this.scope);
    shell(p, 41, 297 - lift, 818, 652 + 6 * (pitch - 93));
    const centers = [164, 327, 431, 563, 739];
    ['球员', '场次', '胜场', '胜率', '得分 / 失分'].forEach((label, j) =>
      p.text(label, centers[j], 337 - lift, 32, '#d4eaff', j === 4 ? 187 : 114),
    );
    lines.forEach((row, id) => {
      const active = id === this.player;
      const top = 373 - lift + id * pitch;
      const press = p.hit(59, top, 782, pitch - 2, () => {
        this.player = id;
      });
      const y = top + (pitch - 7) / 2 + (press ? 2 : 0);
      const color = active ? '#ffea77' : id % 2 ? '#daeeff' : '#f1faff';
      p.g.save();
      p.g.globalAlpha *= 1 - 0.6 * (1 - phase(p, p.elapsed - id * 28, 205)) ** 2;
      p.panel(59, top + (press ? 2 : 0), 782, pitch - 7, 18, press ? '#a5ddff' : color, active ? '#ffe131' : ink, 4);
      framedHead(p, id, s.colors[id], 113, y - 2, 62 + lift * 0.14);
      p.text(s.names[id], 209, y, 36, ink, 100);
      p.text(row.games, centers[1], y, 39, ink, 92);
      p.text(row.wins, centers[2], y, 39, ink, 92);
      const percent = row.games ? ((100 * row.wins) / row.games).toFixed(1) + '%' : '—';
      p.text(percent, centers[3], y, 36, row.games ? '#0754ba' : '#6981a5', 133);
      p.text(row.scored + ' / ' + row.conceded, centers[4], y, 35, ink, 172);
      p.g.restore();
    });
    const id = this.player;
    const selected = lines[id];
    const label = selected.games
      ? selected.wins + ' 胜  ' + (selected.games - selected.wins) + ' 负'
      : '暂无比赛';
    const top = 985 + lift * 0.36;
    const more = lift * 0.64;
    p.veil(-129, top, 1158, 329 + more);
    framedHead(p, id, s.colors[id], 100, top + 40, 59);
    p.ink(s.names[id] + ' · 技术统计', 148, top + 41, 38, '#fff', 391, 'left');
    p.ink(label, 815, top + 41, 35, gold, 264, 'right');
    for (let j = 1; j < 3; j++) p.rect(63 + 258 * j, top + 101, 3, 200 + more, '#8bcaff44');
    measures.forEach(([key, name], i) => {
      const x = 192 + (i % 3) * 258,
        y = top + (i < 3 ? 118 + more / 4 : 230 + (3 * more) / 4);
      p.ink(name, x, y, 31, '#c6e5ff', 208);
      p.ink(selected.games ? String(selected[key]) : '—', x, y + 51, 46, '#fff', 205);
    });
    const historic =
      s.records[0] - s.playerBook.solo.reduce((n, r, i) => n + r.games + s.playerBook.island[i].games, 0);
    const note =
      s.disk10 === false
        ? '本机存储不可用，进度仅本次有效'
        : historic > 0
          ? '旧版 ' + historic + ' 场仅计入总战绩，未分配给球员'
          : '点选球员查看明细 · 仅统计本机已完成的单打和道馆';
    p.ink(note, 450, 1362 + lift, 30, '#e1f5ff', 816);
    p.button(99, 1412 + p.edge, 702, 127, '返回我的战绩', back, 'gold', 55);
  }
}
