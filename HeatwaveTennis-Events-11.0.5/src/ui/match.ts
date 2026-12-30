import { honorTier, pendingVisit } from '../core/m3Career';
import { tourStageName } from '../core/tourAI';
import { voyageBoard, voyageMessage } from '../core/m2Voyage';
import { arenaWeek } from '../core/m3Arena';
import { claimExtra, extraAvailable } from '../core/m4Offers';
import { offerLabel, sponsor } from '../platform/rewarded';
import { courtBrief } from './m2Voyage';
import {matchFace} from './profileArt';
import { starGoal, starGoals } from '../core/circuit';
import { tempo } from '../core/tempo';
import type { PresentPlayer } from '../present/showcase';
import { Paint, white, yellow } from './paint';
import { gearIcon } from '../equipment/art';
import { mark } from './bookArt';
import { growthAt } from '../core/data';
import { shine } from './lobby';
import type { Command, ScreenState, Vec } from './types';

import {resultFrame} from '../present/resultRig';
function aura(p: Paint,x:number,y:number,r:number,win:boolean,enter:number){
 const g=p.g;
 const light=g.createRadialGradient(x,y,0,x,y,r);
 light.addColorStop(0,win?'#fffad7b0':'#96afff55');
 light.addColorStop(.48,win?'#94eaff52':'#92aeff21');
 light.addColorStop(1,win?'#51a7ff00':'#525de700');
 p.rect(x-r,y-r,r*2,r*2,light);
 if(!win)return;
 // Short fixed fans flare behind the first fist pump and settle into the sky.
 const a= Math.sin(Math.min(1,enter)*Math.PI);
 g.save();
 g.globalAlpha*=.14+.23*a;
 for(const [dx,dy,width] of [[-445,-669,69],[-874,-382,95],[-1002,397,74],[384,-672,86],[784,-251,52],[633,311,102]]){
 const beam=p.grad(x,y,x+dx,y+dy,'#fffde100','#ffffdeba','#ffe6ab00');
 p.shape([[x+dx*.12,y+dy*.12],[x+dx-width,y+dy+width],[x+dx+width,y+dy-width]],beam);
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
// Eye anchors in each 620 x 845 roster tile keep different hairstyles and poses in frame.
const eyeX = [278, 372, 332, 355, 324, 276];
const eyeY = [276, 211, 219, 235, 252, 257];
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
    aura(p,k ? 330 : 656,k ? 1142 : 540,511,true,Math.min(1,t/500));
    g.translate(k ? -slide : slide, 0);
    const side = k ? -1 : 1;
    const spread = Math.min(155, (p.view.width - 900) * 0.29);
    const zoom = (id === 0 ? 1.62 : 1.9) + (p.motion ? Math.min(1, t / 1500) * 0.055 : 0);
    const faceX = 450 + side * ((id === 0 ? 177 : 165) + spread);
    const faceY = k ? 1248 + p.edge * 0.15 : 427 - p.edge * 0.21;
    g.save();
    g.translate(faceX, faceY);
    g.scale(-side * zoom, zoom);
    const x = eyeX[id] ?? 310,
      y = eyeY[id] ?? 235;
    if (!p.athlete(id, 310 - x, 845 - y, 845)) p.avatar(id, -405, -330, 810);
    g.restore();
    const cx = 450 - side * ((id === 0 ? 293 : 284) + spread),
      labelY = k ? (id === 0 ? 1040 : 1192) + p.edge * 0.15 : (id === 0 ? 155 : 324) - p.edge * 0.21;
    const label = p.motion ? Math.min(1, Math.max(0, (t - 80 - k * 75) / 240)) : 1;
    g.globalAlpha *= label;
    g.translate(0, (k ? 34 : -34) * (1 - label) ** 3);
    p.ink(s.names[id], cx, labelY, 98, white, 251);
    p.ink(s.role[id], cx, labelY + 99, 56, yellow, 236);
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
  const island = s.activity === 'island';
  const caption = p.motion ? Math.min(1, Math.max(0, (t - 165) / 215)) : 1;
  const base = 1517 + p.edge * 0.74;
  g.globalAlpha *= caption;
  g.translate(0, 20 * (1 - caption) ** 3);
  p.rect(p.view.left, base - 194, p.view.width, bottom - base + 194,
    p.grad(0, base - 194, 0, base + 54, '#04255800', '#031d4bb0', '#031941e6'));
  if (s.special) p.ink(courtBrief(s.special.kinds), 450, base + 8, 34, '#fff2a0', 811);
  let heading=s.courtName;
  if (island) {
    const slot=s.activitySlot, visit=pendingVisit(s,s.hero-1);
    const earned = s.islands.m1.stars[slot];
    const active = goalsFor(slot).filter((_, i) => !(earned & (1 << i)));
    const stamp=visit?.slot===slot ? visit : undefined;
    if (stamp) heading=stamp.name+' · '+s.names[s.hero]+'回访';
    else if (slot!==99) heading+=' · '+tourStageName(slot);
    p.ink(stamp?.tip ?? (active.length ? active.map(goal => goal.label).join('  ·  ') : '已达成三星'),
      450, base + 8, 34, '#fff2a0', 811);
  }
  p.ink(
    s.net
      ? s.lan?.ranked
        ? '快速排位 · 抢 5 分'
        : '好友对战'
      : s.demo10 >= 0
        ? '事件试玩  ·  ' + s.events[s.demo10][0]
        : heading,
    450,
    island || s.special ? base - 66 : base - 10,
    48,white,island?813:870,
  );
  g.restore();
}
export function matchBar(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  p.shiftY(-p.edge, () => drawScore(p, s, act, leave));
  if (s.fusionPractice && s.phase !== 'point') {
    const b = s.ball;
    let tip = '拖到落点环，松手自动回击';
    if (s.phase === 'live') {
      if (b.to === 1) tip = '接到了！';
      else if (b.hidden) tip = '守住中路，等落雷现身';
      else if (b.split && !s.slowPractice) tip = '认准白光，跟住真球';
      else if (b.mix === 5 && b.locked == null && !s.slowPractice) tip = '等落点锁定再动';
      else {
        const dx = b.tx - s.x, dz = b.tz - s.z;
        const x = Math.abs(dx) < 0.74 ? '' : dx < 0 ? '左' : '右';
        const z = Math.abs(dz) < 0.77 ? '' : dz < 0 ? '前' : '后';
        tip = x || z ? '向' + x + z + '移动，靠近落点环' : '松手站稳，自动回击';
      }
    }
    const y = 1418 + p.edge;
    p.veil(15, y, 870, 83);
    p.ink(tip, 450, y + 42, 39, white, 583);
  }
  if (s.training >= 9) return;
  p.shiftY(p.edge, () => {
    drawMentor(p, s);
    const events = s.islandGear?.triggers;
    if (!events?.length || s.phase !== 'live') return;
    // A fire return can activate all three pieces in the same recovery.
    // Group them in one passive strip, below the court and above the mentor.
    const last = events.length - 1, age = s.time - events[last].at;
    if (age < 0 || age > 1.08) return;
    let first = last;
    while (first && events[last].at - events[first - 1].at < 0.8) first--;
    const n = last - first + 1, w = n === 1 ? 410 : 840 / n;
    const g = p.g;
    g.save();
    g.globalAlpha *= Math.min(1, (1.08 - age) / 0.18);
    g.translate(450, s.mentorStage ? 1410 : 1507);
    if (p.motion) g.translate(0, 17 * Math.max(0, 1 - age * 8) ** 2);
    p.veil(-w * n / 2 - 34, -42, n * w + 68, 84);
    for (let i = 0; i < n; i++) {
      const event = events[first + i], x = w * (i - (n - 1) / 2);
      gearIcon(p, event.id, x - w / 2 + 22, -33, 66);
      if (n === 3) {
        p.ink(event.action, x + 36, -18, 31, white, 170);
        p.ink(event.benefit, x + 36, 16, 31, yellow, 170);
      } else p.ink(event.action + ' · ' + event.benefit, x + 37, -1, 34, yellow, 286);
    }
    g.restore();
  });
}
function drawScore(p: Paint, s: ScreenState, act: Command, leave: () => void) {
  if (s.training >= 9) {
    p.backButton(leave);
    if (s.fusionPractice) {
      const lead = s.opponent(), partner = s.growth[1].perks[0];
      p.box(153, 22, 711, 143, '#10264c', '#071637');
      matchFace(p,lead,225,91,107);
      matchFace(p,partner,353,91,107);
      p.ink((s.slowPractice ? '慢速' : '原速') + ' · ' + s.pairs['' + lead + partner][1], 630, 65, 45, yellow, 390);
      p.text('接回 ' + s.score[0] + ' 球 · 漏接 ' + s.score[1] + ' 球', 631, 122, 32, white, 391);
      return;
    }
    p.box(155, 23, 589, 128, '#10264c', '#071637');
    for (let k = 0; k < 2; k++) p.ink(k ? '漏接' : '救回', k ? 660 : 240, 85, 41);
    p.ink(s.score.join('  :  '), 450, 84, 75, white, 246);
    p.veil(520, 174, 420, 61);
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
    p.button(766, 33, 109, 105, '×', leave, 'dark', 82);
  }
  // The far player crosses the scoreboard during the opening camera move.
  p.g.save();
  if (p.motion && s.phase === 'ready' && s.round === 0 && s.training < 0) {
    const t = Math.min(1, Math.max(0, (1.99 - s.delay) / 0.34));
    p.g.globalAlpha *= t;
    p.g.translate(0, -160 * (1 - t) ** 3);
  }
  p.panel(145, 19, 610, 148, 32, '#0b376f', '#031736', 7);
  p.panel(151, 25, 598, 135, 26, p.grad(151, 25, 749, 160, '#164980', '#051738', '#133967'), '#71d6ff', 4);
  p.ink(':', 450, 75, 60);
  for (let k = 0; k < 2; k++) {
    const id = k ? s.opponent() : s.hero,
      ready = s.energy[k] >= 4,
      dx = k ? 466 : 286;
    matchFace(p,id,k?685:215,91,114,false);
    if(s.hero===s.opponent()) {
      const x=k?718:180;
      p.panel(x-23,109,46,39,11,k?'#df3f25':'#0084d3','#051636',3);
      p.ink(k?'对':'我',x,127,29,white,37);
    }
    const elapsed = (s.finalPoint ? tempo.finalPoint : tempo.point) - s.delay;
    const pop =
      p.motion && s.phase === 'point' && s.lastWin === k && elapsed < 0.39
        ? Math.sin((Math.PI * Math.max(0, elapsed)) / 0.39)
        : 0;
    p.ink(s.score[k], k ? 546 : 354, 83, 78 + pop * 27, pop ? yellow : white, 128);
    for (let j = 0; j < 4; j++) {
      const x = dx + (k ? 3-j : j) * 38,
        fill = Math.min(1, Math.max(0, s.energy[k] - j));
      p.panel(x, 126, 35, 22, 6, '#294875', '#021231', 3);
      if (fill) p.panel(x + 1 + (k ? 33*(1-fill) : 0), 127, 33 * fill, 19, 3, ready ? yellow : k ? '#ff5a57' : '#4beaff');
    }
    if (ready) {
      mark(p, 5, k ? 626 : 274, 129, p.motion ? 50 + 5 * Math.sin(p.now * 0.013) : 50);
      const flare = p.motion ? (p.now * .22) % 149 : 66;
      shine(p, dx + (k ? 149-flare : flare), 129, 13);
    }
  }
  p.g.restore();
  if (!s.finalPoint && Math.max(...s.score) >= s.finishLine) {
    if (s.score[0] !== s.score[1]) {
      p.veil(597, 172, 338, 58);
      p.ink(s.score[0] > s.score[1] ? '我方赛点' : '对手赛点', 766, 200, 36, yellow, 201);
    } else if (!s.net && (s.activity === 'island' || s.activity === 'arena')) {
      // Keep the rule visible after the brief serve caption disappears.
      p.veil(597, 172, 338, 58);
      p.ink(s.target <= 5 ? '一球决胜' : '平分 · 领先 2 分胜', 747, 200, 34, yellow, 260);
    }
  }
}
function drawMentor(p: Paint, s: ScreenState) {
  if (s.mentorStage === 0) return;
  if(s.activity==='island'&&s.growth[0].opener!=null){
    p.veil(167,181,566,60);
    p.ink(s.names[s.growth[0].opener]+'助阵 · 首击融合',450,211,33,yellow,411);
  }
  if (s.activity === 'journey') {
    const done = starGoal(s);
    p.panel(201, 1360, 411, 70, 19, '#061843e9', '#3d86c7', 4);
    p.ink((done ? '★ ' : '☆ ') + starGoals[s.activitySlot], 406, 1394, 35, done ? '#a4ff38' : yellow, 373);
  }
  const d = s.growth[0],
    id = d.perks[0],
    flow = d.flow > 0;
  // Passive HUD. A gesture beginning here must always belong to the stick.
  const cy = 1472;
  p.panel(258, cy, 384, 94, 42, flow ? '#074063ed' : '#071f49ed', '#85bde9', 4);
  if (d.level) matchFace(p,id,334,cy+47,85,false);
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
  if (d.level === 1 && s.mentorStage === 2)
    p.panel(392, cy + 73, Math.min(210, (210 * (s.rating[0] - prev)) / (target - prev)), 6, 3, yellow);
}

function confetti(p: Paint, t: number) {
  const g = p.g;
  for (let i = 0; i < 46; i++) {
    const v = p.view.top + ((i * 433 + t * (0.31 + (i % 9) * 0.04)) % (p.view.height + 160)) - 80;
    const x = ((i * 337) % 955) + Math.sin(i + t * 0.003) * 43;
    g.save();
    g.translate(x, v);
    g.rotate(i + t * 0.005);
    p.rect(-4, -12, 8, 10 + (i % 13), ['#fff527', '#ff3688', '#37faff', '#abff02', white][i % 5]);
    g.restore();
  }
}
import {drawIslandResult} from './m1Result';
import {goalsFor} from '../core/m1';

function resultCrest(p: Paint, win: boolean, t: number) {
  const g = p.g,
    k = Math.min(1, t / (win ? 395 : 520));
  const tide = p.motion ? Math.sin(t * 0.0033) : 0;
  const bounce = Math.sin(Math.PI * k),
    crest = p.art[win ? 'surfWin' : 'surfLoss'];
  g.save();
  g.globalAlpha *= Math.min(1, 4 * k);
  g.translate(450, 141 + 3 * tide + (1 - k) ** 3 * (win ? 93 : -100));
  g.rotate((win ? -0.06 : 0.05) * (1 - k) + 0.006 * tide);
  const zoom = 1 - 0.28 * (1 - k) ** 3 + (win ? 0.052 : 0.024) * bounce;
  g.scale(zoom, zoom);
  if (crest) g.drawImage(crest, -356, -117, 712, 234);
  // Glints on the foam and drops below the rain cloud use independent clocks.
  for (let j = 0; j < 7; j++) {
    const phase = (t / (win ? 1530 : 1170) + 0.293 * j) % 1;
    const life = Math.sin(Math.PI * phase);
    const side = j % 2 ? 1 : -1;
    const x = side * (198 + ((j * 67) % 115) + phase * 31);
    const y = win ? 36 - 137 * life + 20 * (j % 3) : -49 + 103 * phase;
    g.save();
    g.translate(x, y);
    g.globalAlpha *= life;
    if (win) {
      const h = 5 + 12 * life;
      p.shape(
        [
          [0, -h],
          [h * 0.22, -h * 0.2],
          [h * 0.8, 0],
          [h * 0.22, h * 0.2],
          [0, h],
          [-h * 0.22, h * 0.2],
          [-h * 0.8, 0],
          [-h * 0.22, -h * 0.2],
        ],
        j % 3 ? '#fffffc' : '#fff25d',
      );
    } else {
      p.circle(0, 0, 2 + life * 4, '#9fcaff', '#344594', 1);
      p.circle(1, -2, 2, '#fff');
    }
    g.restore();
  }
  g.restore();
  titleStamp(
    p,
    win ? '胜利!' : '惜败',
    win ? 446 : 450,
    141 + 3 * tide,
    win ? 145 : 140,
    win ? '#ffea39' : '#f1faff',
    t - 45,
  );
}
export function podium(p: Paint, s: ScreenState, act: Command, present?: PresentPlayer,details=false,skip=false) {
  const win = s.lastWin === 0,
    i = s.hero,
    g = p.g,
    t = p.motion && !skip ? p.elapsed : 1700,
    d = s.growth[0];
  const island = s.activity==='island';
  const unlock = !island && s.milestone && (!s.net || s.lan?.ranked);
  const feet = island ? 900 + p.edge * 0.18 : (unlock ? 978 : 1050) + p.edge * 0.36;
  const height = island ? 562 + p.edge * 0.72 : (unlock ? 691 : 800) + p.edge * 0.56;
  const entry = Math.min(1, t / 460);
  const lift = win ? 27 * Math.sin(Math.PI * entry) : 0;
  const sheet=p.art[(win?'m1Celebration':'m1Rest')+(i<3?'Sun':'Sea')];
  const animTime=p.motion?p.elapsed:2500;
  p.backplate(win ? 'court' : 'night');
  aura(p,450,(feet+287)/2,625,win,entry);
  if (!win) {
    
    for (let j = 0; j < 36; j++) {
      const x = p.view.left + (j * 193) % p.view.width,
        y = p.view.top + (j * 397 + animTime * (0.16 + 0.034 * (j % 4))) % p.view.height;
      p.shape(
        [
          [x, y],
          [x + 9, y - 59],
          [x + 13, y - 69],
          [x + 4, y],
        ],
        '#a6ddff40',
      );
    }
  }
  g.beginPath();
  g.ellipse(450, feet - 20, height * (win ? .34 : .49) - lift, 23, 0, 0, Math.PI * 2);
  p.finish('#06144352');
  if(win)confetti(p,animTime);
  if(sheet){
   const {x,y,size}=resultFrame(i,win,feet-lift,height);
   if(present&&!details)present(i,'Portrait',animTime,x,y-1142,sheet,size,!win,win && p.motion ? honorTier(s.circuit.xp[i]) : 0);
   else g.drawImage(sheet,i%3*724,0,724,724,450+x-size*.5,y-size,size,size);
  }else p.athlete(i,450,feet-lift,height);
  p.shiftY(-p.edge, () => resultCrest(p, win, t));
  if(island){drawIslandResult(p,s,act,t,details);return}
  const rise = (at: number, ms: number) => 1 - Math.min(1, Math.max(0, 1 - (t - at) / ms)) ** 3;
  const y = 1152 + p.edge * 0.43 + (1 - rise(65, 355)) * 23;
  const accent = win ? '#ffe35b' : '#75d5ff';
  p.veil(0, y - 74, 900, 304);
  if (s.drilling) p.ink(s.score[0] + ' / 10', 450, y - 3, 112, white, 459);
  else {
    p.ink(s.score[0], 334, y - 2, 124, win ? accent : white, 191);
    p.ink(s.score[1], 566, y - 2, 124, win ? white : accent, 191);
    for (const dy of [-33, 7]) {
      g.beginPath();
      g.arc(450, y + dy, 9, 0, 2 * Math.PI);
      p.finish('#b7d5ef');
    }
  }
  for (let j = 0; j < 3; j++) {
    const amount = rise(146 + 72 * j, 260);
    const x = 187 + j * 263;
    if (j) p.rect(x - 131, y + 81, 3, 55, '#98d1ff91');
    const [name, value] = [
      ['最长回合', s.stat.longest],
      ['完美回击', s.stat.perfect],
      ['导师融合', d.casts || 0],
    ][j];
    g.save();
    g.globalAlpha *= 0.42 + 0.58 * amount;
    p.ink(name, x - 32, y + 108 + 17 * (1 - amount), 33, '#c3e4ff', 151);
    p.ink(value, x + 79, y + 107 + 17 * (1 - amount), 45, white, 74);
    g.restore();
  }
  const bonus = s.special?.kind === 'encounter' && win
    ? (s.islands.offers.extra === s.special.slot ? '已追加冠军网球 +' + s.special.balls : sponsor.message) : '';
  const advice = s.activity === 'arena' && !win && s.coachHint ? '最后一球 · ' + s.coachHint : '';
  p.ink(advice || bonus || s.reward || (s.net ? '好友对战 · 本场不计分' : '本场不计分'), 450, y + 185, 34, '#ffea92', 779);
  if (unlock) {
    const milestone = s.special ? voyageMessage(s.special, win, s.islands.voyage) : s.milestone;
    const nextStop = /^下一站/.test(milestone);
    p.ink(milestone, 450, 1020 + p.edge * 0.39, 32, nextStop ? '#cfdef5' : '#ffefae', 751);
  }
  const footer = 1422 + p.edge * 0.72;
  if (s.activity === 'arena') {
    const { phase, week } = s.islands.arena;
    const expired = (phase === 'pick' || phase === 'loss') && arenaWeek() > week;
    const label = expired ? '已跨周 · 返回擂台' : phase === 'pick' ? '挑选能力' : '返回擂台';
    p.button(112, footer, 676, 133, label, () => act('sea'), 'gold', 54);
    return;
  }
  if (s.special) {
    const extra = !s.islandDirty && extraAvailable(s) && offerLabel(s, 'extra');
    if (extra) {
      const slot = s.special.slot;
      p.button(37, footer, 319, 133, sponsor.busy ? extra : extra + ' +' + s.special.balls, () => {
        if (t >= 1360 && !sponsor.busy) void sponsor.run('extra', () => claimExtra(s, slot));
      }, 'aqua', 37);
      p.button(382, footer, 481, 133, '返回海图', () => act('sea'), 'gold', 54);
      return;
    }
    const nextCard = voyageBoard(s.islands)[s.special.kind];
    const again = nextCard?.slot === s.special.slot;
    if (again) p.button(37, footer, 319, 133, '返回海图', () => act('sea'), 'blue', 46);
    p.button(again ? 382 : 112, footer, again ? 481 : 676, 133, again ? (nextCard.claimed ? '再练一场' : '再来一场') : '返回海图',
      () => act(again ? 'rematch' : 'sea'), 'gold', 54);
    return;
  }
  p.button(37, footer, 272, 133, s.demo10 >= 0 ? '换事件' : '大厅', () => act('home'), 'blue', 53);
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
    footer,
    528,
    133,
    next,
    () => (advance ? act('journey', s.activitySlot + 1) : act('rematch')),
    'gold',
    64,
  );
}
