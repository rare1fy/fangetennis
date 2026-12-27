import { rankIcon } from './rankArt';
import { soloTier } from '../core/progress';
import type { Board, Standing } from '../core/types';
import { Paint, white, mint, ice, yellow } from './paint';
import { fields, mark } from './bookArt';
import type { Command, ScreenState } from './types';

// Keep page position local to the received standings. A refresh or season
// rollover returns to the leaders without mutating the network snapshot.
const pages = new WeakMap<Board, { page: number; at: number }>();
const pageSize = 5;
const top = [
  ['#ffbe22', '#d77000', '#ffef9c'],
  ['#9fcfea', '#6283bf', '#f5fcff'],
  ['#ef9154', '#ac4c35', '#ffdac3'],
];

function remaining(deadline: number) {
  const minutes = Math.ceil((deadline - Date.now()) / 60000);
  if (minutes <= 0) return '赛季已结束，刷新查看';
  const hours = Math.floor(minutes / 60);
  return (
    '剩余 ' +
    (hours >= 24
      ? Math.floor(hours / 24) + ' 天 ' + (hours % 24) + ' 小时'
      : hours
        ? hours + ' 小时 ' + (minutes % 60) + ' 分'
        : minutes + ' 分钟')
  );
}

function standing(p: Paint, s: ScreenState, row: Standing, y: number, own: boolean) {
  const medal = top[row.rank - 1];
  const [fill, shade, number] = medal ?? ['#3568c3', '#1c3689', white];
  if (own) p.panel(36, y - 7, 828, 158, 29, mint, '#103154', 5);
  p.box(43, y, 814, 139, fill, shade, 24);
  p.panel(159, y + 10, 685, 106, 17, own ? '#096378' : '#092769');
  if (medal) rankIcon(p, row.rank - 1, 100, y + 62, 111);
  else p.ink(row.rank, 100, y + 63, 50, number, 89);
  p.portrait(row.id, 174, y + 20, 86, fields[row.id]);
  p.ink(own ? '我' : s.names[row.id], 289, y + 42, 39, own ? mint : white, 208, 'left');
  p.ink('#' + row.uid.slice(-6), 289, y + 86, 28, ice, 202, 'left');
  p.ink(row.wins + '胜 ' + row.losses + '负', 571, y + 65, 31, white, 185);
  p.ink(row.score, 813, y + 64, 49, yellow, 134, 'right');
}

export function seasonBoard(p: Paint, s: ScreenState, act: Command) {
  const board = s.lan.board;
  p.title('赛季榜', () => act('lan'));
  p.button(745, 28 - p.edge, 122, 103, '刷新', () => act('leaderboard'), 'blue', 39);
  if (!board) {
    p.ink('正在读取排名', 450, 775, 50);
    return;
  }
  const { me } = board;
  const size = Math.min(20, board.rows.length);
  const count = Math.ceil(size / pageSize);
  let cursor = pages.get(board);
  if (!cursor) {
    cursor = { page: 0, at: p.now - p.elapsed };
    pages.set(board, cursor);
  }
  cursor.page = Math.max(0, Math.min(cursor.page, count - 1));
  const turn = (by: number) => {
    cursor.page += by;
    cursor.at = p.now;
  };
  const wave = p.motion ? Math.sin(p.now * 0.004) : 0;
  const lift = p.edge * 0.71;
  p.g.save();
  p.g.translate(0, -lift);
  p.veil(-64, 186, 1028, 242);
  const tier = soloTier(me.score);
  rankIcon(p, tier + 3, 152, 296 + wave * 5, 192);
  p.ink('S' + board.season, 306, 243, 32, ice, 73);
  p.ink(s.levels10[tier], 368, 244, 42, yellow, 177, 'left');
  p.ink(remaining(board.endsAt), 822, 245, 30, ice, 251, 'right');
  p.ink('我', 309, 345, 41, mint);
  p.ink(me.rank ? '第 ' + me.rank + ' 名' : '未上榜', 370, 345, 40, white, 222, 'left');
  p.ink(me.score + ' 分', 802, 344, 45, yellow, 188, 'right');
  p.g.restore();
  if (!size) {
    mark(p, 45, 450, 761 + wave * 8, 252);
    p.ink('本赛季还没有排名', 450, 947, 55);
    p.ink('打一场排位，争取第一个上榜', 450, 1026, 36, ice);
    p.button(101, 1242, 698, 146, '快速排位', () => act('match'), 'gold', 61);
    return;
  }
  const head = 493 - lift * 0.68;
  p.ink('名次', 102, head, 34, ice);
  p.ink('球员', 314, head, 34, ice);
  p.ink('战绩', 572, head, 34, ice);
  p.ink('积分', 754, head, 34, ice);
  const start = cursor.page * pageSize;
  for (let i = 0; i < pageSize && start + i < size; ++i) {
    const row = board.rows[start + i];
    const u = p.motion ? Math.min(1, Math.max(0, (p.now - cursor.at - i * 26) / 190)) : 1;
    const g = p.g;
    g.save();
    g.translate(0, 30 * (1 - u) ** 3);
    g.globalAlpha *= 0.28 + 0.72 * u;
    standing(p, s, row, head + 50 + i * (165 + lift * 0.41), row.uid === me.uid);
    g.restore();
  }
  p.ink(cursor.page + 1 + ' / ' + count, 450, 1470 + p.edge, 54, white, 205);
  for (const dir of [-1, 1]) {
    const x = dir < 0 ? 50 : 573,
      label = dir < 0 ? '‹ 上一页' : '下一页 ›';
    if (cursor.page + dir >= 0 && cursor.page + dir < count)
      p.button(x, 1411 + p.edge, 277, 122, label, () => turn(dir), 'blue', 46);
    else {
      p.panel(x, 1411 + p.edge, 277, 122, 24, '#11285c96');
      p.ink(label, x + 138, 1472 + p.edge, 42, '#83a9d9');
    }
  }
}
