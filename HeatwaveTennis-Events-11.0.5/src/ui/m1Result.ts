import { drawSticker } from './stickerArt';
import { tideGoods } from '../core/m1Cosmetics';
import { routeAfterWin, fillingGap, reunions, honorTier, thresholds, titles, nextRecruit, joins, tourTarget, canField, stampCount } from '../core/m3Career';
import { offerLabel, sponsor } from '../platform/rewarded';
import { offersLeft } from '../core/m4Offers';
import { matchFace } from './profileArt';
import { drawEarned, drawRibbon } from '../chests';
import { courtGoal } from '../core/m2Court';
import { goalsFor, starCount, unlockedPrize, prizeFor } from '../core/m1';
import { chestNames, gymTitle } from '../core/islandTour';
import { assistHeroes, assistSets, lessonsByGym } from '../core/tourAI';
import { gearSets } from '../equipment/gear';
import { mini } from '../platform/mini';
import { mark, spark } from './bookArt';
import { icon, ui, medal } from './m1Style';
import { Paint, white } from './paint';
import type { Command, ScreenState } from './types';

const enter = (v: number) => Math.max(0, Math.min(1, v));
const blue = '#addfff';
const gold = '#ffea62';
const ink = '#04122f';
const popAt = new WeakMap<ScreenState, number>();
let blurLayer: HTMLCanvasElement | undefined;

// Downsample once per frame so even mini-game canvases without CSS filters soften moving scenery.
function backdrop(p: Paint) {
  const g = p.g,
    view = p.view;
  if (g.canvas && (mini || typeof document !== 'undefined')) {
    if (!blurLayer) blurLayer = mini ? mini.createCanvas() : document.createElement('canvas');
    const layer = blurLayer,
      w = Math.ceil(view.width / 9),
      h = Math.ceil(view.height / 9);
    if (layer.width !== w || layer.height !== h) {
      layer.width = w;
      layer.height = h;
    }
    const ctx = layer.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(g.canvas, 0, 0, w, h);
      g.save();
      g.imageSmoothingEnabled = true;
      g.drawImage(layer, view.left, view.top, view.width, view.height);
      g.restore();
    }
  }
  p.fillScreen('#00102a87');
}

function resultStats(p: Paint, s: ScreenState, act: Command) {
  const close = () => act('resultDetails');
  const g = p.g,
    win = s.lastWin === 0,
    r = s.m1Result;
  if (!popAt.has(s)) popAt.set(s, p.now);
  const v = p.motion ? enter((p.now - popAt.get(s)!) / 235) : 1;
  p.targets.length = 0;
  p.hit(p.view.left, p.view.top, p.view.width, p.view.height, close);
  p.hit(39, 206, 822, 1206, () => {});
  p.hit(161, 154, 559, 156, () => {});
  backdrop(p);
  g.save();
  g.globalAlpha *= 0.74 + 0.26 * v;
  g.translate(0, 30 * (1 - v) ** 3 - 4 * Math.sin(v * Math.PI));
  p.panel(40, 206, 820, 1198, 68, p.grad(0, 206, 0, 1404, '#14447f', '#071c42', '#0f2f60'), '#84d9ff', 7);
  mark(p, 0, 199, 245, 116);
  p.ink('比赛详情', 450, 259, 79, p.grad(0, -38, 0, 32, white, '#fff0a8'), 384);
  const press = p.hit(729, 192, 128, 126, close);
  p.circle(793, 264, 54, '#06173c', ink, 5);
  const y = press ? 267 : 261;
  p.circle(793, y, 49, p.grad(793, y - 46, 793, y + 45, '#3677ba', '#123065'), '#91d9ff', 6);
  g.save();
  g.lineCap = 'round';
  g.beginPath();
  for (const d of [-1, 1]) {
    g.moveTo(775, y - 18 * d);
    g.lineTo(811, y + 18 * d);
  }
  g.strokeStyle = white;
  g.lineWidth = 15;
  g.stroke();
  g.restore();
  for (const [i, id] of [s.hero, s.opponent()].entries()) {
    const x = i ? 692 : 208;
    p.circle(x, 435, 102, ink);
    p.circle(x, 435, 97, i ? blue : '#ffe580');
    matchFace(p, id, x, 435, 182);
    p.ink(s.names[id], x, 566, 40, i ? blue : gold, 195);
  }
  const score = p.grad(
    -123,
    0,
    123,
    0,
    win ? gold : white,
    win ? gold : white,
    blue,
    win ? white : '#74d9ff',
    win ? white : '#74d9ff',
  );
  p.ink(s.score.join(' : '), 450, 446, 114, score, 246);
  p.veil(44, 612, 812, 247);
  [
    ['最长回合', s.stat.longest + ' 拍'],
    ['完美回击', s.stat.perfect + ' 次'],
    s.mentorStage === 0 ? ['导师解锁进度', s.islands.cleared[0] + '/10 关'] :
      ['导师融合', (s.growth[0]?.casts ?? 0) + ' 次'],
  ].forEach(([label, metric], i) => {
    const y = 657 + i * 78;
    const step = enter(v * 1.4 - i * 0.16);
    p.text(label, 180, y, 39, blue, 333, 'left');
    p.ink(metric, 729 + 19 * (1 - step) ** 2, y, 46, white, 220, 'right');
    if (i < 2) p.rect(148, y + 40, 604, 2, '#547aba8f');
  });
  p.rect(108, 869, 684, 3, '#85c9fd99');
  const stats: Record<string, number> = {
    score: s.score[0],
    perfect: s.stat.perfect,
    longest: s.stat.longest,
    court: s.court?.successes ?? 0,
    win: +win,
  };
  goalsFor(s.activitySlot).forEach((goal, i) => {
    const y = 927 + i * 88,
      bit = 1 << i,
      earned = (r?.earned ?? 0) & bit,
      kept = (r?.before ?? 0) & bit;
    const pop = enter(v * 1.5 - i * 0.23);
    icon(p, 'sys', earned || kept ? 1 : 2, 159, y, 77 + Math.sin(pop * Math.PI) * 10);
    const fallback = goal.key === 'court' && (s.court?.opportunities ?? 0) < goal.min && stats.court < goal.min;
    p.ink(fallback ? '机会不足 · 拿到 ' + goal.fallbackMin + ' 分' : goal.label, 222, y, 40, earned || kept ? white : blue, 421, 'left');
    if (earned) icon(p, 'sys', 7, 737, y, 64);
    else
      p.ink(
        kept ? '已保留' : fallback ? s.score[0] + '/' + goal.fallbackMin : i ? stats[goal.key] + '/' + goal.min : '未胜',
        770,
        y,
        kept ? 33 : 39,
        kept ? blue : gold,
        132,
        'right',
      );
    if (i < 2) p.rect(220, y + 44, 541, 2, '#557ab480');
  });
  const scoreLine = s.reward && !s.reward.includes(' · ' + (win ? '胜利' : '惜败')) ? s.reward : '';
  const gain = r?.xpGained;
  if (gain) {
    const xp=s.circuit.xp[s.hero], level=honorTier(xp);
    const growth=s.names[s.hero]+'熟练度 +'+gain+' · '+titles[level]+' '+xp+
      (level+1<thresholds.length ? ' / '+thresholds[level+1] : '');
    p.text(growth,450,scoreLine ? 1168 : 1191,34,blue,721);
  }
  if (scoreLine) p.text(scoreLine, 450, gain ? 1211 : 1191, 34, '#ffec96', 712);
  p.button(257, 1247, 386, ui.buttonH, '返回', close, 'blue', 56);
  g.restore();
}

function stars(p: Paint, current: number, added: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const bit = 1 << i,
      fresh = !!(bit & added),
      x = 303 + i * 147,
      y = 1127;
    const v = fresh ? enter((t - 360 - 145 * i) / 345) : 1;
    if (!v || !(current & bit)) {
      icon(p, 'sys', 2, x, y, 109);
      continue;
    }
    const k = 1 - (1 - v) ** 3 + 0.28 * Math.sin(v * Math.PI);
    const glint = Math.max(0, Math.sin(t * 0.004 - i * 1.54)) ** 5;
    const g = p.g,
      h = g.createRadialGradient(x, y, 0, x, y, 73);
    h.addColorStop(0, '#fff08f');
    h.addColorStop(0.6, '#ff9e1a99');
    h.addColorStop(1, '#ffa80000');
    g.save();
    g.globalAlpha *= enter(v * 4) * (0.64 + glint * 0.36);
    p.circle(x, y, 73, h);
    g.restore();
    icon(p, 'sys', 1, x, y - 23 * (1 - v) ** 3, 108 * k, enter(v * 4));
    if (fresh && v < 1) {
      for (let j = 0; j < 5; j++) {
        const angle = ((j + 0.6) * Math.PI * 2) / 5,
          radius = 40 + v * 48;
        spark(
          p,
          x + Math.cos(angle) * radius,
          y + Math.sin(angle) * radius,
          13 * Math.sin(Math.PI * v),
          j % 2 ? '#fff596' : white,
        );
      }
    } else if (p.motion && glint > 0.05) spark(p, x - 28, y - 18, 14 * glint);
  }
}

// Prefer what this match earned. When only one star remains, show the next
// target even if an older ticket is waiting in the reward track.
function prizeToShow(count: number, added: number, ready: number[]) {
  const before = count - (added & 1) - ((added >> 1) & 1) - ((added >> 2) & 1);
  const newlyReady = ready.find(n => n > before);
  if (newlyReady !== undefined || count % 5 === 4) return newlyReady;
  return ready.includes(0) ? 0 : ready[ready.length - 1];
}

function noDropGoal(s: ScreenState, gym: number, added: number) {
  const m = s.islands.m1;
  const count = starCount(m, gym);
  const ready = unlockedPrize(m, gym);
  const cleared = s.islands.cleared[gym] === 10;
  const level = prizeToShow(count, added, ready);
  if (level !== undefined)
    return (level ? level + ' 星可领' : '首通可领') + ' · ' + prizeFor(gym, level).label;
  if (count === 30) return '本馆已满星 · 腾出空位后恢复掉箱';
  const next = (Math.floor(count / 5) + 1) * 5;
  return (cleared ? '本馆补 ' : '再得 ') + (next - count) + ' 星可领 · ' + prizeFor(gym, next).label;
}

function replayHint(s: ScreenState, current: number) {
  if (current===7 || s.lastWin!==0) return '';
  const r=s.m1Result;
  if (!r || r.boss || r.master || r.slot!==s.activitySlot || s.islands.pending) return '';
  const complete = s.islands.cleared.every(n=>n===10);
  if (!complete && !fillingGap(s.islands.cleared,r.slot,r.before)) return '';
  const missing=goalsFor(r.slot).find((_,i)=>!(current & (1<<i)));
  if (!missing) return '';
  if (missing.key==='perfect') return '精准回击 '+s.stat.perfect+' / '+missing.min+' 次';
  if (missing.key==='longest') return '最长回合 '+s.stat.longest+' / '+missing.min+' 拍';
  // With no drop in an ongoing tour, the upper line already shows this goal.
  if (missing.key==='court' && (complete || s.islandAward)) {
    const goal = courtGoal(r.slot,s.target);
    const name = goal && goal.action.length <= 6 ? goal.action : '场地挑战';
    return name+' '+(s.court?.successes??0)+'/'+missing.min;
  }
  return '';
}

function feedback(p: Paint, s: ScreenState, t: number, current: number, added: number, act: Command) {
  const slot = s.activitySlot,
    gym = Math.floor(slot / 10),
    m = s.islands.m1;
  const v = enter((t - 575) / 300),
    g = p.g;
  g.save();
  g.translate(0, 34 * (1 - v) ** 3);
  g.globalAlpha *= v;
  p.veil(0, 1204, 900, 192);
  const recruit = s.m1Result?.recruit;
  const stamps = stampCount(m.stamps);
  const gift = s.m1Result?.stamped && stamps%2 ? tideGoods[(stamps-1)/2] : undefined;
  const loot = s.m1Result?.treasure;
  const treasure = loot ? '破砖 +' + loot + '球' : '';
  const news = s.m1Result?.missedStamp || (gift ? gift.name+'已解锁' : s.m1Result?.stamped ? '回访成功 · 印章 '+stamps+'/5' :
    recruit && !s.islandDirty ? '回访第'+(1+reunions[recruit-1].slot%10)+'关集印章' :
    replayHint(s,current));
  const fullTray = s.islands.boxes.length >= 4 || !!s.islands.pending;
  if (s.lastWin === 0 && !s.islandAward && s.m1Result) {
    const delayed = slot % 10 === 9 && (s.islands.deferredGold & (1 << gym));
    const court = !(current & 4) && !s.islands.cleared.every(n=>n===10) ? courtGoal(slot, s.target) : null;
    const saved = delayed ? '本场未掉箱 · 本馆下次金箱必出史诗' :
      court ? '补星 · ' + court.action + ' ' + (s.court?.successes ?? 0) + '/' + court.min :
      '本场未掉箱 · 进度已保留';
    p.ink(s.islandDirty ? '保存中，请稍候' : treasure ? '本场未掉箱 · ' + treasure : saved, 450, 1260, delayed ? 42 : 46, gold, 760);
    p.ink(news || noDropGoal(s, gym, added), 450, 1337, 38, news ? '#75f7ff' : white, 760);
  } else if (s.lastWin === 0 && s.islandAward) {
    const tier = s.islandAward.items.length,
      count = starCount(m, gym),
      ready = unlockedPrize(m, gym);
    const next = Math.min(30, Math.ceil((count + 1) / 5) * 5);
    const full = s.islands.boxes.length >= 4 || !!s.islands.pending;
    const level = prizeToShow(count, added, ready);
    const goal = full
      ? '箱满 · 可不掉箱继续'
      : level !== undefined
        ? (level ? level + '星可领 · ' : '首通 · ') +
          prizeFor(gym, level).label.replace('装备自选', '自选').replace('冠军网球 ', '球')
        : count === 30
          ? '已满星'
          : '再得 ' + (next - count) + ' 星领奖';
    drawEarned(p, tier, 179, 1297, 186, t - 565);
    p.rect(296, 1234, 3, 127, '#92bfff91');
    p.ink(s.islandDirty ? '保存中，请稍候' : chestNames[tier] + (treasure ? ' · ' + treasure : '已入库'), 571, 1258, treasure ? 42 : 51, gold, 475);
    icon(p, 'sys', 1, 354, 1336, 56);
    p.ink(count + '/' + (full || ready.length ? 30 : next), 438, 1336, 37, white, 111);
    if(ready.length && (news || level === undefined)) {
      p.circle(485,1309,16,'#ff304b',white,3);
      p.ink('!',485,1309,23,white,17);
    }
    const newTrail = s.m1Result?.surfUnlocked && !full && !ready.length && !s.m1Result.missedStamp;
    p.ink(newTrail && !recruit && !s.m1Result?.stamped ? '浪花拖尾已解锁' : news || goal, 682, 1336, 34, news || newTrail ? '#75f7ff' : white, 344);
  } else {
    const losses = s.islands.losses[slot],
      trial = !fullTray && losses >= 5 && !s.islands.tried[slot];
    const retained = added & 6 || current & 6;
    const goals = goalsFor(slot).filter((_, i) => retained & (1 << i));
    const tip =
      losses >= 3 && canField(s,assistHeroes[gym])
        ? '推荐 ' + s.names[assistHeroes[gym]] + ' · ' + gearSets[assistSets[gym]]
        : lessonsByGym[gym];
    const label = goals.map((a) => a.label.replace('或零封', s.score[1] === 0 ? '或零封' : '')).join(' · ');
    const title = s.islandDirty
      ? '保存中，请稍候'
      : retained
        ? '技巧星已保留'
        : current
          ? '已保留本关星星'
          : '下一次挑战';
    const invite =
      s.mentorStage === 2 && !fullTray && !trial && !s.islandDirty && !s.m1Result?.master && s.islands.cleared[gym] <= slot % 10
        ? offerLabel(s, 'opener')
        : '';
    const offer = !!invite || trial;
    const cx = offer ? 292 : 450;
    const hint = invite
      ? sponsor.message || s.names[s.islandOpenerPartner] + '助阵 · 首次回击放融合技'
      : added & 6
        ? label
        : tip;
    const stampMiss=s.m1Result?.missedStamp;
    const detail = stampMiss && !offer
      ? stampMiss : s.m1Result?.surfUnlocked && !offer ? '浪花拖尾已解锁' : hint;
    // Match.won captures the final miss before the court is reset. Don't
    // reuse a previous point's mechanism message or hide a pending save.
    const showTip = slot >= 60 || (s.ball?.firstGap && !(stampMiss && offer));
    const advice = showTip && slot >= 0 && slot < 100 && s.activity === 'island' && s.m1Result?.slot === slot &&
      s.finalPoint && s.lastWin === 1 && !s.islandDirty ? s.coachHint.trim() : '';
    if (advice && advice !== detail) {
      if (current) p.ink(title, 765, 1127 - p.edge * .28, 32, gold, 190);
      p.ink('最后一球 · ' + advice, cx, 1261, offer ? 36 : 44, gold, offer ? 486 : 740);
    } else if (stampMiss && offer && !s.islandDirty) {
      p.ink(stampMiss,cx,1261,43,gold,452);
    } else p.ink(title, cx, 1261, 50, gold, offer ? 452 : 707);
    p.ink(detail, cx, 1336, 34, white, offer ? 477 : 740);
    // An early tap skips the reveal. Never spend an offer while its button is hidden.
    if (offer && v >= 0.92) {
      const label = trial ? '试用一局' : sponsor.busy ? invite : invite + '重赛';
      const sub = trial ? '史诗 · ' + gearSets[assistSets[gym]] : '今日剩 ' + offersLeft(s.islands,'opener') + ' 次';
      p.button(557, 1221, 294, 96, label, trial ? () => act('trial', slot) : () => act('assist'), 'aqua', 37);
      p.ink(sub, 704, 1356, 30, trial ? '#fff1a2' : blue, 280);
    }
  }
  g.restore();
}

// A story portrait introduces the new teammate without awarding a sticker
// or inserting an extra stop between a win and the next match.
// Same spot as the join celebration. Only a first clear advances the route.
function nextMilestone(p: Paint, s: ScreenState, t: number) {
  const r = s.m1Result;
  if (!r || (r.before & 1) || r.boss || r.master || r.stamped || r.missedStamp || s.islandDirty) return;
  const n = r.slot + 1, gym = Math.floor(r.slot / 10);
  if (s.islands.cleared[gym] !== n % 10 || s.islands.cleared.slice(0,gym).some(k => k < 10)) return;
  const hero = nextRecruit(s);
  const joining = hero > 0 && joins[hero] > n && joins[hero] <= (gym+1)*10;
  const goal = joining ? undefined : tourTarget(s.islands.cleared);
  if (!joining && (!goal || goal.gym !== gym)) return;
  const left = joining ? joins[hero] - n : goal!.left;
  const label = joining ? s.names[hero]+'入队' : goal!.name;
  const total = joining ? joins[hero] - Math.max(10*gym, joins[hero-1]) : 10;
  const v = p.motion ? enter((t-630)/310) : 1;
  if (!v) return;
  const g = p.g;
  g.save();
  g.globalAlpha *= v;
  g.translate(763 + 28*(1-v)**2, 668 + p.edge*.12);
  p.circle(0,0,81,'#0b2255',ink,6);
  const step = p.motion ? enter((t-875)/475) : 1;
  const fraction = (total - left - (1-step)**3) / total;
  if (fraction > 0) {
    g.beginPath();
    g.arc(0,0,74,-Math.PI/2,Math.PI*2*fraction-Math.PI/2);
    g.lineCap='round';
    g.lineWidth=13;
    g.strokeStyle=gold;
    g.stroke();
  }
  if (joining) matchFace(p,hero,0,0,123);
  else if (gym===6) icon(p,'skin',8,0,0,119);
  else icon(p,'trophy',gym>=7?gym+7:gym,0,0,123);
  p.ink('再过 '+left+' 关',0,110,36,gold,212);
  p.ink(label,0,157,42,white,223);
  g.restore();
}

function newTeammate(p: Paint, s: ScreenState, hero: number, t: number) {
  const v=enter((t-490)/310);
  if (!v) return;
  const g=p.g;
  g.save();
  g.globalAlpha*=v;
  g.translate(751+42*(1-v)**2,638+p.edge*.12);
  drawSticker(p,hero,0,-46,188);
  p.ink(s.names[hero]+'入队',0,62,48,gold,241);
  p.ink(s.playStyles[hero],0,112,34,white,236);
  g.restore();
}

export function drawIslandResult(p: Paint, s: ScreenState, act: Command, t: number, details: boolean) {
  const win = s.lastWin === 0,
    slot = s.activitySlot,
    gym = Math.floor(slot / 10),
    m = s.islands.m1,
    r = s.m1Result;
  const current = r?.after ?? m.stars[slot],
    added = current & ~(r?.before ?? 0);
  const full = s.islands.boxes.length >= 4 || !!s.islands.pending;
  if (t < 1360) p.hit(0, -p.edge, 900, 1390 + 2 * p.edge, () => act('skipResult'));
  const a = enter((t - 130) / 300);
  p.g.save();
  p.g.globalAlpha *= a;
  drawRibbon(p, gymTitle(gym) + ' · 第' + ((slot % 10) + 1) + '关', 450, 270 - p.edge - 25 * (1 - a), 516);
  p.g.restore();
  if (r && r.title >= 0 && r.title < 5) {
    const v = enter((t - 320) / 300);
    icon(p, 'title', r.title, 173, 751, 281 * (1 - (1 - v) ** 3), v);
  }
  if (win && !details) {
    if (r?.recruit && !s.islandDirty) newTeammate(p,s,r.recruit,t);
    else nextMilestone(p,s,t);
  }
  p.shiftY(p.edge * 0.2, () => {
    const v = enter((t - 155) / 265);
    const y = 993 + 32 * (1 - v) ** 3;
    p.veil(0, y - 79, 900, 153);
    const pulse = 121 + 12 * Math.sin(v * Math.PI);
    p.ink(s.score[0], 333, y + 6, win ? pulse : 121, win ? gold : white, 185);
    p.ink(s.score[1], 567, y + 6, win ? 121 : pulse, win ? white : '#88e0fd', 185);
    for (const d of [-19, 17]) p.circle(450, y + d, 9, blue);
    stars(p, current, added, t);
    if (r?.xpGained && !s.islandDirty && t>=1360) {
      const xp=s.circuit.xp[s.hero], level=honorTier(xp);
      if (level>honorTier(xp-r.xpGained)) {
        medal(p,level,63,1127,82);
        p.ink('晋级'+titles[level],171,1126,33,gold,126);
      }
    }
    const detail = () => act('resultDetails');
    p.hit(182, 921, 536, 258, detail);
    p.button(718, 943, 151, 103, '详情', detail, 'blue', 38);
    if(win && r?.recruit && t>=1360 && !s.islandDirty)
      p.button(20,943,185,103,'换'+s.names[r.recruit],()=>act('fieldRecruit',r.recruit),'aqua',39);
    if(win && r?.stamped && t>=1360 && !s.islandDirty)
      p.button(20,943,185,103,stampCount(m.stamps)%2?'去穿戴':'看印章',()=>act('stampAlbum'),'aqua',39);
    if (!win) p.button(31, 943, 151, 103, '道馆', () => act('map'), 'blue', 38);
  });
  p.shiftY(p.edge * 0.48, () => feedback(p, s, t, current, added, act));
  const nextLabel = routeAfterWin(s)?.label ?? (
    r?.title === 7
      ? '巡回赛通关'
      : r?.boss
        ? '领取荣誉'
        : r?.master
          ? '满星奖励'
          : full || slot % 10 === 9
            ? '返回海图'
            : '下一关');
  const footer = 1431 + p.edge * 0.76;
  p.button(
    44,
    footer,
    337,
    130,
    win ? '返回道馆' : '调整装备',
    () => act(win ? 'map' : 'adjust'),
    'blue',
    53,
  );
  p.button(
    406,
    footer,
    451,
    130,
    win || r?.master ? nextLabel : full ? '返回本关' : '再来一次',
    () => act(win || r?.master ? 'advanceTour' : full ? 'map' : 'rematch'),
    'gold',
    nextLabel.length > 4 ? 54 : 62,
  );
  if (details) resultStats(p, s, act);
  else popAt.delete(s);
}
