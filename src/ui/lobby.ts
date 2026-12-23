import type { PresentPlayer } from '../present/showcase';
import { choices, selectedLook, lookName } from '../present/looks';
import { Paint, white, yellow } from './paint';
import { mark, fields } from './bookArt';
import type { Command, Page, ScreenState, Vec } from './types';

export function shine(p: Paint, x: number, y: number, r: number) {
  if (r < 1) return;
  p.shape(
    [
      [x, y - r],
      [x + r * 0.2, y - r * 0.2],
      [x + r, y],
      [x + r * 0.2, y + r * 0.2],
      [x, y + r],
      [x - r * 0.2, y + r * 0.2],
      [x - r, y],
      [x - r * 0.2, y - r * 0.2],
    ],
    white,
  );
}
function ball(p: Paint, t: number) {
  const g = p.g,
    u = p.motion ? (t / 1330) % 1 : 0.29,
    h = 4 * u * (1 - u),
    x = 790 + 6 * Math.sin(u * 6.28);
  g.save();
  g.beginPath();
  g.ellipse(790, 1217, 49 - 16 * h, 12 - 4 * h, 0, 0, Math.PI * 2);
  p.finish('#082c73a3');
  g.translate(x, 1175 - 316 * h);
  g.scale(1 + 0.14 * Math.max(0, 1 - h * 4), Math.min(1, 0.78 + 2 * h));
  g.rotate(6.283 * u);
  p.circle(0, 0, 43, p.grad(-30, -32, 30, 38, '#fbff76', '#cff300', '#729905'), white, 3);
  g.clip();
  for (const d of [-1, 1]) {
    g.beginPath();
    g.arc(0, d * 54, 42, 0, Math.PI * 2);
    g.strokeStyle = white;
    g.lineWidth = 5;
    g.stroke();
  }
  g.restore();
  shine(p, x - 24, 1150 - 316 * h, 9);
}

export function drawLobby(
  p: Paint,
  s: ScreenState,
  act: Command,
  open: (page: Page) => void,
  slide: number,
  present?: PresentPlayer,
) {
  const g = p.g,
    i = s.hero,
    t = p.motion ? p.now : 0;
  p.backplate();
  g.save();
  g.beginPath();
  g.ellipse(437, 1237, 359, 29, 0, 0, Math.PI * 2);
  p.finish('#0b489aca');
  g.restore();
  const quick = (x: number, y: number, w: number, h: number, tap: () => void) => {
    if (!p.hit(x, y, w, h, tap)) return;
    const bg = p.art.club as HTMLImageElement;
    if (bg?.width > 0 && bg.height > 0 && y > 160) {
      p.panel(x + 6, y + 6, w - 12, h - 10, 26, '#051432a6');
      g.drawImage(
        bg,
        (x * bg.width) / 900,
        (y * bg.height) / 1600,
        (w * bg.width) / 900,
        (h * bg.height) / 1600,
        x + 7,
        y + 9,
        w - 14,
        h - 13,
      );
    }
    p.panel(x + 6, y + 6, w - 12, h - 12, 28, '#02234d24', '#ffffffa0', 4);
  };
  const a = p.motion ? Math.pow(Math.max(0, 1 - p.elapsed / 365), 3) : 0;
  if (present) present(i, 'Portrait', t, slide * 680, 46 * a);
  else {
    g.save();
    g.translate(450 + slide * 680, 1240 + 85 * a);
    g.scale(1 + 0.004 * Math.sin(t * 0.0038), 1 + 0.009 * Math.sin(t * 0.0038) - 0.13 * a);
    g.translate(-450, -1240);
    p.avatar(i, -19, 339, 951);
    g.restore();
  }
  p.image('club');
  ball(p, t);
  p.panel(22, 24, 353, 132, 24, '#102a58', '#050a1c', 7);
  p.portrait(i, 25, 25, 130, fields[i]);
  p.ink(s.names[i], 240, 64, 47, white, 184);
  mark(p, 1, 211, 119, 47);
  p.ink(s.rank10(), 294, 119, 43, white, 126);
  quick(5, 5, 397, 166, () => open('stats'));
  quick(760, 0, 140, 170, () => open('settings'));
  quick(0, 303, 154, 153, () => open('rank'));
  quick(0, 470, 149, 156, () => open('events'));
  quick(732, 309, 168, 188, () => open('practice'));
  p.hit(174, 357, 551, 878, () => open('pick'));
  quick(130, 1283, 318, 135, () => open('pick'));
  for (const [id, x] of [
    [2, 212],
    [0, 158],
  ]) {
    g.save();
    p.circle(x + 43, 1344, 42, '#102a58');
    g.clip();
    p.head(id, x + 5, 1306, 77);
    g.restore();
  }
  quick(463, 1283, 314, 135, () => open('skills'));
  p.button(22, 701, 169, 156, '', () => open('clubhouse'), 'gold');
  mark(p, 46, 107, 745, 91);
  p.ink('俱乐部', 107, 811, 36, white, 148);
  p.button(705, 555, 171, 130, '', () => open('rules'), 'dark');
  p.ink(s.selectedTarget + ' 分', 791, 594, 44, yellow, 144);
  p.ink(['新手', '标准', '高手'][s.selectedDifficulty] + ' ›', 791, 647, 34, white, 144);
  quick(7, 1424, 367, 176, () => act('lan'));
  quick(375, 1424, 525, 176, () => act('play'));
  if (!p.motion) return;
  for (const [x, y, o] of [
    [596, 227, 0],
    [291, 295, 1850],
    [835, 1451, 500],
    [405, 1557, 1370],
    [96, 330, 830],
    [735, 1336, 2200],
  ]) {
    shine(p, x, y, 26 * Math.max(0, Math.sin((t + o) * 0.0027)) ** 9);
  }
  const l = (t % 3050) * 0.92 + 231;
  if (l < 1080) {
    g.save();
    p.panel(390, 1439, 491, 126, 27, '#ffffff00');
    g.clip();
    p.shape(
      [
        [l - 115, 1580],
        [l - 33, 1430],
        [l + 44, 1430],
        [l - 38, 1580],
      ],
      '#ffffef48',
    );
    p.shape(
      [
        [l, 1580],
        [l + 82, 1430],
        [l + 102, 1430],
        [l + 20, 1580],
      ],
      '#ffffef36',
    );
    g.restore();
  }
}

export function arrows(p: Paint, s: ScreenState, act: Command, x: number, y: number) {
  for (const sign of [-1, 1]) {
    const cx = 450 + sign * x,
      down = p.hit(cx - 65, y - 65, 130, 130, () => act('hero', (s.hero + (sign === 1 ? 1 : 5)) % 6));
    const cy = y + (down ? 6 : 0);
    p.box(cx - 53, cy - 53, 106, 100, '#20b7ff', '#0065d2');
    p.shape(
      [
        [-22, -34],
        [3, -34],
        [25, -4],
        [3, 26],
        [-22, 26],
        [-2, -4],
      ].map(([a, b]) => [cx + sign * a, cy + b] as Vec),
      white,
      '#020e28',
      5,
    );
  }
}

export function selectPlayer(
  p: Paint,
  s: ScreenState,
  act: Command,
  open: (page: Page) => void,
  back: () => void,
  details: boolean,
  toggle: () => void,
  slide: number,
  present?: PresentPlayer,
) {
  const g = p.g,
    i = s.hero,
    values = s.stats97[i],
    labels = ['力量', '敏捷', '智力', '耐力', '技巧'];
  p.title('选择球员', back);
  const variants = choices(i);
  if (variants.length === 1) {
    p.ink(s.role[i] + '  ·  ' + s.ult[i][0], 450, 220, 45, white, 808);
  } else {
    const step = 842 / variants.length;
    variants.forEach((look, n) =>
      p.button(
        37 + n * step,
        176,
        step - 16,
        88,
        lookName(look),
        () => act('look', look),
        look === selectedLook(i) ? 'lime' : 'blue',
        39,
      ),
    );
  }
  // Keep the presentation pad behind the feet. The avatar is the actual
  // match rig, so every chosen skin can be assessed in motion before play.
  const pulse = p.motion ? 0.5 + 0.5 * Math.sin(p.now * 0.0037) : 0.5;

  g.save();
  const halo = g.createRadialGradient(245, 561, 30, 245, 561, 300);
  halo.addColorStop(0, '#ffffe3a1');
  halo.addColorStop(1, '#eafcff00');
  p.rect(0, 282, 512, 622, halo);
  for (let j = 0; j < 4; j++) {
    g.beginPath();
    g.ellipse(247, 853 + 21 - j * 9, 204 - j * 4, 44 - j * 3, 0, 0, Math.PI * 2);
    p.finish(
      ['#063474', '#1568c9', '#8efaff', p.grad(0, 817, 0, 898, '#2588db', '#40c6fb')][j],
      j === 0 ? '#091937' : undefined,
      6,
    );
  }
  g.beginPath();
  g.ellipse(262, 847, 138, 16, 0, 0, Math.PI * 2);
  p.finish('#03225873');
  for (let j = 0; j < 4; j++) {
    const x = [61, 399, 426, 79][j],
      y = [491, 391, 703, 766][j];
    shine(p, x, y, 7 + (j % 2 ? 1 - pulse : pulse) * 10);
  }
  g.restore();
  if (present) present(i, 'Pick', p.motion ? p.now : 0, slide * 420, 0);
  else {
    const w = selectedLook(i) >= 6 ? 482 : 503;
    p.avatar(i, 235 - w * 0.5 + slide * 470, 853 - w * 0.95, w);
  }
  p.box(480, 340, 390, 492, '#1554ab', '#0a2a63');
  if (details) {
    values.forEach((n, j) => {
      p.panel(492, 364 + 80 * j, 366, 77, 7, j % 2 ? '#1055ad' : '#216ac8');
      p.ink(labels[j] + '  ' + n, 509, 403 + j * 80, 29, yellow, 135, 'left');
      p.ink(
        ['球速与击退', '跑速与扑救', '硬直时间', '长回合耐力', '精准接球'][j],
        843,
        403 + j * 80,
        28,
        white,
        190,
        'right',
      );
    });
  } else {
    const vertex = (j: number, r: number): Vec => [
      675 + r * Math.sin(j * Math.PI * 0.4),
      566 - r * Math.cos(j * Math.PI * 0.4),
    ];
    for (let k = 4; k >= 1; k--)
      p.shape(
        values.map((_, j) => vertex(j, 29 * k)),
        '#ffffff10',
        '#9be1ffcb',
        2,
      );
    const amount = p.motion ? Math.min(1, p.elapsed / 340, 1 - Math.abs(slide)) : 1;
    p.shape(
      values.map((n, j) => vertex(j, n * 1.28 * amount)),
      '#ffda31ce',
      '#fff68c',
      6,
    );
    values.forEach((n, j) => {
      const [x, y] = vertex(j, 145);
      p.ink(labels[j], x, y - 19, 29);
      p.ink(n, x, y + 16, 32, yellow);
    });
  }
  p.panel(488, 756, 374, 53, 12, '#143d8c');
  p.ink(details ? '收起属性' : '五维属性 ＋', 675, 782, 32);
  p.hit(480, 340, 390, 500, toggle);
  p.box(32, 948, 836, 123, '#0d326f', '#061c4b');
  p.ink(s.names[i], 311, 1007, 65, white, 190);
  p.ink(s.playStyles[i], 553, 1007, 43, yellow, 287);
  arrows(p, s, act, 378, 1007);
  for (let j = 0; j < 6; j++) {
    const on = i === j,
      x = 19 + 145 * j,
      y = 1158 - (on ? 15 : 0);
    p.hit(x, y, 134, 198, () => act('hero', j));
    p.panel(x, y, 134, 189, 23, '#0a1c48', on ? '#ffec28' : '#030a1d', on ? 10 : 6);
    p.portrait(j, x + 4, y + 4, 126, fields[j]);
    p.ink(s.names[j], x + 67, y + 154, 34, white, 120);
    if (on) {
      p.panel(x + 81, y + 4, 48, 49, 11, '#a2ed1f', '#000a26', 4);
      p.ink('✓', x + 105, y + 26, 42);
    }
  }
  p.button(33, 1411, 263, 131, '技能', () => open('skills'), 'blue', 55);
  p.button(321, 1411, 546, 131, '确认出场', back, 'gold', 63);
}
