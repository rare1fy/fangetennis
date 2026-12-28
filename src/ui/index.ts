import { cloudScreen, cloudDigit } from './cloud';
import { clubhouse, collection, drillHUD, drills, journey } from './circuit';
import { rules, coachBar, shotFeedback } from './rules';
import { tempo } from '../core/tempo';
import { choices, selectedLook } from '../present/looks';
import type { PresentPlayer } from '../present/showcase';
import type { ScreenFrame } from './backdrop';
import { inside, Paint } from './paint';
import { selectPlayer, drawLobby } from './lobby';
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
import { matchBar, versus, podium } from './match';
import { dialog, roomScreen } from './rooms';
import type { Button, Command, Images, Page, ScreenState } from './types';

export type { ScreenState } from './types';
type Capture = {
  x: number;
  y: number;
  id: number;
  button?: Button;
  swipe: boolean;
  inside: boolean;
};

export function createUI(images: Images, act: Command, present?: PresentPlayer) {
  let screen: ScreenState;

  let mode = '',
    lanStatus = '',
    page: Page = 'base',
    entered = -1,
    exit = false,
    returnToPractice = false;
  const history: Page[] = [];
  let details = false,
    career = false,
    skill = 0,
    mentor = -1,
    shot = 9,
    room = '',
    warning = '';
  let lastLook = -1,
    lastHero = -1,
    start = 0,
    direction = 1;
  let tapSpark: { x: number; y: number; at: number } | null = null,
    clock = 0;
  let buttons: Button[] = [],
    press: Capture | null = null;
  function open(to: Page, push = true) {
    if (push && page !== to) history.push(page);
    if (to === 'skills') skill = 0;
    if (to === 'mentor') mentor = -1;
    if (to === 'rank') career = false;
    if (to === 'pick') details = false;
    page = to;
    buttons = [];
    press = null;
    entered = -1;
    panels.popup = null;
  }
  const panels = createPanelState(open, () => act('resume'));
  function showMentor() {
    if (!screen.net) act('pause');
    else act('release');
    open('mentor', false);
  }
  function stay() {
    exit = false;
    buttons = [];
    if (mode === 'pause') act('resume');
  }
  function leave() {
    if (screen.training >= 9) {
      returnToPractice = true;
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
    if (exit) return stay();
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
    clock = now;

    if (mode !== s.mode || (s.mode === 'lan' && s.lan?.status !== lanStatus)) {
      mode = s.mode;
      lanStatus = s.lan?.status || '';
      press = null;
      details = false;
      history.length = 0;
      if (mode === 'lan') {
        if (lanStatus === 'menu') room = s.lan?.prefill || '';
        warning = '';
      }
      if (mode !== 'pause') exit = false;
      if (mode === 'home' && returnToPractice) {
        open('practice');
        history.splice(0, history.length, 'base');
        returnToPractice = false;
      } else if (mode !== 'pause' || page !== 'mentor')
        open(mode === 'pause' && !exit ? 'settings' : 'base', false);
    }
    if (entered < 0) entered = now;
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
    const changing =
      s.motionOK && p.elapsed < 205 && (mode === 'home' || mode === 'lan' || mode === 'pause') && !exit;
    if (changing && !(mode === 'home' && (page === 'base' || page === 'pick'))) {
      const f = 1 - p.elapsed / 205;
      g.translate(450, 800);
      const scale = 1 + 0.049 * f * f;
      g.scale(scale, scale);
      g.translate(-450, -800);
    }
    if (mode === 'end') podium(p, s, act, present);
    else if (mode === 'lan' && s.lan.status === 'cloud') cloudScreen(p, s, act);
    else if (mode === 'lan') roomScreen(p, s, act, room, digit, warning);
    else if (mode === 'error') {
      p.backplate();
      dialog(p, '球场启动失败', '无法显示 3D 球场\n请开启 WebGL 后重试', 8, '返回大厅', () => act('home'));
    } else {
      switch (page) {
        case 'clubhouse':
          clubhouse(p, s, act, open, back);
          break;
        case 'collection':
          collection(p, s, act, back);
          break;
        case 'journey':
          journey(p, s, act, back);
          break;
        case 'drills':
          drills(p, s, act, back);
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
          settings(p, s, act, open, back, panels);
          break;
        case 'stats':
          stats(p, s, back, act, panels);
          break;
        case 'help':
          help(p, open, back, panels, s);
          break;
        case 'practice':
          practice(p, s, shot, (k) => (shot = k), act, back, panels);
          break;
        case 'mentor':
          mentorPanel(p, s, mentor, (k) => (mentor = k), back, panels);
          break;
        case 'pick':
          selectPlayer(p, s, act, open, back, details, () => (details = !details), slide, present);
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
              else {
                matchBar(p, s, act, showMentor, leave);
                if (mode === 'play') shotFeedback(p, s);
              }
            }
          } else drawLobby(p, s, act, open, slide, present);
      }
      if (exit)
        dialog(
          p,
          '退出比赛？',
          s.net
            ? s.lan.ranked
              ? '离开本场排位会被判负'
              : '离开后，对手也会结束本场比赛'
            : '退出后，本场比赛无法继续',
          3,
          '退出比赛',
          () => act('home'),
          stay,
        );
    }
    g.restore();
    if (s.motionOK && tapSpark) {
      const u = Math.min(1, Math.max(0, (now - tapSpark.at) / 232));
      if (u === 1) tapSpark = null;
      else {
        g.save();
        g.translate(tapSpark.x, tapSpark.y);
        g.globalAlpha = (1 - u) ** 2;
        p.circle(0, 0, 18 + u * 70, '#ffffff19', '#ffffc9', 5);
        for (let n = 0; n < 6; n++) {
          g.rotate(Math.PI / 3);
          p.shape(
            [
              [37 + u * 65, -4],
              [60 + u * 70, 0],
              [37 + u * 65, 4],
            ],
            '#ffef74',
          );
        }
        g.restore();
      }
    }
    buttons = p.targets;
  }

  function pointer(type: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, id: number) {
    if (!screen) return false;
    const modal = exit || mode !== 'play' || page !== 'base';
    if (type === 'down') {
      if (press) return modal;
      // A dialog puts its buttons after the blocking scrim, hence reverse order.
      let button: Button | undefined;
      for (let i = buttons.length - 1; i >= 0; i--) {
        if (inside(buttons[i], x, y)) {
          button = buttons[i];
          break;
        }
      }
      if (!button && !modal) return false;
      press = {
        x,
        y,
        id,
        button,
        inside: true,
        swipe:
          mode === 'home' &&
          panels.popup === null &&
          ((page === 'base' && y > 330 && y < 1250) || (page === 'pick' && y > 200 && y < 930)),
      };
      return true;
    }
    if (!press || id !== press.id) return modal;
    if (type === 'move') {
      press.inside = !!press.button && inside(press.button, x, y);
      return true;
    }
    const touch = press;
    press = null;
    if (type === 'cancel') return true;
    if (touch.swipe && Math.abs(x - touch.x) > Math.max(44, Math.abs(y - touch.y) * 1.3)) {
      act('hero', (screen.hero + (x < touch.x ? 1 : 5)) % 6);
    } else if (touch.button && inside(touch.button, x, y)) {
      tapSpark = { x, y, at: clock };
      act('cue', 'tap');
      touch.button.tap();
    }
    return true;
  }

  function key(k: string) {
    if (!screen) return false;
    if (k === 'Escape') {
      back();
      return true;
    }
    if (mode === 'lan' && lanStatus === 'cloud') {
      if (!screen.lan.cloud?.confirm) cloudDigit(screen.lan.cloud, k);
      return true;
    }
    if (exit || panels.popup !== null) return true;
    if (mode === 'play' && page !== 'base') return true;
    if (page === 'pick' && (k === 'q' || k === 'Q' || k === 'e' || k === 'E')) {
      const i = screen.hero,
        looks = choices(i),
        n = looks.length;
      if (n < 2) return true;
      const index = looks.indexOf(selectedLook(i));
      act('look', looks[(index + (k.toLowerCase() === 'q' ? n - 1 : 1)) % n]);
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
      act('hero', (screen.hero + (k === 'ArrowLeft' ? 5 : 1)) % 6);
      return true;
    }
    if (k === 'Enter' || k === ' ') {
      if (mode === 'home' && page === 'base') act('play');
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
    get controls() {
      return mode === 'play' && page === 'base' && !exit && panels.popup == null;
    },
    get page() {
      return page;
    },
  };
}
