import { hasTreasureChoice } from '../core/treasure';
import { IslandAlbum } from './m3Album';
import { tideGoods } from '../core/m1Cosmetics';
import { nextVisit, routeAfterWin, canField, stampCount } from '../core/m3Career';
import {PlayerProfile} from './profile';
import {sponsor} from '../platform/rewarded';
import { PassportView } from './passport';
import type { IslandView } from '../islands/layout';
import { unlocked } from '../core/islandTour';
import { Voyage } from './islandTour';
import { ChestScreen } from '../chests';
import { RecordsDetail } from './recordsDetail';
import { gearName, gearTier } from '../equipment/gear';
import { gearIcon, gradeColors } from '../equipment/art';
import { cloudScreen, cloudDigit } from './cloud';
import { CourtCollection, drillHUD } from './circuit';
import { StoryRules, newGear, gearGuide, readGearGuide } from './storyRules';
import { rules, coachBar, coachHint } from './rules';
import { tempo } from '../core/tempo';
import { choices, selectedLook } from '../present/looks';
import type { PresentPlayer } from '../present/showcase';
import type { ScreenFrame } from './backdrop';
import { inside, Paint } from './paint';
import { courtSweep, sweepDirection, sweepDuration, sweepStep, tapPulse } from './navigationMotion';
import {M1Shop} from './m1Shop';
import { drawLobby } from './lobby';
import {
  createPanelState,
  mentorPanel,
  help,
  practice,
  ranking,
  settings,
  skillPanel,
  stats,
} from './panels';
import { events } from './events';
import { EquipmentPicker } from '../equipment/picker';
import { nextChestSlot } from '../core/islandTour';
import { StickerPicker } from './stickers';
import { matchBar, versus, podium } from './match';
import { dialog, roomScreen } from './rooms';
import type { Button, Command, Images, Page, ScreenState } from './types';

export type { ScreenState } from './types';
function hitButton(b: Button, x: number, y: number) {
  return inside(b, x, y) && (!b.contains || b.contains(x, y));
}
type Capture = {
  at: number;
  x: number;
  y: number;
  id: number;
  button?: Button;
  pan?: number;
  dragged?: boolean;
  swipe: boolean;
  inside: boolean;
};

export function createUI(
  images: Images,
  act: Command,
  present?: PresentPlayer,
  renderIslands?: (state: IslandView) => void,
  transition?: (direction: number, motion: boolean, gap: number) => boolean,
) {
  let screen: ScreenState;

  let mode = '',
    lanStatus = '',
    page: Page = 'base',
    entered = -1,
    sweep = 0,
    sweepAge = 0,
    exit = false,
    practiceHistory: Page[] | null = null,
    eventHistory: Page[] | null = null;
  const history: Page[] = [];
  const userProfile = new PlayerProfile();
  const storyRules = new StoryRules();
  let guideItem: number | undefined;
  function finishGuide(go:boolean){
    const id=guideItem;
    if(id===undefined)return;
    guideItem=undefined;
    buttons=[];press=null;
    readGearGuide(screen);
    if(go){
      open('pick');
      open(('gear'+id%3) as Page);
      equipment.begin(screen,id%3,id);
    }
  }
  const recordsDetail = new RecordsDetail();
  const voyage = new Voyage(renderIslands);
  const chest = new ChestScreen();
  const courtCollection = new CourtCollection();
  const shop=new M1Shop();
  const album=new IslandAlbum();
  const passports={week:new PassportView(),cups:new PassportView(),eliteCups:new PassportView()};
  const select: Command=(name,value)=>{
    if(name==='cups'){
      open('islands');
      voyage.album(9);
      return;
    }
    if(name==='road'){
      voyage.visit(screen,Number(value)*10+screen.islands.cleared[Number(value)]);
      open('stages');
      return;
    }
    if(name==='scout'||(name==='hero'&&!canField(screen,Number(value)))) {
      if(mode==='home'){
        album.start(screen,0,Number(value));
        open('album');
      } else if (mode==='lan') {
        const dir=(Number(value)-screen.hero+6)%6===1?1:-1;
        for(let i=1;i<6;i++){
          const h=(screen.hero+6+i*dir)%6;
          if(canField(screen,h)){act('hero',h);break}
        }
      }
      return;
    }
    act(name,value);
  };
  let ceremony:{gym:number;master:boolean}|undefined;
  let returnSlot = -1,adjust=false,showResult=false,skip=false,nextSave=0;

  let albumReturn: 'stamps' | 'cups' | undefined;
  let stampPreview = false;
  let stageReturn: ReturnType<typeof routeAfterWin>;
  let seaReturn = false, arenaReturn = false;
  function returnToSea() {
    arenaReturn = screen.activity === 'arena';
    seaReturn = true;
    act('home');
  }
  let sail = false;
  function returnToMap(next = false) {
    returnSlot = screen.activitySlot;
    const win = screen.lastWin === 0;
    const r=screen.m1Result;
    const follow = next && !adjust ? routeAfterWin(screen) : undefined;
    if (follow) {
      returnSlot=-1;
      sail=false;
      if (follow.album) albumReturn=follow.album;
      else if (r?.missedStamp && !follow.confirm) {act('rematch');return}
      else stageReturn=follow;
      act('home');
      return;
    }
    if(!adjust && next && (r?.boss||r?.master)){
     ceremony={gym:Math.floor(returnSlot/10),master:!r.boss};sail=true;act('home');return;
    }
    sail =
      next &&
      ((win && returnSlot % 10 === 9) || screen.islands.boxes.length >= 4 || !!screen.islands.pending);
    if (sail && win && returnSlot % 10 === 9 && returnSlot < 99){
      const gym=Math.floor(returnSlot/10)+1;
      if(unlocked(screen.islands,gym)) returnSlot++;
      else {
        const j=screen.islands.cleared.findIndex((v,i)=>v<10&&unlocked(screen.islands,i));
        if(j>=0)returnSlot=j*10;
      }
    }
    if (next && win && !sail) {
      const slot = returnSlot + 1;
      if (hasTreasureChoice(slot, screen.islands.m1.treasure)) {
        stageReturn = { label: '下一关', slot, confirm: false };
        act('home');
      } else act('island', slot);
      returnSlot = -1;
      return;
    }
    act('home');
  }
  const equipment = new EquipmentPicker();
  const stickers = new StickerPicker();
  let details = false,
    career = false,
    skill = 0,
    mentor = -1,
    practicePair = -1,
    room = '',
    warning = '';
  let lastLook = -1,
    lastHero = -1,
    start = 0,
    direction = 1;
  let tapSpark: { x: number; y: number; at: number } | null = null,
    clock = 0,
    edgeInset = 0;
  let buttons: Button[] = [],
    press: Capture | null = null;
  // One reversible playhead for the backdrop, player and controls.
  let picker = 0,
    pickerAt = 0;
  function showCollection(){
    open('shop');
    shop.init(1);
  }
  function lobbyOpen(to: Page, gym?: number) {
    if (to === 'rewards' && gym !== undefined) {
      open('islands');
      voyage.rewards(gym, {label:'返回大厅', back});
      return;
    }
    if (to==='album') album.start(screen,page==='base' && nextVisit(screen)>=0 ? 1 : 0);
    open(to);
    if (to === 'islands') voyage.welcome(screen);
  }
  function open(to: Page, push = true) {
    // Follow the existing breadcrumb when crossing back from a sibling page.
    if (push && history[history.length-1] === to &&
        ((page === 'islands' && to === 'week') || (page === 'rank' && to === 'stats') || (page === 'stats' && to === 'rank'))) {
      history.pop();
      push = false;
    }
    if (mode === 'home' && ((page === 'base' && to === 'pick') || (page === 'pick' && to === 'base'))) {
      pickerAt = clock;
    } else {
      picker = to === 'pick' ? 1 : 0;
      pickerAt = 0;
    }
    if(to==='base'){history.length=0;push=false}
    if(to==='shop'&&push)shop.init();
    if(push&&(to==='week'||to==='cups'||to==='eliteCups'))passports[to].start(screen,to);
    if (to === 'shop' && !push && page === 'stickers') shop.init(2);
    if (to === 'islands' && push) voyage.init(screen);
    if (to === 'collection' && push) courtCollection.reset();
    if (to === 'boxes') chest.reset();
    if (push && page !== to) history.push(page);
    if (to === 'skills') skill = 0;
    if (to === 'practice' && (push || practicePair < 0)) {
      // Start with two distinct opponents. Returning from singles settings
      // or the court keeps the player's ordered selection.
      const lead = screen.hero === 0 ? 3 : 0;
      practicePair = lead * 10 + (screen.hero === 2 ? 1 : 2);
    }
    if (to === 'gear0' || to === 'gear1' || to === 'gear2') equipment.begin(screen, Number(to[4]));
    if (to === 'stickers') {
      if ((page === 'shop' || page === 'boxes') && !push) stickers.resume(screen.islands.m1.stickers);
      else stickers.begin(screen.stickerSlots, screen.islands.m1.stickers);
    }
    if (to === 'mentor') mentor = -1;
    if (to === 'rank') career = false;
    if(to==='profile')userProfile.begin(screen);
    if (to === 'recordsDetail') recordsDetail.begin(screen);
    if (to === 'pick') details = false;
    sweep = mode === 'home' ? sweepDirection(page, to, !push) : 0;
    page = to;
    buttons = [];
    press = null;
    entered = -1;
    panels.popup = null;
  }
  const panels = createPanelState(open, () => act('resume'));
  function stay() {
    exit = false;
    buttons = [];
    if (mode === 'pause') act('resume');
  }
  function leave() {
    if (screen.training >= 9) {
      practiceHistory ??= ['base'];
      act('home');
      return;
    }
    if (!screen.net) act('pause');
    else act('release');
    exit = true;
    entered = -1;
    buttons = [];
  }
  const back = () => {
    // A late pointer-up must never confirm a dialog dismissed by Back.
    press = null;
    if(sponsor.busy)return;
    if(page==='album'&&album.back()){buttons=[];return}
    if(page==='profile'&&userProfile.back()){buttons=[];return}
    if(page==='collection' && courtCollection.back()){buttons=[];return}
    if(mode==='end'&&showResult){showResult=false;buttons=[];return}
    if(page==='shop'&&shop.back()){buttons=[];return}
    if((page==='islands'||page==='stages')&&voyage.backOverlay()){buttons=[];return}
    if (page === 'boxes') {
      if (chest.blockBack(clock)) { buttons = []; return; }
      chest.reset();
    }
    if (mode === 'end' && (screen.special || screen.activity === 'arena')) return returnToSea();
    if (mode === 'end' && screen.activity === 'island') return returnToMap();
    if (exit) return stay();
    if (page.startsWith('gear') && equipment.dismiss()) {
      buttons = [];
      return;
    }
    if (panels.popup !== null) {
      panels.popup = null;
      buttons = [];
      return;
    }
    const to = history.pop();
    if (to !== undefined) return open(to, false);
    if (mode === 'pause') return act('resume');
    if (page !== 'base') return open('base', false);
    if (mode === 'play') return screen.net || screen.training >= 9 ? leave() : act('pause');
    if (mode === 'lan' && lanStatus === 'cloud') {
      const c = screen.lan.cloud;
      if (c?.confirm) delete c.confirm;
      else if (c?.input != null) delete c.input;
      else act('lan');
      return;
    }
    if (mode === 'lan' && lanStatus === 'leaderboard') return act('lan');
    if (mode !== 'home') return act('home');
  };
  const digit = (key: string) => {
    warning = '';
    if (key === 'Enter') {
      if (room.length !== 6) warning = '请输入六位房间号';
      else act('join', room);
    } else if (key === '清空' || key === 'Delete') room = '';
    else if (key === '删除' || key === 'Backspace') room = room.slice(0, -1);
    else if (/^\d$/.test(key) && room.length < 6) room += key;
  };
  function draw(g: CanvasRenderingContext2D, s: ScreenState, now: number, view?: ScreenFrame) {
    screen = s;
    if(s.islandDirty&&now>=nextSave){nextSave=now+3000;s.saveIsland()}
    const gap = now - clock;
    clock = now;
    edgeInset = view?.edge ?? 0;

    if (mode !== s.mode || (s.mode === 'lan' && s.lan?.status !== lanStatus)) {
      const fromLobby = mode === 'home';
      const fromRooms = mode === 'lan';
      mode = s.mode;showResult=false;skip=false;
      storyRules.reset();
      guideItem=undefined;
      lanStatus = s.lan?.status || '';
      press = null;
      details = false;
      // Preserve the full path, including Settings → Help, across practice and pause.
      if (mode === 'play' && page === 'practice' && (s.fusionPractice || s.lesson >= 0))
        practiceHistory = history.slice();
      if (fromLobby && mode === 'play' && page === 'events' && s.demo10 >= 0)
        eventHistory = history.slice();
      history.length = 0;
      if (mode === 'lan') {
        if (lanStatus === 'menu') room = s.lan?.prefill || '';
        warning = '';
      }
      if (mode !== 'pause') exit = false;
      if (mode === 'home' && albumReturn === 'cups') {
        albumReturn=undefined;
        voyage.init(s);
        open('islands',false);
        history.push('base');
        voyage.album(9);
      } else if (mode === 'home' && albumReturn === 'stamps') {
        albumReturn=undefined;
        album.start(s,1,s.hero,true);
        open('album',false);
        history.push('base');
        const count=stampCount(s.islands.m1.stamps);
        if(stampPreview && count%2){
          album.guardShopReturn();
          open('shop');
          shop.fromAlbum(tideGoods[(count-1)/2],back);
        }
        stampPreview=false;
      } else if(mode==='home' && stageReturn) {
        const {slot,confirm}=stageReturn;
        stageReturn=undefined;
        voyage.visit(s,slot);
        open('stages',false);
        history.push('base','islands');
        if(confirm && !hasTreasureChoice(slot,s.islands.m1.treasure) && s.islands.boxes.length===4 && !s.islands.pending) voyage.proceed(s,true,act,open);
      } else if (mode === 'home' && seaReturn) {
        seaReturn = false;
        voyage.sea.close();
        if (arenaReturn) voyage.sea.showArena();
        arenaReturn = false;
        open('islands', false);
        history.push('base');
      } else if (mode === 'home' && returnSlot >= 0) {
        if (!sail && s.lastWin === 1) voyage.visit(s, returnSlot);
        else voyage.init(s, returnSlot, s.lastWin === 0);
        if (sail) {
          open('islands', false);
          history.push('base');
          if(ceremony){voyage.celebrate(ceremony.gym,ceremony.master);ceremony=undefined}
        } else {
          open('stages', false);
          history.push('base', 'islands');
          if(adjust){adjust=false;open('pick');open('gear0')}
        }
        sail = false;
        returnSlot = -1;
      } else if (mode === 'home' && eventHistory) {
        open('events', false);
        history.push(...eventHistory);
        eventHistory = null;
      } else if (mode === 'home' && practiceHistory) {
        open('practice', false);
        history.push(...practiceHistory);
        practiceHistory = null;
      } else
        open(mode === 'pause' && !exit ? 'settings' : 'base', false);
      if (fromLobby && mode === 'lan' && lanStatus === 'menu') sweep = 1;
      if (fromRooms && mode === 'home') sweep = -1;
    }
    const entering = entered < 0;
    if (entering) entered = now;
    if (lastHero !== s.hero) {
      const delta = (s.hero - lastHero + 6) % 6;
      direction = delta <= 3 ? 1 : -1;
      start = lastHero < 0 ? now - 300 : now;
      lastHero = s.hero;
    }
    const changedLook = lastLook !== selectedLook(s.hero);
    if (changedLook && lastLook >= 0 && start !== now && page === 'pick') {
      start = now - 94;
      direction = 1;
    }
    lastLook = selectedLook(s.hero);
    const slide = s.motionOK ? direction * Math.max(0, 1 - (now - start) / 235) ** 3 : 0;
    g.save();
    const p = new Paint(
      g,
      images,
      press?.inside ? [press.x, press.y] : null,
      now,
      s.motionOK,
      Math.max(0, now - entered),
      view,
    );
    if (mode === 'home' && (page === 'base' || page === 'pick')) {
      const target = page === 'pick' ? 1 : 0;
      if (!p.motion || !present || !pickerAt) {
        picker = target;
        pickerAt = 0;
      } else {
        const step = Math.max(0, now - pickerAt) / 470;
        picker = target ? Math.min(1, picker + step) : Math.max(0, picker - step);
        pickerAt = picker === target ? 0 : now;
      }
      drawLobby(p, s, select, lobbyOpen, slide, present, picker, back, details, () => {
        details = !details;
      },showCollection,page === 'pick');
    } else if(page==='shop'){
      shop.draw(p, s, back, sticker => {
        if (history[history.length - 1] === 'stickers') {
          history.pop();
          open('stickers', false);
        }
        else open('stickers');
        stickers.focus(sticker);
      }, (tide,honor) => {
        if(tide||honor){album.start(s,tide?1:0);open('album')}
        else open('islands');
      });
    } else if (page === 'album') {
      album.draw(p,s,{
        back,
        field: i => {select('hero',i);back()},
        visit: (slot,hero) => {
          if(hero!==undefined)select('hero',hero);
          if(slot<0 || !s.islands.m1.introSeen && !s.islands.cleared[0] && !s.islands.losses[0]) {
            lobbyOpen('islands');return;
          }
          voyage.visit(s,slot);
          open('stages');
        },
        preview: item => {open('shop');shop.fromAlbum(item,back)},
      });
    } else if (page === 'boxes') {
      const reserved = history[history.length - 1] === 'stickers' ? stickers.pendingSticker : undefined;
      const preferred = (reserved === undefined ? -1 : s.islands.boxes.findIndex(box => box.sticker === reserved));
      chest.draw(p, {
        state: s,
        slots: s.islands.boxes.map(box => box.items.length),
        slot: preferred >= 0 && !s.islands.pending ? preferred : nextChestSlot(s.islands),
        tier: s.islands.pending?.items.length ?? 0,
        resume:()=>{
          history.length=0;history.push('base','islands');
          voyage.init(s);open('stages',false);
        },
        open: (index) => {
          const drops = s.takeChest(index);
          if (drops.length) act('cue', 'upgrade');
          return drops.map(({ id, shards }) => ({id,shards,
            name: shards ? '重复 · 碎片 +' + shards : gearName(id),
            color: gradeColors[gearTier(id)],
            icon: (paint, x, y, size) => gearIcon(paint, id, x, y, size),
          }));
        },
        close: back,
      });
    } else if (mode === 'end')
      podium(
        p,
        s,
        (name, value) => {
          if(name==='sea') returnToSea();
          else if(name==='resultDetails'){showResult=!showResult;buttons=[]}
          else if(name==='skipResult'){skip=true;buttons=[]}
          else if(name==='stampAlbum'){stampPreview=true;albumReturn='stamps';act('home')}
          else if(name==='fieldRecruit' && canField(s,Number(value))) {
            act('hero',value);
            returnToMap(true);
          }
          else if(name==='adjust'){adjust=true;returnToMap()}
          else if (name === 'advanceTour') returnToMap(true);
          else if (name === 'map') returnToMap();
          else act(name, value);
        },
        present,showResult,skip,
      );
    else if (mode === 'lan' && s.lan.status === 'cloud') cloudScreen(p, s, act);
    else if (mode === 'lan') roomScreen(p, s, select, room, digit, warning);
    else if (mode === 'error') {
      p.backplate();
      dialog(p, '球场启动失败', '无法显示 3D 球场\n请开启 WebGL 后重试', 8, '返回大厅', () => act('home'));
    } else {
      switch (page) {
        case 'week':
        case 'cups':
        case 'eliteCups':
          passports[page].draw(p,s,back,()=>history[history.length-1]==='islands'?back():lobbyOpen('islands'),id=>{
            if(id<0){open('gear0');return}
            open(('gear'+id%3) as Page);
            equipment.begin(s,id%3,id);
          });
          break;
        case 'gear0':
        case 'gear1':
        case 'gear2':
          equipment.draw(p,s,back,act);
          break;
        case 'islands':
        case 'stages':
          voyage.draw(p, s, page === 'stages', !!press, act, (to, visitHero) => {
            if (to==='album' && visitHero !== undefined) {
              album.start(s,1,visitHero,true);
              album.guardCeremony();
            } else if (to==='album') {
              voyage.album(9);
              return;
            }
            open(to);
          }, back);
          break;
        case 'stickers': {
          const { boxes, pending, m1 } = s.islands;
          const reserved = [...new Set([...boxes, pending].map(box => box?.sticker)
            .filter(id => id !== undefined && !m1.stickers.includes(id)))];
          stickers.draw(p, act, back, () => {
            open('shop');
            shop.openDraw(back);
          }, m1.tickets, reserved, () => open('boxes'));
          break;
        }
        case 'collection':
          courtCollection.draw(p, s, act, back, id => {
            open('shop');
            shop.fromCourt(id, back);
          }, () => open('islands'));
          break;
        case 'rules':
          rules(p, s, act, back);
          break;
        case 'rank':
          ranking(p, s, career, () => (career = !career), back, panels);
          break;
        case 'events':
          events(p, s, back, act, panels);
          break;
        case 'settings':
          settings(p, s, (name, value) => name === 'home' && s.activity === 'arena'
            ? returnToSea() : act(name, value), open, back, panels);
          break;
        case 'profile':
          userProfile.draw(p,s,back,()=>open('stats'));
          break;
        case 'stats':
          stats(p, s, back, act, panels);
          break;
        case 'recordsDetail':
          recordsDetail.draw(p, s, back);
          break;
        case 'help':
          help(p, open, back, panels, s);
          break;
        case 'practice':
          practice(p, s, practicePair, (k) => (practicePair = k), act, open, back, panels);
          break;
        case 'mentor':
          mentorPanel(p, s, mentor, (k) => (mentor = k), back, panels);
          break;
        case 'skills':
          skillPanel(
            p,
            s,
            skill,
            (k) => {
              skill = k;
              act('cue', 'pick');
            },
            back,
            panels,
          );
          break;
        default:
          if (mode === 'play' || mode === 'pause') {
            if (s.phase === 'ready' && s.round === 0 && s.delay > tempo.countdown) versus(p, s);
            else {
              if (s.drilling) drillHUD(p, s, act, leave);
              else if (s.lesson >= 0) coachBar(p, s, act, leave);
              else matchBar(p, s, act, leave);
              if (mode === 'play' && !exit) {
                coachHint(p,s);
                const wasReading=storyRules.active;
                storyRules.draw(p,s);
                if(!wasReading && storyRules.active)press=null;
              }
            }
          } else drawLobby(p,s,act,lobbyOpen,slide,present,0,back,false,undefined,showCollection);
      }
      if (exit)
        dialog(
          p,
          '退出比赛？',
          s.net
            ? s.lan.ranked
              ? '离开本场排位会被判负'
              : '离开后，对手也会结束本场比赛'
            : s.activity === 'arena' ? '退赛算负，暂停可保留当前比分' : '退出后，本场比赛无法继续',
          3,
          '退出比赛',
          () => s.activity === 'arena' ? returnToSea() : act('home'),
          stay,
        );
    }
    if(mode==='home' && !sponsor.busy && ((page==='boxes' && chest.atTray) ||
       ((page==='islands'||page==='stages') && !voyage.overlay))){
      const item=newGear(s);
      if(item!==undefined){
        if(guideItem!==item)press=null;
        guideItem=item;
        gearGuide(p,s,item,finishGuide);
      }
    }
    g.restore();
    if (entering) {
      sweepAge = 0;
      if (transition?.(sweep, s.motionOK, gap)) sweep = 0;
    } else if (sweep) sweepAge = sweepStep(sweepAge, gap);
    if (!s.motionOK || sweepAge >= sweepDuration(sweep)) sweep = 0;
    if (sweep) courtSweep(p, sweep, sweepAge);
    if (press?.button && press.inside && !press.dragged)
      tapPulse(p, press.x, press.y, now - press.at, true);
    if (tapSpark) {
      if (!s.motionOK || now - tapSpark.at >= 240) tapSpark = null;
      else tapPulse(p, tapSpark.x, tapSpark.y, now - tapSpark.at, false);
    }
    buttons = p.targets;
  }

  function pointer(type: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, id: number) {
    if (!screen) return false;
    if(sponsor.busy){press=null;return true}
    const modal = storyRules.active || exit || mode !== 'play' || page !== 'base';
    if (type === 'down') {
      if (press) return modal;
      // A dialog puts its buttons after the blocking scrim, hence reverse order.
      let button: Button | undefined;
      for (let i = buttons.length - 1; i >= 0; i--) {
        if (hitButton(buttons[i], x, y)) {
          button = buttons[i];
          break;
        }
      }
      if (!button && !modal) return false;
      press = {
        at: clock,
        x,
        y,
        id,
        button,
        inside: true,
        pan: guideItem===undefined && !voyage.overlay && (page === 'islands' || page === 'stages') &&
          y > 268 - edgeInset && y < (page === 'stages' ? 945 : 1400) + edgeInset ? y : undefined,
        swipe:
          mode === 'home' &&
          panels.popup === null &&
          (((!button || button.swipeHero) && page === 'base' && y > 323 && y < 1000) ||
            (!button && page === 'pick' && y > 200 && y < 930) ||
            (page === 'stickers' && y >= 775 + .36 * edgeInset && y < 1420 + .36 * edgeInset)),
      };
      return true;
    }
    if (!press || id !== press.id) return modal;
    if (press.pan !== undefined && (press.dragged || Math.abs(press.y - y) > 12)) {
      press.dragged = true;
      if (type === 'move') voyage.drag(page === 'stages', y - press.pan);
      press.pan = y;
      press.button = undefined;
    }
    if (type === 'move') {
      press.inside = !!press.button && hitButton(press.button, x, y);
      return true;
    }
    const touch = press;
    press = null;
    if (type === 'cancel') return true;
    if (touch.swipe && Math.abs(x - touch.x) > Math.max(44, Math.abs(y - touch.y) * 1.3)) {
      if (page === 'stickers') stickers.flip(x < touch.x ? 1 : -1, clock);
      else select('hero', (screen.hero + (x < touch.x ? 1 : 5)) % 6);
    } else if (touch.button && hitButton(touch.button, x, y)) {
      tapSpark = { x, y, at: clock };
      act('cue', 'tap');
      // Do not re-use a modal's targets for a second tap before the next draw.
      if (modal) buttons = [];
      touch.button.tap();
    }
    return true;
  }

  function key(k: string) {
    if (!screen) return false;
    if(sponsor.busy)return true;
    if(storyRules.active){
      if(k==='Enter'||k===' '){press=null;buttons=[];storyRules.confirm(screen)}
      return true;
    }
    if(guideItem!==undefined){
      if(k==='Escape'||k==='Enter'||k===' ')finishGuide(k!=='Escape');
      return true;
    }
    if (k === 'Escape') {
      back();
      return true;
    }
    if (mode === 'lan' && lanStatus === 'cloud') {
      if (!screen.lan.cloud?.confirm) cloudDigit(screen.lan.cloud, k);
      return true;
    }
    if (exit || panels.popup !== null) return true;
    if (page === 'islands' && voyage.introducing) {
      if (k === 'Enter' || k === ' ') {
        buttons = [];
        press = null;
        voyage.nextLine(screen, open);
      }
      return true;
    }
    if (page === 'boxes'||page==='shop'||showResult||((page==='islands'||page==='stages')&&voyage.overlay)) return true;
    if (page === 'islands' || page === 'stages') {
      if (k === 'Enter' || k === ' ') voyage.proceed(screen, page === 'stages', act, open);
      if (k === 'ArrowUp' || k === 'ArrowDown') voyage.wheel(page === 'stages', k === 'ArrowUp' ? 230 : -230);
      return true;
    }
    if (mode === 'play' && page !== 'base') return true;
    if (page === 'stickers') {
      if (k === 'ArrowLeft' || k === 'ArrowRight') stickers.flip(k === 'ArrowLeft' ? -1 : 1, clock);
      if (k === 'Enter') stickers.confirm(act, back);
      return true;
    }
    if (
      mode === 'lan' &&
      lanStatus === 'menu' &&
      (/^[0-9]$/.test(k) || ['Backspace', 'Delete', 'Enter'].includes(k))
    ) {
      digit(k);
      return true;
    }
    if (page === 'skills' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      skill = (skill + (k === 'ArrowLeft' ? 6 : 1)) % 7;
      return true;
    }
    if (
      (page === 'base' || page === 'pick') &&
      (mode === 'home' || (mode === 'lan' && lanStatus === 'menu')) &&
      (k === 'ArrowLeft' || k === 'ArrowRight')
    ) {
      select('hero', (screen.hero + (k === 'ArrowLeft' ? 5 : 1)) % 6);
      return true;
    }
    if (k === 'Enter' || k === ' ') {
      if (mode === 'home' && page === 'base') lobbyOpen('islands');
      else if (mode === 'end' && (screen.special || screen.activity === 'arena')) returnToSea();
      else if (mode === 'end' && screen.activity === 'island' && screen.m1Result &&
        (screen.lastWin === 0 || screen.m1Result.master || screen.islands.boxes.length >= 4))
        returnToMap(screen.lastWin === 0 || screen.m1Result.master);
      else if (page === 'pick') back();
      else if (mode === 'end') act('rematch');
      else if (mode === 'pause') act('resume');
      else return false;
      return true;
    }
    return false;
  }
  return {
    draw,
    pointer,
    key,
    wheel(delta: number) {
      if (guideItem!==undefined||voyage.overlay||page !== 'islands' && page !== 'stages') return false;
      voyage.wheel(page === 'stages', -delta);
      return true;
    },
    get reading(){return storyRules.active && screen?.mode==='play' && screen.activity==='island' && !screen.net},
    get controls() {
      return !storyRules.active && mode === 'play' && page === 'base' && !exit && panels.popup == null;
    },
    get page() {
      return page;
    },
  };
}
