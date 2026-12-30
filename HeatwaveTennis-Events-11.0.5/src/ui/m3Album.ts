import { canField, honorTier, joins, reunions, nextVisit, revisitSlot, stampCount, thresholds, titles } from '../core/m3Career';
import { gymTitle, unlocked } from '../core/islandTour';
import { hasLook, legendFrame, tideGoods, type Cosmetic } from '../core/m1Cosmetics';
import { unlockedFace } from '../core/identity';
import { fields } from './bookArt';
import { coconut, icon, itemBox, tideIcon, medal } from './m1Style';
import { Paint, white, yellow } from './paint';
import type { ScreenState } from './types';

export type AlbumActions = {
  back(): void;
  field(hero: number): void;
  visit(slot: number, hero?: number): void;
  preview(item: Cosmetic): void;
};
const tabs = ['球员荣誉','回访印章'];
const ink = '#07183a', ice = '#a1e8ff';
const intros = [
  '先赢一场，椰子就离我近一步！','跑得快的秘诀？听见有人喊开饭！',
  '守住底线。冰淇淋也不能融化。','风向我来读，你负责追帽子。',
  '你看到两个我？那我能领两份奖金吗？','冠军奖杯擦亮了，正好当镜子！',
];
function shelf(p: Paint, y: number, h: number) {
  p.panel(37,y+9,826,h,40,'#061433',ink,7);
  p.panel(37,y,826,h,40,p.grad(0,y,0,y+h,'#2056a3','#091d48'),'#92cbff',5);
}
function progress(p: Paint, y: number, fraction: number) {
  p.panel(100,y,700,32,16,ink,'#6896c7',3);
  if (fraction>0) p.panel(105,y+5,Math.max(22,690*Math.min(1,fraction)),22,11,
    p.grad(0,y,0,y+27,'#fff599','#ffb30b'));
}
// Medal colours follow the five ranks. Only the board is sheared, never its lettering.
const ranks = [
  ['#ffb470','#b6451c'], ['#91e9ff','#2661b3'], ['#ffdf42','#ee831b'],
  ['#e094ff','#843ae6'], ['#64ffed','#009cad'],
];
function rankRibbon(p: Paint, y: number, j: number, focus: boolean) {
  const [light, dark] = ranks[j], g = p.g;
  g.save();
  g.translate(450,y);
  g.transform(1,0,-.19,1,0,0);
  p.panel(-357,-72,741,168,34,ink,ink,10);
  p.panel(-357,-82,741,168,34,p.grad(0,-80,0,86,light,dark),ink,7);
  p.panel(-349,-75,724,149,26,p.grad(0,-75,0,74,white,focus?'#fff1bc':'#cbeaff'),
    focus?'#fff68a':white,4);
  p.shape([[-268,-73],[-165,-73],[-224,72],[-320,72]],'#ffffff5c');
  for(let k=0;k<3;k++){
    const x=211+k*28;
    p.shape([[x,-73],[x+16,-73],[x-21,73],[x-37,73]],dark+'23');
  }
  p.shape([[302,-73],[344,-73],[370,-53],[370,49],[346,73],[261,73]],dark+'36');
  if(focus) p.panel(-361,-86,749,176,36,'#00000000',yellow,7);
  g.restore();
  p.circle(143,y+7,92,ink,ink,6);
  p.circle(143,y,92,p.grad(0,y-92,0,y+92,white,light,dark),ink,6);
  p.circle(143,y,80,p.grad(0,y-66,0,y+77,dark,'#102359'),white,3);
  medal(p,j,143,y,151);
  if(focus) {
    for(const [x,dy,r] of [[71,-49,17],[207,56,11]]){
      const h=r*(p.motion?1+.15*Math.sin(p.now/166):1);
      p.shape([[x,y+dy-h*1.4],[x+4,y+dy-4],[x+h,y+dy],[x+4,y+dy+4],
        [x,y+dy+h*1.4],[x-4,y+dy+4],[x-h,y+dy],[x-4,y+dy-4]],white,'#ffcb35',3);
    }
  }
}
function rankNode(p: Paint, x:number,y:number,done:boolean,current:boolean) {
  if(current) p.circle(x,y,25,'#fddb4944','#fff7b7',3);
  p.circle(x,y,18,done?'#f59b15':'#3b5e8e',ink,5);
  p.circle(x,y-2,14,p.grad(x,y-15,x,y+12,...(done?['#fffbc3','#ffcb13']:['#a6cbf5','#33507e'])),
    done?'#fff4a1':'#b5dafa',2);
  if(done) p.shape([[x-9,y-2],[x-4,y+3],[x+8,y-10],[x+11,y-6],[x-4,y+10],[x-12,y+1]],'#814013');
  else p.circle(x,y,5,ink);
}
export class IslandAlbum {
  tab = 0;
  hero = 0;
  private id = 0;
  private message = '';
  private inspecting = -1;
  private guardedWidth = 0;
  guardShopReturn() { this.guardedWidth = 802; }
  // Only the left button on the ceremony overlaps this page.
  guardCeremony() { this.guardedWidth = 290; }
  private previewAt = -Infinity;
  start(s: ScreenState, tab: 0 | 1=0, hero=s.hero, justStamped=false) {
    this.inspecting=-1;
    this.guardedWidth=0;
    this.previewAt=-Infinity;
    this.tab=tab;
    this.hero=hero;
    const eligible=nextVisit(s);
    this.id=hero>0 && justStamped ? hero-1 :
      eligible>=0 ? eligible : Math.max(0,reunions.findIndex((_,i)=>!(s.islands.m1.stamps & (1<<i))));
    this.message='';
  }
  back() {
    if (this.inspecting < 0) return false;
    this.inspecting = -1;
    return true;
  }
  private rewards(p: Paint, s: ScreenState) {
    const i = this.hero, xp = s.circuit.xp[i], stage = honorTier(xp);
    const basic = unlockedFace(i, s.islands.cleared, s.circuit.xp);
    const gifts = [
      '登场纪念章',
      basic ? '主力勋章与头像' : '主力勋章',
      unlockedFace(i, s.islands.cleared) ? '精英勋章' : '球员头像',
      '胜利动作与头像',
      stage < 4 && hasLook(s, legendFrame) ? '传奇登场动作' : '桂冠头像框与登场动作',
    ];
    p.shiftY(-p.edge, () => {
      p.backButton(() => this.back());
      p.actionText('熟练度奖励',450,82,66,539);
    });
    p.ink(s.names[i]+'  ·  熟练度 '+xp,450,248-p.edge*.65,47,yellow,690);
    const spacing = 204 + p.edge*.25;
    titles.forEach((name, j) => {
      const cy = 412 - p.edge*.53 + spacing*j;
      const have = stage >= j, focus = this.inspecting === j;
      rankRibbon(p,cy,j,focus);
      p.ink(name+'  ·  '+thresholds[j],460,cy-43,40,have?yellow:white,418);
      p.text(gifts[j],460,cy+10,35,ink,424);
      const status = !have ? '还差 '+(thresholds[j]-xp)+' 熟练度'
        : j===1 && !basic ? '勋章已得 · 先解锁基础头像' : '已解锁';
      p.text(status,460,cy+54,29,have?'#007358':'#2654a5',426);
      icon(p,'sys',have?7:8,769,cy,78);
      p.hit(49,cy-89,802,178,()=>{this.inspecting=j});
    });
    p.button(106,1433+p.edge*.78,688,122,'返回荣誉',()=>this.back(),'blue',54);
  }
  draw(p: Paint, s: ScreenState, a: AlbumActions) {
    const { left, top, width, height }=p.view;
    const theme = this.tab===0 ? this.hero : this.id+1;
    const bg='m1Horizon'+theme;
    p.image(p.art[bg]?bg:'m1Horizon0',left,top,width,height);
    p.fillScreen(p.grad(0,top,0,top+height,'#08215fcd','#00296600','#04133ada'));
    if (this.inspecting >= 0) return this.rewards(p, s);
    p.shiftY(-p.edge,()=>{
      p.backButton(a.back);
      p.actionText('海岛收藏册',450,82,66,539);
      tabs.forEach((name,j)=>p.button(57+j*400,173,386,111,name,()=>{
        this.tab=j;this.message='';
      },this.tab===j?'gold':'dark',41));
    });
    const foot=1433+p.edge*.78;
    if(this.tab===0) {
      const i=this.hero, ready=canField(s,i), xp=s.circuit.xp[i], stage=honorTier(xp);
      const y=885+p.edge*.34;
      const bob=p.motion ? Math.sin(p.now/500)*4 : 0;
      if(!p.athlete(i,450,y+24+bob,577+p.edge*1.14)) p.avatar(i,215,y-470,470);
      shelf(p,y,482+p.edge*.25);
      const badgeY = 390 - p.edge;
      if (ready) {
        medal(p, stage, 112, badgeY, 134);
        icon(p,'sys',6,789,badgeY-8,105);
        p.ink('奖励',789,badgeY+62,38,white,137);
        p.hit(704,badgeY-78,170,176,()=>{this.inspecting=Math.min(stage+1,4)});
      }
      p.ink(s.names[i]+'  ·  '+(ready?titles[stage]:'待入队'),450,y+56,53,yellow,569);
      p.ink(ready?intros[i]:s.playStyles[i]+'  ·  '+s.ult[i][0],450,y+121,35,white,735);
      if(ready) {
        const goal = thresholds[Math.min(stage+1,4)];
        p.text('熟练度 '+Math.min(goal,xp)+'/'+goal,450,y+181,37,ice,720);
        const step=stage===4?4:stage+(xp-thresholds[stage])/(thresholds[stage+1]-thresholds[stage]);
        p.panel(100,y+216,700,26,13,ink,'#7fb0dc',3);
        if(step>0) p.panel(113,y+220,169*step,18,9,p.grad(0,y+220,0,y+238,'#fff599','#ffac09'));
        titles.forEach((name,j)=>{
          const x=113+169*j;
          rankNode(p,x,y+229,j<=stage,j===stage);
          p.ink(name,x,y+278,30,j<=stage ? yellow : '#9bbadf',120);
          p.hit(x-79,y+202,158,114,()=>{this.inspecting=j});
        });
        if(stage===4) {
          const wearing = s.islands.m1.wear.frame === legendFrame.id;
          medal(p,5,789,badgeY+176,102);
          p.ink(wearing?'使用中':'试戴 ›',789,badgeY+239,30,wearing?'#b4ff78':yellow,130);
          p.hit(705,badgeY+109,168,168,()=>{
            this.guardShopReturn();
            a.preview(legendFrame);
          });
        }
      } else {
        const n=joins[i], gym=Math.floor((n-1)/10), target=(n-1)%10+1;
        p.ink('赢下'+gymTitle(gym)+'第 '+target+' 关，一起出发！',450,y+186,40,yellow,718);
        const cleared=s.islands.cleared;
        const wins=cleared.slice(0,gym).reduce((a,b)=>a+b,0)+Math.min(target,cleared[gym]);
        progress(p,y+225,wins/n);
        p.text('主线 '+wins+' / '+n+'  ·  再过 '+(n-wins)+' 关入队',450,y+285,32,ice,655);
      }
      p.shiftY(y+383+p.edge*.19,()=>{
        for(let j=0;j<6;j++){
          const x=128+129*j, on=i===j;
          itemBox(p,x,0,1,on,113);
          p.portrait(j,x-49,-49,98,fields[j]);
          if(!canField(s,j))icon(p,'sys',8,x+35,34,49);
          else if(s.hero===j)icon(p,'sys',7,x+35,34,47);
          p.hit(x-62,-65,124,146,()=>{this.hero=j;this.inspecting=-1});
        }
      });
      p.button(49,foot,802,122,!ready?'前往挑战':i===s.hero?'已出场 · 返回':'换'+s.names[i]+'出场',()=>{
        if(ready){a.field(i);return}
        const g=Math.floor((joins[i]-1)/10);
        if(!unlocked(s.islands,g)){a.visit(-1);return}
        a.visit(g*10+s.islands.cleared[g]);
      },'gold',54);
    } else {
      const m=s.islands.m1,bits=m.stamps,count=stampCount(bits);
      const i=this.id, hero=i+1, card=reunions[i], got=!!(bits & (1<<i));
      const gym=Math.floor(card.slot/10), ready=canField(s,hero) && s.islands.cleared[gym]>card.slot%10;
      const y=691+p.edge*.05;
      p.ink('带新队友重回老球场',450,352-p.edge*.69,54,white,761);
      reunions.forEach((c,j)=>{
        const x=135+157*j, cy=502-p.edge*.39;
        itemBox(p,x,cy,1,i===j,136);
        p.portrait(j+1,x-59,cy-59,118,fields[j+1]);
        if(bits&(1<<j))icon(p,'sys',7,x+47,cy+45,66);
        else if(!canField(s,j+1))icon(p,'sys',8,x+47,cy+45,56);
        p.ink(s.names[j+1],x,cy+108,35,white,123);
        p.hit(x-75,cy-80,150,214,()=>{this.id=j;this.message=''});
      });
      shelf(p,y,665+p.edge*.52);
      p.ink(card.name+'  ·  '+s.names[hero],450,y+66,51,yellow,735);
      const locked = !canField(s,hero);
      const join = joins[hero]-1;
      const court = gymTitle(gym)+'第 '+(card.slot%10+1)+' 关';
      const step = locked ? '先赢'+gymTitle(Math.floor(join/10))+'第 '+(join%10+1)+' 关，让'+s.names[hero]+'入队'
        : s.names[hero]+'已入队 · 先通关此球场';
      p.ink((locked?'入队后回访 · ':'')+court,450,y+134,38,white,718);
      const eligible = got ? nextVisit(s) : -1;
      const next = !got || count === reunions.length ? -1
        : eligible >= 0 ? eligible : reunions.findIndex((_, j) => !(bits & (1 << j)));
      const done = next < 0 ? '印章已集齐 · 可自由重赛' : '本关已盖章 · 重赛不重复发章';
      p.text(got?done:ready?card.tip:step,450,y+198,37,ice,756);
      p.rect(94,y+252,712,3,'#6c97d4');
      const gift = count<5 ? tideGoods[Math.floor((count+1)/2)] : undefined;
      const progress = gift ? '印章 '+count+'/5 · 再集 '+(count%2?2:1)+' 枚得'+gift.name : '已集 5 / 5 枚印章';
      p.ink(progress,450,y+307,gift?37:41,white,717);
      tideGoods.forEach((item,j)=>{
        const x=208+j*242, cy=y+433+p.edge*.22;
        const ok=m.owned.includes(item.id);
        itemBox(p,x,cy,ok?1:0,false,178);
        tideIcon(p,2-j,x,cy,170);
        if(ok)icon(p,'sys',7,x+73,cy-66,58);
        p.ink(item.name,x,cy+125,35,white,217);
        p.text(ok?m.wear[item.slot]===item.id?'使用中':'去穿戴':(2*j+1)+' 枚解锁',x,cy+173,32,ok?'#b4ff78':ice,205);
        p.hit(x-110,cy-105,220,300,()=>{if(ok){this.guardShopReturn();a.preview(item)}else this.message=item.name+'还差 '+(2*j+1-count)+' 枚印章'});
      });
      if(this.message)p.ink(this.message,450,foot-45,32,yellow,778);
      // A locked visit has two different courts: the one that recruits the
      // player and the one to revisit afterwards. Preview the story stage first.
      const story = s.islands.cleared.findIndex(n=>n<10);
      const advance = () => a.visit(story<0 ? -1 : 10*story+s.islands.cleared[story]);
      if (locked) {
        p.button(49,foot,365,122,'查看入队条件',()=>{
          this.hero=hero;this.inspecting=-1;this.tab=0;
        },'blue',43);
        p.button(431,foot,420,122,'继续主线',advance,'gold',50);
      } else if (got && ready && (next>=0 || story>=0)) {
        p.button(49,foot,292,122,'再战本关',()=>a.visit(card.slot,hero),'blue',46);
        p.button(359,foot,492,122,next<0?'回到主线':'下一枚 · '+s.names[next+1],()=>{
          if (next<0) return advance();
          this.id=next;
          this.message='';
          this.previewAt=p.now;
        },'gold',49);
      } else {
        p.button(49,foot,802,122,!ready?'前往主线':got?'再战本关':'用'+s.names[hero]+'回访',()=>{
          if (ready) a.visit(card.slot,hero);
          else advance();
        },'gold',53);
      }
      if(p.now-this.previewAt<300)p.hit(359,foot,492,122,()=>{});
    }
    // Both shop footer buttons overlap the album actions on return.
    if(this.guardedWidth && p.elapsed < 240)p.hit(49,foot,this.guardedWidth,122,()=>{});
    else this.guardedWidth=0;
  }
}
