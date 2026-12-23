import type { Paint } from './paint';
import type { Command, Page, ScreenState } from './types';
import {
  changes,
  createPanelState,
  cyan,
  footer,
  framedHead,
  gold,
  ink,
  mark,
  modal,
  panelHeader,
  shell,
  showPopup,
  spark,
  units,
  type PanelState,
} from './bookArt';

export { createPanelState } from './bookArt';
export { help, practice, skillPanel } from './book';
export { ranking, stats } from './tour';

function settingsLink(p: Paint, y: number, symbol: number, label: string, tap: () => void) {
  const pressed = p.hit(70, y - 63, 760, 126, tap);
  if (pressed) y += 6;
  p.box(70, y - 63, 760, 126, pressed ? '#097ddd' : '#1d9bff', '#0872d3', 20);
  mark(p, symbol, 146, y, 90);
  p.ink(label, 220, y, 45, '#fff', 518, 'left');
  p.shape(
    [
      [772, y - 20],
      [786, y - 20],
      [800, y],
      [786, y + 20],
      [772, y + 20],
      [786, y],
    ],
    '#fff',
  );
}

function settingLabel(p: Paint, symbol: number, label: string, y: number) {
  mark(p, symbol, 141, y, 87);
  p.ink(label, 216, y, 46, '#fff', 135, 'left');
}

function choices(
  p: Paint,
  state: PanelState,
  key: string,
  y: number,
  options: string[],
  selected: number,
  choose: (value: number) => void,
) {
  const width = 420 / options.length;
  const { at } = changes(p, state, key, selected, 175);
  p.panel(374, y - 43, 428, 86, 16, '#0b2d70', ink, 5);
  p.panel(379 + width * at, y - 38, width - 2, 76, 13, '#379615');
  p.panel(379 + width * at, y - 38, width - 2, 69, 13, '#70d522');
  options.forEach((option, j) => {
    const x = 378 + width * j;
    const pressed = p.hit(x, y - 57, width, 114, () => {
      if (j !== selected) choose(j);
    });
    if (selected === j) p.ink(option, x + width / 2, y + (pressed ? 3 : 0), 35);
    else p.text(option, x + width / 2, y + (pressed ? 3 : 0), 35, '#cce9ff');
  });
}

function confirmExit(p: Paint, state: PanelState, act: Command) {
  modal(p, state, 497, 603, (close) => {
    p.box(56, 497, 788, 603, '#165bd4', '#10459e', 33);
    mark(p, 3, 450, 628, 140);
    p.ink('退出比赛？', 450, 755, 60);
    p.text('退出后，本场比赛无法继续。', 450, 841, 36);
    p.button(
      100,
      927,
      291,
      116,
      '退出比赛',
      () => {
        close();
        act('home');
      },
      'red',
      46,
    );
    p.button(420, 927, 381, 116, '留下', close, 'gold', 57);
  });
}

export function settings(
  p: Paint,
  s: ScreenState,
  act: Command,
  open: (page: Page) => void,
  back: () => void,
  state = createPanelState(),
) {
  const live = s.mode === 'pause' || s.mode === 'play';
  panelHeader(p, live ? (s.net ? '对战设置' : '比赛暂停') : '游戏设置', live ? 3 : 6, back, live);
  if (live) {
    const opponent = s.opponent();
    framedHead(p, s.hero, s.colors[s.hero], 132, 262, 109);
    framedHead(p, opponent, s.colors[opponent], 769, 262, 109);
    p.ink(s.names[s.hero], 255, 263, 45, '#fff', 120);
    p.ink(s.names[opponent], 646, 263, 45, '#fff', 120);
    p.ink(s.score.join(' ∶ '), 450, 261, 87, gold, 228);
  }
  const sub = s.net
    ? '联机对战仍在继续'
    : s.training >= 9
      ? '球路练习'
      : s.demo10 >= 0
        ? '事件试玩'
        : s.lesson >= 0
          ? '五球教学'
          : s.courtName;
  shell(p, 40, live ? 380 : 232, 820, live ? 1000 : 1148, live ? sub : '常用功能');
  if (!live) settingsLink(p, 418, 2, '玩法说明与球路练习', () => open('help'));
  settingsLink(p, 566, 10, '角色技能', () => open('skills'));
  settingsLink(p, 714, live ? 3 : 1, live ? '导师席' : '我的战绩', () => open(live ? 'mentor' : 'stats'));
  p.rect(120, 835, 240, 3, '#0b469f');
  p.rect(540, 835, 240, 3, '#0b469f');
  p.text(live ? '本场设置' : '比赛设置', 450, 836, 34, '#d6f9ff');
  const soundY = 930;
  p.button(
    101,
    soundY - 51,
    348,
    100,
    s.music ? '音乐  开' : '音乐  关',
    () => act('pref', 'music'),
    s.music ? 'lime' : 'dark',
    40,
  );
  p.ink('音效', 536, soundY, 41);
  const toggled = p.hit(469, soundY - 61, 345, 122, () => act('pref', 'sound'));
  const audio = changes(p, state, 'sound', Number(s.sound), 180);
  p.panel(606, soundY - 43, 196, 86, 18, s.sound ? '#67d92b' : '#203b79', ink, 5);
  p.ink(s.sound ? '开启' : '关闭', s.sound ? 666 : 743, soundY + 1, 35);
  p.panel(616 + 108 * audio.at, soundY - (toggled ? 26 : 32), 68, 63, 14, '#fff', '#d8f2ff', 4);
  settingLabel(p, 11, '镜头', 1060);
  choices(p, state, 'follow', 1060, ['跟随', '固定'], s.follow ? 0 : 1, (j) => act('follow', 1 - j));
  settingLabel(p, 9, '画质', 1190);
  const modes = ['自动', '流畅', '高清'];
  choices(p, state, 'quality', 1190, modes, Math.max(0, modes.indexOf(s.qualityMode)), (j) =>
    act('quality', modes[j]),
  );
  settingLabel(p, 5, '动效', 1320);
  choices(p, state, 'motion', 1320, ['完整', '精简'], s.motionOK ? 0 : 1, () => act('pref', 'motion'));
  if (live) footer(p, '退出比赛', () => showPopup(p, state, 'exit'), '继续比赛', back, true);
  else p.button(42, 1408, 816, 132, '返回大厅', back, 'gold', 64);
  if (state.popup === 'exit') confirmExit(p, state, act);
}

const awakening = [
  '对手灼伤达 20% 时三连完美，震退提高 25%，每分一次。',
  '双连完美或扑救，二段加速并加快回中。',
  '双连完美，落地逆向滑切。',
  '双连完美，反弧后折返。',
  '诱使对手追错 1.2 米，提速 15% 并回半格能量。',
  '双连完美或反射，读站位并加速回位。',
];

function matchTips(p: Paint, s: ScreenState, state: PanelState) {
  const id = s.hero;
  const rows = [
    ['觉醒 · ' + s.awakenNames[id], awakening[id]],
    ['截击 · ' + s.netArts[id][0], s.netArts[id][2] + '。'],
    ['网前抢点', '冲入网前 1.2 秒内可截击，遇高吊球退回底线。'],
    ['回击与充能', '站稳 0.12 秒更易完美回击，四连完美回半格能量。'],
    ['决燃', '累计 12 分开启，18 分再提速。10 平后取消场地事件，每分带一格能量。'],
    ['灼伤', '跨分保留。赤焰上限 25%，火导师 12.5%。完美免新增，格挡时新增减半。'],
  ];
  modal(p, state, 233, 1120, (close) => {
    shell(p, 56, 233, 788, 1120, '临场提示');
    rows.forEach(([label, note], j) => {
      const y = 399 + j * 134,
        w = units(label) * 31 + 15;
      p.text(label, 92, y, 31, gold, w, 'left');
      let cut = 0;
      for (const part of note.match(/\d+(?:\.\d+)?%?|./g)) {
        if (units(note.slice(0, cut) + part) * 31 > 709 - w) break;
        cut += part.length;
      }
      if (/[。，]/.test(note[cut])) cut++;
      p.text(note.slice(0, cut), 92 + w, y, 31, '#fff', 710 - w, 'left');
      p.text(note.slice(cut), 92, y + 49, 31, '#fff', 710, 'left');
      if (j < rows.length - 1) p.rect(92, y + 88, 710, 3, '#0a3e98');
    });
    p.button(100, 1191, 700, 111, '返回导师席', close, 'gold', 52);
  });
}

export function mentorPanel(
  p: Paint,
  s: ScreenState,
  focus: number,
  select: (id: number) => void,
  back: () => void,
  state = createPanelState(),
) {
  const id = s.hero,
    d = s.growth[0],
    mentor = d.perks[0];
  const others = s.names.map((_, i) => i).filter((i) => i !== id);
  const choice = others.includes(focus) ? focus : (mentor ?? others[0]);
  const pair = s.pairs[String(id) + choice];
  const a = changes(p, state, 'mentor', choice);
  panelHeader(p, '导师席', 3, back, true);
  p.ink(mentor == null ? '等待导师入席' : s.names[mentor] + '指导中', 184, 230, 43, '#fff', 316);
  p.ink(
    mentor == null ? '第 5～6 分拜师' : d.level === 2 ? '合体已解锁' : '第 8～9 分解锁合体',
    184,
    283,
    30,
    '#86ff37',
    320,
  );
  p.ink('融合进度', 596, 229, 35);
  p.ink(Math.min(3, d.meter) + ' / 3', 794, 229, 37, gold);
  for (let j = 0; j < 3; j++) {
    const full = d.meter > j;
    p.panel(520 + j * 109, 267, 101, 26, 6, full ? '#ffcb13' : '#192e78', ink, 5);
    if (full) p.panel(525 + j * 109, 271, 91, 6, 3, '#fffb86');
  }
  shell(p, 40, 344, 820, 916);
  p.panel(42, 346, 816, 225, 28, '#19377b');
  p.rect(43, 528, 814, 48, '#19377b');
  p.rect(42, 572, 816, 5, ink);
  others.forEach((k, j) => {
    const x = 136 + j * 158,
      selected = k === choice;
    const press = p.hit(x - 73, 362, 146, 199, () => select(k));
    framedHead(p, k, s.colors[k], x, 435 + (press ? 5 : 0), selected ? 119 + 7 * a.pop : 110, selected);
    p.ink(s.names[k], x, 528, 36, selected ? gold : '#fff', 139);
  });
  framedHead(p, id, s.colors[id], 195, 678, 129);
  framedHead(p, choice, s.colors[choice], 705, 678, 129);
  p.ink(s.names[id], 329, 676, 43, '#fff', 119);
  p.ink(s.names[choice], 571, 676, 43, '#fff', 119);
  mark(p, 5, 450, 676, 102 + 14 * a.pop);
  if (a.pop > 0.1) spark(p, 496, 640, 12 * a.pop);
  p.rect(44, 776, 812, 83, '#113887');
  p.text(choice === mentor ? '指导中' : '预览', 211, 817, 31, gold, 138, 'right');
  p.text(s.mentorEffects[choice], 236, 817, 31, '#fff', 578, 'left');
  for (let j = 0; j < 2; j++) {
    const y = 936 + j * 151;
    mark(p, j ? 9 : 10, 153, y, 116);
    p.panel(253, y - 51, 95, 49, 11, '#0b2863');
    p.text(j ? '合体' : '融合', 301, y - 26, 31, j ? gold : cyan);
    p.ink(pair[j], 369, y - 26, 44, j ? gold : '#fff', 411, 'left');
    p.text(pair[j + 2], 253, y + 33, 35, '#fff', 543, 'left');
    if (j === 0) p.rect(91, 1010, 715, 3, '#0e4eb0');
  }
  p.panel(69, 1167, 762, 76, 17, '#123778');
  p.text('回击 +1，完美 +2，满 3 格可融合', 450, 1204, 33, '#effdff');
  const event = s.events[s.eventId]?.[0] || '球路练习';
  const line =
    event +
    '　经验 ' +
    s.rating[0] +
    ' / ' +
    (d.level ? 150 : 90) +
    '　扑救 ' +
    Math.round(100 * s.rescueChance(0, id)) +
    '%';
  p.ink(line, 450, 1304, 30, cyan, 785);
  p.ink(s.net ? '联机对战仍在继续' : '点击头像，预览其他导师的组合技', 450, 1358, 34, '#fff', 799);
  footer(
    p,
    '临场提示',
    () => showPopup(p, state, 'tips'),
    s.net ? '回到对战' : '继续比赛',
    s.net ? back : (state.resume ?? back),
  );
  if (state.popup === 'tips') matchTips(p, s, state);
}
