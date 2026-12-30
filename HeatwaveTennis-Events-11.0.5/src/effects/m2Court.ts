import { clamp } from '../core/data';
import type { Match } from '../core/match';
import { lavaDuration, lavaPenalty, slideDuration, starGoal, type CourtKind, type CourtZone } from '../core/m2Court';
import { slipTime } from '../core/courtRules';
import { sprites } from '../ui/m1Sprites';
import type { ScreenFrame } from '../ui/backdrop';

type Brush = CanvasRenderingContext2D;
type Project = (x: number, z: number, h?: number) => number[];
type Images = Record<string, CanvasImageSource>;

// Use the same handbook symbols and gold progression star as the rest of the tour.
const marks: Record<CourtKind, number> = { lava: 10, boost: 5, ice: 33, wind: 39, phantom: 40, star: 41 };
const colors: Record<CourtKind, string> = {
  lava: '#ff9c60', boost: '#ffdf37', ice: '#8effff', wind: '#aaff83', phantom: '#e9b9ff', star: '#ffe252',
};

function emblem(g: Brush, images: Images, kind: CourtKind, x: number, y: number, size: number) {
  if (kind === 'star' && images.m1Art) {
    const [u, v, w, h] = sprites.sys[1];
    g.drawImage(images.m1Art, u, v, w, h, x - size / 2, y - size * h / w / 2, size, size * h / w);
  } else if (images.book) {
    const i = marks[kind];
    g.drawImage(images.book, i % 8 * 168, Math.floor(i / 8) * 168, 168, 168,
      x - size / 2, y - size / 2, size, size);
  }
}

export function visibleZone(s: Match) {
  const zone = s.court?.zone;
  return s.phase === 'live' && zone && s.time >= zone.born && s.time < zone.until ? zone : null;
}

// All coordinates here are local to a projected court zone. A dark crust
// splits during the warning, then the cracks open as the hot pool rises.
function surface(g: Brush, ice: boolean, warning: boolean, phase: number, tick: number) {
  const sweep = (tick * .77) % 1;
  if (ice) {
    g.fillStyle = warning ? '#133b89bc' : '#77dfffa6';
    g.fillRect(-2,-2,4,4);
    g.save();
    if (warning) {
      g.beginPath();
      g.arc(0,0,.14+.86*phase,0,Math.PI*2);
      g.clip();
    }
    g.fillStyle='#77e6ffe6';
    g.fillRect(-2,-2,4,4);
    for (let i=0;i<8;i++) {
      g.rotate(Math.PI/4);
      g.beginPath();
      g.moveTo(1.1,-.48);
      g.lineTo(i%3===0 ? .36 : .62,.07);
      g.lineTo(1.1,.55);
      g.fillStyle=i%2 ? '#2583d7ba' : '#dcffffce';
      g.fill();
      g.strokeStyle='#f5ffffca';
      g.lineWidth=.023;
      g.stroke();
    }
    // Two bands of reflected sky sweep across the frozen surface.
    g.rotate(-.58);
    g.fillStyle='#ffffffac';
    g.fillRect(-2,-1.6+2.9*sweep,4,.18);
    g.fillRect(-2,-1.33+2.9*sweep,4,.065);
    g.restore();
    g.beginPath();
    g.moveTo(-.79,-.37); g.lineTo(-.2,.05); g.lineTo(.15,-.12); g.lineTo(.63,.53);
    g.moveTo(.15,-.12); g.lineTo(.36,-.57);
    g.strokeStyle='#187abea6';g.lineWidth=.055;g.stroke();
    g.strokeStyle='#f4ffff';g.lineWidth=.03;g.stroke();
  } else {
    const extent = warning ? .07+.18*phase : .53+.08*Math.sin(tick*9);
    for (let i=0;i<9;i++) {
      g.rotate(Math.PI*2/9);
      const r=extent+.05*((i*3)%5), kink=(i%3-1)*.13;
      g.beginPath();
      g.moveTo(1.07,-.37); g.lineTo(.81,-.25+kink);
      g.lineTo(.58,-.16-kink*.6); g.lineTo(r,-.22*r);
      g.lineTo(r*.91,.19*r); g.lineTo(.55,.18+.05*(i%2));
      g.lineTo(.77,.29+.1*((i+1)%3-1)); g.lineTo(1.09,.38);
      g.closePath();
      g.fillStyle=i%2 ? '#6b2334' : '#8c2c2b';
      g.fill();
      g.lineWidth=warning ? .025 : .052;
      g.strokeStyle=warning ? '#ff7623':'#ffbd26';
      g.stroke();
    }
  }
  if (warning) {
    g.setLineDash?.([]);
    g.beginPath();
    g.arc(0,0,.96,-Math.PI/2,(2*phase-.5)*Math.PI);
    g.strokeStyle=ice?'#f3ffff':'#fff09e';
    g.lineWidth=.105;
    g.stroke();
  }
}

// Ballistic spray sits above the footprint. Use simulation time, not a
// particle list, so pausing and low frame rates cannot leave stray embers.
function erupt(g:Brush, x:number, y:number, radius:number, age:number) {
  g.save();
  g.translate(x,y);
  g.scale(radius,radius);
  const burst = Math.sin(Math.PI*clamp(age/.36,0,1));
  const height = .51+.74*burst+.09*Math.sin(age*18);
  for(let i=-1;i<=1;i++) {
    const h=height*(i===0?1:.62+.14*Math.sin(age*13+i));
    const lean=i*.25+.06*Math.sin(16*age+i);
    g.save();
    g.translate(i*.33,0);
    for(let j=0;j<3;j++){
      const w=.28-j*.075, top=h*(1-j*.23);
      g.beginPath();
      g.moveTo(-w,.05);
      g.quadraticCurveTo(-w*.48,-top*.36,lean,-top);
      g.quadraticCurveTo(w*.54,-top*.3,w,.05);
      g.quadraticCurveTo(0,.32,-w,.05);
      g.fillStyle=j===0?'#ec3c0e':j===1?'#ff9216':'#fff17a';
      g.fill();
    }
    g.restore();
  }
  for(let i=0;i<10;i++) {
    const t=(age*1.9+i*.37)%1;
    const u=(i%2?1:-1)*(.13+t*(.46+(i%4)*.15));
    const v=-4*t*(1-t)*(.57+.19*(i%4)+burst*.43);
    g.beginPath();
    g.ellipse(u,v,.055,.095,.55*(i%2?1:-1),0,Math.PI*2);
    g.fillStyle=i%3?'#ffe654':'#ff6314';
    g.fill();
  }
  g.restore();
}

// Project the axes of the collision ellipse so the light follows the court
// perspective even at the sides of the baseline.
function speedLane(g: Brush, project: Project, zone: CourtZone, direction: number, tick: number) {
  const { x, z, rx, rz } = zone;
  const [cx, cy] = project(x, z);
  const [right] = project(x + rx, z);
  const [front, bottom] = project(x, z + rz);
  const [back, top] = project(x, z - rz);
  g.transform(direction * (right - cx), 0, (front - back) / 2, (bottom - top) / 2, cx, cy);
  const gold = g.createLinearGradient(0, -.8, 0, .8);
  gold.addColorStop(0, '#ffbe0a');
  gold.addColorStop(.48, '#ffea28ed');
  gold.addColorStop(1, '#ffab08');
  g.fillStyle = gold;
  g.fillRect(-1, -.77, 2, 1.54);
  // Flat rails above and below the running path leave both ends open.
  const sweep = (tick * 1.65) % 1;
  for (let side = -1; side <= 1; side += 2) {
    const v = side * .78;
    g.fillStyle = '#432337';
    g.fillRect(-1, v - .105, 2, .21);
    g.fillStyle = '#ffeb30';
    g.fillRect(-.94, v - .06, 1.88, .12);
    g.fillStyle = '#ffffec';
    g.fillRect(-.94 + sweep * 1.45, v - .06, .43, .12);
  }
  g.lineJoin = 'round';
  // Light up each tread in the direction of approach.
  for (let i = 0; i < 3; i++) {
    const pulse = .5 + .5 * Math.sin(10 * tick - i * 2);
    const u = -.905 + .59 * i + .025 * pulse;
    g.beginPath();
    g.moveTo(u, -.54);
    g.lineTo(u + .225, -.54);
    g.lineTo(u + .59, 0);
    g.lineTo(u + .225, .54);
    g.lineTo(u, .54);
    g.lineTo(u + .36, 0);
    g.closePath();
    g.lineWidth = .105;
    g.strokeStyle = '#a95500';
    g.stroke();
    g.fillStyle = '#fff7a1';
    g.fill();
    g.save();
    g.globalAlpha *= pulse;
    g.fillStyle = '#ffffff';
    g.fill();
    g.restore();
  }
}

// On contact the pad becomes a pair of shoe trails. Use projected velocity
// so diagonal runs and reversals read correctly without a particle history.
function speedWake(g: Brush, s: Match, project: Project, x: number, y: number, scale: number, age: number) {
  const t = s.motionOK ? age : 0;
  const burst = s.motionOK ? 1 - clamp(t / .34, 0, 1) : 0;
  const { vx, vz } = s.growth[0];
  const [bx, by] = project(s.x - vx * .13, s.z - vz * .13);
  const dx = (bx - x) / scale, dy = (by - y) / scale;
  const speed = Math.hypot(dx, dy);
  const running = clamp(speed / .6, 0, 1);
  if (speed > .1) {
    g.translate(0, -.1);
    g.rotate(Math.atan2(dy, dx) + Math.PI / 2);
  }
  for (let side = -1; side <= 1; side += 2) {
    const end = Math.min(1.55, speed) * (.93 + .07 * Math.sin(t * 25 + side * 1.5));
    const u = side * (.41 + (.07 + burst * .65) * (1 - .94 * running)), v = -.21 - burst * .46 - end;
    g.beginPath();
    g.moveTo(side * .12, .05);
    g.quadraticCurveTo(side * (.37 + .2 * running), .14, u, v);
    g.quadraticCurveTo(side * (.24 - .19 * running), -.18, side * .12, .05);
    g.fillStyle = '#ffce0b';
    g.fill();
    g.beginPath();
    g.moveTo(side * .19, .01);
    g.quadraticCurveTo(side * (.35 + .1 * running), .02, u * .89, v * .84);
    g.quadraticCurveTo(side * (.28 - .13 * running), -.13, side * .19, .01);
    g.fillStyle = '#fffde4';
    g.fill();
  }
}

function contact(g:Brush,s:Match,project:Project){
  const c=s.court;
  if (s.phase !== 'live' || !c || c.effectUntil <= s.time || !c.effect) return;
  const ice = c.effect === 'ice', lava = c.effect === 'lava', left = c.effectUntil - s.time;
  const age = (ice ? slideDuration : lava ? lavaDuration : c.effect === 'star' ? 3 : 2) - left;
  const [x,y,scale]=project(s.x,s.z);
  g.save();
  g.translate(x,y);
  g.scale(scale,scale);
  g.globalAlpha*=Math.min(1,left/(ice ? .12 : .32));
  if (c.effect === 'boost') {
    speedWake(g, s, project, x, y, scale, age);
    g.restore();
    return;
  }
  const flash = s.motionOK ? 1 - clamp(age / .35, 0, 1) : 0;
  if (flash) {
    const radius = 1.58 - flash * 1.06;
    g.save();
    g.globalAlpha *= flash;
    g.beginPath();
    g.ellipse(0, 0, radius, radius * .52, 0, 0, Math.PI * 2);
    g.strokeStyle = '#ffffff';
    g.lineWidth = .1;
    g.stroke();
    g.strokeStyle = lava ? '#ff5426' : colors[c.effect];
    g.lineWidth = .06;
    g.stroke();
    g.restore();
  }
  if (ice) {
    const [bx,by] = project(s.x - c.slide * .28, s.z - c.slideZ * .28);
    const dx = (bx-x)/scale, dy = (by-y)/scale;
    g.lineCap='round';
    for(let i=-1;i<=1;i++){
      g.beginPath();
      g.moveTo(0,i*.088); g.lineTo(dx*(i===0?1:.68)+i*.18,dy*(i===0?1:.68)+i*.12);
      g.strokeStyle=i===0?'#eaffff':'#5deaff';
      g.lineWidth=.052;g.stroke();
    }
  } else {
    // A warm, contracting halo for slowed feet. The positive buff has
    // outward golden streaks. Both remain visible without camera shake.
    const t = s.motionOK ? age : 0;
    const radius = lava ? .75 - .12 * Math.sin(12*t) : .68;
    g.beginPath();
    g.ellipse(0, 0, radius, radius * .42, 0, 0, Math.PI * 2);
    g.fillStyle = lava ? '#f53f248a' : '#ffde3745';
    g.fill();
    g.strokeStyle = lava ? '#ff4c14' : '#ffca25';
    g.lineWidth = .11;
    g.stroke();
    g.strokeStyle = '#fff4a6';
    g.lineWidth = .044;
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const u = (t * 1.85 + i * .37) % 1;
      const side = i % 2 ? 1 : -1;
      const a = (.32 + .1 * (i % 4) + (lava ? .19 * (1-u) : .4 * u)) * side;
      const b = -(lava ? .9 * (1-u) : u * .83);
      g.fillStyle = lava && i%3 ? '#ff6725' : '#fffb88';
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(a + side*.08, b + (lava ? -.22 : .21));
      g.lineTo(a - side*.06, b + (lava ? -.16 : .19));
      g.fill();
    }
  }
  g.restore();
}

// Sample the physics ellipse in world space. A flat screen ellipse drifts towards
// the net as the follow camera moves. Keep the outside edge fixed during warning.
const perimeter = Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20), Math.sin(i * Math.PI / 20)]);
function ground(g: Brush, project: Project, zone: CourtZone, warning: boolean, time: number, tick: number) {
  const { x, z, rx, rz, kind } = zone;
  const [cx, cy] = project(x, z);
  const halfWidth = (project(x + rx, z)[0] - project(x - rx, z)[0]) / 2;
  const halfHeight = (project(x, z + rz)[1] - project(x, z - rz)[1]) / 2;
  const ice = kind === 'ice', lava = kind === 'lava';
  const rim = ice ? '#e3ffff' : lava ? '#ffd779' : '#fff5a2';
  const ink = ice ? '#12639d' : lava ? '#981335' : '#a74d0b';
  g.save();
  g.beginPath();
  for (let i = 0; i < perimeter.length; i++) {
    const [a, b] = perimeter[i];
    const [px, py] = project(x + a * rx, z + b * rz);
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
  g.strokeStyle = ink;
  g.lineWidth = warning ? 10 : 8;
  g.stroke();
  g.strokeStyle = rim;
  g.lineWidth = warning ? 6 : 4;
  if (warning) g.setLineDash?.([13, 10]);
  g.stroke();
  g.clip();
  g.setLineDash?.([]);
  g.translate(cx, cy);
  g.scale(halfWidth, halfHeight);
  const pool = g.createRadialGradient(0, 0, 0.08, 0, 0, 1.04);
  pool.addColorStop(0, ice ? '#90efffaa' : lava ? '#ffbe21f2' : '#ffff9399');
  pool.addColorStop(0.72, ice ? '#13ccffe8' : lava ? '#ff5122f5' : '#ffd119e0');
  pool.addColorStop(1, ice ? '#146acde6' : lava ? '#c50b3ef2' : '#f68b10e6');
  g.fillStyle = pool;
  g.fillRect(-2, -2, 4, 4);
  if (ice || lava) {
    const phase = warning ? clamp((time-zone.born)/(zone.at-zone.born),0,1) : 1;
    surface(g,ice,warning,phase,tick);
  }
  g.restore();
}

// This pass runs before the landing brackets, trail and ball. Yield to both
// the 3D receiver and the landing marker when they cross the same projection.
export function drawCourtZone(s: Match, g: Brush, images: Images, project: Project) {
  contact(g,s,project);
  const zone = visibleZone(s);
  if (!zone || zone.kind === 'phantom' || zone.kind === 'wind') return;
  const { x, z, rx, rz, kind } = zone;
  const [px, py, scale] = project(x, z);
  const p = s.ball;
  const nearPlayer = Math.hypot((s.x - x) / rx, (s.z - z) / rz);
  const nearTarget = !p.to && !p.bounced && !p.hidden &&
    Math.hypot((p.tx - x) / rx, (p.tz - z) / rz) < 1.8;
  const warning = s.time < zone.at;
  const tick = s.motionOK ? s.time - zone.born : 0;
  g.save();
  g.globalAlpha *= Math.min(nearTarget ? 0.53 : 1, clamp(nearPlayer - 0.15, 0.45, 1));
  if (kind === 'boost') {
    speedLane(g, project, zone, x < s.x ? -1 : 1, tick);
    g.restore();
    return;
  }
  ground(g, project, zone, warning, s.time, tick);
  if (kind === 'ice' || kind === 'lava') {
    if (kind==='lava' && !warning) {
      if(nearPlayer<1.35||nearTarget)g.globalAlpha*=.45;
      erupt(g,px,py,scale*rx,s.motionOK?s.time-zone.at:.5);
    }
    g.restore();
    return;
  }
  const lift = .67 + .08 * Math.sin(tick * 7);
  const [u, v] = project(x, z, lift);
  const size = clamp(scale * 1.16, 35, 90);
  const [footX, footY] = project(s.x, s.z);
  if (Math.abs(footX - u) < size && footY > v - 18 && footY - v < 2.8 * scale)
    g.globalAlpha *= 0.18;
  const halo = g.createRadialGradient(u, v, 0, u, v, size * 0.82);
  halo.addColorStop(0, '#fffed9');
  halo.addColorStop(0.46, colors[kind] + 'ac');
  halo.addColorStop(1, colors[kind] + '00');
  g.fillStyle = halo;
  g.fillRect(u - size, v - size, size * 2, size * 2);
  g.fillStyle = '#8e3a0b90';
  g.beginPath();
  g.ellipse(px, py, size * 0.27, size * 0.1, 0, 0, Math.PI * 2);
  g.fill();
  emblem(g, images, kind, u, v, size);
  g.restore();
}

// Keep a real-ball highlight through the decision window, even with reduced
// motion. Ordinary skill and equipment splits retain their original short flash.
export function phantomGlint(s: Match, fake: number) {
  if (fake || !s.ball.split) return 0;
  if (visibleZone(s)?.kind === 'phantom') return s.motionOK ? 1.33 + 0.2 * Math.sin(s.ball.age * 22) : 1.33;
  const t = (s.ball.age - 0.16) / 0.15;
  return t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0;
}

export function courtCue(s: Match): { kind: CourtKind; label: string } | null {
  const c = s.court;
  if (!c || (s.phase !== 'live' && s.phase !== 'point')) return null;
  const z = visibleZone(s);
  if (z) {
    const { kind } = z;
    const warning = s.time < z.at;
    const label = {
      lava: warning ? '即将喷发' : '绕开熔岩减速区',
      boost: '穿带加速',
      ice: warning ? '即将结冰' : '绕开打滑区',
      wind: z.dir > 0 ? '风向右 →' : z.dir < 0 ? '← 风向左' : '留意落点',
      phantom: s.ball.split ? '认准白光' : '接住真球',
      star: '还差 ' + (starGoal - c.stars) + ' 颗',
    }[kind];
    return { kind, label };
  }
  const kind = c.effect;
  if (s.phase === 'live' && kind && c.effectUntil > s.time) {
    if (kind === 'ice') return { kind, label: Math.abs(c.slideZ) > Math.abs(c.slide)
      ? (c.slideZ > 0 ? '↑ 上拖刹车' : '↓ 下拖刹车') : (c.slide > 0 ? '← 左拖刹车' : '右拖刹车 →') };
    const timer = (Math.ceil((c.effectUntil - s.time) * 10) / 10).toFixed(1);
    return { kind, label: (kind === 'lava' ? '跑速降低 ' : kind === 'star' ? '星辉加速 ' : '加速 ') + timer + '秒' };
  }
  if (c.feedbackKind && c.feedback && s.time < c.feedbackUntil) {
    // A stopped slide (or a point break) may outlive the effect in the message queue.
    const label = c.feedback.split(' · ')[0];
    return { kind: c.feedbackKind, label: label === '滑行' ? '踩中冰面' : label === '闪电加速' ? '穿过黄带' : label };
  }
  if (c.stars && s.phase === 'live') return { kind: 'star', label: '还差 ' + (starGoal - c.stars) + ' 颗' };
  return null;
}

// Keep both readouts under the scoreboard, clear of the optional guest banner.
export function cueRow(s: Match, view: ScreenFrame) {
  const edge = view.edge ?? 0;
  const y = 205 - edge;
  if (s.growth[0].opener != null && y + 32 >= 181 + edge) return 284 + edge;
  return y;
}

// A feathered readout with no input targets.
export function drawCourtCue(s: Match, g: Brush, images: Images, project: Project, view: ScreenFrame, font: string) {
  const cue = courtCue(s);
  if (!cue) return;
  const { kind, label } = cue;
  const point = !s.finalPoint && Math.max(...s.score) >= s.finishLine && s.score[0] !== s.score[1];
  let y = cueRow(s, view);
  if (point) y = Math.max(y, 267 - (view.edge ?? 0));
  if (s.growth[1].scars && Math.abs(y - 259) < 54) y = 316;
  const p = s.ball;
  if (s.phase === 'live' && !p.hidden) {
    const [x, by] = project(p.x, p.z, p.h);
    if (Math.abs(y - by) < 70 && (x > 542 || p.split)) return;
  }
  const tint = colors[kind];
  g.save();
  g.translate(627, y);
  const ribbon = g.createLinearGradient(-38, 0, 270, 0);
  ribbon.addColorStop(0, '#04193f00');
  ribbon.addColorStop(0.17, '#04193fed');
  ribbon.addColorStop(0.8, '#04193fe6');
  ribbon.addColorStop(1, '#04193f00');
  g.fillStyle = ribbon;
  g.fillRect(-38, -25, 308, 50);
  const hazard = kind === 'lava' || kind === 'ice';
  if(!hazard){
    g.save();
    g.translate(21, 0);
    if (kind === 'wind' && s.court.zone?.dir < 0) g.scale(-1, 1);
    emblem(g, images, kind, 0, 0, kind === 'star' ? 49 : 64);
    g.restore();
  }
  g.font = '900 31px ' + font;
  g.textAlign = hazard ? 'center' : 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.strokeStyle = '#071333';
  g.strokeText(label, hazard ? 116 : 61, 1, hazard ? 225 : 182);
  g.fillStyle = tint;
  g.fillText(label, hazard ? 116 : 61, 1, hazard ? 225 : 182);
  g.restore();
}

// Attach consequences to the runner. Keep the callout on the court below
// the shoes, and leave the airborne ball and the landing ring unobscured.
export function drawFootCue(s: Match, g: Brush, project: Project, font: string) {
  if (s.phase !== 'live') return;
  const c = s.court;
  const slip = s.eventId === 5 && s.growth[0].slide10 > s.time;
  let label: string, age: number, left: number, ink: string, paper: string;
  if (slip || c?.effect === 'ice') {
    label = slip ? '香蕉皮打滑！' : '冰面打滑！';
    left = (slip ? s.growth[0].slide10 : c.effectUntil) - s.time;
    age = (slip ? slipTime : slideDuration) - left;
    ink = slip ? '#6d3013' : '#103281';
    paper = slip ? '#fff093' : '#99f7ff';
  } else if (c?.effect === 'lava') {
    label = '跑速 −' + Math.round(100 * lavaPenalty) + '%';
    left = c.effectUntil - s.time;
    age = lavaDuration - left;
    ink = '#87152a';
    paper = '#ffdd74';
  } else if (c?.effect === 'star' || c?.effect === 'boost') {
    label = '跑速提升！';
    left = c.effectUntil - s.time;
    age = (c.effect === 'star' ? 3 : 2) - left;
    ink = '#673808';
    paper = '#ffef6a';
  } else return;
  if (left <= 0 || age < 0 || age > .9) return;
  const [px,py] = project(s.x, s.z);
  const x = clamp(px, 114, 786), y = py + 59;
  const p = s.ball;
  if (!p.hidden) {
    const [bx,by] = project(p.x, p.z, p.h);
    if (Math.abs(by - y) < 58 && Math.abs(bx - x) < 136) return;
  }
  g.save();
  g.translate(x,y);
  g.globalAlpha *= Math.min(1, left / .1, (.9 - age) / .17);
  if (s.motionOK && age < .21) {
    const pop = 1 + .14 * Math.sin(age * Math.PI / .21);
    g.scale(pop,pop);
  }
  g.font = '900 40px ' + font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 9;
  g.strokeStyle = ink;
  g.strokeText(label, 0, 0, 192);
  g.fillStyle = paper;
  g.fillText(label, 0, 0, 192);
  g.restore();
}
