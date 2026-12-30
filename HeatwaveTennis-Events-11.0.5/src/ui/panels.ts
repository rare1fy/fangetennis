import {matchFace} from './profileArt';
import type { Paint } from './paint';
import { dialog } from './rooms';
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
  p.keyFace(70, y - 63, 760, 126, '#3ebeff', '#0775e4', '#063ea4', pressed);
  if (symbol === -1 && p.art.islandUI) p.g.drawImage(p.art.islandUI, 42, 494, 108, 95, 100, y - 40, 92, 81);
  else mark(p, symbol, 146, y, 90);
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

function soundSwitch(
  p: Paint,
  state: PanelState,
  act: Command,
  key: 'sound' | 'music',
  on: boolean,
  x: number,
  y: number,
) {
  const down = p.hit(x, y - 59, 348, 118, () => act('pref', key));
  const slide = changes(p, state, key, Number(on), 175);
  p.ink(key === 'music' ? '音乐' : '音效', x + 51, y, 42, '#fff', 106);
  p.panel(x + 127, y - 42, 196, 84, 42, on ? '#67ca26' : '#203b79', ink, 5);
  p.ink(on ? '开启' : '关闭', x + (on ? 189 : 262), y, 33, '#fff', 87);
  p.circle(x + 168 + slide.at * 114, y + (down ? 3 : 0), 31, '#fff', '#d8f2ff', 3);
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

function confirmExit(p: Paint, state: PanelState, act: Command, arena: boolean) {
  const cancel = () => { state.popup = null; };
  // Match the court's exit dialog, including the order of the two actions.
  dialog(p, '退出比赛？', arena ? '退赛算负，暂停可保留当前比分' : '退出后，本场比赛无法继续', 3, '退出比赛', () => {
    cancel();
    act('home');
  }, cancel, p.now - state.popupAt);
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
    p.shiftY(-p.edge * 0.48, () => {
      const opponent = s.opponent();
      matchFace(p, s.hero, 132, 262, 109);
      matchFace(p, opponent, 769, 262, 109);
      p.ink(s.names[s.hero], 255, 263, 45, '#fff', 120);
      p.ink(s.names[opponent], 646, 263, 45, '#fff', 120);
      p.ink(s.score.join(' ∶ '), 450, 261, 87, gold, 228);
    });
  }
  const sub = s.net
    ? '联机对战仍在继续'
    : s.fusionPractice ? '融合大招练习' : s.training >= 9
      ? '球路练习'
      : s.demo10 >= 0
        ? '事件试玩'
        : s.lesson >= 0
          ? '五球教学'
          : s.courtName;
  const lift = p.edge * (live ? 0.35 : 0.64);
  const yy = (live ? 426 : 278) - lift;
  p.veil(-56, yy - 54, 1012, 107);
  p.ink(live ? sub : '常用功能', 83, yy, 43, '#fff', 440, 'left');
  if (!live) p.shift(-60 * p.entry(10), 0, () =>
    settingsLink(p, 418 - lift * 0.84, 2, '玩法说明与融合练习', () => open('help')),
  );
  const down = p.hit(544, yy - 54, 307, 108, () => act('hideRivalStickers'));
  const row = yy + (down ? 4 : 0);
  p.ink('对手贴纸', 646, row, 32, '#fff', 167);
  p.panel(737, row - 21, 92, 42, 21, s.hideRivalStickers ? '#5d759c' : '#7acd34');
  p.circle(s.hideRivalStickers ? 758 : 808, row, 16, '#fff');
  p.text(s.hideRivalStickers ? '关' : '开', s.hideRivalStickers ? 799 : 766, row, 26, '#061944', 38);
  p.shift(-60 * p.entry(45), 0, () =>
    settingsLink(p, 566 - lift * 0.6, -1, '球场事件', () => open('events')),
  );
  p.shift(-60 * p.entry(80), 0, () =>
    live && s.mentorStage === 0
      ? p.ink('通关熔岩岛后，导师在雷霆岛等你', 450, 714 - lift * 0.34, 37, '#ffe875', 760)
      : settingsLink(p, 714 - lift * 0.34, live ? 3 : 1, live ? '导师席' : '我的战绩', () => open(live ? 'mentor' : 'stats')),
  );
  const extra = p.edge * 0.22;
  p.veil(-116, 850 - extra, 1132, 528 + extra * 4.7);
  soundSwitch(p, state, act, 'music', s.music, 101, 930);
  soundSwitch(p, state, act, 'sound', s.sound, 479, 930);
  const cameraY = 1060 + extra + 18 * p.entry(72);
  const qualityY = 1190 + extra * 2 + 18 * p.entry(96);
  const motionY = 1320 + extra * 3 + 18 * p.entry(120);
  settingLabel(p, 11, '镜头', cameraY);
  choices(p, state, 'follow', cameraY, ['跟随', '固定'], s.follow ? 0 : 1, (j) => act('follow', 1 - j));
  settingLabel(p, 9, '画质', qualityY);
  const modes = ['自动', '流畅', '高清'];
  choices(p, state, 'quality', qualityY, modes, Math.max(0, modes.indexOf(s.qualityMode)), (j) =>
    act('quality', modes[j]),
  );
  settingLabel(p, 5, '动效', motionY);
  choices(p, state, 'motion', motionY, ['完整', '精简'], s.motionOK ? 0 : 1, () => act('pref', 'motion'));
  if (live) footer(p, '退出比赛', () => showPopup(p, state, 'exit'), '继续比赛', back, true);
  else p.button(42, 1408 + p.edge, 816, 132, '返回大厅', back, 'gold', 64);
  if (state.popup === 'exit') confirmExit(p, state, act, s.activity === 'arena');
}

import { shatterThreshold } from '../core/data';
const awakening = [
  '对手移速降低达 20% 时三连完美，震退提高 25%，每分一次。',
  '双连完美或扑救，二段加速并加快回中。',
  '双连完美，落地逆向滑切。',
  '双连完美，反弧后折返。',
  '诱使对手追错 1.2 米，提速 15% 并回半格能量。',
  '双连完美或反射，读站位并加速回位。',
];

function matchTips(p: Paint, s: ScreenState, state: PanelState) {
  const id = s.hero;
  const rows = [
    ['觉醒 · ' + s.awakenNames[id], awakening[id].replace('20%', 100 * shatterThreshold(s.target) + '%')],
    ['截击 · ' + s.netArts[id][0], s.netArts[id][2] + '。'],
    ['网前抢点', '冲入网前 1.2 秒内可截击，遇高吊球退回底线。'],
    ['回击与充能', '站稳 0.12 秒更易完美回击，四连完美回半格能量。'],
    [
      '决燃',
      s.target <= 3
        ? '短局不触发决燃。'
        : s.target === 5
          ? '累计 4 分开启，6 分提速，4 平后双方带一格能量。'
          : s.target === 7
            ? '累计 7 分开启，10 分提速，6 平后双方带一格能量。'
            : '累计 12 分开启，18 分提速，10 平后双方带一格能量。',
    ],
    ['移速降低', '整场累积。赤焰上限 25%，火导师 12.5%。完美免新增，格挡时新增减半。'],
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
  const rise = p.edge * 0.59;
  p.g.save();
  p.g.translate(0, -rise);
  p.ink(mentor == null ? '等待导师入席' : s.names[mentor] + '指导中', 184, 230, 43, '#fff', 316);
  p.ink(
    (s.activity === 'island' || s.activity === 'encounter') && d.level < 2
      ? !d.level ? '打完首分拜师' : s.mentorStage === 1 ? '雷霆岛第 5 关学合体' : '打完两分合体'
      : mentor == null
      ? s.target <= 5
        ? '第 2 分拜师'
        : s.target === 7
          ? '第 3 分拜师'
          : '第 5～6 分拜师'
      : d.level === 2
        ? '合体已解锁'
        : s.target <= 5
          ? '第 4 分解锁合体'
          : s.target === 7
            ? '第 5 分解锁合体'
            : '第 8～9 分解锁合体',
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
  p.g.restore();
  const row = 435 - rise * 0.55;
  p.veil(-92, row - 90, 1084, 222);
  others.forEach((k, j) => {
    const x = 136 + j * 158,
      selected = k === choice;
    const press = p.hit(x - 73, row - 73, 146, 199, () => select(k));
    framedHead(p, k, s.colors[k], x, row + (press ? 5 : 0), selected ? 119 + 7 * a.pop : 110, selected);
    p.ink(s.names[k], x, row + 93, 36, selected ? gold : '#fff', 139);
  });
  framedHead(p, id, s.colors[id], 195, 678, 129);
  framedHead(p, choice, s.colors[choice], 705, 678, 129);
  p.ink(s.names[id], 329, 676, 43, '#fff', 119);
  p.ink(s.names[choice], 571, 676, 43, '#fff', 119);
  mark(p, 5, 450, 676, 102 + 14 * a.pop);
  if (a.pop > 0.1) spark(p, 496, 640, 12 * a.pop);
  p.veil(-92, 776, 1084, 472 + rise * 0.68);
  p.ink(choice === mentor ? '指导中' : '预览', 211, 817, 31, gold, 138, 'right');
  p.ink(s.mentorEffects[choice], 236, 817, 31, '#fff', 578, 'left');
  for (let j = 0; j < 2; j++) {
    const y = 936 + j * 151 + (0.14 + 0.31 * j) * rise;
    mark(p, j ? 9 : 10, 153, y, 116);
    p.ink(j ? '合体' : '融合', 301, y - 26, 31, j ? gold : cyan);
    p.ink(pair[j], 369, y - 26, 44, j ? gold : '#fff', 411, 'left');
    p.ink(pair[j + 2], 253, y + 33, 35, '#fff', 543, 'left');
    if (j === 0) p.rect(91, 1010 + 0.29 * rise, 715, 3, '#ffffff42');
  }
  p.ink('回击 +1，完美 +2，满 3 格可融合', 450, 1204 + rise * 0.62, 33, '#effdff');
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
  p.ink(line, 450, 1304 + rise * 0.92, 30, cyan, 785);
  p.ink(s.net ? '联机对战仍在继续' : '点击头像，预览其他导师的组合技', 450, 1358 + rise * 1.12, 34, '#fff', 799);
  footer(
    p,
    '临场提示',
    () => showPopup(p, state, 'tips'),
    s.net ? '回到对战' : '继续比赛',
    s.net ? back : (state.resume ?? back),
  );
  if (state.popup === 'tips') matchTips(p, s, state);
}
