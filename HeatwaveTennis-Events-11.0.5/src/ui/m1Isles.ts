import { choices, prizeBalls, prizeSteps, waitingPrize } from '../core/passport';
import { hasTreasureChoice, startTreasure, treasureBrief } from '../core/treasure';
import { playCard } from './storyArt';
import { drawScenery } from './scenery';
import { matchFace } from './profileArt';
import { canField, joins, nextInvitation, pendingVisit, revisitSlot, starRouteLabel, travelLines, checkpoints } from '../core/m3Career';
import { arenaWeek, running } from '../core/m3Arena';
import { courtKinds } from '../core/m2Court';
import { courtBrief } from './m2Voyage';
import {avatarCatalog} from '../core/identity';
import { exclusiveGoods } from '../core/m1Cosmetics';
import { hasVenue } from '../core/circuit';
import { meteor } from './m1Shop';
import { chestClock, chestNames, chestSeconds } from '../core/islandTour';
import { firstGifts, goalsFor, prizeFor as basePrize, starCount, tourStars, unlockedPrize } from '../core/m1';
import { chestTier, cupBalls, cupLevel, gymIsland, gymTitle, islandNames, partyBalls, stageInfo, unlocked } from '../core/islandTour';
import { tourProfile, tourStageName } from '../core/tourAI';
import {
  duplicateShards,
  gearName,
  gearOwned,
  gearParts,
  gearSet,
  gearSets,
  gearTier,
} from '../equipment/gear';
import { rawGear } from '../equipment/showcase';
import { drawRibbon } from '../chests';
import { Paint, white, yellow } from './paint';
import { coconut, icon, itemBox, ui } from './m1Style';
import type { Button, Page, ScreenState } from './types';

type Prize = ReturnType<typeof basePrize>;
function prizeFor(gym: number, level: number): Prize {
  const reward = basePrize(gym, level);
  if (level !== 25) return reward;
  return { ...reward, label: exclusiveGoods.find((item) => item.id === reward.id)?.name ?? reward.label };
}
function paintReward(p: Paint, reward: Prize, x: number, y: number, size: number) {
  if (reward.id?.startsWith('bonus-')) {
    if (size > 1) meteor(p, reward.id, x, y, size, true);
  } else if (reward.kind === 'gear') rawGear(p, reward.index, x, y, size);
  else icon(p, reward.kind, reward.index, x, y, size);
}
// Match the visible artwork, accounting for the padded gear atlas and the
// sparse silhouette of a trail, without changing the full-screen reveal.
function rewardSlot(p: Paint, reward: Prize, x: number, y: number, size: number) {
  const scale = reward.kind === 'gear' ? 1.16 : reward.id?.startsWith('bonus-') ? 1.17 :
    reward.kind === 'sys' ? (reward.index === 6 ? .81 : .94) : .98;
  paintReward(p, reward, x, y, size * scale);
}
type Screen =
  | ''
  | 'road'
  | 'album'
  | 'choice'
  | 'received'
  | 'full'
  | 'master'
  | 'victory'
  | 'sail'
  | 'grand';
const stops = [5, 10, 15, 20, 25, 30];
const cyan = '#b5edff';
const edge = '#06183b';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const enter = (v: number) => 1 - (1 - clamp(v)) ** 3;
/** Anchor the shelves, platform and horizon to the UI. Extend scenery into phone safe areas without tiling. */
function scenery(p: Paint, key: string) {
  const src = p.art[key] as HTMLImageElement;
  if (!src) return false;
  const { top, width, height } = p.view;
  if (width === 900 && height === 1600) {
    p.image(key);
    return true;
  }
  const shelf = key === 'm1Gallery' || key === 'm1Elite';
  const hi = shelf ? 356 : 612,
    lo = shelf ? 1252 : 1110;
  const lines = [
    [0, top],
    [hi, hi],
    [lo, lo],
    [1600, top + height],
  ];
  const cap = shelf ? 315 : key === 'm1Road' ? 260 : 180;
  drawScenery(p, src, lines, cap, 3);
  return true;
}
function laurels(p: Paint, x: number, y: number, span: number) {
  const g = p.g;
  for (const side of [-1, 1]) {
    g.save();
    g.translate(x + side * span, y);
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(-11, 28);
    g.quadraticCurveTo(20, 20, 16, -20);
    g.lineWidth = 3;
    g.strokeStyle = '#ce830a';
    g.stroke();
    for (let i = 0; i < 5; i++) {
      g.save();
      g.translate([0, 6, 13, 12, 17][i], [23, 12, 12, -4, -18][i]);
      g.rotate([1.26, -0.5, 0.86, -0.42, 0.53][i]);
      g.beginPath();
      g.ellipse(0, 0, 5.6, 12.3, 0, 0, Math.PI * 2);
      p.finish(p.grad(-6, 0, 6, 0, '#fcaf14', '#ffffaf', '#fbd036'), '#905012', 1.5);
      g.restore();
    }
    g.restore();
  }
}
/** The cup and island plinth are one painting. Both ripples and reflection share its waterline. */
function islandCup(p: Paint, island: number, t: number) {
  const key = 'm1Cup' + island;
  const art = p.art[key] as HTMLImageElement;
  if (!art?.width || !art?.height) return;
  const g = p.g;
  const f = enter((t - 90) / 460);
  const phase = p.motion ? t * 0.00145 : 0;
  const scale = Math.min(725 / art.width, 687 / art.height) * (0.86 + 0.14 * f);
  const w = art.width * scale,
    h = art.height * scale;
  const y = 1010 + 22 * (1 - f);
  g.save();
  g.globalAlpha *= f;
  g.translate(450, y);
  const glow = g.createRadialGradient(0, -h * 0.51, 0, 0, -h * 0.51, w * 0.68);
  glow.addColorStop(0, '#fff6c5ac');
  glow.addColorStop(1, '#ffffea00');
  p.circle(0, -h * 0.51, w * 0.68, glow);
  // Distort narrow reflected slices only; keep the illustration itself completely sharp.
  g.save();
  g.translate(0, -14);
  g.scale(1, -0.48);
  for (let i = 0; i < 16; i++) {
    const band = art.height * 0.015;
    const shift = (2 + i * 0.66) * Math.sin(phase * 1.9 + i * 1.2);
    g.globalAlpha = 0.23 * f * (1 - i / 16) ** 2;
    g.drawImage(
      art,
      0,
      art.height - band * (i + 1),
      art.width,
      band,
      shift - w / 2,
      -h * 0.015 * (i + 1),
      w,
      h * 0.015 + 0.5,
    );
  }
  g.restore();
  g.save();
  g.translate(0, -28);
  g.scale(w * 0.49, 47);
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, '#0b365aa8');
  shadow.addColorStop(0.78, '#05385966');
  shadow.addColorStop(1, '#04345700');
  p.circle(0, 0, 1, shadow);
  g.restore();
  for (let i = 0; i < 2; i++) {
    const a = (phase * 0.37 + i * 0.5) % 1;
    g.beginPath();
    g.ellipse(0, -27, w * (0.45 + 0.114 * a), 26 + 28 * a, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(243,255,255,' + 0.58 * (1 - a) + ')';
    g.lineWidth = 3.6 - a;
    g.stroke();
  }
  p.image(key, -w / 2, -h, w, h);
  for (let i = 0; i < 3; i++) {
    const u = 0.5 + 0.5 * Math.sin(phase * 2.3 + i * 3.8);
    g.save();
    g.globalAlpha *= u * 0.8;
    g.translate(w * [0.414, -0.425, 0.34][i], -h * [0.7, 0.48, 0.89][i] - u * 9);
    g.scale(0.4 + u * 0.6, 0.4 + u * 0.6);
    p.shape(
      [
        [0, -17],
        [3, -3],
        [12, 0],
        [3, 3],
        [0, 17],
        [-3, 3],
        [-12, 0],
        [-3, -3],
      ],
      '#fffde2',
    );
    g.restore();
  }
  g.restore();
}
function shell(p: Paint, x: number, y: number, w: number, h: number, lit = false) {
  p.panel(x, y + 8, w, h, 34, '#081841', edge, 8);
  p.panel(
    x,
    y,
    w,
    h,
    34,
    p.grad(x, y, x + w * 0.26, y + h, lit ? '#286dd7' : '#214e9c', '#102958', '#0b1f47'),
    lit ? yellow : '#79c5fb',
    4,
  );
  p.panel(x + 7, y + 7, w - 14, h - 14, 28, '#ffffff00', '#ccefff27', 2);
}
// A steady local backlight and a single horizontal pass. No rotating beams.
function spotlight(p: Paint, x: number, y: number, r: number, night = false, t = 0) {
  const g = p.g;
  const glow = g.createRadialGradient(x, y, r * 0.05, x, y, r);
  glow.addColorStop(0, night ? '#fff6cbd0' : '#f7ffffd0');
  glow.addColorStop(0.46, night ? '#ffae6044' : '#5cfaff56');
  glow.addColorStop(1, '#ffffff00');
  p.circle(x, y, r, glow);
  if (!p.motion) return;
  const u = clamp((t - 120) / 790);
  if (u <= 0 || u >= 1) return;
  g.save();
  g.globalAlpha *= Math.sin(u * Math.PI) * 0.56;
  g.translate(x + r * (u - 0.5) * 1.86, y);
  g.scale(0.32, 0.72);
  const streak = g.createRadialGradient(0, 0, 0, 0, 0, r);
  streak.addColorStop(0, '#fffbd7cf');
  streak.addColorStop(1, '#fff8bd00');
  p.circle(0, 0, r, streak);
  g.restore();
}
function twinkle(p: Paint, x: number, y: number, r: number, t: number, offset: number) {
  if (!p.motion || t < offset) return;
  const age = ((t - offset) % 3070) / 735;
  if (age >= 1) return;
  const a = Math.sin(age * Math.PI);
  const g = p.g;
  g.save();
  g.translate(x, y - 10 * age);
  g.globalAlpha *= a;
  g.scale(a * r, a * r);
  p.shape(
    [
      [0, -1],
      [0.16, -0.21],
      [0.76, 0],
      [0.16, 0.21],
      [0, 1],
      [-0.16, 0.21],
      [-0.76, 0],
      [-0.16, -0.21],
    ],
    '#fffddd',
  );
  g.restore();
}
function cabinetLight(p: Paint, x: number, y: number, size: number, index: number, t: number) {
  const radius = Math.min(169, size * 0.68);
  const g = p.g;
  const light = g.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, '#fff5cba6');
  light.addColorStop(0.5, '#ffc58149');
  light.addColorStop(1, '#ffbf7600');
  p.circle(x, y, radius, light);
  for (const side of [-1, 1])
    twinkle(
      p,
      x + side * size * 0.4,
      y - size * (side < 0 ? 0.24 : 0.31),
      16,
      t,
      430 + index * 361 + (side > 0 ? 1498 : 0),
    );
}
function celebration(p: Paint, t: number, night: boolean) {
  const g = p.g;
  for (let i = 0; i < 28; i++) {
    const d = ((p.motion ? t : 1.5) * 0.00023 + i * 0.618) % 1;
    const x = 450 + (i % 2 ? 1 : -1) * (234 + 189 * Math.sin(46 * i)) + Math.sin(i + d * 7) * 62;
    const y = d * 1320 - 50;
    g.save();
    g.translate(x, y);
    g.rotate(i + d * 12);
    g.globalAlpha *= clamp((1260 - y) / 340);
    p.rect(-6, -11, 12, 22, [yellow, '#ff7962', '#95f9ff', '#caffa0', white][i % 5]);
    g.restore();
  }
  if (night)
    for (let i = 0; i < 2; i++) {
      const v = p.motion ? ((t + i * 1330) % 3010) / 1350 : 1;
      if (v >= 1) continue;
      const r = enter(v) * 122;
      g.save();
      g.translate(i % 2 ? 764 : 125, 505 + i * 143);
      g.globalAlpha *= Math.sin(v * Math.PI);
      for (let k = 0; k < 18; k++) {
        g.rotate(Math.PI / 9);
        const d = r * (k % 2 ? 0.78 : 1);
        p.rect(d, -2, 32 * (1 - v), 5, i % 2 ? '#ffd251' : '#fff5a6');
        p.circle(d + 29, -1, 3, white);
      }
      g.restore();
    }
}
function podium(p: Paint, y: number, width: number) {
  const g = p.g;
  g.save();
  g.translate(450, y);
  g.scale(width / 600, 1);
  for (const [idx, c] of [
    '#081e4b',
    '#2d88fa',
    '#fcad11',
    '#fff393',
    '#1953ac',
    '#a7f8ff',
    '#4ed8ff',
  ].entries()) {
    g.beginPath();
    g.ellipse(
      0,
      [53, 44, 30, 22, 13, 7, 7][idx],
      idx === 6 ? 278 : 300,
      idx === 6 ? 35 : 48,
      0,
      0,
      Math.PI * 2,
    );
    p.finish(c);
  }
  g.restore();
}
// One immutable input (the save snapshot) drives both progress and the six claim targets.
function nextStep(s: ScreenState, gym: number) {
  const m = s.islands.m1,
    n = starCount(m, gym),
    pending = unlockedPrize(m, gym);
  const goal = pending[0] ?? stops.find((v) => v > n) ?? 30;
  return { n, goal, ready: pending.length > 0, reward: prizeFor(gym, goal) };
}
export function rewardRail(
  p: Paint,
  s: ScreenState,
  gym: number,
  x: number,
  y: number,
  w: number,
  open: () => void,
) {
  const { n, goal, ready, reward } = nextStep(s, gym);
  p.hit(x, y - 6, w, 98, open);
  p.panel(x, y + 4, w, 78, 39, '#08275e', edge, 6);
  p.panel(x, y, w, 76, 38, p.grad(0, y, 0, y + 76, '#2664aa', '#101f4e'), '#8cdfff', 4);
  icon(p, 'sys', 1, x + 41, y + 38, 54);
  if (ready) twinkle(p, x + 60, y + 19, 11, p.now, 0);
  p.ink(n + '/30', x + 82, y + 38, 36, white, 109, 'left');
  const bar = w - 301,
    px = x + 205;
  p.panel(px, y + 12, bar, 18, 9, '#071633', '#5986cd', 3);
  const fill = (bar * n) / 30;
  if (fill > 1)
    p.panel(px, y + 13, fill, 16, 8, p.grad(0, y + 13, 0, y + 29, '#fff685', '#ffdb15', '#ff9207'));
  for (let i = 1; i < 6; i++) p.rect(px + (bar * i) / 6 - 2, y + 13, 4, 16, '#061b416b');
  const label = ready
    ? '可领 · ' + reward.label
    : n === 30
      ? '已集齐 30 星'
      : '差 ' + (goal - n) + ' 星 · ' + reward.label;
  p.text(label, px + bar / 2, y + 53, 29, ready ? '#ffe969' : cyan, bar + 10);
  const size = ready && p.motion ? 60 + Math.sin(p.now / 172) * 2 : 60;
  icon(p, 'sys', ready ? 6 : n === 30 ? 7 : 6, x + w - 44, y + 38, size);
  if (ready) p.circle(x + w - 13, y + 1, 12, '#ff3724', white, 3);
}
function returnGoal(s: ScreenState, slot: number) {
  const card=pendingVisit(s,s.hero-1);
  return card?.slot===slot ? card : undefined;
}
// The full-tray sheet may be the only stop between two wins. Show the
// upcoming court on the sheet itself, without adding a new confirmation.
function upcomingCourt(p: Paint, s: ScreenState, slot: number) {
  const stage = stageInfo(slot);
  const gym = Math.floor(slot / 10);
  const stamp = returnGoal(s, slot);
  const recruit = joins.findIndex(n => n === slot+1);
  const joining = recruit > 0 && !canField(s, recruit);
  const face = joining ? recruit : stamp ? s.hero : stage.rival;
  const intro = joining ? '赢球后' + s.names[recruit] + '入队' :
    stamp ? s.names[s.hero] + '回访' : '对手 ' + s.names[stage.rival];
  const scene = p.art['m1Horizon' + gymIsland(gym)] as HTMLImageElement;
  const g = p.g;
  g.save();
  p.panel(65, 263, 770, 238, 26, '#103c7a');
  g.clip();
  if (scene?.width && scene.height) {
    g.drawImage(scene, 0, scene.height * .44, scene.width, scene.height * .19, 65, 263, 770, 238);
    p.rect(65, 263, 770, 238, p.grad(65, 263, 835, 263, '#07184422', '#071844c9', '#071844ee'));
  }
  g.restore();
  p.circle(185, 384, 97, joining ? yellow : '#87daff', edge, 7);
  matchFace(p, face, 185, 384, 174);
  p.ink('第' + (slot%10+1) + '关 · ' + tourStageName(slot), 553, 318, 49, white, 496);
  p.ink(intro + ' · ' + stage.length + ' 分制', 553, 382, 37, yellow, 503);
  const bits = s.islands.m1.stars[slot];
  const goals = goalsFor(slot);
  const replay = !!(bits & 1);
  const target = replay ? goals.find((_,i)=>!(bits & (1<<i))) :
    !(bits & 4) && goals[2].key === 'court' ? goals[2] : undefined;
  const ice = target?.key === 'court' && courtKinds(slot).length === 1 && courtKinds(slot)[0] === 'ice';
  const tip = stamp ? stamp.name : ice ? '绕开冰面再回击 ×' + target.min :
    target ? (replay ? '补星 · ' : '摘星 · ') + target.label :
    s.events[stage.event]?.[1] || '拖动跑位，靠近来球自动回击';
  p.ink(tip, 553, 444, 34, white, 512);
}
export function stageCard(
  p: Paint,
  s: ScreenState,
  gym: number,
  node: number,
  start: () => void,
  rewards: () => void,
  shownAt: number,
) {
  const slot = gym * 10 + node,
    state = s.islands.m1.stars[slot],
    info = stageInfo(slot);
  const replay = node < s.islands.cleared[gym];
  const heldGold = node === 9 && !!(s.islands.deferredGold & (1 << gym));
  // A player can advance through several matches without reopening the map.
  // Warm only this gym's celebration while the stage card is visible.
  if (!replay && gym > 0) {
    void p.art['m1Horizon' + gymIsland(gym)];
    if (gym < 6) void p.art['m1Cup' + gym];
    if (s.islands.cleared.every((n, i) => i === gym || n === 10)) {
      void p.art.m1Grand;
      void p.art.m3Coconut;
    }
  }
  const stamp = returnGoal(s, slot);
  const rows = goalsFor(slot)
    .map(({ label, fallbackMin }, i) => ({ label, fallbackMin, done: !!(state & (1 << i)) }))
    .filter((v) => !replay || !v.done);
  const { n, ready, reward, goal } = nextStep(s, gym);
  const since = p.motion ? p.now - shownAt : 1000;
  p.g.save();
  const raise = enter(since / 270);
  p.g.globalAlpha *= raise;
  p.shiftY(22 * (1 - raise), () => {
    const y = 950;
    const { party, aurora } = s.islands.m1;
    const cup = cupLevel(s.islands, gym) || (node === 9 ? (n === 29 ? 2 : 1) : 0);
    const bonus = cupBalls[chestTier(slot)];
    const extra = cup * bonus + (party ? partyBalls : 0);
    const canMaster = cup === 1 && n + rows.filter((row) => !row.done).length === 30;
    const kinds = courtKinds(slot);
    const treasure = startTreasure(slot, s.islands.m1.treasure, s.doubleTreasure === slot);
    const choice = hasTreasureChoice(slot, s.islands.m1.treasure);
    const perk = treasure ? treasureBrief(treasure) : kinds.length ? courtBrief(kinds) : [
      slot === 0 && !replay ? '单指拖动跑位 · 靠近来球自动回击' : '',
      gym===0 && !replay && node>0 && node!==4 && !party && !aurora && !cup
        ? '再过 '+(10-s.islands.cleared[0])+' 关，在雷霆岛拜师' : '',
      gym===1 && node<4 && !replay && !party && !aurora && !cup ? '首分后拜师 · 第 5 关学合体' : '',
      slot === 4 && !hasVenue(s.circuit, 1, s.islands.cleared[0]) ? '赢球解锁日落' : '',
      slot === 9 && !hasVenue(s.circuit, 2, s.islands.cleared[0]) ? '夺杯解锁星夜' : '',
      aurora ? '极光 ' + aurora + ' 胜' : '',
      party ? '庆典 ' + party + ' 胜' : '',
      extra ? (party ? '宝箱' : '奖杯') + ' +' + extra + ' 球' + (canMaster ? '，满星 +' + (extra + bonus) : '') : '',
    ].filter(Boolean).join('  ');
    shell(p, ui.margin, y, 900 - ui.margin * 2, 614);
    const profile = tourProfile(slot);
    const main = s.events[info.event]?.[0] || '基础球场';
    const eventName = slot === 99 ? '每分切换事件'
      : profile.secondary >= 0 && profile.secondary !== info.event
        ? main + '/' + s.events[profile.secondary][0] + '交替'
        : main;
    const loan = s.islands.offers.loan;
    const trial = loan?.hero === s.hero ? ' · ' + gearParts[loan.id % 3] + '试用余' + loan.left + '场' : '';
    const format = info.length + ' 分制' + (info.length >= 7 ? '，领先 2 分胜' : '');
    p.ink(stamp ? s.names[s.hero]+'回访 · '+stamp.tip : '第' + (node + 1) + '关 · ' + profile.name, 450, y + (perk ? 43 : 60), ui.section, white, 734);
    p.text(
      eventName + ' · ' + format + trial,
      450,
      y + (perk ? 89 : 117),
      31,
      cyan,
      725,
    );
    if (choice) {
      p.ink(treasure.route === 'double' ? '双路 · 左右破砖捡宝赢8球' : '稳收 · 回球落地2次赢4球', 336, y+128, 32, '#ffeb82', 490);
      p.button(606, y+94, 206, 65, treasure.route === 'double' ? '换稳收' : '换双路',
        () => s.chooseTreasure(slot, treasure.route !== 'double'), 'aqua', 30);
    } else if (perk) p.text(perk, 450, y + 131, 30, '#ffeb82', 740);
    const top = y + 164;
    p.panel(68, top, 764, 283, 26, p.grad(0, top, 0, top + 283, '#f9feff', '#d5efff'), '#04183d', 5);
    if (!rows.length) {
      for (let j = 0; j < 3; j++) {
        const u = enter((since - 72 - j * 80) / 270);
        const starX = 150 + j * 74;
        icon(p, 'sys', 1, starX, top + 72, 74 * u + 12 * Math.sin(u * Math.PI));
        twinkle(p, starX + 20, top + 53, 19, since, 250 + j * 120);
      }
      const repeat = s.islands.pending ? '请先领取旧宝箱' :
        stamp ? '回访达标可得印章' :
        s.islands.boxes.length >= 4 ? (heldGold ? '箱满 · 史诗保底顺延' : '箱满 · 可选本场不掉箱') :
        heldGold ? '再胜获金箱 · 保底史诗' :
        '再胜可得' + chestNames[chestTier(slot)];
      p.text('本关已满星', 576, top + 46, 38, '#102653', 412);
      p.text(repeat, 576, top + 98, 32, '#0e58aa', 426);
    }
    const rowH = rows.length === 3 ? 93 : rows.length === 2 ? 74 : 136;
    rows.forEach(({ label, done, fallbackMin }, i) => {
      const cy = top + rowH * (i + 0.5);
      if (i) p.rect(112, cy - rowH / 2, 674, 2, '#94b7d7');
      const fade = enter((since - 70 - i * 63) / 240);
      p.g.save();
      p.g.globalAlpha *= fade;
      p.g.translate(28 * (1 - fade), 0);
      icon(p, 'sys', done ? 1 : 2, 155, cy, 62 * (1 + 0.15 * Math.sin(fade * Math.PI)));
      const fallback = !done && fallbackMin;
      p.text(label, 211, cy - (fallback ? 16 : 0), ui.body, done ? '#287156' : '#102653', 507, 'left');
      if (fallback) p.text('机会不足时，拿到 ' + fallback + ' 分也算', 211, cy + 20, 28, '#205189', 535, 'left');
      if (done) icon(p, 'sys', 7, 754, cy, 48);
      p.g.restore();
    });
    if (rows.length < 3) {
      const cy = top + 215;
      p.rect(108, top + 148, 684, 3, '#8fbada');
      const msg = ready ? '领取奖励' : n === 30 ? '查看奖励' :
        !rows.length ? '其他关再得 ' + (goal - n) + ' 星' : '再得 ' + (goal - n) + ' 星解锁';
      p.text(msg, 114, cy, 31, '#0e58aa', 207, 'left');
      rewardSlot(p, reward, 388, cy, 96);
      p.text(reward.label, 458, cy, ui.body, '#081e4d', 287, 'left');
      p.text('›', 772, cy, ui.section, '#215587');
      p.hit(84, top + 148, 732, 123, rewards);
    }
    p.button(
      68,
      ui.footerY - 19,
      764,
      ui.buttonH,
      stamp ? '回访挑战' : heldGold && !s.islands.pending && rows.length
        ? s.islands.boxes.length >= 4 ? '再战馆主 · 箱满保底顺延' : '再胜馆主 · 金箱必出史诗'
        : replay ? (rows.length ? '补星挑战' : '再次挑战') : '开始挑战',
      start,
      'gold',
      ui.button,
    );
  });
  p.g.restore();
}

export type PrizeOrigin = { label: '返回大厅' | '返回收藏册'; back: () => void };
export class M1Isles {
  constructor(
    private readonly showArena?: (source: Button) => void,
    private readonly showChallenge?: (kind: 'special' | 'revenge', source: Button) => void,
  ) {}
  mode: Screen = '';
  gym = 0;
  private since = -1;
  private elite = false;
  private fromAlbum = false;
  private origin?: PrizeOrigin;
  private milestone = 0;
  private part = 0;
  private previousBalance = 0;
  private shards = 0;
  private wish = false;
  private error = '';
  private voyageAfter = false;
  private destination = 0;
  private set(mode: Screen) {
    this.mode = mode;
    this.since = -1;
    this.error = '';
  }
  close() {
    this.origin = undefined;
    this.fromAlbum = this.voyageAfter = false;
    this.set('');
  }
  album(gym: number) {
    this.gym = gym;
    this.elite = gym >= 6;
    this.set('album');
  }
  rewards(gym: number, origin?: PrizeOrigin) {
    this.origin = origin;
    this.gym = gym;
    this.fromAlbum = this.mode === 'album';
    this.set('road');
  }
  private fullSlot = -1;
  full(slot = -1) {
    this.fullSlot = slot;
    this.set('full');
  }
  celebrate(gym: number, master: boolean) {
    this.gym = gym;
    this.part = 0;
    this.voyageAfter = !master;
    this.set(master ? 'master' : 'victory');
  }
  back() {
    if (!this.mode) return false;
    if (this.mode === 'choice' || this.mode === 'received') this.set(this.voyageAfter ? 'victory' : 'road');
    else if (this.mode === 'master' && !this.voyageAfter) this.set('road');
    else if (this.mode === 'road' && this.origin) {
      const resume = this.origin.back;
      this.close();
      resume();
    } else if (this.mode === 'road' && this.fromAlbum) this.set('album');
    else this.close();
    return true;
  }
  private select(s: ScreenState, level: number) {
    if (!unlockedPrize(s.islands.m1, this.gym).includes(level)) return;
    const reward = prizeFor(this.gym, level);
    this.milestone = level;
    if (level === 30) {
      this.set('master');
      return;
    }
    if (reward.kind === 'gear') {
      const preferred = s.islands.m1.wish - reward.index;
      this.part =
        preferred >= 0 && preferred < 3
          ? preferred
          : ([0, 1, 2].find((part) => !gearOwned(s, reward.index + part)) ?? 0);
      this.set('choice');
    } else this.claim(s, level);
  }
  private claim(s: ScreenState, level: number, part?: number) {
    this.previousBalance = s.islands.m1.balls;
    const old = s.gear.shards;
    const wished = s.islands.m1.wish;
    if (!s.claimPrize(this.gym, level, part)) {
      this.error = '领取未完成，请稍后重试';
      return;
    }
    this.wish = part !== undefined && wished === prizeFor(this.gym, level).index + part;
    this.shards = s.gear.shards - old;
    this.milestone = level;
    this.set('received');
  }
  draw(
    p: Paint,
    s: ScreenState,
    open: (page: Page, visitHero?: number) => void,
    back: () => void,
    arrive: (gym: number, enter: boolean) => void,
    proceed?: (trial: boolean) => void,
  ) {
    if (!this.mode) return;
    if (this.since < 0) this.since = p.now;
    const t = p.motion ? p.now - this.since : 4000;
    const show = enter(t / 240);
    p.targets.length = 0;
    const g = p.g;
    g.save();
    if (this.mode === 'full') {
      p.fillScreen('#021231b8');
      g.translate(0, (1 - show) * 100);
      const skip = proceed && !s.islands.pending && s.islands.boxes.length === 4;
      const trial = skip && s.islands.losses[this.fullSlot] >= 5 && !s.islands.tried[this.fullSlot];
      const stamp = returnGoal(s, this.fullSlot);
      const gym = Math.floor(this.fullSlot / 10);
      const replay = s.islands.cleared[gym] > this.fullSlot % 10;
      const guarantee = this.fullSlot % 10 === 9 &&
        (s.islands.cleared[gym] === 9 || (s.islands.deferredGold & (1 << gym)));
      const skippedBox = chestNames[chestTier(this.fullSlot)];
      const preview = skip && this.fullSlot >= 0 && this.fullSlot < 100;
      const panelTop = preview ? 242 : 385;
      shell(p, 46, panelTop, 808, (trial ? 1369 : skip ? 1250 : 1189) - panelTop);
      if (preview) upcomingCourt(p, s, this.fullSlot);
      p.ink(s.islands.pending ? '旧宝箱待领取' : '宝箱已满', 450, preview ? 565 : 510, preview ? 53 : ui.title);
      s.islands.boxes.forEach(({ items }, i) => {
        const cx = 198 + i * 168;
        itemBox(p, cx, 713, -1);
        const u = enter((t - 60 - i * 52) / 230);
        icon(p, 'sys', 9 + items.length, cx, 710 + 18 * (1 - u), 124 * u);
      });
      const wait = s.islands.pending ? 0 : Math.min(...s.islands.boxes.map(b => chestSeconds(b)));
      if (wait) p.ink('最快 ' + chestClock(wait) + ' 后可开箱', 450, 854, 37, cyan, 690);
      else {
        const ready = s.islands.boxes.filter(box=>!chestSeconds(box)).length;
        p.button(176, 799, 548, 94, s.islands.pending ? '领取旧宝箱' : ready+' 箱可开 · 去开箱', () => {
          if (p.now-this.since < 240) return;
          this.close();
          open('boxes');
        },'aqua',40);
      }
      if (skip) {
        const reason = stamp ? '不掉箱继续，达标照拿印章' :
          !replay ? '本场可不掉箱，星星和首通奖励照拿' :
          s.islands.m1.stars[this.fullSlot] === 7 ? '本关已满星，重打不重复发首通奖励' :
          '不掉箱也能补星，首通奖励不重复发';
        p.ink(reason, 450, 932, 38, yellow, 730);
        p.ink(stamp ? s.names[s.hero] + '回访 · ' + stamp.tip :
          guarantee ? '本场无金箱，史诗保底顺延至本馆下个金箱' :
            '本场获胜不领' + skippedBox + '，已有四箱不变',
          450, 993, 31, white, 721);
        if (trial) p.button(101, 1197, 698, 104, '免费借装一场 · 不掉箱', () => {
          if (p.now-this.since < 240) return;
          this.close();
          proceed(true);
        }, 'aqua', 41);
      }
      p.button(
        90,
        skip ? 1060 : 1034,
        skip ? 281 : 338,
        ui.buttonH,
        skip ? '返回' : '留在本关',
        () => { this.close(); if (skip) back(); },
        'blue',
        skip ? 44 : ui.button,
      );
      p.button(
        skip ? 393 : 464,
        skip ? 1060 : 1034,
        skip ? 417 : 345,
        ui.buttonH,
        skip ? '不掉箱继续' : '返回',
        () => {
          if (skip && p.now-this.since < 240) return;
          this.close();
          if (skip) proceed(false);
          else back();
        },
        'gold',
        ui.button,
      );
    } else if (this.mode === 'road' || this.mode === 'album') {
      if (this.mode === 'album') this.cabinet(p, s, t, open);
      else this.road(p, s, t, arrive);
    } else if (this.mode === 'choice' || this.mode === 'received') {
      if (this.mode === 'choice') this.choice(p, s, t);
      else this.received(p, s, t);
    } else if (this.mode === 'sail') {
      const next = this.destination;
      p.shiftY(-p.edge, () => {
        icon(p, 'heading', 1, 450, 163, 656 * enter(t / 320));
        twinkle(p, 513, 74, 24, t, 370);
        twinkle(p, 189, 275, 21, t, 995);
      });
      p.shiftY(p.edge, () => {
        const arriveCard = enter((t - 155) / 310);
        g.globalAlpha *= arriveCard;
        g.translate(0, 31 * (1 - arriveCard));
        playCard(p, 1189, 210);
        const invitation = nextInvitation(s, next);
        p.ink(invitation?.line ?? travelLines[next],450,1240,34,yellow,672);
        if (invitation) {
          p.circle(189,1337,63,'#ffe66d',edge,6);
          matchFace(p,invitation.hero,189,1337,110);
        } else icon(p,'trophy',next<6?next:next+6,194,1340,109);
        p.ink('下一站 · '+gymTitle(next),522,1316,41,white,491);
        const reward = invitation?.unlock ?? (next===3 ? '风铃岛奖杯' : checkpoints[next]);
        p.text('通关 · '+reward,522,1362,32,edge,505);
        p.button(
          153,
          1412,
          594,
          137,
          '进入道馆',
          () => {
            this.close();
            arrive(next, true);
          },
          'gold',
          ui.button,
        );
      });
    } else this.finale(p, s, t, open, arrive);
    g.restore();
    if (this.error) {
      p.veil(30, 1324 + p.edge * 0.6, 840, 83);
      p.ink(this.error, 450, 1364 + p.edge * 0.6, ui.body, yellow);
    }
  }
  // A short, shared gold treatment for the three milestone headers.
  private awardHeading(p: Paint, t: number, title: string, road = false) {
    const g = p.g,
      v = enter(t / 280);
    const size = road ? ui.score : 99;
    const spread = road ? 248 : title.endsWith('!') ? 327 : 284;
    g.save();
    g.translate(450, (road ? 84 : 100) - 39 * (1 - v));
    g.globalAlpha *= v;
    for (const sign of [-1, 1]) {
      const pop = enter((t - (sign < 0 ? 60 : 143)) / 255);
      const radius = (road ? 36 : 40) * pop + 5 * Math.sin(pop * Math.PI);
      g.save();
      g.translate(sign * spread, road ? 11 : 21);
      const vertices: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const r = radius * (i % 2 ? 0.57 : 1);
        vertices.push([Math.sin((i * Math.PI) / 5) * r, -Math.cos((i * Math.PI) / 5) * r]);
      }
      p.shape(vertices, '#ffdf28', edge, 10);
      icon(p, 'sys', 1, 0, -3, radius * 1.94);
      twinkle(p, radius * 0.45, -radius * 0.53, 19, t, sign < 0 ? 337 : 514);
      g.restore();
    }
    g.rotate(-0.045);
    g.transform(1, 0, -0.078, 1, 0, 0);
    p.ink(
      title,
      0,
      0,
      size,
      p.grad(0, -size / 2, 0, size / 2, '#fffff4', '#fff5ac', '#ffdb36'),
      spread * 2 - 88,
    );
    g.restore();
  }

  private road(p: Paint, s: ScreenState, t: number, arrive: (gym: number, enter: boolean) => void) {
    const gym = this.gym,
      m = s.islands.m1,
      n = starCount(m, gym);
    const available = unlockedPrize(m, gym),
      bonus = available.includes(0);
    const focus = available.find((level) => level > 0);
    const g = p.g;
    if (!scenery(p, 'm1Road')) p.backplate();
    p.shiftY(-p.edge, () => {
      p.backButton(() => this.back());
      this.awardHeading(p, t, '星级奖励', true);
      const bob = p.motion ? Math.sin(t * 0.0028) * 4 : 0;
      p.veil(44, 176, 812, 105);
      icon(p, 'trophy', gym < 6 ? gym : gym + 6, 222, 217 + bob, 154);
      p.ink(gymTitle(gym), 412, 229, ui.section, white, 222);
      p.ink(n + '/30', 636, 229, 52, yellow, 168);
      const level = cupLevel(s.islands, gym);
      const benefit = s.islands.deferredGold & (1 << gym)
        ? '留出箱位再胜第 10 关，金箱必出史诗'
        : level === 2 ? '满星 · 木 / 银 / 金箱多 2 / 4 / 8 球'
        : level ? '本馆开箱有加成 · 再得 '+(30-n)+' 星翻倍'
        : '再过 '+(10-s.islands.cleared[gym])+' 关夺杯 · 开箱多得冠军球';
      p.ink(benefit,450,321,32,'#fff3b3',675);
    });
    const first = 439 - p.edge * 0.7,
      gap = 168 + p.edge * 0.28;
    g.save();
    g.strokeStyle = '#eafaff';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.setLineDash([9, 18]);
    g.beginPath();
    g.moveTo(124, 355 - p.edge);
    g.quadraticCurveTo(68, 363 - p.edge, 68, first);
    g.lineTo(68, first + gap * 5);
    g.stroke();
    g.restore();
    stops.forEach((level, i) => {
      const picked = !!(m.claimed[gym] & (1 << i)),
        ready = available.includes(level);
      const reward = prizeFor(gym, level),
        cy = first + i * gap;
      const lit = level === focus,
        v = enter((t - i * 36) / 290);
      g.save();
      g.globalAlpha *= v;
      if (lit) {
        g.shadowBlur = p.motion ? 10 + 4 * Math.sin(t * 0.0027) : 10;
        g.shadowColor = '#fff27e';
      }
      p.circle(68, cy, 22, lit ? '#ffeb30' : '#effaff', lit ? '#fffabc' : edge, 5);
      if (lit) p.circle(68, cy, 17, '#ffe121', '#fffef1', 3);
      g.translate(26 * (1 - v), 0);
      p.panel(101, cy - 69, 765, 144, 35, '#06205188');
      p.panel(
        101,
        cy - 72,
        765,
        144,
        35,
        lit
          ? p.grad(0, cy - 72, 0, cy + 72, '#fff784', '#ffd927', '#ffb70c')
          : p.grad(0, cy - 72, 0, cy + 72, '#103d86eb', '#02184ef5'),
        lit ? '#fffbd1' : '#7fcafc',
        lit ? 6 : 3,
      );
      g.shadowBlur = 0;
      if (lit) p.veil(102, cy - 44, 204, 88);
      icon(p, 'sys', 1, 158, cy, 62);
      p.ink(level, 232, cy + 2, 53, white, 77);
      // Keep pale trails visible against the gold claim row.
      if (lit && level === 25) p.veil(278, cy - 53, 169, 106);
      rewardSlot(p, reward, 361, cy, 124);
      if (level === 30) icon(p, 'trophy', gym + 6, 409, cy + 32, 53);
      const lines = reward.label.replace('装备自选', '自选').split(' ');
      const x = ready ? 548 : 578;
      lines.forEach((line, j) =>
        p.ink(line, x, cy + 1 + (j - (lines.length - 1) / 2) * 47, 39, ready ? white : '#c0dbfa', ready ? 196 : 247),
      );
      if (ready) {
        const select = () => this.select(s, level);
        p.hit(101, cy - 72, 765, 144, select);
        p.button(666, cy - 53, 180, 103, '领取', select, 'gold', ui.section);
        if (lit) twinkle(p, 816, cy - 32, 26, t, 530);
      } else icon(p, 'sys', picked ? 7 : 8, 792, cy, picked ? 74 : 76);
      g.restore();
    });
    if (bonus) {
      p.button(ui.margin, 1404 + p.edge, 216, 139, '返回', () => this.back(), 'blue', ui.button);
      p.button(268, 1404 + p.edge, 596, 139, '首通 · 稀有装备自选', () => this.select(s, 0), 'gold', ui.section);
    } else {
      const revisit = s.islands.cleared[gym] === 10 && n < 30;
      const label = this.origin?.label ?? (this.fromAlbum ? '返回奖杯' : '返回海岛');
      p.button(revisit ? ui.margin : 110, 1404 + p.edge, revisit ? 430 : 680, 139, label, () => this.back(), 'blue', ui.button);
      if (revisit) {
        const target = starRouteLabel(revisitSlot(m.stars, gym), gym);
        p.button(484, 1404 + p.edge, 380, 139, target, () => {
          this.close();
          arrive(gym, true);
        }, 'gold', ui.button);
      }
    }
  }

  private partChanged = -Infinity;
  private choice(p: Paint, s: ScreenState, t: number) {
    const reward = prizeFor(this.gym, this.milestone);
    const part = this.part,
      id = reward.index + part,
      tier = gearTier(id);
    const g = p.g;
    if (!scenery(p, 'm1Choose')) {
      p.backplate();
      spotlight(p, 450, 590, 474, true, t);
      podium(p, 863, 706);
    }
    p.shiftY(-p.edge, () => {
      this.awardHeading(p, t, tier ? '稀有自选' : '精良自选');
      drawRibbon(p, '', 450, 244, 672);
      p.actionText(gearSets[gearSet(id)], 450, 246, ui.title, 436);
    });
    const v = enter((t - 15) / 360);
    const pulse = p.motion ? Math.sin(clamp((p.now - this.partChanged) / 255) * Math.PI) : 0;
    const bob = p.motion ? Math.sin(t * 0.0031) * 6 : 0;
    const size = (part === 0 ? 681 : 580) * (1 + Math.sin(v * Math.PI) * 0.04 + pulse * 0.035);
    g.save();
    g.globalAlpha *= v;
    g.translate(part ? 450 : 376, 872);
    g.rotate(-0.085);
    g.scale(1, 0.124);
    const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 198);
    shadow.addColorStop(0, '#121563ae');
    shadow.addColorStop(1, '#14084700');
    p.circle(0, 0, 198, shadow);
    g.restore();
    g.save();
    g.globalAlpha *= v;
    g.translate(450, (part ? 646 : 607) + bob + 99 * (1 - v));
    g.rotate(-0.17 * (1 - v) + pulse * 0.05);
    g.imageSmoothingQuality = 'high';
    g.shadowColor = '#fff0a2';
    g.shadowBlur = 14;
    rawGear(p, id, 0, 0, size);
    g.restore();
    const shineAt = Math.min(t, p.now - this.partChanged);
    twinkle(p, 227, 693, 28, shineAt, 345);
    twinkle(p, 661, 455, 33, shineAt, 583);
    for (let j = 0; j < 3; j++) {
      const x = 450 + 272 * (j - 1),
        y = 1167 + 0.61 * p.edge;
      const selected = j === part;
      const down = p.hit(x - 130, y - 132, 260, 264, () => {
        this.part = j;
        this.partChanged = p.now;
      });
      const show = enter((t - 80 - 48 * j) / 270);
      g.save();
      g.globalAlpha *= show;
      g.translate(0, (1 - show) * 49 + (down ? 7 : 0));
      itemBox(p, x, y, tier, selected, 244);
      if (selected) p.panel(x - 127, y - 127, 254, 254, 49, '#0000', yellow, 9);
      rawGear(p, reward.index + j, x, y, 240);
      if (s.islands.m1.wish === reward.index + j) icon(p, 'sys', 4, x - 90, y - 90, 70);
      if (selected) icon(p, 'sys', 7, x + 80, y + 75, 78);
      g.restore();
    }
    if (!this.error && gearOwned(s, id))
      p.ink(
        gearParts[part] + '已拥有 · 转为 ' + duplicateShards[tier] + ' 个装备碎片',
        450,
        1348 + 0.68 * p.edge,
        ui.body,
        yellow,
        728,
      );
    const footer = 1398 + 0.77 * p.edge;
    p.button(39, footer, 346, 146, '稍后选择', () => this.back(), 'blue', ui.button);
    p.button(404, footer, 457, 146, '确认领取', () => this.claim(s, this.milestone, part), 'gold', ui.button);
  }

  private received(p: Paint, s: ScreenState, t: number) {
    const reward = prizeFor(this.gym, this.milestone),
      g = p.g;
    const isGear = reward.kind === 'gear',
      id = reward.index + (isGear ? this.part : 0);
    const ball = s.islands.m1.balls > this.previousBalance;
    if (!scenery(p, 'm1Receive')) {
      p.backplate();
      spotlight(p, 450, 582, 512, true, t);
    }
    p.shiftY(-p.edge, () => {
      this.awardHeading(p, t, this.milestone ? '星级达成!' : '获得奖励');
      drawRibbon(p, '', 450, 258, 639);
      if (this.milestone) {
        icon(p, 'sys', 1, 383, 250, 104);
        p.actionText(String(this.milestone), 500, 254, 85, 135);
      } else p.actionText('首通自选', 450, 256, ui.title, 427);
    });
    const v = enter((t - 45) / 420);
    const bob = p.motion ? Math.sin(t * 0.0038) * 8 : 0;
    const size = (isGear ? 634 : ball ? 577 : 495) * v * (1 + 0.103 * Math.sin(v * Math.PI));
    g.save();
    g.translate(450, 604 + bob + (1 - v) * 84);
    g.rotate((1 - v) * -0.14);
    g.imageSmoothingQuality = 'high';
    g.shadowColor = '#fff0ac';
    g.shadowBlur = 15;
    paintReward(p, { ...reward, index: id }, 0, 0, size);
    g.restore();
    twinkle(p, 265, 559, 28, t, 370);
    twinkle(p, 621, 678, 30, t, 685);
    if (ball) {
      for (const [i, [x, y]] of [
        [201, 456],
        [709, 556],
        [145, 754],
        [692, 828],
      ].entries()) {
        const show = enter((t - 200 - i * 42) / 390);
        if (!show) continue;
        g.save();
        g.translate(450 + (x - 450) * show, 598 + (y - 598) * show + bob * (i % 2 ? 0.9 : -0.95));
        g.rotate(i * 2.08 + 0.28 + (1 - show) * 1.6);
        g.scale(show, show);
        g.shadowColor = '#ffdc08';
        g.shadowBlur = 13;
        const fill = g.createRadialGradient(-18, -20, 3, -1, -3, 47);
        fill.addColorStop(0, '#ffffb6');
        fill.addColorStop(0.58, '#ffdf15');
        fill.addColorStop(1, '#b97700');
        p.circle(0, 0, 39, fill, '#fff399', 3);
        g.shadowBlur = 0;
        g.clip();
        for (const sign of [-1, 1]) p.circle(56 * sign, 0, 36, '#0000', '#fffcea', 6);
        g.restore();
      }
    }
    const name = isGear ? gearName(id) : reward.label.replace(' ', '');
    const caption = enter((t - 155) / 280);
    g.save();
    g.translate(0, 36 * (1 - caption) + 0.54 * p.edge);
    g.globalAlpha *= caption;
    p.ink(name, 450, 1111, ui.title, p.grad(0, -43, 0, 43, white, '#fff1a9', '#ffe462'), 783);
    p.veil(32, 1194, 836, 111);
    if (ball) {
      const total = Math.round(
        this.previousBalance + (s.islands.m1.balls - this.previousBalance) * enter((t - 330) / 670),
      );
      icon(p, 'sys', 9, 260, 1247, 103);
      p.ink(this.previousBalance, 398, 1250, 58, '#e3eaff', 139);
      p.shape(
        [
          [475, 1243],
          [505, 1243],
          [505, 1231],
          [528, 1249],
          [505, 1267],
          [505, 1255],
          [475, 1255],
        ],
        '#8ff3ff',
      );
      p.ink(total, 621, 1249, 70, yellow, 158);
    } else {
      const desc = this.shards
        ? '重复转化 · 碎片 +' + this.shards
        : isGear
          ? this.wish
            ? '心愿达成 · 已入库'
            : '已存入装备'
          : reward.id === 'draw-ticket'
            ? '到贴纸页抽取 1 张'
            : '已收入收藏';
      p.ink(desc, 450, 1250, ui.section, yellow, 527);
    }
    g.restore();
    p.button(125, 1398 + 0.77 * p.edge, 650, 146, '收下奖励', () => this.back(), 'gold', ui.button);
  }

  private cabinet(p: Paint, s: ScreenState, t: number, open: (page:Page)=>void) {
    const start = this.elite ? 6 : 0,
      count = this.elite ? 4 : 6;
    const completed = s.islands.cleared.slice(start, start + count).filter((n) => n === 10).length;
    const painted = scenery(p, this.elite ? 'm1Elite' : 'm1Gallery');
    if (!painted) p.backplate(this.elite ? 'night' : 'book');
    p.shiftY(-p.edge, () => {
      icon(p, 'heading', 2, 450, 141, 601 * enter(t / 300));
      ['主岛', '精英'].forEach((label, i) => {
        const elite = i === 1;
        p.button(202 + 254 * i, 241, 242, 96, label, () => {
          this.elite = elite;
        }, this.elite === elite ? 'gold' : 'dark', 43);
        if(waitingPrize(s.islands,elite?'eliteCups':'cups'))p.circle(428+254*i,246,17,'#eb294a',white,4);
      });
    });
    const ledges = this.elite ? [744, 1153] : [619, 914, 1212];
    const colors = [
      ['#ff8469', '#9e2913', '#461022'],
      ['#fffba6', '#a06610', '#421e07'],
      ['#8bf7ff', '#144591', '#060e39'],
      ['#d1fe76', '#2b7916', '#0c3215'],
      ['#f299ff', '#561298', '#140638'],
      ['#fff48a', '#966001', '#501405'],
    ];
    if (!painted) {
      shell(p, ui.margin, 328, 900 - ui.margin * 2, 936);
      for (const y of ledges)
        p.panel(
          50,
          y - 6,
          800,
          39,
          12,
          p.grad(0, y, 0, y + 41, '#ffeac3', '#c0917c', '#674758'),
          '#6f6383',
          3,
        );
    }
    for (let i = 0; i < count; i++) {
      const gym = start + i;
      const known = unlocked(s.islands, gym),
        owned = s.islands.cleared[gym] === 10;
      const ready = known && unlockedPrize(s.islands.m1, gym).length > 0;
      const n = starCount(s.islands.m1, gym);
      const row = Math.floor(i / 2);
      const x = this.elite ? (i % 2 ? 670 : 235) : i % 2 ? 627 : 273;
      const cy = ledges[row];
      const size = this.elite ? 332 : row === 0 ? 232 : 220;
      const ty = cy - (this.elite ? 16 : 29) - size / 2;
      const v = enter((t - i * 48) / 320);
      const cup = this.elite ? 12 + i : n === 30 ? 6 + i : i;
      const [rim, top, base] = colors[i];
      p.g.save();
      p.g.globalAlpha *= v;
      if (owned) cabinetLight(p, x, ty, size, i, t);
      const alpha = owned ? 1 : known ? 0.56 : 0.35;
      const art = 'm1Cup' + i;
      const master = owned && n === 30;
      if (!this.elite && p.art[art]) {
        // The entire 1:1 illustration rests on its plinth throughout the entrance.
        const side = size * v;
        p.g.save();
        p.g.globalAlpha *= alpha;
        p.g.imageSmoothingQuality = 'high';
        p.image(art, x - side / 2, cy - 29 - side, side, side);
        p.g.restore();
      } else icon(p, 'trophy', cup, x, ty + 11 * (1 - v), size * v, alpha);
      if (!owned) icon(p, 'sys', known ? 2 : 8, x, ty + 15, 64);
      if (s.islands.deferredGold & (1 << gym))
        icon(p, 'sys', 12, x - (this.elite ? 123 : 113), cy - 78, 84);
      if (ready) {
        const px = x + (this.elite ? 123 : 113);
        const rise = p.motion ? Math.sin(t / 205 - i) * 5 : 0;
        icon(p, 'sys', 6, px, cy - 77 + rise, 69);
        twinkle(p, px + 22, cy - 95 + rise, 17, t, 440 + i * 126);
      }
      const span = master ? 130 : 99;
      p.panel(x - span - 2, cy - 25, span * 2 + 4, 63, 30, edge, '#0a123e', 5);
      p.panel(
        x - span,
        cy - 29,
        span * 2,
        61,
        29,
        p.grad(0, cy - 29, 0, cy + 32, top, base),
        master ? '#ffde5a' : rim,
        5,
      );
      p.panel(x - span + 13, cy - 24, span * 2 - 26, 5, 2, '#ffffff48');
      p.ink(islandNames[i], x + (master ? 52 : 0), cy, ui.body, white, 151);
      if (master)
        for (let k = 0; k < 3; k++) {
          const pop = enter((t - i * 48 - 170 - k * 55) / 275);
          icon(p, 'sys', 1, x - 97 + k * 31, cy + (k === 1 ? -4 : 3), (k === 1 ? 42 : 33) * pop);
        }
      p.g.restore();
      if (known) p.hit(x - 158, cy - size - 29, 316, size + 64, () => this.rewards(gym));
    }
    const mastered = s.islands.cleared.slice(start,start+count).filter((_,i)=>cupLevel(s.islands,start+i)===2).length;
    const center = 1335 + p.edge * 0.37;
    p.veil(0, center - 69, 900, 137);
    const track=this.elite?'eliteCups':'cups';
    const rows=prizeSteps(s.islands,track);
    const claim=rows.find(r=>r.ready&&!r.taken), next=claim??rows.find(r=>!r.taken);
    p.ink('奖杯 '+completed+'/'+count+'    满星 '+mastered+'/'+count,312,center-26,39,yellow,497);
    const deferred=s.islands.deferredGold & (((1 << count) - 1) << start);
    const sample=next?choices(s,next)[0]:undefined;
    const label=next ? sample ? (next.part===3?'满星自选史诗套装':next.goal+' 杯 · 自选史诗'+gearParts[next.part])+' + '+next.balls+' 球'
      : next.title+' · 冠军网球 ×'+prizeBalls(next,[])
      : '夺杯礼已领齐 · 开箱永久加成';
    p.ink(this.elite && tourStars(s.islands.m1)===300?'巡回赛金杯 · 300 星':deferred?'留出箱位再胜馆主，金箱必出史诗':label,312,center+28,32,white,516);
    p.button(594,center-51,255,102,claim?'领取大奖':'夺杯礼',()=>open(track),claim?'gold':'blue',39);
    p.button(168, 1426 + p.edge * 0.68, 564, ui.buttonH + 10, '返回海图', () => this.back(), 'blue', ui.button);
  }
  private finale(
    p: Paint,
    s: ScreenState,
    t: number,
    open: (page: Page, visitHero?: number) => void,
    arrive: (gym: number, enter: boolean) => void,
  ) {
    const master = this.mode === 'master',
      grand = this.mode === 'grand',
      gym = this.gym;
    const name = gymTitle(gym),
      elite = gym >= 6;
    const available = unlockedPrize(s.islands.m1, gym);
    const ready = available.includes(30);
    const footer = ui.footerY + p.edge * 0.77;
    // Legacy saves may have elite clears before completing all six main islands.
    const next = s.islands.cleared.findIndex((n) => n < 10);
    const cup = grand ? 16 : elite ? gymIsland(gym) + 12 : gym + (master ? 6 : 0);
    const heading = grand ? 7 : master ? 6 : 5;
    const painted = scenery(p, master ? 'm1Master' : grand ? 'm1Grand' : 'm1Horizon' + gymIsland(gym));
    if (!painted) p.backplate(master ? 'night' : 'court');
    if (master || grand) {
      const middle = grand ? 702 : 653;
      p.g.save();
      p.g.globalAlpha = painted ? 0.32 : 1;
      spotlight(p, 450, middle, 508, master, t);
      p.g.restore();
      celebration(p, t, master);
      const v = enter((t - 75) / 420);
      const bounce = 1 + 0.055 * Math.sin(v * Math.PI);
      const float = p.motion && master ? Math.sin(t * 0.0029) * 9 : 0;
      if (!painted) podium(p, grand ? 977 : 845, grand ? 682 : 550);
      const span = grand ? 562 : 432;
      icon(
        p,
        'trophy',
        cup,
        450,
        middle + (1 - v * bounce) * (grand ? span / 2 : 134) + float,
        span * v * bounce,
      );
      icon(p, 'title', heading, 450, (grand ? 184 : 157) - p.edge, (grand ? 655 : 571) * enter(t / 270));
      twinkle(p, master ? 329 : 267, middle - 101, 31, t, 569);
      twinkle(p, master ? 588 : 640, middle + 45, 26, t, 1030);
    } else {
      // The same gym's atlas trophy is always available, even offline.
      if (elite || !p.art['m1Cup' + gymIsland(gym)]) {
        const appear = enter((t - 85) / 420);
        const rise = p.motion ? 8 * Math.sin(t / 330) : 0;
        spotlight(p, 450, 650, 369, false, t);
        const g = p.g;
        g.save();
        g.globalAlpha *= appear;
        g.translate(450, 940);
        g.scale(1, 0.155);
        const shade = g.createRadialGradient(0, 0, 2, 0, 0, 216);
        shade.addColorStop(0, '#041d61a6');
        shade.addColorStop(1, '#07629c00');
        p.circle(0, 0, 216, shade);
        p.circle(0, 0, 222 + rise, '#0000', '#e2fbffa6', 4);
        g.restore();
        icon(p, 'trophy', cup, 450, 660 + (1 - appear) * 130 + rise, 580 * appear);
        twinkle(p, 334, 530 + rise, 31, t, 549);
        twinkle(p, 623, 710 + rise, 28, t, 880);
      } else islandCup(p, gymIsland(gym), t);
      icon(p, 'heading', 0, 450, 136 - p.edge, 562 * enter(t / 270));
    }
    p.shiftY(-p.edge, () => {
      if (master && !this.voyageAfter) p.backButton(() => this.back());
      if (master) drawRibbon(p, name + '  30/30', 450, 345, 608);
      else if (!grand) drawRibbon(p, name, 450, 238, 394);
    });
    if (grand) {
      const stars = tourStars(s.islands.m1);
      coconut(p, stars === 300, 688, 903, 201 * enter((t - 260) / 320));
      const summary = enter((t - 260) / 320);
      p.g.save();
      p.g.globalAlpha *= summary;
      p.g.translate(0, (1 - summary) * 38 + p.edge * 0.54);
      p.veil(0, 1063, 900, 269);
      p.ink('征服道馆', 193, 1134, ui.body, cyan, 270, 'left');
      p.ink('10 / 10', 703, 1134, ui.section, white, 320, 'right');
      p.rect(158, 1193, 584, 3, '#8bdcff63');
      p.ink('挑战星', 193, 1265, ui.body, cyan, 270, 'left');
      p.ink('「我的冠军椰子，怎么插了六根吸管？」',450,1370,35,white,790);
      p.ink(
        Math.round(stars * enter((t - 310) / 590)) + ' / 300',
        703,
        1265,
        ui.section,
        yellow,
        320,
        'right',
      );
      p.g.restore();
      p.button(
        36,
        footer,
        277,
        ui.buttonH,
        '大厅',
        () => {
          this.close();
          open('base');
        },
        'blue',
        ui.button,
      );
      p.button(
        329,
        footer,
        535,
        ui.buttonH,
        stars < 300 ? '继续收星' : '查看金杯',
        () => {
          if (stars === 300) {
            this.close();
            open('album');
            return;
          }
          const missing = s.islands.cleared.findIndex((_, i) => starCount(s.islands.m1, i) < 30);
          this.close();
          arrive(missing, true);
        },
        'gold',
        ui.button,
      );
      return;
    }
    const onward = () => {
      if (!this.voyageAfter) {
        this.set('road');
        return;
      }
      if (!master && ready) {
        this.set('master');
        return;
      }
      this.voyageAfter = false;
      if (next < 0) {
        this.set('grand');
        return;
      }
      this.destination = next;
      this.set('sail');
      arrive(next, false);
    };
    if (master) {
      const reward = prizeFor(gym, 30);
      const reveal = enter((t - 295) / 380);
      p.g.save();
      p.g.globalAlpha *= reveal;
      p.g.translate(0, 42 * (1 - reveal) + 0.53 * p.edge);
      if (elite) {
        icon(p, 'sys', 0, 450, 1106, 250);
      } else
        icon(
          p,
          reward.kind === 'gear' ? 'trophy' : reward.kind,
          reward.kind === 'gear' ? cup : reward.index,
          450,
          1106,
          268,
        );
      p.ink(elite ? '冠军网球 ×60' : reward.label, 450, 1313, ui.section, yellow, 660);
      const golden = next < 0 && tourStars(s.islands.m1) === 300;
      if (golden) coconut(p, true, 684, 1144, 177);
      const loan = s.islands.offers.loan;
      const borrowed = ready && loan?.hero === s.hero && loan.id % 3 === 0 &&
        exclusiveGoods.some(item => item.id === reward.id && item.slot === 'racket');
      const benefit = golden ? '黄金椰子已入册 · 本馆开箱加成翻倍' :
        borrowed ? '开箱加成翻倍 · 换外观保留试用属性' : '满星 · 本馆开箱加成翻倍';
      if (!this.error) p.ink(benefit,450,1379,33,white,718);
      p.g.restore();
      const defer = this.voyageAfter && ready;
      const claim = (equip: boolean) => {
        if (ready && !s.claimPrize(gym, 30, undefined, equip)) {
          this.error = '领取未完成，请稍后重试';
          return;
        }
        onward();
      };
      if (ready && reward.kind === 'skin') {
        if (defer) p.button(ui.margin, footer, 217, ui.buttonH, '稍后领', onward, 'dark', ui.section);
        p.button(defer ? 270 : ui.margin, footer, defer ? 205 : 311, ui.buttonH, '仅领取', () => claim(false), 'blue', ui.section);
        p.button(defer ? 492 : 363, footer, defer ? 372 : 501, ui.buttonH, '领取并使用', () => claim(true), 'gold', ui.button);
      } else {
        if (defer) p.button(ui.margin, footer, 311, ui.buttonH, '稍后领取', onward, 'blue', ui.button);
        p.button(defer ? 363 : 150, footer, defer ? 501 : 600, ui.buttonH, ready ? '领取奖励' : '继续', () => claim(false), 'gold', ui.button);
      }
    } else {
      const heldGold = !!(s.islands.deferredGold & (1<<gym));
      const gifts: Prize[] = [...firstGifts(gym)];
      // Show the earned cup even when a full tray deferred the boss drop.
      const finale = next < 0;
      if (gym >= 7) gifts.push({kind:'trophy', index:finale ? 16 : cup, label:finale ? '巡回赛金杯' : '精英奖杯'});
      if(!heldGold) gifts.push({kind:'sys',index:12,label:'黄金宝箱'});
      const reveal = enter((t - 210) / 275);
      const pick = available.includes(0);
      const offset = 0.54 * p.edge;
      p.g.save();
      p.g.globalAlpha *= reveal;
      p.g.translate(0, 21 * (1 - reveal) + offset);
      p.veil(0, 997, 900, 70);
      const doubled = cupLevel(s.islands, gym) === 2;
      p.ink('本馆木 / 银 / 金箱多 '+(doubled ? '2 / 4 / 8' : '1 / 2 / 4')+' 球',450,1032,35,yellow,650);
      p.ink(heldGold?'本馆下次金箱保底史诗':'首通奖励', 450, 1111, 40,white,795);
      gifts.forEach((reward, i) => {
        const x = 450 + 192 * (i - (gifts.length - 1) / 2);
        const v = enter((t - 400 - i * 82) / 250);
        const y = 1228 + (1 - v) * 25;
        p.g.save();
        p.g.globalAlpha *= v;
        if (reward.kind === 'gear') {
          if (pick) itemBox(p, x, y, 1, true);
          rawGear(p, reward.index + (pick ? 0 : this.part), x, pick ? y - 8 : y, pick ? 124 : 140);
          if (pick) {
            p.panel(x - 49, y + 31, 98, 40, 17, p.grad(0, y + 31, 0, y + 71, '#fff68a', '#ffc624'), edge, 4);
            p.text('自选', x, y + 51, ui.note, edge);
            twinkle(p, x + 53, y - 37, 28, t, 612);
            if (v > 0.8) p.hit(x - 78, y - 78 + offset, 156, 156, () => this.select(s, 0));
          }
        } else rewardSlot(p, reward, x, y, 137);
        p.g.restore();
      });
      const newFace = avatarCatalog.find(a => a.gym === gym && s.circuit.xp[a.id]<100);
      const unlockedMode = checkpoints[gym];
      const arena = (gym === 2 || gym === 5) && this.showArena;
      const kind = gym === 1 ? 'special' : gym === 4 ? 'revenge' : undefined;
      const show = this.showChallenge;
      const reunion = gym === 3 && pendingVisit(s, 4);
      const preview = arena || (reunion ? () => open('album', 5) :
        kind && show && s.islands.cleared[gym] === 10
          ? (source: Button) => show(kind, source) : undefined);
      const run = s.islands.arena;
      const pending = arena && running(run) && run.week >= arenaWeek();
      const note = '解锁导师、冠军商店' + (newFace ? '、' + newFace.name + '头像' : '');
      laurels(p, 450, 1341, 296);
      const unlock = pending && gym === 5 && run.length === 3 ? '六场擂台已解锁 · 下轮生效' :
        gym === 0 ? note : gym < 6 ?
        unlockedMode+(gym===3?'':'开启')+(newFace?' · '+newFace.name+'头像':'') :
        gym === 6 ? checkpoints[6]+'已入手' :
        finale ? '巡回赛金杯已入册' :
        next === gym+1 ? unlockedMode+'开启' : '下一站 · '+gymTitle(next);
      p.ink(unlock, 450, 1344, ui.body, yellow, 528);
      p.g.restore();
      if (pick) p.button(36, footer, 303, ui.buttonH, ready ? '看大师奖杯' : '先启程', onward, 'blue', 43);
      else if (preview) {
        p.button(36, footer, 303, ui.buttonH, pending ? '继续擂台' : reunion ? '星璃回访' : unlockedMode, () => preview(source), 'blue', 46);
        const source = p.targets[p.targets.length - 1];
      }
      p.button(
        pick || preview ? 355 : 185,
        footer,
        pick || preview ? 509 : 530,
        ui.buttonH,
        pick ? '自选稀有装备' : ready ? '查看大师奖杯' : next < 0 ? '查看总成绩' : '启程',
        pick ? () => this.select(s, 0) : onward,
        'gold',
        ui.button,
      );
    }
  }
}
