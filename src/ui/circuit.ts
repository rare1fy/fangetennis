import {
  starGoals,
  challenges,
  dailyEvent,
  drillLane,
  mastery,
  seasonDay,
  stations,
  trails,
  hues,
  venues,
  hasVenue,
  nextStop,
} from '../core/circuit';
import { fields, mark, panelHeader } from './bookArt';
import { Paint, white, yellow } from './paint';
import type { Command, Page, ScreenState } from './types';

const sky = '#9be9ff';
type Go = (page: Page) => void;
function dash(p: Paint, x: number, y: number, w: number, amount: number, col: string) {
  p.panel(x, y, w, 26, 10, '#051942', '#04102c', 4);
  if (amount > 0) p.panel(x + 3, y + 3, (w - 6) * Math.min(1, amount), 20, 8, col);
}
function row(
  p: Paint,
  y: number,
  label: string,
  subtitle: string,
  icon: number,
  action: () => void,
  gold = false,
) {
  const pushed = p.hit(45, y, 810, 234, action);
  const top = y + (pushed ? 8 : 0);
  p.box(45, top, 810, 226, gold ? '#136ac5' : '#123979', '#061735', 28);
  p.panel(68, top + 25, 171, 171, 27, gold ? '#0079d3' : '#082858', '#031b45', 5);
  mark(p, icon, 154, top + 108, 138 + (p.motion ? 5 * Math.sin(p.now * 0.005 + y) : 0));
  p.ink(label, 272, top + 74, 54, gold ? yellow : white, 481, 'left');
  p.text(subtitle, 272, top + 152, 34, sky, 489, 'left', 850, '#071939');
  p.ink('›', 799, top + 98, 91, gold ? yellow : white);
}
export function clubhouse(p: Paint, s: ScreenState, act: Command, go: Go, back: () => void) {
  panelHeader(p, '海岛俱乐部', 1, back);
  const c = s.circuit,
    i = nextStop(c),
    day = seasonDay(),
    cup = c.stage;
  row(
    p,
    209,
    '六站巡回赛',
    i < 6 ? '第 ' + (i + 1) + ' 站   ' + stations[i][1] : '全站通关 · 收集三星',
    1,
    () => go('journey'),
    true,
  );
  row(p, 467, '十球挑战', '折返跑、定点反击、完美时机', 10, () => go('drills'));
  row(
    p,
    725,
    '每日赛 · ' + s.events[dailyEvent(day)][0],
    c.daily === day ? '已领首胜 · 可重复挑战' : '抢 5 分  ·  首胜额外 +15 熟练度',
    42,
    () => act('daily'),
  );
  row(
    p,
    983,
    '海岛杯   ' + ['八强', '半决赛', '决赛'][cup],
    cup ? s.names[c.captain] + '继续出战 · 落败重来' : '三连胜夺冠 · 已获 ' + c.crowns + ' 冠',
    46,
    () => act('cup'),
  );
  row(
    p,
    1241,
    '球场与收藏',
    s.names[s.hero] + '熟练度  ' + c.xp[s.hero] + '   ·   ' + venues[c.venue] + '球场',
    45,
    () => go('collection'),
  );
  p.ink('俱乐部比赛不影响单打积分', 450, 1535, 34, sky, 743);
}
export function journey(p: Paint, s: ScreenState, act: Command, back: () => void) {
  panelHeader(p, '六站巡回赛', 1, back);
  const c = s.circuit,
    next = nextStop(c),
    n = c.stars.reduce((sum, k) => sum + k, 0);
  p.ink('★ ' + n + ' / 18', 167, 222, 51, yellow, 249);
  dash(p, 318, 210, 511, n / 18, '#ffcf09');
  p.ink('获胜得一星，完成目标、对手不超过 2 分各加一星', 450, 301, 31, white, 802);
  stations.forEach(([id, title, level, event], i) => {
    const open = i <= next,
      focus = i === next;
    let y = 363 + i * 198;
    if (open && p.hit(42, y, 818, 176, () => act('journey', i))) y += 6;
    p.box(42, y, 818, 166, focus ? '#0a97de' : open ? '#123679' : '#263765', '#071637', 24);
    p.portrait(id, 61, y + 15, 136, fields[id]);
    p.ink(i + 1 + '   ' + title, 221, y + 45, 44, open ? yellow : '#aec4e6', 336, 'left');
    p.ink(
      open ? s.events[event][0] + '   ' + (i === 5 ? '7' : '5') + ' 分' : '未解锁',
      812,
      y + 45,
      34,
      open ? sky : '#a0b0d1',
      241,
      'right',
    );
    p.ink(
      open ? s.names[id] + '  ·  ' + starGoals[i] : '通过上一站开启',
      224,
      y + 110,
      31,
      open ? white : '#93a7cf',
      452,
      'left',
    );
    p.ink(
      c.stars[i] ? '★'.repeat(c.stars[i]) + '☆'.repeat(3 - c.stars[i]) : ['新手', '标准', '高手'][level],
      761,
      y + 110,
      35,
      c.stars[i] ? yellow : sky,
      143,
    );
  });
}
export function drills(p: Paint, s: ScreenState, act: Command, back: () => void) {
  panelHeader(p, '十球挑战', 10, back);
  p.ink('命中 7 球通关，解锁日落球场', 450, 240, 42, yellow, 801);
  challenges.forEach(([label, tip], i) => {
    const y = 343 + i * 367,
      best = s.circuit.best[i];
    p.box(48, y, 804, 324, '#133c80', '#031738', 32);
    mark(p, [5, 10, 42][i], 148, y + 89, 126);
    p.ink(label, 241, y + 77, 54, white, 344, 'left');
    p.ink('最佳 ' + best + ' / 10', 815, y + 77, 38, best >= 7 ? '#afff35' : sky, 227, 'right');
    p.ink(tip, 446, y + 172, 36, white, 732);
    dash(p, 105, y + 244, 378, best / 10, '#b8ff13');
    p.button(522, y + 209, 289, 96, '开始挑战', () => act('drill', i), 'gold', 43);
  });
  p.button(113, 1451, 675, 105, '练习基础跑位', () => act('lesson'), 'blue', 42);
}
export function drillHUD(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  p.button(23, 33, 109, 105, 'Ⅱ', () => act('pause'), 'blue', 48);
  p.button(766, 33, 109, 105, '×', leave, 'blue', 82);
  p.box(158, 28, 584, 137, '#103979', '#061530', 24);
  p.ink(challenges[s.activitySlot][0], 309, 76, 40, white, 265);
  p.ink('命中 ' + s.score[0] + ' / 10', 595, 76, 39, yellow, 252);
  for (let i = 0; i < 10; i++)
    p.panel(
      191 + i * 52,
      115,
      47,
      23,
      6,
      s.feedHistory[i] ? '#b8ff13' : i < s.feedHistory.length ? '#ff7641' : '#061b40',
      '#031431',
      2,
    );
  const cue = [
    '接住这球',
    drillLane(s.round) < 0 ? '◀  在环内左侧站稳' : '在环内右侧站稳  ▶',
    '提前站稳，打出完美',
  ][s.activitySlot];
  p.panel(116, 1153, 668, 102, 24, '#061635e9', '#8ad9ff', 4);
  p.ink(
    '第 ' + (s.round + 1) + ' 球   ' + (s.phase === 'point' ? s.lessonReason : cue),
    450,
    1201,
    44,
    yellow,
    632,
  );
}
export function collection(p: Paint, s: ScreenState, act: Command, back: () => void) {
  panelHeader(p, '球场与收藏', 45, back);
  const c = s.circuit,
    h = s.hero,
    xp = c.xp[h];
  p.box(49, 217, 802, 220, '#0d367b', '#06143c', 24);
  p.portrait(h, 74, 238, 174, fields[h]);
  p.ink(s.names[h] + '   ·   熟练度 ' + xp, 297, 278, 48, yellow, 510, 'left');
  dash(p, 297, 331, 470, xp / 120, '#a4f424');
  p.ink('完成单打或俱乐部比赛可提升熟练度', 297, 391, 31, sky, 508, 'left');
  p.ink('普通球尾迹', 69, 524, 48, white, 538, 'left');
  trails.forEach((name, i) => {
    const x = 48 + 205 * i,
      ok = xp >= mastery[i],
      selected = c.colors[h] === i;
    p.button(
      x,
      585,
      186,
      233,
      '',
      () => {
        if (ok) act('trail', i);
      },
      selected ? 'lime' : ok ? 'blue' : 'dark',
    );
    for (let j = 0; j < 5; j++)
      p.circle(x + 35 + j * 25, 661 - j * j * 2, 5 + j * 4, hues[i] || '#ffe686', '#0c2b67', 3);
    p.ink(name, x + 93, 711, 43, white, 155);
    p.ink(
      selected ? '使用中' : ok ? '装备' : mastery[i] + ' 解锁',
      x + 93,
      765,
      33,
      selected ? yellow : sky,
      153,
    );
  });
  p.ink('球场光照', 65, 911, 48, white, 406, 'left');
  venues.forEach((venue, i) => {
    const y = 972 + 182 * i,
      ok = hasVenue(c, i),
      selected = c.venue === i;
    p.button(
      52,
      y,
      794,
      149,
      '',
      () => {
        if (ok) act('venue', i);
      },
      selected ? 'lime' : ok ? 'blue' : 'dark',
    );
    const colors = ['#49c6ff', '#f78d55', '#362b94'];
    p.panel(79, y + 16, 175, 102, 18, colors[i], '#081340', 5);
    p.circle(151, y + (i === 1 ? 81 : 50), 27, i === 2 ? '#e9f9ff' : '#ffe330');
    if (i === 2) p.circle(165, y + 38, 25, colors[2]);
    p.panel(84, y + 81, 166, 31, 9, ['#079acb', '#cc5149', '#0d2247'][i]);
    p.ink(venue, 346, y + 66, 47, white, 146);
    p.ink(
      selected ? '使用中' : ok ? '切换' : '通过第 ' + (i === 1 ? 2 : 6) + ' 站解锁',
      799,
      y + 66,
      37,
      selected ? yellow : sky,
      342,
      'right',
    );
  });
}
