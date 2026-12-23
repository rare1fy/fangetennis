import { starGoal, starGoals } from '../core/circuit';
import { tempo } from '../core/tempo';
import { selectedLook } from '../present/looks';
import type { PresentPlayer } from '../present/showcase';
import { Paint, white, yellow } from './paint';
import { fields, mark } from './bookArt';
import { growthAt } from '../core/data';
import { shine } from './lobby';
import type { Command, ScreenState, Vec } from './types';

function rays(p: Paint, x: number, y: number, angle: number, color: string) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  for (let j = 0; j < 18; j++) {
    p.shape(
      [
        [0, 0],
        [1970, 0],
        [1970, 280],
      ],
      color,
    );
    g.rotate(Math.PI / 9);
  }
  g.restore();
}
function titleStamp(p: Paint, word: string, x: number, y: number, size: number, color: string, t: number) {
  const g = p.g,
    u = p.motion ? Math.min(1, Math.max(0, t) / 350) : 1;
  if (!u) return;
  g.save();
  g.globalAlpha *= Math.min(1, u * 4);
  g.translate(x, y);
  g.rotate(-0.086);
  const zoom = 1 + (1 - u) ** 3 * (word === 'VS' ? 1.4 : 0.28) - 0.09 * Math.sin(u * Math.PI * 2);
  g.scale(zoom, zoom);
  p.ink(word, 0, 0, size, color, 760);
  g.restore();
}
export function versus(p: Paint, s: ScreenState) {
  const g = p.g,
    t = (tempo.opening - s.delay) * 1000;
  const slide = p.motion ? Math.max(0, 1 - t / 370) ** 3 * 543 : 0;
  const exit = p.motion ? Math.max(0, 1 - (s.delay - tempo.countdown) / 0.265) ** 2 * (p.view.width + 60) : 0;
  const left = p.view.left - 18,
    right = p.view.left + p.view.width + 18;
  const top = p.view.top - 18,
    bottom = top + p.view.height + 36;
  const split = (x: number) => 732 + x * (163 / 900);
  for (let k = 0; k < 2; k++) {
    const id = k ? s.hero : s.opponent();
    g.save();
    g.translate((k ? -1 : 1) * exit, 0);
    const path: Vec[] = k
      ? [
          [left, split(left)],
          [right, split(right)],
          [right, bottom],
          [left, bottom],
        ]
      : [
          [left, top],
          [right, top],
          [right, split(right)],
          [left, split(left)],
        ];
    p.shape(
      path,
      k
        ? p.grad(0, 780, 0, 1600, '#018afb', '#0fafff', '#0056d4')
        : p.grad(0, 0, 0, 880, '#ff5739', '#e73129'),
      '#020e27',
      16,
    );
    g.clip();
    rays(p, k ? 330 : 656, k ? 1142 : 540, (p.motion ? t * 0.00012 : 0) * (k ? -1 : 1), '#ffffff19');
    g.translate(k ? -slide : slide, 0);
    const center = 0.554,
      size = k ? 1050 : 982;
    p.avatar(id, (k ? 292 : 607) - center * size, (k ? 860 : 12) - (p.motion ? t * 0.017 : 0), size);
    const cx = k ? 774 : 131,
      y = k ? 1162 : 220;
    p.ink(s.names[id], cx, y, 82, white, 225);
    p.ink(s.role[id], cx, y + 82, 50, yellow);
    g.restore();
  }
  g.save();
  g.globalAlpha = p.motion ? Math.min(1, (s.delay - tempo.countdown) * 5) : 1;
  if (p.motion && t > 245 && t < 725) {
    const u = (t - 245) / 480;
    g.save();
    g.translate(450, split(450));
    g.rotate(Math.atan(163 / 900));
    const width = 26 * Math.sin(Math.PI * u);
    for (const k of [-1, 1]) {
      g.save();
      g.scale(k, k);
      p.shape(
        [
          [0, -width],
          [u * 800, -3],
          [u * 800, 1],
          [0, width],
        ],
        '#fffacc',
      );
      p.shape(
        [
          [40, width + 6],
          [u * 550 + 60, width + 9],
          [35, width + 12],
        ],
        yellow,
      );
      g.restore();
    }
    g.restore();
  }
  titleStamp(p, 'VS', 450, 795, 217, '#ffe10a', t - 198);
  p.ink(
    s.net
      ? s.lan?.ranked
        ? '快速排位 · 抢 5 分'
        : '好友对战'
      : s.demo10 >= 0
        ? '事件试玩  ·  ' + s.events[s.demo10][0]
        : s.courtName,
    450,
    1513,
    48,
  );
  g.restore();
}
export function matchBar(p: Paint, s: ScreenState, act: Command, mentor: () => void, leave: () => void) {
  const drill = s.training >= 9;
  if (drill) {
    p.backButton(leave);
    p.box(155, 23, 589, 128, '#10264c', '#071637');
    for (let k = 0; k < 2; k++) p.ink(k ? '漏接' : '救回', k ? 660 : 240, 85, 41);
    p.ink(s.score.join('  :  '), 450, 84, 75, white, 246);
    p.panel(580, 174, 298, 61, 16, '#091b42ec', '#050a1c', 4);
    p.ink(String(s.upgrades[s.training][0]), 729, 204, 35, yellow, 265);
    return;
  }
  if (s.net) {
    p.button(23, 33, 109, 105, '×', leave, 'red', 82);
    const ping = s.lan?.ping;
    p.ink(
      ping == null ? '联机' : ping + 'ms',
      821,
      79,
      34,
      ping != null && ping > 160 ? '#ffb94c' : '#97ff28',
      132,
    );
  } else {
    p.button(23, 33, 109, 105, '', () => act('pause'));
    for (const x of [50, 84]) p.panel(x, 50, 22, 60, 5, white, '#031136', 5);
    p.button(766, 33, 109, 105, '×', leave, 'blue', 82);
  }
  // The far player crosses the scoreboard during the opening camera move.
  p.g.save();
  if (p.motion && s.phase === 'ready' && s.round === 0 && s.training < 0) {
    const t = Math.min(1, Math.max(0, (1.99 - s.delay) / 0.34));
    p.g.globalAlpha *= t;
    p.g.translate(0, -160 * (1 - t) ** 3);
  }
  p.panel(151, 25, 598, 133, 25, '#102448', '#040d21', 8);
  p.ink(':', 450, 75, 60);
  for (let k = 0; k < 2; k++) {
    const id = k ? s.opponent() : s.hero,
      ready = s.energy[k] >= 4,
      dx = k ? 466 : 266;
    p.portrait(id, k ? 619 : 151, 25, 130, fields[id]);
    const elapsed = (s.finalPoint ? tempo.finalPoint : tempo.point) - s.delay;
    const pop =
      p.motion && s.phase === 'point' && s.lastWin === k && elapsed < 0.39
        ? Math.sin((Math.PI * Math.max(0, elapsed)) / 0.39)
        : 0;
    p.ink(s.score[k], k ? 546 : 354, 83, 78 + pop * 27, pop ? yellow : white, 128);
    for (let j = 0; j < 4; j++) {
      const x = dx + j * 43,
        fill = Math.min(1, Math.max(0, s.energy[k] - j));
      p.panel(x, 129, 41, 21, 4, '#354669', '#02091a', 4);
      if (fill) p.panel(x + 1, 130, 39 * fill, 19, 3, ready ? yellow : k ? '#ff5a57' : '#4beaff');
    }
    if (ready) {
      mark(p, 5, k ? 625 : 275, 129, p.motion ? 50 + 5 * Math.sin(p.now * 0.013) : 50);
      shine(p, dx + (p.motion ? (p.now * 0.22) % 167 : 66), 129, 13);
    }
  }
  p.g.restore();
  if (s.activity === 'journey') {
    const done = starGoal(s);
    p.panel(201, 1360, 411, 70, 19, '#061843e9', '#3d86c7', 4);
    p.ink((done ? '★ ' : '☆ ') + starGoals[s.activitySlot], 406, 1394, 35, done ? '#a4ff38' : yellow, 373);
  }
  if (s.training < 0) {
    const keep = s.holdPower[0];
    p.button(
      29,
      1462,
      198,
      115,
      keep ? '留大招' : '自动大招',
      () => act('reserve'),
      keep ? 'gold' : 'dark',
      37,
    );
  }
  if (!s.finalPoint && Math.max(...s.score) >= s.finishLine && s.score[0] !== s.score[1]) {
    p.panel(656, 172, 220, 58, 14, '#08204a', '#030f2a', 4);
    p.ink(s.score[0] > s.score[1] ? '我方赛点' : '对手赛点', 766, 200, 36, yellow, 201);
  }
  const d = s.growth[0],
    id = d.perks[0],
    flow = d.flow > 0;
  const cy = p.hit(253, 1466, 394, 116, mentor) ? 1478 : 1472;
  p.box(258, cy, 384, 100, flow ? '#056888' : '#143469', '#08224b', 22);
  if (d.level) p.portrait(id, 292, cy + 5, 85, fields[id]);
  else mark(p, 45, 337, cy + 44, 83);
  p.ink(flow ? '心流' : d.level === 2 ? '合体' : '导师', 437, cy + 43, 37, flow ? yellow : white);
  const target = growthAt[d.level],
    prev = growthAt[d.level - 1] || 0;
  const q = flow ? d.flow / 6 : d.level ? d.meter / 3 : Math.min(1, (s.rating[0] - prev) / (target - prev));
  for (let j = 0; j < 3; j++) {
    p.panel(494 + 45 * j, cy + 28, 39, 34, 6, '#061533', '#00081b', 4);
    const amount = Math.min(1, Math.max(0, q * 3 - j));
    if (amount) p.panel(495 + 45 * j, cy + 29, 37 * amount, 32, 5, flow ? '#63fffc' : '#a7ed0f');
  }
  if (d.level === 1)
    p.panel(392, cy + 73, Math.min(210, (210 * (s.rating[0] - prev)) / (target - prev)), 6, 3, yellow);
}

function confetti(p: Paint, t: number) {
  const g = p.g;
  for (let i = 0; i < 68; i++) {
    const v = p.view.top + ((i * 433 + t * (0.31 + (i % 9) * 0.04)) % (p.view.height + 160)) - 80;
    const x = ((i * 337) % 955) + Math.sin(i + t * 0.003) * 43;
    g.save();
    g.translate(x, v);
    g.rotate(i + t * 0.005);
    p.rect(-4, -12, 8, 10 + (i % 13), ['#fff527', '#ff3688', '#37faff', '#abff02', white][i % 5]);
    g.restore();
  }
}
export function podium(p: Paint, s: ScreenState, act: Command, present?: PresentPlayer) {
  const win = s.lastWin === 0,
    i = s.hero,
    g = p.g,
    t = p.motion ? p.elapsed : 1500,
    d = s.growth[0];
  const bounce = Math.pow(Math.max(0, 1 - t / 425), 3);
  p.backplate(win ? 'court' : 'night');
  if (win) rays(p, 450, 721, t * 0.00009, '#ffffff23');
  g.beginPath();
  g.ellipse(450, 1139, 322, 34, 0, 0, Math.PI * 2);
  p.finish('#06144352');
  const atlas = present || selectedLook(i) >= 6 ? null : p.art[win ? 'prize' : 'defeat'],
    size = win ? 991 : 868,
    top = win ? 200 + Math.sin(t * 0.004) * 28 + 180 * bounce : 334 - 152 * bounce;
  if (present) present(i, win ? 'Victory' : 'Defeat', t, 0, win ? 165 * bounce : -135 * bounce);
  else if (selectedLook(i) >= 6) p.avatar(i, 450 - size / 2, top, size);
  else if (atlas)
    g.drawImage(atlas, (i % 3) * 512, Math.floor(i / 3) * 512, 512, 512, 450 - size / 2, top, size, size);
  if (win) confetti(p, t);
  titleStamp(p, win ? '胜利!' : '惜败', 450, 171, 150, win ? '#ffdf12' : white, t);
  const rise = (at: number, ms: number) => 1 - Math.min(1, Math.max(0, 1 - (t - at) / ms)) ** 3;
  const y = 1161 + (1 - rise(65, 355)) * 23;
  p.box(52, y, 796, 215, '#102c5d', '#081c47');
  p.panel(222, y - 50, 456, 105, 32, '#081732', '#4db3ff', 6);
  p.ink(s.drilling ? s.score[0] + ' / 10' : s.score.join(' : '), 450, y - 2, 89, white, 407);
  for (let j = 0; j < 3; j++) {
    const amount = rise(146 + 72 * j, 260);
    const x = 187 + j * 263;
    if (j) p.rect(x - 131, y + 72, 3, 58, '#4070a5');
    const [name, value] = [
      ['最长回合', s.stat.longest],
      ['完美回击', s.stat.perfect],
      ['导师融合', d.casts || 0],
    ][j];
    g.save();
    g.globalAlpha *= 0.42 + 0.58 * amount;
    p.ink(name, x - 32, y + 100 + 8 * (1 - amount), 32, '#b7e4ff', 146);
    p.ink(value, x + 77, y + 99 + 8 * (1 - amount), 48, white, 74);
    g.restore();
  }
  p.ink(s.reward || (s.net ? '好友对战 · 本场不计分' : '本场不计分'), 450, y + 165, 32, yellow, 733);
  if (s.milestone && (!s.net || s.lan?.ranked)) {
    p.panel(66, 996, 768, 81, 23, '#061831ef', '#67c7ff', 4);
    p.ink(s.milestone, 450, 1034, 34, '#c9faff', 723);
  }
  p.button(37, 1422, 272, 133, '大厅', () => act('home'), 'blue', 53);
  const advance = win && s.activity === 'journey' && s.activitySlot < 5;
  const next =
    s.net && s.lan?.ranked
      ? '继续排位'
      : advance
        ? '下一站'
        : s.activity === 'cup'
          ? win && s.circuit.stage
            ? '下一轮'
            : '再战海岛杯'
          : s.drilling
            ? '再练十球'
            : '再来一场';
  p.button(
    334,
    1422,
    528,
    133,
    next,
    () => (advance ? act('journey', s.activitySlot + 1) : act('rematch')),
    'gold',
    64,
  );
}
