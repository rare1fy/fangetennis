import {setupRewards,sponsor,runOffer} from './platform/rewarded';
import { islandConfig } from './core/islandTour';
import { loadCast } from './platform/loadCast';
import { screenFrame, designFrame, prepareBackdrop } from './ui/backdrop';
import { Paint } from './ui/paint';
import { loadImages } from './platform/images';
import { Match } from './core/match';
import { createPlatform, drawingContext } from './platform';
import { createRenderer } from './present';
import { loadLooks } from './present/looks';
import { createAudio, type MusicTrack } from './audio';
import { createUI } from './ui';
import { browserTransition } from './ui/browserTransition';
import { validSlots, saveStickers } from './core/stickers';
import { drawCourtStickers } from './ui/stickerDisplay';
import { createEffects } from './effects';
import { createPrediction } from './net/prediction';
import { profileClient, requestOnce } from './net/profile';
import { createRooms } from './net/client';

const platform = createPlatform();
loadLooks(platform);
const audio = createAudio();
const game = new Match(platform, audio);
game.applySystemMotion(platform.reducedMotion);
let view = designFrame;
const layered = platform.name === 'web' && !!platform.canvas.parentElement;
const overlay = layered ? document.createElement('canvas') : platform.makeCanvas(900, 1600);
let display: HTMLElement = platform.canvas;
function resetOverlay() {
  g.resetTransform();
  g.clearRect(0, 0, overlay.width, overlay.height);
  g.scale(overlay.width / view.width, overlay.height / view.height);
  g.translate(-view.left, -view.top);
}
function createDisplay() {
  try {
    const result = createRenderer(platform.canvas, overlay, platform.makeCanvas, layered);
    if (layered) {
      // Keep hit testing and safe-area measurement on the original canvas.
      // The shared parent lets page transitions fade both layers together.
      display = document.createElement('div');
      display.style.cssText = 'position:relative;isolation:isolate';
      overlay.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none';
      overlay.setAttribute('role', 'presentation');
      platform.canvas.parentNode!.insertBefore(display, platform.canvas);
      display.append(platform.canvas, overlay);
    }
    return result;
  } catch (error) {
    const ctx = platform.canvas.getContext('2d');

    if (!ctx) throw error;
    return {
      software: false,
      present: undefined,
      islands: undefined,
      prepare: () => true,
      resetPlayers() {},
      resize(w: number, h: number, top: number, bottom: number, left: number, right: number) {
        platform.canvas.width = w;
        platform.canvas.height = h;
      },
      compose() {
        ctx.drawImage(overlay, 0, 0, platform.canvas.width, platform.canvas.height);
      },
      project: () => [0, 0, 1],
      dispose() {},
      render() {
        throw error;
      },
    };
  }
}
const renderer = createDisplay();
const g = drawingContext(overlay, renderer.software);
const prediction = createPrediction();
const rooms = createRooms(game, (g, f) => prediction.receive(g, f, platform.now()));
const profiles = profileClient(game, platform, () => renderer.resetPlayers());
let ticket = 0;
async function ranked(board: boolean) {
  const id = ++ticket;
  rooms.leave();
  profiles.cancel();
  game.reset('lan');
  game.lan = { status: 'connecting', ranked: !board };
  try {
    const secret = await profiles.guest();
    if (ticket !== id) return;
    if (!board) rooms.join(undefined, secret);
    else {
      const data = await requestOnce({ op: 'leaderboard', id: game.hero, secret });
      if (ticket === id && data.leaderboard) game.lan = { status: 'leaderboard', board: data.leaderboard };
    }
  } catch (e) {
    if (ticket === id)
      game.lan = { status: 'error', message: e instanceof Error ? e.message : '无法连接排位服务' };
  }
  wake();
}

let ui: ReturnType<typeof createUI>;
let transition: ReturnType<typeof browserTransition>;
let images: Awaited<ReturnType<typeof loadImages>>;
let drawEffects: ReturnType<typeof createEffects>;
let active = true,
  last = 0,
  failed = false,
  loading = 0,
  dirty = true,
  animateUntil = 0;
const wake = () => {
  dirty = true;
  // Include the last staggered cards and the picker handoff before idling.
  animateUntil = platform.now() + 650;
};
let pausedQuality = '';
setupRewards(platform,wake);
platform.onResize((w, h, top, bottom, left, right) => {
  pausedQuality = '';
  view = screenFrame(w, h, top, bottom, left, right);
  // Cap texture dimensions on tablets and desktop without changing hit coordinates.
  const density = Math.min(1, 2560 / view.width, 2560 / view.height);
  const tw = Math.round(view.width * density),
    th = Math.round(view.height * density);
  if (overlay.width !== tw || overlay.height !== th) {
    overlay.width = tw;
    overlay.height = th;
  }
  renderer.resize(w, h, top, bottom, left, right);
  wake();
});

function act(name: string, value?: number | string) {
  wake();
  switch (name) {
    case 'stickers': {
      const slots = JSON.parse(String(value));
      if (validSlots(slots,game.islands.m1.stickers)) {
        game.stickerSlots = slots;
        saveStickers(game);
      }
      break;
    }
    case 'hideRivalStickers':
      game.hideRivalStickers = !game.hideRivalStickers;
      saveStickers(game);
      break;
    case 'hero':
      if (game.selectHero(Number(value))) game.playCue('pick', game.hero);
      break;
    case 'assist': {
      const slot = game.activitySlot;
      if(game.mode!=='end'||game.activity!=='island'||game.lastWin!==1||game.mentorStage<2||game.islandDirty)return;
      const result = game.m1Result;
      void runOffer(game, 'opener', () =>
        game.mode === 'end' && game.activity === 'island' && game.activitySlot === slot && game.lastWin === 1 &&
        game.m1Result === result && !!result && !!islandConfig(game.islands,slot)
      ).then(ok=>{
        if(!ok)return;
        game.beginActivity('island',slot);
        game.grantIslandOpener();
      });
      break;
    }
    case 'skipDrop':
    case 'skipDropTrial':
      if (game.mode === 'home' && game.islands.boxes.length === 4)
        game.beginActivity('island',Number(value),name === 'skipDropTrial',true);
      break;
    case 'trial':
      game.beginActivity('island', Number(value), true);
      break;
    case 'special':
    case 'arena':
    case 'revenge':
    case 'encounter':
    case 'island':
    case 'journey':
    case 'drill':
    case 'cup':
    case 'daily':
      game.beginActivity(name, Number(value ?? 0));
      break;
    case 'venue':
      game.equip(name, Number(value));
      break;
    case 'length':
      game.selectRules(+value, game.selectedDifficulty);
      break;
    case 'difficulty':
      game.selectRules(game.selectedTarget, +value);
      break;
    case 'skip':
      game.finishLesson();
      break;
    case 'lesson':
    case 'play':
      game.startSolo(name === 'lesson');
      break;
    case 'event':
      game.demo10 = Number(value);
      game.training = -1;
      game.play();
      break;
    case 'practiceSlow':
    case 'practice':
      game.startFusionPractice(Number(value), name === 'practiceSlow');
      break;
    case 'release':
      game.joy = null;
      game.keys = {};
      rooms.move(0, 0, true);
      break;
    case 'pause':
      game.pauseGame();
      break;
    case 'resume':
      game.play(false);
      break;
    case 'home':
      ticket++;
      profiles.cancel();
      rooms.leave();
      game.home();
      break;
    case 'rematch':
      if (game.net && game.lan.ranked) void ranked(false);
      else if (game.net) rooms.again();
      else game.replay();
      break;
    case 'quality':
      if (['高清', '流畅', '自动'].includes(String(value))) {
        for (let j = 0; j < 2 && game.qualityMode !== value; j++) game.changePref('quality');
      }
      break;
    case 'follow':
      if (game.follow !== !!value) game.changePref('follow');
      break;
    case 'pref':
      if (
        value === 'quality' ||
        value === 'follow' ||
        value === 'sound' ||
        value === 'music' ||
        value === 'motion'
      )
        game.changePref(value);
      break;
    case 'cue':
      game.playCue(value, game.hero);
      break;
    case 'leaderboard':
    case 'match':
      void ranked(name === 'leaderboard');
      break;
    case 'cloud':
      ticket++;
      rooms.leave();
      void profiles.open();
      break;
    case 'profile':
      void profiles.open(String(value));
      break;
    case 'claim':
      void profiles.open('claim', String(value));
      break;
    case 'lan':
      ticket++;
      profiles.cancel();
      rooms.menu();
      break;
    case 'join':
      rooms.join(String(value));
      break;
    case 'create':
      rooms.join();
      break;
    case 'copy':
      rooms.copy();
      break;
  }
}

if (platform.name === 'web') {
  platform.canvas.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (ui?.wheel(e.deltaY * (e.deltaMode === 1 ? 24 : 1))) {
        e.preventDefault();
        wake();
      }
    },
    { passive: false },
  );
}
// Read the same intent for simulation, prediction and network packets. A centred
// thumb owns both axes, including zero, until that particular finger lifts.
let moveX = 0, moveZ = 0;
function readDrive() {
  const dx = game.joy?.[2] ?? ((game.keys.ArrowRight || 0) - (game.keys.ArrowLeft || 0));
  const dz = game.joy?.[3] ?? ((game.keys.ArrowDown || 0) - (game.keys.ArrowUp || 0));
  const n = Math.max(1, Math.hypot(dx, dz));
  moveX = dx / n;
  moveZ = dz / n;
}
function syncDrive(released = false) {
  if (!game.net || game.mode !== 'play') return;
  readDrive();
  rooms.move(moveX, moveZ, released && moveX === 0 && moveZ === 0);
}
platform.onPointer((type, x, y, id) => {
  if (!active) return;
  if ((type === 'down' || type === 'up') && !failed) {
    syncMusic();
    audio.unlock();
  }
  if (type === 'down') {
    if (reveal >= 0 && platform.now() - reveal < splashHold) {
      reveal = -1;
      wake();
      return;
    }
    if (failed) {
      load();
      return;
    }
  }
  wake();
  // A finger already steering owns its whole gesture, even if it crosses a menu button.
  if (game.joy?.[4] === id) {
    if (type === 'move') game.steer(x, y);
    if (type === 'up' || type === 'cancel') game.joy = null;
    syncDrive(!game.joy);
    return;
  }
  if (!ui || ui.pointer(type, x, y, id)) return;
  if (type === 'down' && game.mode === 'play' && !game.joy) {
    game.joy = [x, y, 0, 0, id];
    syncDrive();
  }
});
platform.onKey((type, key) => {
  if (!active) return;
  wake();
  if (type === 'down') {
    reveal = -1;
    if (failed) {
      load();
      return;
    }
    syncMusic();
    audio.unlock();
    if (ui?.key(key)) return;
  }
  if (key.startsWith('Arrow')) {
    game.keys[key] = Number(type === 'down');
    if (!game.joy) syncDrive(type === 'up');
  }
});
// Android asks the game to handle each back press first. Only the lobby
// delegates exit to the native double-back prompt. No native APIs exposed to JS.
if (typeof window !== 'undefined' && window.location?.protocol === 'file:') {
  Object.assign(window, {
    heatwaveBack() {
      if (!ui || failed) return false;
      if (game.mode === 'home' && ui.page === 'base' && !sponsor.busy) return false;
      wake();
      ui.key('Escape');
      return true;
    },
  });
}
platform.onActive((on) => {
  pausedQuality = '';
  if (!on) transition?.clear();
  active = on;
  prediction.reset();
  last = 0;
  game.joy = null;
  game.keys = {};
  audio.setActive(on);
  rooms.active(on);
  if (!on) game.pauseGame();
  wake();
});

let startup: CanvasImageSource | undefined;
let startupLogo: CanvasImageSource | undefined;
let reveal = -1;
const splashHold = 780,
  splashFade = 340;

// Size only the illustration to the viewport. Logo and progress remain in safe coordinates.
function drawSunset(art: CanvasImageSource, t: number) {
  const { left, top, width, height } = view;
  const wide = 'width' in art && Number(art.width) > Number(art.height);
  const ratio = wide ? 16 / 9 : 9 / 16;
  const h = (wide ? Math.max(height, width / ratio) : width / ratio) * (1 + 0.012 * Math.min(1, t));
  const w = h * ratio;
  const extra = h - height;
  // Keep both teammates on tall screens. Only extend the sky and the shaded court.
  const y = top - extra * (extra < 0 ? 0.52 : 0.76) - height * (wide ? 0.045 : 0.012);
  const x = left + (width - w) / 2;
  if ('width' in art && 'height' in art) {
    const sw = Number(art.width),
      sh = Number(art.height);
    if (y > top) g.drawImage(art, 0, 0, sw, 1, x, top, w, y - top + 1);
    const gap = top + height - y - h;
    if (gap > 0) {
      g.fillStyle = '#082159';
      g.fillRect(left, y + h - 1, width, gap + 1);
    }
  }
  g.drawImage(art, x, y, w, h);
  if (y + h < top + height) {
    const edge = y + h,
      start = edge - h * 0.095;
    const shade = g.createLinearGradient(0, start, 0, edge);
    shade.addColorStop(0, '#08215900');
    shade.addColorStop(1, '#082159');
    g.fillStyle = shade;
    g.fillRect(left, start, width, edge - start + 1);
  }
}
function paintLoading(t = 0) {
  const p = new Paint(g, {}, null, 0, false, 0, view);
  if (startup) drawSunset(startup, t);
  else p.fillScreen(p.grad(0, 0, 0, 1600, '#06388d', '#ffb285', '#041b50'));
  if (startupLogo) g.drawImage(startupLogo, 284, 122, 395, 203, 135, 55, 630, 324);
  else p.ink('热浪网球', 450, 246, 120);
  p.rect(
    view.left,
    1290,
    view.width,
    view.top + view.height - 1290,
    p.grad(0, 1290, 0, 1600, '#02144300', '#021443d0'),
  );
  p.ink('准备球场  ' + Math.round(loading * 100) + '%', 450, 1450, 42);
  p.panel(134, 1494, 632, 32, 16, '#051c44', '#81c9ff', 3);
  const w = 620 * loading;
  if (w > 0) p.panel(140, 1500, w, 20, 10, p.grad(0, 1500, 0, 1520, '#fffba5', '#ffdf28', '#ff9a0a'));
  if (failed) {
    p.fillScreen('#020b29b2');
    p.box(65, 575, 770, 486, '#195ac6', '#092f80');
    p.ink('资源加载失败', 450, 687, 68);
    p.ink('请检查网络连接后重试', 450, 794, 40);
    p.button(116, 870, 668, 118, '重新加载', () => {}, 'gold', 53);
  }
}
function loadingScreen() {
  resetOverlay();
  paintLoading();
  renderer.compose();
}
let generation = 0;
let loadingDirty = false;
async function load() {
  const token = ++generation;
  failed = false;
  loading = 0;
  loadingScreen();
  try {
    images = await loadImages(
      (n, total, splash, logo) => {
        if (token !== generation) return;
        if (splash) startup = splash;
        if (logo) startupLogo = logo;
        if (!failed && !ui) {
          loading = n / (total + 1);
          loadingDirty = true;
        }
      },
      view.width / view.height >= 0.81,
    );
    await loadCast(images.kits);
    prepareBackdrop(images, platform.makeCanvas);
    drawEffects = createEffects(game, g, images, renderer.project);
    transition = platform.name === 'web' ? browserTransition(display, images) : undefined;
    ui = createUI(
      images,
      act,
      renderer.present
        ? (...args) => {
            renderer.present(...args);
            g.save();
            g.resetTransform();
            g.clearRect(0, 0, overlay.width, overlay.height);
            g.restore();
          }
        : undefined,
      renderer.islands,
      transition?.play,
    );
    loading = 1;
    reveal = startup && game.motionOK ? platform.now() : -1;
    rooms.openInvite();
    // Fetch completion does not imply decoded pixels. Give the browser a
    // head start on the large stall image, without delaying lobby input.
    if (layered && typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => {
        if (active && game.mode === 'home' && ui.page === 'base') {
          const stand = images.shopStand as HTMLImageElement;
          void stand?.decode?.().catch(() => {});
        }
      });
    }
    wake();
  } catch (e) {
    console.error(e);
    failed = true;
    loadingScreen();
  }
}

let previousMode = '',
  lastDraw = -100;
let musicTrack: MusicTrack | null | undefined = undefined,
  musicMuffled = false,
  matchClimax = false;
function syncMusic() {
  let track: MusicTrack | null = null;
  let muffled = false;
  if (game.mode === 'home' || game.mode === 'lan') {
    matchClimax = false;
    track = 'lobby';
  } else if (game.mode === 'play' || game.mode === 'pause') {
    if (game.finalPoint) {
      // Fade the rally track out ahead of the win/loss fanfare and announcer callout.
      matchClimax = false;
      track = null;
    } else {
      const bossStage = game.activity === 'island' && game.activitySlot % 10 === 9;
      if (game.round === 0 && game.score[0] === 0 && game.score[1] === 0 && !bossStage) matchClimax = false;
      const intense =
        game.training < 0 &&
        game.lesson < 0 &&
        !game.drilling &&
        (bossStage || game.matchPoint() || game.eventId === 4 || game.ignition() >= 2);
      if (intense) matchClimax = true;
      track = matchClimax ? 'climax' : 'battle';
      muffled = game.mode === 'pause';
    }
  } else {
    matchClimax = false;
  }
  if (track !== musicTrack || muffled !== musicMuffled) {
    musicTrack = track;
    musicMuffled = muffled;
    audio.setMusic(track, muffled);
  }
}
let warming = false,
  warmed = false;
function selectingMatch() {
  if (!active) return false;
  if (game.mode === 'lan') return game.lan.status === 'menu' || game.lan.status === 'waiting';
  return game.mode === 'home' &&
    (ui?.page === 'stages' || ui?.page === 'practice' || ui?.page === 'rules');
}
function prepareCourt() {
  warming = false;
  if (warmed || !selectingMatch()) return;
  try {
    warmed = renderer.prepare(game);
  } catch (error) {
    // A failed speculative preparation must not prevent normal entry.
    warmed = true;
    console.warn(error);
  }
}
function frame(now: number) {
  platform.raf(frame);
  if (!active) return;
  if (!ui) {
    if (loadingDirty && !failed) {
      loadingDirty = false;
      loadingScreen();
    }
    return;
  }
  const elapsed = last ? Math.max(0, now - last) : 16;
  last = now;
  if (game.mode === 'home' && previousMode === 'home' && !dirty && transition?.yieldFrame(elapsed)) return;
  if (
    game.mode !== 'play' &&
    !dirty &&
    previousMode === game.mode &&
    now > animateUntil &&
    now - lastDraw < 31
  )
    return;
  lastDraw = now;
  dirty = false;
  if (previousMode !== game.mode) {
    pausedQuality = '';
    if (game.mode !== 'play') prediction.reset();
  }
  syncMusic();
  previousMode = game.mode;
  resetOverlay();
  try {
    if (game.mode === 'play') {
      warmed = true;
      readDrive();
      if (game.net) rooms.move(moveX, moveZ);
      // Follow the same positions used by the renderer and the ball overlay.
      const displayed = game.net ? prediction.sample(game, moveX, moveZ, platform.now()) : game;
      if (!ui.reading) game.frame(elapsed / 1000, moveX, moveZ, displayed);
      if (game.mode === 'play') {
        renderer.render(displayed, moveX, moveZ, elapsed);
        g.save();
        drawEffects(moveX, moveZ, view, displayed);
        g.restore();
      }
    }
    if (game.mode === 'pause') {
      // The browser retains the last displayed WebGL scene independently
      // of the pause menu. Redraw only if the view or quality changed.
      const quality = game.qualityMode + game.follow + game.motionOK;
      if (!layered || pausedQuality !== quality) {
        renderer.render(game, 0, 0, 0);
        pausedQuality = quality;
      }
    }
    if (reveal >= 0 && startup && game.mode === 'home' && ui.page === 'base') {
      const elapsed = Math.max(0, now - reveal);
      const fade = Math.min(1, Math.max(0, (elapsed - splashHold) / splashFade));
      if (fade > 0) ui.draw(g, game, now, view);
      g.save();
      g.globalAlpha = 1 - fade;
      paintLoading(elapsed / (splashHold + splashFade));
      g.restore();
      if (fade === 1) reveal = -1;
    } else {
      reveal = -1;
      ui.draw(g, game, now, view);
    }
    if (ui.reading && (game.joy || moveX || moveZ)) {
      game.joy = null;
      game.keys = {};
      moveX = moveZ = 0;
    }
    if (ui.controls || game.mode === 'end') {
      game.stickerSequence.tick(game, Math.min(0.125, elapsed / 1000));
      drawCourtStickers(g, game, images, renderer.project, view);
    }
    renderer.compose();
    // Start only when the player opens a match selection screen. The arena
    // and the selected athlete are built on different frames.
    if (!warmed && !warming && selectingMatch()) {
      warming = true;
      if (typeof requestIdleCallback === 'function') requestIdleCallback(prepareCourt, { timeout: 350 });
      else setTimeout(prepareCourt, 16);
    }
  } catch (e) {
    console.error(e);
    if (game.mode === 'error') return;
    rooms.leave();
    game.reset('error');
  }
}
load();
platform.raf(frame);

if (import.meta.env.DEV) {
  // Local preview and automated browser checks only. This branch is stripped in both release bundles.
  Object.assign(globalThis, { tennis: game });
  import.meta.hot?.dispose(() => {
    transition?.clear();
    active = false;
    rooms.leave();
    audio.dispose();
    platform.dispose();
    renderer.dispose();
    if (display !== platform.canvas) display.replaceWith(platform.canvas);
  });
}
