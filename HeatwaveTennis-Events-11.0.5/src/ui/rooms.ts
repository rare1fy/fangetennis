import { canField } from '../core/m3Career';
import { Paint, white, yellow } from './paint';
import { mark, phase } from './bookArt';
import { settle } from './navigationMotion';
import { arrows } from './lobby';
import { seasonBoard } from './seasonBoard';
import type { Command, ScreenState } from './types';

function slots(p: Paint, code: string, y: number) {
  for (let j = 0; j < 6; j++) {
    const x = 78 + j * 126,
      focus = j === code.length;
    p.panel(x, y, 109, 120, 19, '#0c2450', focus ? '#ffde04' : '#030e23', 6);
    p.ink(
      code[j] || (focus && (!p.motion || p.now % 1000 < 550) ? '|' : ''),
      x + 54,
      y + 61,
      80,
      code.length === 6 ? yellow : white,
      95,
    );
  }
}
export function dialog(
  p: Paint,
  head: string,
  note: string,
  icon: number,
  label: string,
  go: () => void,
  cancel?: () => void,
  elapsed = p.elapsed,
) {
  p.targets.length = 0;
  const g = p.g,
    t = p.motion ? elapsed : 500;
  g.save();
  g.globalAlpha = 0.42 + 0.58 * Math.min(1, t / 150);
  p.fillScreen('#020b29ad');
  g.globalAlpha = 1;
  p.shiftY(36 * settle(t), () => {
    p.box(69, 575, 762, 543, '#1c5dcb', '#103a98', 34);
    if (icon === 8) p.panel(76, 582, 748, 175, 25, '#ef4c46');
    mark(p, icon, 450, 563 + 5 * Math.sin(t * 0.009), 176 * (1 - .46 * settle(t - 42, 300)));
    p.ink(head, 450, 718, 64, white, 695);
    note
      .split('\n')
      .slice(0, 2)
      .forEach((s, i) => p.ink(s, 450, 819 + i * 52, 37, white, 678));
    if (cancel) p.button(106, 920, 286, 125, '取消', cancel, 'blue', 47);
    p.button(
      cancel ? 418 : 106,
      920,
      cancel ? 377 : 688,
      125,
      label,
      go,
      label === '退出比赛' ? 'red' : 'gold',
      50,
    );
  });
  g.restore();
}
export function roomScreen(
  p: Paint,
  s: ScreenState,
  act: Command,
  code: string,
  digit: (key: string) => void,
  warning: string,
) {
  const room = s.lan,
    i = s.hero,
    status = room.status,
    home = () => act('home'),
    menu = () => act('lan');
  const t = p.motion ? p.now : 0;
  if (status === 'leaderboard') return seasonBoard(p, s, act);
  if (status === 'menu') {
    p.title('联机对战', home);
    const lift = p.edge * 0.48;
    const avatar = 278 + lift * 0.72;
    const slide = 1 - phase(p, p.elapsed, 320);
    p.avatar(i, 450 - avatar / 2, 387 - lift - avatar + Math.sin(t * 0.005) * 4 + 27 * slide ** 3, avatar);
    p.shiftY(-lift, () => {
      if(s.circuit.xp.some((_,id)=>id!==i && canField(s,id))) arrows(p, s, act, 295, 297);
      else {
        p.ink('主线第 3 关',737,249,33,white,268);
        p.ink('雷影加入',737,299,38,'#ffed87',226);
      }
      p.veil(228, 377, 444, 76);
      p.ink(s.names[i], 389, 415, 44, white, 142);
      p.panel(476, 391, 104, 49, 10, s.colors[i]);
      p.ink(s.role[i], 528, 416, 32);
    });
    p.shiftY(-p.edge * 0.25, () => {
      p.button(39, 481, 216, 113, '', () => act('leaderboard'), 'purple');
      mark(p, 46, 88, 534, 80);
      p.ink('赛季榜', 184, 534, 36, white, 119);
      p.button(276, 474, 348, 126, '', () => act('match'), 'gold');
      mark(p, 42, 337, 535 + Math.sin(t * 0.006) * 4, 100);
      p.actionText('快速排位', 495, 532, 49, 212);
      p.button(645, 481, 216, 113, '', () => act('cloud'), 'blue');
      mark(p, 51, 692, 534, 75);
      p.ink('云存档', 789, 534, 36, white, 117);
    });
    const extra = p.edge * 0.19;
    p.veil(-50, 628 - extra, 1000, 232 + extra);
    p.ink(warning || room.message || '输入六位房间号', 450, 680 - extra / 2, 39, warning ? yellow : white, 773);
    slots(p, code, 731 - extra / 4);
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '清空', '0', '删除'].forEach((key, j) => {
      const x = 76 + 255 * (j % 3),
        y = 881 + (119 + extra) * Math.floor(j / 3);
      p.button(
        x,
        y,
        236,
        94 + extra,
        key,
        () => digit(key),
        key.length === 1 ? 'blue' : 'dark',
        key.length === 1 ? 54 : 40,
      );
    });
    p.button(40, 1410 + p.edge, 391, 130, '＋ 创建房间', () => act('create'), 'blue', 51);
    p.button(468, 1410 + p.edge, 392, 130, '加入房间 »', () => digit('Enter'), 'gold', 54);
    return;
  }
  if (status === 'waiting') {
    const ranked = !!room.ranked,
      host = !!room.url && !ranked;
    p.title(ranked ? '快速排位' : host ? '等待对手' : '等待开赛', ranked ? menu : home);
    p.g.save();
    p.g.translate(0, -p.edge * 0.41);
    p.veil(-42, 224, 984, 310);
    if (ranked) {
      const seconds = Math.floor(p.elapsed / 1000);
      mark(p, 30, 125, 245, 142);
      p.ink('正在匹配', 450, 289, 58);
      p.ink(Math.floor(seconds / 60) + ' : ' + String(seconds % 60).padStart(2, '0'), 450, 390, 74, yellow);
      p.ink(room.message || '找到对手后自动开赛', 450, 480, 36, white, 735);
    } else {
      mark(p, host ? 4 : 8, 100, 235, 105);
      p.ink(host ? '我的房间号' : '已加入房间', 450, 272, 43);
      slots(p, room.code || '', 325);
      p.ink(
        room.message || (host ? '把房间号或邀请链接发给好友' : '已准备就绪，等房主连接'),
        450,
        486,
        32,
        yellow,
        746,
      );
    }
    p.g.restore();
    p.shape(
      [
        [-10, 713],
        [910, 658],
        [910, 1113],
        [-10, 1157],
      ],
      '#ff4840',
      '#040a24',
      9,
    );
    p.shape(
      [
        [-10, 713],
        [503, 682],
        [399, 1138],
        [-10, 1157],
      ],
      '#18a6ff',
      '#040a24',
      9,
    );
    p.avatar(i, 12, 612 + Math.sin(t * 0.004) * 6, 473);
    const g = p.g;
    g.save();
    g.translate(670, 832 + Math.sin(t * 0.005) * 7);
    p.circle(0, -102, 87, '#092045');
    p.circle(-89, -94, 37, '#092045');
    p.panel(-101, -35, 202, 178, 74, '#092045');
    for (const dir of [-1, 1]) {
      g.save();
      g.scale(dir, 1);
      p.shape(
        [
          [5, 88],
          [82, 90],
          [124, 213],
          [155, 230],
          [155, 247],
          [65, 247],
          [0, 169],
        ],
        '#092045',
      );
      p.shape(
        [
          [52, -28],
          [151, 8],
          [114, 100],
          [69, 62],
        ],
        '#092045',
      );
      g.restore();
    }
    g.restore();
    p.ink('?', 671, 938, 155);
    p.ink('VS', 450, 866, 114, yellow);
    for (let j = 0; j < 2; j++) {
      p.panel(84 + 434 * j, 1091, 298, 88, 20, '#112b57', '#040d25', 6);
      p.ink(
        j ? (ranked ? '寻找对手' : host ? '等待加入' : '等待房主') : s.names[i] + '  ' + s.role[i],
        233 + 434 * j,
        1133,
        40,
        white,
        266,
      );
    }
    if (ranked) {
      p.ink('同一对手每天最多计分 3 场', 450, 1297 + p.edge * 0.43, 42, yellow);
      for (let j = 0; j < 3; j++) p.circle(409 + 41 * j, 1364 + p.edge * 0.55, 9 + 4 * Math.sin(t * 0.006 - j), white);
      p.button(97, 1410 + p.edge, 706, 130, '取消匹配', menu, 'blue', 53);
      return;
    }
    p.ink(host ? '好友加入后自动开赛' : '连接后自动开赛', 450, 1297 + p.edge * 0.43, 42);
    if (room.url) p.ink(room.url, 450, 1350 + p.edge * 0.53, 27, white, 824);
    if (host) p.button(389, 1410 + p.edge, 475, 130, '复制邀请链接', () => act('copy'), 'gold', 52);
    p.button(39, 1410 + p.edge, host ? 322 : 822, 130, '离开房间', home, 'blue', 48);
    return;
  }
  p.backplate();
  if (status === 'error')
    return dialog(p, '联机提示', room.message || '无法连接对手', 8, '重新连接', menu, home);
  const title = { connecting: '正在连接', hold: '等待重连', again: '再来一场' }[status];
  const note = {
    connecting: '正在同步球员信息',
    hold: '保留当前比分，请保持网络畅通',
    again: '等待对方确认',
  }[status];
  dialog(p, title, note, status === 'again' ? 0 : 5, status === 'connecting' ? '取消连接' : '返回大厅', home);
  for (let j = 0; j < 3; j++) p.circle(413 + 37 * j, 875, 8 + 4 * Math.sin(t * 0.008 - j), yellow);
}
