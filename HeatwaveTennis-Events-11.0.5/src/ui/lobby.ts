import type { PresentPlayer } from '../present/showcase';

import { navIcon,playerFace } from './profileArt';
import { gearStats } from '../equipment/gear';
import {gearCell} from '../equipment/showcase';
import {frameArt,icon,ui} from './m1Style';
import { meteor } from './m1Shop';
import { exclusiveGoods } from '../core/m1Cosmetics';
import {prizeFor,starCount,unlockedPrize} from '../core/m1';
import {gymTitle} from '../core/islandTour';

export function goalGym(s:ScreenState){
 const {cleared,m1}=s.islands;
 const pending=cleared.findIndex((_,g)=>unlockedPrize(m1,g).length>0);
 if(pending>=0)return pending;
 const next=cleared.findIndex(v=>v<10);
 if(next>=0)return next;
 const fill=cleared.findIndex((_,g)=>starCount(m1,g)<30);
 return fill<0?9:fill;
}
function objective(p:Paint,s:ScreenState,open:(page:Page)=>void,openCollection:()=>void){
 const {cleared,m1,boxes,pending}=s.islands,gym=goalGym(s),count=starCount(m1,gym),ready=unlockedPrize(m1,gym);
 const step=ready[0]??Math.min(30,Math.floor(count/5+1)*5),gift=prizeFor(gym,step);
 const full=(boxes.length===4||pending)&&!ready.length,done=!ready.length&&count===30&&cleared.every(n=>n===10);
 const press=p.hit(28,1140,844,229,()=>full?open('boxes'):done?openCollection():open('rewards'));
 const y=1144+(press?6:0);
 p.box(28,y,844,220,'#154685','#092958',32);
 icon(p,'trophy',gym<6?gym:gym+6,117,y+49,88);
 p.ink(gymTitle(gym),205,y+48,ui.section,white,236,'left');
 p.text(cleared[gym]+'/10',517,y+48,ui.body,'#bde4ff',113);
 p.rect(599,y+23,3,48,'#507fc1');
 icon(p,'sys',1,660,y+47,59);
 p.ink(count+'/30',762,y+48,ui.body,white,138);
 p.rect(68,y+97,764,3,p.grad(68,0,832,0,'#78d7ff00','#78d7ffb0','#78d7ff00'));
 if(press) p.veil(40,y+104,820,91);
 const path=full?'宝箱栏已满':done?'巡回赛已满星':ready.length?'可以领取':'再得 '+(step-count)+' 星领';
 p.ink(path,300,y+151,ui.body,white,301);
 const cx=492;
 let label=gift.label;
 if(full||done)icon(p,'sys',full?12:5,cx,y+149,82);
 else if(gift.id?.startsWith('bonus-')){
   meteor(p,gift.id,cx,y+149,84,true);
   label=exclusiveGoods.find(item=>item.id===gift.id)?.name??label;
 }else if(gift.kind==='gear')icon(p,'sys',6,cx,y+149,84);
 else icon(p,gift.kind,gift.index,cx,y+149,84);
 p.ink(full?'去开箱':done?'查看收藏':label,664,y+151,ui.body,'#fff287',239);
 p.ink('›',811,y+146,ui.section,white);
}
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
    x = 790 + 6 * Math.sin(u * 6.28),
    y = 948 - 123 * h;
  g.save();
  g.beginPath();
  g.ellipse(790, 986, 49 - 16 * h, 9 - 4 * h, 0, 0, Math.PI * 2);
  p.finish('#082c73a3');
  g.translate(x, y);
  g.scale(1 + 0.14 * Math.max(0, 1 - h * 4), Math.min(1, 0.78 + 2 * h));
  g.rotate(6.283 * u);
  if (p.art.islandUI) g.drawImage(p.art.islandUI, 400, 1050, 90, 90, -46, -46, 92, 92);
  else {
    p.circle(0, 0, 43, p.grad(-30, -32, 30, 38, '#fbff76', '#cff300', '#729905'), white, 3);
    g.clip();
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(0, d * 54, 42, 0, Math.PI * 2);
      g.strokeStyle = white;
      g.lineWidth = 5;
      g.stroke();
    }
  }
  g.restore();
  shine(p, x - 24, y - 25, 9);
}

function easeAt(t: number, a: number, b: number) {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
export function drawLobby(
  p: Paint,
  s: ScreenState,
  act: Command,
  open: (page: Page) => void,
  slide: number,
  present?: PresentPlayer,
  picker = 0,
  back = () => open('base'),
  details = false,
  toggle = () => {},
  openCollection: () => void = () => open('shop'),
  picking = false,
) {
  const g = p.g,
    i = s.hero,
    t = p.motion ? p.now : 0;

  const { left, top, width, height } = p.view;
  p.image('island', left, top, width, height);
  const atlas = p.art.islandUI;
  function slice(
    sx: number,
    sy: number,
    w: number,
    h: number,
    x: number,
    y: number,
    dw: number,
    dh: number,
    tap?: () => void,
  ) {
    const push = tap && p.hit(x, y, dw, dh, tap) ? 6 : 0;
    if (atlas) g.drawImage(atlas, sx, sy, w, h, x, y + push, dw, dh - push);
  }
  // Project the same animated portrait along a straight path into the court.
  const travel = easeAt(picker, 0, 1);
  const depth = 1 / (1 + 0.25 * travel);
  const progress = 1.25 * travel * depth;
  const cx = 450 + ((i === 5 ? 240 : 228) - 450) * progress + slide * (660 - 612 * progress);
  const feet = 997 + p.edge * 0.35 - (1 - depth) * 235;
  const playerHeight = 714 * depth;
  g.beginPath();
  g.ellipse(cx, feet - 29 * depth, 251 * depth, 37 * depth * depth, 0, 0, Math.PI * 2);
  p.finish('#06317865');
  const sheet = p.art[i < 3 ? 'teamSun' : 'teamSea'];
  if (sheet && p.motion && present) {
    present(i, 'Portrait', t, cx - 450, feet - 1142, sheet, playerHeight);
  } else if (!p.athlete(i, cx, feet, playerHeight)) p.avatar(i, cx - 300, feet - 600, 600);
  if (picker > 0.22) {
    selectPlayer(p, s, act, open, back, details, toggle, picker);
    if (!picking) p.targets.length = 0;
  }
  if (picker >= 0.5) return;
  const pickTargets = p.targets.length;
  const fade = 1 - easeAt(picker, 0, 0.42);
  p.hit(170, 323, 560, 676, () => open('pick'), true);
  g.save();
  g.globalAlpha = fade;
  ball(p, t);
  p.shiftY(-p.edge - 110 * (1 - fade) - 28 * p.entry(),()=>{
  // Exclude the neighbouring sprite's five-pixel tip at the left edge.
  slice(289, 122, 390, 203, 282, 110, 357, 180);
  const pressed = p.hit(15, 15, 346, 135, () => open('profile'));
  g.save();
  if (pressed) g.translate(0, 5);
  p.panel(21, 20, 338, 134, 29, p.grad(21, 20, 345, 152, '#194171', '#061636'), '#051333', 7);
  playerFace(p,s.identity.avatar,26,25,123);
  frameArt(p,s.islands.m1.wear.frame,87,86,120,true);
  p.ink(s.identity.name, 251, 64, 38, white, 181);
  mark(p, 1, 189, 115, 49);
  p.ink(s.rank10(), 271, 114, 42, white, 134);
  g.restore();
  slice(798, 38, 130, 126, 762, 24, 120, 118, () => open('settings'));
  });
  g.restore();
  function side(key:Parameters<typeof navIcon>[1],label:string,x:number,y:number) {
    g.save();
    const away = easeAt(picker, (y - 312) * 0.00022, 0.4 + (y - 312) * 0.00022);
    g.globalAlpha = 1 - away;
    x += (x < 450 ? -1 : 1) * (154 * away + 48 * p.entry((y - 286) * .16));
    const down = p.hit(x, y, 140, 151, () => open(key));
    if (down) y += 5;
    // A single soft blue lip, with no keyline or dark base.
    g.save();
    g.translate(x + 70, y + 68);
    g.transform(1, 0, x < 450 ? -0.036 : 0.036, 1, 0, 0);
    p.panel(-70, -68 + (down ? 2 : 7), 140, 137, 37, '#b2cbed');
    p.panel(-70, -68, 140, 137, 37, p.grad(0, -68, 0, 69, '#ffffff', '#ffffff', '#f0f5ff'));
    g.restore();
    navIcon(p,key,x+70,y+47,key==='collection'||key==='rank'?105:93);
    if(key==='boxes'&&s.islands.boxes.length){
      p.circle(x+123,y+7,22,'#f32f44',white,4);
      p.text(s.islands.boxes.length,x+123,y+6,30,white);
    }
    p.text(label, x + 70, y + 109, label.length>2?29:37, '#051533', 129, 'center', 950, undefined, true);
    g.restore();
  }
  p.shiftY(-p.edge*.52,()=>{
    side('rank','排行',19,286);
    side('collection','球场',19,452);
    side('shop','商店',19,618);
    side('practice','单打·练习',741,286);
    side('boxes','宝箱',741,452);
  });
  p.shiftY(p.edge + 204 * (1 - fade) + 39 * p.entry(48),()=>{
  g.save();
  g.globalAlpha = fade;
  p.button(98, 1001, 343, 107, '换人', () => open('pick'), 'blue', ui.button, 54);
  p.button(459, 1001, 343, 107, '贴纸', () => open('stickers'), 'blue', ui.button, 101);
  objective(p,s,open,openCollection);
  p.button(28, 1398, 312, 151, '联机对战', () => act('lan'), 'aqua', ui.button, 55);
  p.button(358, 1398, 514, 151, '开始挑战', () => open('islands'), 'gold', ui.title, 100);
  if (p.motion) shine(p, 810, 1410, 20 * Math.max(0, Math.sin(t * 0.003)) ** 8);
  g.restore();
  });
  // Outgoing controls may still be visible, but must never receive a second tap.
  if (picking || fade < .1) p.targets.length = pickTargets;
}
export function arrows(p: Paint, s: ScreenState, act: Command, x: number, y: number) {
  for (const sign of [-1, 1]) {
    const cx = 450 + sign * x,
      down = p.hit(cx - 65, y - 65, 130, 130, () => act('hero', (s.hero + (sign === 1 ? 1 : 5)) % 6));
    const cy = y + (down ? 6 : 0);
    p.keyFace(cx - 53, cy - 53, 106, 100, '#20b7ff', '#0065d2', '#023994', down);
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

function selectPlayer(
  p: Paint,
  s: ScreenState,
  act: Command,
  open: (page: Page) => void,
  back: () => void,
  details: boolean,
  toggle: () => void,
  picker: number,
) {
  const g = p.g,
    i = s.hero,
    values = gearStats(i, s.gear.slots[i]),
    labels = ['力量', '敏捷', '智力', '耐力', '技巧'];

  const title = easeAt(picker, 0.22, 0.79),
    panel = easeAt(picker, 0.32, 0.92),
    roster = easeAt(picker, 0.43, 1);
  g.save();
  g.globalAlpha = title;
  p.shiftY(-p.edge - 168 * (1 - title), () => {
    p.backButton(back);
    if (p.art.islandUI) g.drawImage(p.art.islandUI, 200, 450, 512, 188, 210, 12, 481, 177);
    else p.ink('选择球员', 450, 91, 80, white, 540);
    const red = fields[i];
    p.shape(
      [
        [32, 324],
        [65, 281],
        [179, 272],
        [146, 317],
      ],
      red,
      white,
      4,
    );
    p.shape(
      [
        [77, 274],
        [92, 253],
        [207, 246],
        [189, 269],
      ],
      red,
      white,
      3,
    );
    p.shape(
      [
        [101, 360],
        [189, 222],
        [920, 171],
        [920, 283],
        [840, 291],
        [861, 314],
      ],
      p.grad(95, 281, 839, 254, red, i === 0 ? '#bc0022' : '#081e4b', red),
      white,
      6,
    );
    p.shape(
      [
        [420, 312],
        [455, 216],
        [463, 216],
        [429, 312],
      ],
      white,
    );
    p.ink(s.names[i], 286, 287, 96, white, 245);
    p.ink(s.role[i] + ' · ' + s.ult[i][0], 661, 234, 41, white, 368);
    p.ink(s.playStyles[i], 656, 282, 43, yellow, 370);
  });
  g.restore();
  if (panel <= 0) return;
  g.save();
  g.globalAlpha = panel;
  p.shift(390 * (1 - panel), 0, () => {
    const top = 375 - p.edge * 0.48;
    const gap = 76 + p.edge * 0.16;
    const height = 209 + gap * 4;
    p.box(461, top, 414, height, '#174990', '#031539', 31);
    p.panel(469, top + 8, 398, 94, 23, p.grad(469, top, 867, top + 102, '#0965d1', '#083688'));
    p.rect(473, top + 100, 389, 3, '#458de4');
    p.ink(details ? '收起属性  −' : '五维属性  ＋', 668, top + 51, 46, white, 358);
    p.hit(461, top, 414, height, toggle);
    values.forEach((n, j) => {
      const y = top + 145 + j * gap;
      p.ink(labels[j], 530, y, 36, white, 95);
      const tone = n === Math.max(...values) ? '#ffe01c' : '#36f6ff';
      if (details)
        p.text(
          ['球速与击退', '跑速与扑救', '硬直时间', '长回合耐力', '精准接球'][j],
          678,
          y,
          30,
          '#a8eaff',
          184,
        );
      else {
        p.panel(592, y - 14, 178, 28, 14, '#254b81', '#558bc6', 2);
        p.panel(
          592,
          y - 14,
          178 * Math.min(1, n / 100) * (1 - Math.max(0, p.entry(112 + 24 * j, 245))),
          28,
          14,
          p.grad(
            0,
            y - 14,
            0,
            y + 14,
            tone === '#ffe01c' ? '#fff369' : '#72ffff',
            tone,
            tone === '#ffe01c' ? '#ffb707' : '#00c6da',
          ),
        );
      }
      p.ink(n, 819, y, 42, tone === '#ffe01c' ? tone : white, 76);
    });

    for (let part = 0; part < 3; part++) {
      const cx = 666 + (part - 1) * 148,
        cy = 1010 + p.edge * 0.25;
      const down = p.hit(cx - 72, cy - 76, 144, 152, () => open(('gear' + part) as Page));
      const id = s.gear.slots[i][part];
      gearCell(p, id, cx, cy + (down ? 4 : 0));
      if (id < 0) p.ink(['球拍', '护腕', '球鞋'][part], cx, cy + 37, 28, '#bbdcff', 100);
    }
  });
  g.restore();
  if (roster <= 0) return;
  g.save();
  g.globalAlpha = roster;
  p.shiftY(315 * (1 - roster), () => {
    p.shiftY(21 + p.edge * 0.7, () => {
      p.veil(-130, 1110, 1160, 219);
      for (const dir of [-1, 1]) {
        const x = dir < 0 ? 10 : 811;
        const offset = p.hit(x - 9, 1142, 97, 158, () => act('hero', (i + dir + 6) % 6)) ? 5 : 0;
        p.keyFace(x, 1164 + offset, 79, 113 - offset, '#50cbff', '#0372fa', '#033986', !!offset);
        p.shape(
          [
            [-17, -30],
            [0, -30],
            [21, 0],
            [0, 30],
            [-17, 30],
            [2, 0],
          ].map(([a, b]) => [x + 39 + dir * a, 1215 + offset + b] as Vec),
          white,
          '#041431',
          6,
        );
      }
      for (let j = 0; j < 6; j++) {
        const on = i === j,
          x = 110 + 116 * j,
          y = 1144 - (on ? 5 : 0);
        p.hit(x - 8, y - 10, 116, 179, () => act('hero', j));
        p.panel(x, y, 100, 155, 22, '#0a1c48', on ? '#ffec28' : '#030a1d', on ? 9 : 5);
        p.portrait(j, x + 3, y + 3, 94, fields[j]);
        p.ink(s.names[j], x + 50, y + 125, 32, white, 96);
        if (on) {
          p.panel(x + 63, y + 3, 41, 41, 11, '#a2ed1f', '#000a26', 4);
          p.ink('✓', x + 84, y + 23, 35);
        }
      }
    });
    p.button(25, 1400 + p.edge, 318, 150, '技能', () => open('skills'), 'blue', 63, 10);
    p.button(362, 1400 + p.edge, 513, 150, '确认出场', back, 'gold', 75);
  });
  g.restore();
}
