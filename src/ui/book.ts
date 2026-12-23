import type { Paint } from './paint';
import type { Command, Page, ScreenState } from './types';
import { isShot } from '../core/data';
import {
  changes,
  cyan,
  fields,
  gold,
  ink,
  mark,
  paper,
  phase,
  rays,
  shotMark,
  spark,
  units,
  type PanelState,
} from './bookArt';

export function bookTitle(p: Paint, title: string, back: () => void, hero = false) {
  p.backplate('book');
  if (hero) rays(p, 280, 484, 625, '#ffffff10');
  p.backButton(back);
  p.ink(title, 450, 82, 72, '#fff', 450);
}

const shaded: Record<string, string> = {
  '#ea4549': '#ad2a51',
  '#8740db': '#562cb8',
  '#1583ec': '#1052c4',
  '#10a39e': '#007886',
  '#be41ca': '#9532a8',
  '#3776ee': '#2455be',
  '#1172cf': '#0b50a2',
};
export function tile(
  p: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  icon: number,
  tone: string,
  active: boolean,
  tap: () => void,
  pop: number,
) {
  const big = w > 220,
    narrow = w < 145;
  const press = p.hit(x, y, w, h, tap);
  const bob = active && p.motion ? Math.sin(p.now * 0.005) * 2.5 : 0;
  y += press ? 5 : active && narrow ? -7 : 0;
  p.box(x, y, w, h, active ? '#ffca1f' : tone, active ? '#ed8b0a' : shaded[tone], big ? 25 : 20);
  const size = (big ? 120 : narrow ? 86 : 88) * (1 + (active ? 0.08 * pop : 0));
  mark(p, icon, x + w / 2, y + (big ? 68 : narrow ? 53 : 50) + bob, size);
  p.ink(label, x + w / 2, y + h - (big ? 37 : narrow ? 32 : 30), big ? 40 : 32, '#fff', w - 15);
  if (!active) return;
  const r = (narrow ? 18 : 25) * (1 + 0.14 * pop),
    cx = x + w - 16,
    cy = y + 15;
  p.circle(cx, cy + 3, r, ink, ink, 5);
  p.circle(cx, cy, r, '#8eff17', ink, 5);
  const g = p.g;
  g.beginPath();
  g.moveTo(cx - r * 0.54, cy);
  g.lineTo(cx - r * 0.1, cy + r * 0.4);
  g.lineTo(cx + r * 0.57, cy - r * 0.42);
  g.lineWidth = r * 0.3;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = ink;
  g.stroke();
  if (pop > 0.01) {
    spark(p, x + 14, y + 7, 17 * pop);
    spark(p, x + w - 12, y + h - 18, 11 * pop);
  }
}

export function ticket(p: Paint, y = 1177, h = 182) {
  p.box(40, y, 820, h, '#233982', '#142760', 28);
}

export function practice(
  p: Paint,
  s: ScreenState,
  id: number,
  select: (i: number) => void,
  act: Command,
  back: () => void,
  state?: PanelState,
) {
  bookTitle(p, '球路练习', back);
  const a = changes(p, state, 'shot', id);
  const shots = s.upgrades.map((_, i) => i).filter(isShot);
  const row = shots.length % 4;
  shots.forEach((n, j) => {
    const x = 41 + (j % 4) * 208 + (j >= shots.length - row ? (4 - row) * 104 : 0),
      y = 195 + Math.floor(j / 4) * 156;
    const tone = fields[s.rows.findIndex((group) => group.includes(n))] || fields[5];
    tile(p, x, y, 192, 139, String(s.upgrades[n][0]), shotMark(n), tone, n === id, () => select(n), a.pop);
  });
  const shot = s.upgrades[id];
  ticket(p);
  const offset = 20 * (1 - a.t) ** 3;
  p.text('球路', 120, 1234, 32, gold);
  p.text('接法', 120, 1297, 32, cyan);
  p.text(String(shot[1]), 182 + offset, 1234, 35, '#fff', 643, 'left');
  p.text(String(shot[4] || '').replace(/蓝圈/g, '落点环'), 182 + offset, 1297, 35, '#fff', 643, 'left');
  p.button(100, 1410, 700, 128, '练习  ' + shot[0], () => act('practice', id), 'gold', 57);
}

const talents = [
  '发球速度提高 28%，普通回击会给对手叠加灼伤。',
  '远距离追球时，起步后移速提高 35%。',
  '接球半径扩大 0.47 米，更容易救回边线球。',
  '快速移动到位，旋球触地后会强力侧弹。',
  '诱使对手跑错方向后，移速提高 12%。',
  '完美接住高速球时，额外积攒 ¼ 格能量。',
];
const ultimates = [
  '震退对手并叠加灼伤。完美回击可免除新增的灼伤。',
  '球升空后短暂隐匿，锁定落点后如闪电般下坠。',
  '冰柱急坠，封锁对手的网前区域。',
  '龙卷改变球路，让落点发生偏移。',
  '三球分路。留意白光标出的真球。',
  '满能量后完美接住对方大招即可反射，连续两次完美也可主动反击。',
];
const labels = ['天赋', '连击', '网前', '完美', '大招', '截击', '扑救'];
const teamColors = ['#fb4539', '#ffc91b', '#199dea', '#05c899', '#9950f6', '#f49821'];

function skillInfo(s: ScreenState, i: number, k: number) {
  if (k === 0) return [s.gifts97[i][0], talents[i]];
  if (k < 4) {
    const u = s.upgrades[s.kit[i][k - 1]];
    return [String(u[0]), String(u[1]) + '。'];
  }
  if (k === 4) return [s.ult[i][0], ultimates[i]];
  if (k === 5) return [s.netArts[i][0], s.netArts[i][2] + '。'];
  const chance =
    s.mode === 'pause' || s.mode === 'play'
      ? ' 当前扑救率 ' + (100 * s.rescueChance(0, i)).toFixed(1) + '%。'
      : '';
  return ['基础扑救率 ' + s.diveBase(i) + '%', s.diveRules[i] + '。' + chance];
}

export function skillPanel(
  p: Paint,
  s: ScreenState,
  selected: number,
  choose: (idx: number) => void,
  back: () => void,
  state?: PanelState,
) {
  const i = s.hero,
    g = p.g,
    a = changes(p, state, 'skill', i * 7 + selected);
  p.targets.length = 0;
  bookTitle(p, '角色技能', back, true);
  const bob = p.motion ? Math.sin(p.now * 0.003) * 5 : 0;
  const slide = 1 - phase(p, p.elapsed, 270);
  p.avatar(i, -40 - 80 * slide ** 3, 167 + bob, 634);
  p.ink(s.names[i], 695, 314, 108, '#fff', 308);
  p.ink(s.playStyles[i], 695, 420, 44, gold, 350);
  const icons = [36 + i, ...s.kit[i].map(shotMark), 42, 43, 44];
  g.save();
  g.translate(699, 612);
  g.rotate(0.1 + 0.05 * a.pop + (p.motion ? 0.025 * Math.sin(p.now * 0.004) : 0));
  p.box(
    -119,
    -108,
    238,
    216,
    teamColors[i],
    ['#c2352f', '#e28a05', '#0079c4', '#00a083', '#6e2bd0', '#d57e00'][i],
    34,
  );
  mark(p, icons[selected], 0, -3, 184 + 15 * a.pop);
  g.restore();
  labels.forEach((label, j) =>
    tile(
      p,
      20 + j * 125.5,
      813,
      108,
      148,
      label,
      icons[j],
      '#1172cf',
      j === selected,
      () => choose(j),
      a.pop,
    ),
  );
  ticket(p, 1022, 326);
  const [name, desc] = skillInfo(s, i, selected);
  p.panel(80, 1066, 92, 50, 12, cyan);
  p.text(labels[selected], 126, 1090, 32, ink);
  p.ink(name, 194 + 18 * (1 - a.t) ** 3, 1092, 52, gold, 622, 'left');
  // Break at a natural pause when the description needs a second line.
  if (desc.length <= 20) p.text(desc, 450, 1182, 38, '#fff', 730);
  else {
    const cut = desc.search(/[，。]/);
    let at = cut >= 7 && cut <= 19 && desc.length - cut <= 22 ? cut + 1 : Math.ceil(desc.length / 2);
    while (at > 1 && /[\d.%]/.test(desc[at]) && /[\d.]/.test(desc[at - 1])) at--;
    p.text(desc.slice(0, at), 450, 1170, 38, '#fff', 730);
    p.text(desc.slice(at), 450, 1230, 38, '#fff', 730);
  }
  if (selected === 5) p.text(s.netArts[i][1] + ' · 冲入网前 1.2 秒内截击', 450, 1290, 30, cyan, 710);
  if (selected === 4 && i === 0) p.text(s.ult[i][1], 450, 1290, 29, cyan, 710);
  if (selected === 6 && s.mode === 'home') p.text('触发条件会改变当前扑救率', 450, 1290, 30, cyan);
  p.button(100, 1410, 700, 128, '知道了', back, 'gold', 62);
}

function lessonCourt(p: Paint, x: number, y: number) {
  const g = p.g;
  const progress = p.motion ? Math.min(1, (p.elapsed % 3200) / 2250) : 0.36;
  const ready = progress > 0.8,
    cx = x + 74 + progress * 71,
    cy = y + 210 - progress * 51;
  p.shape(
    [
      [x + 68, y + 36],
      [x + 229, y + 36],
      [x + 263, y + 237],
      [x + 22, y + 237],
    ],
    '#0c59ba',
    '#fff',
    5,
  );
  p.rect(x + 47, y + 105, 194, 5, '#fff');
  p.rect(x + 142, y + 108, 5, 128, '#fff');
  const outline = ready ? '#78ff37' : '#58f9ff';
  p.shape(
    [
      [cx, cy],
      [cx + 30, cy - 116],
      [cx + 99, cy - 42],
    ],
    ready ? '#40ff6568' : '#12ebf87f',
    outline,
    6,
  );
  if (!ready) {
    p.shape(
      [
        [cx + 12, cy - 17],
        [cx + 53, cy - 61],
        [cx + 38, cy - 61],
        [cx + 38, cy - 68],
        [cx + 68, cy - 70],
        [cx + 65, cy - 39],
        [cx + 58, cy - 39],
        [cx + 59, cy - 55],
        [cx + 17, cy - 11],
      ],
      '#fff',
    );
  }
  g.save();
  g.translate(x + 181, y + 99);
  g.scale(1, 0.46);
  p.circle(0, 0, 43, '#ffbc2233', ready ? '#70ff33' : '#ffb919', 12);
  g.restore();
  p.circle(cx, cy, 17, '#82ff24', ink, 5);
  const t = p.motion ? progress : 0.62;
  for (let i = 0; i < 7; i++) {
    const f = (t * i) / 7;
    p.circle(x + 21 + 160 * f, y + 75 - 54 * Math.sin(f * Math.PI) + 24 * f, 3.7, '#fff');
  }
  p.circle(x + 21 + 160 * t, y + 75 - 54 * Math.sin(t * Math.PI) + 24 * t, 17, '#eeff16', ink, 5);
  if (ready) spark(p, cx + 48, cy - 38, 19);
}

const guide = [
  ['跑位与回击', '朝琥珀色落点环移动。', '青色扇区变绿即可回击。', '站稳 0.12 秒，更容易完美。'],
  ['截击与大招', '冲到网前，1.2 秒内截击。', '回击可充能，攒满 4 格后', '下次回击自动释放大招。'],
  ['导师与融合', '第 5～6 分拜师，8～9 分', '解锁合体。回击积 1 点，', '完美积 2 点，满 3 点融合。'],
  ['决胜规则', '先到 11 分且领先 2 分获胜。', '双方合计 12 分开启决燃，', '10 平后进入极限对决。'],
];
export function help(
  p: Paint,
  open: (page: Page) => void,
  back: () => void,
  state?: PanelState,
  s?: ScreenState,
) {
  bookTitle(p, '玩法说明', back);
  const g = p.g,
    i = s?.hero ?? 0;
  guide.forEach(([title, ...lines], j) => {
    const x = 40,
      y = 196 + j * 299,
      w = 820,
      h = 261;
    p.box(x, y, w, h, paper, '#c0dded', 28);
    g.save();
    p.panel(x, y, w, h, 28, '');
    g.clip();
    p.shape(
      [
        [x, y],
        [x + 304, y],
        [x + 272, y + h],
        [x, y + h],
      ],
      ['#189afb', '#ff6248', '#9254d2', '#07b898'][j],
      ink,
      5,
    );
    if (j === 0) lessonCourt(p, x, y);
    else if (j === 1) {
      const energy = p.motion ? Math.min(4, 1 + Math.floor((p.elapsed % 3600) / 660)) : 4;
      mark(p, 42, x + 130, y + 96, 188 + (energy === 4 ? 8 : 0));
      p.rect(x + 24, y + 196, 230, 45, ink);
      for (let j = 0; j < 4; j++)
        p.rect(x + 32 + j * 55, y + 204, 48, 28, j < energy ? '#ffea14' : '#3a448a');
    } else if (j === 2) {
      mark(p, 45, x + 139, y + 78, 158);
      for (let k = 0; k < 2; k++) {
        const id = (i + k) % 6;
        p.face(id, x + 92 + k * 92, y + 191, 81, teamColors[id]);
      }
    } else {
      mark(p, 46, x + 135, y + 87, 179);
      p.panel(x + 58, y + 181, 172, 61, 12, '#0c236d', '#fff', 4);
      p.text('11 ∶ 9', x + 144, y + 210, 45, gold, 156, 'center', 950, undefined, true);
    }
    g.restore();
    p.panel(x, y, w, h, 28, '', ink, 6);
    p.text('0' + (j + 1), x + 360, y + 54, 43, '#0962c0', 57, 'center', 950, undefined, true);
    p.text(title, x + 402, y + 54, 44, '#122d68', 399, 'left', 950);
    lines.forEach((line, k) => {
      const accent = ['琥珀色落点环', '1.2 秒', '8～9 分', '11 分且领先 2 分'][j];
      const at = line.indexOf(accent);
      const cy = y + 119 + k * 48;
      if (at < 0) return p.text(line, x + 555, cy, 33, '#182e5c', 487);
      let left = x + 555 - units(line) * 16.5;
      const parts = [line.slice(0, at), accent, line.slice(at + accent.length)];
      parts.forEach((part, n) => {
        const width = units(part) * 33;
        if (part) p.text(part, left, cy, 33, n === 1 ? '#ae4507' : '#182e5c', width, 'left');
        left += width;
      });
    });
  });
  p.button(100, 1410, 700, 128, '球路练习', () => open('practice'), 'gold', 62);
}
