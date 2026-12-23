import { loadCast } from './platform/loadCast';
import { screenFrame, designFrame, prepareBackdrop } from './ui/backdrop';
import { Paint } from './ui/paint';
import { loadImages } from './platform/images';
import { Match } from './core/match';
import { isShot } from './core/data';
import { createPlatform } from './platform';
import { createRenderer } from './present';
import { loadLooks, setLook } from './present/looks';
import { createAudio } from './audio';
import { createUI } from './ui';
import { createEffects } from './effects';
import { createRooms } from './net/client';

const platform = createPlatform();
loadLooks(platform);
const audio = createAudio();
const game = new Match(platform, audio);
game.applySystemMotion(platform.reducedMotion);
const overlay = platform.makeCanvas(900, 1600);
const g = overlay.getContext('2d')!;
let view = designFrame;
function resetOverlay() {
  g.resetTransform();
  g.clearRect(0, 0, overlay.width, overlay.height);
  g.scale(overlay.width / view.width, overlay.height / view.height);
  g.translate(-view.left, -view.top);
}
function createDisplay() {
  try {
    return createRenderer(platform.canvas, overlay, platform.makeCanvas);
  } catch (error) {
    const ctx = platform.canvas.getContext('2d');

    if (!ctx) throw error;
    return {
      present: undefined,
      resetPlayers() {},
      resize(w: number, h: number, top: number, bottom: number) {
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
const rooms = createRooms(game);
let ui: ReturnType<typeof createUI>;
let drawEffects: ReturnType<typeof createEffects>;
let active = true,
  last = 0,
  failed = false,
  loading = 0,
  dirty = true,
  animateUntil = 0;
const wake = () => {
  dirty = true;
  animateUntil = platform.now() + 360;
};
platform.onResize((w, h, top, bottom) => {
  view = screenFrame(w, h, top, bottom);
  // Cap texture dimensions on tablets and desktop without changing hit coordinates.
  const density = Math.min(1, 2560 / view.width, 2560 / view.height);
  const tw = Math.round(view.width * density),
    th = Math.round(view.height * density);
  if (overlay.width !== tw || overlay.height !== th) {
    overlay.width = tw;
    overlay.height = th;
  }
  renderer.resize(w, h, top, bottom);
  wake();
});

function act(name: string, value?: number | string) {
  wake();
  switch (name) {
    case 'look':
      if (setLook(platform, game.hero, Number(value))) {
        renderer.resetPlayers();
        game.playCue('pick', game.hero);
      }
      break;
    case 'hero':
      game.hero = Number(value);
      game.playCue('pick', game.hero);
      break;
    case 'play':
      game.training = -1;
      game.demo10 = -1;
      game.play();
      break;
    case 'event':
      game.demo10 = Number(value);
      game.training = -1;
      game.play();
      break;
    case 'practice':
      if (isShot(+value) && +value < game.upgrades.length) {
        game.demo10 = -1;
        game.training = +value;
        game.play();
      }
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
      rooms.leave();
      game.home();
      break;
    case 'rematch':
      if (game.net) rooms.again();
      else game.play();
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
      if (value === 'quality' || value === 'follow' || value === 'sound' || value === 'motion')
        game.changePref(value);
      break;
    case 'cue':
      game.playCue(value, game.hero);
      break;
    case 'lan':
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

platform.onPointer((type, x, y, id) => {
  if (!active) return;
  if (type === 'down') {
    if (!failed) audio.unlock(game.mode === 'home' || game.mode === 'lan');
    if (reveal >= 0 && platform.now() - reveal < 280) {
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
    return;
  }
  if (!ui || ui.pointer(type, x, y, id)) return;
  if (type === 'down' && game.mode === 'play' && !game.joy) game.joy = [x, y, 0, 0, id];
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
    audio.unlock(game.mode === 'home' || game.mode === 'lan');
    if (ui?.key(key)) return;
  }
  if (key.startsWith('Arrow')) game.keys[key] = Number(type === 'down');
});
platform.onActive((on) => {
  active = on;
  last = 0;
  game.joy = null;
  game.keys = {};
  audio.setActive(on);
  rooms.active(on);
  if (!on) game.pauseGame();
  wake();
});

let startup: CanvasImageSource | undefined;
let reveal = -1;
function paintLoading(t = 0) {
  const d = 42 * t * t;
  const p = new Paint(g, {}, null, 0, false, 0, view);
  if (!startup) p.fillScreen(p.grad(0, 0, 0, 1600, '#0756eb', '#13ceff', '#005ace'));
  if (startup) {
    const { left, top, width, height } = view;
    const scale = Math.max(width / 900, height / 1600) + d / 450;
    g.drawImage(
      startup,
      left + width / 2 - 450 * scale,
      top + height / 2 - 800 * scale,
      900 * scale,
      1600 * scale,
    );
  } else p.ink('热浪网球', 450, 690, 118);
  p.panel(94, 1460, 712, 58, 22, '#142e62', '#020b1d', 8);
  const w = 690 * loading;
  if (w > 0) p.panel(105, 1470, w, 38, 15, p.grad(0, 1470, 0, 1508, '#fff68a', '#ffd800', '#ff9100'));
  p.ink('准备球场  ' + Math.round(loading * 100) + '%', 450, 1412, 46);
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
async function load() {
  const token = ++generation;
  failed = false;
  loading = 0;
  loadingScreen();
  try {
    const images = await loadImages((n, total, splash) => {
      if (token !== generation) return;
      if (splash) startup = splash;
      if (!failed && !ui) {
        loading = n / total;
        loadingScreen();
      }
    });
    await loadCast(images.kits);
    prepareBackdrop(images, platform.makeCanvas);
    drawEffects = createEffects(game, g, images, renderer.project);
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
    );
    reveal = startup && game.motionOK ? platform.now() : -1;
    rooms.openInvite();
    wake();
  } catch (e) {
    console.error(e);
    failed = true;
    loadingScreen();
  }
}

let previousMode = '',
  lastDraw = -100;
function frame(now: number) {
  platform.raf(frame);
  if (!active || !ui) return;
  const elapsed = last ? Math.max(0, now - last) : 16;
  last = now;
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
  if (previousMode !== game.mode) audio.setLobby(game.mode === 'home' || game.mode === 'lan');
  previousMode = game.mode;
  resetOverlay();
  try {
    if (game.mode === 'play') {
      const dx = game.joy?.[2] ?? (game.keys.ArrowRight || 0) - (game.keys.ArrowLeft || 0);
      const dz = game.joy?.[3] ?? (game.keys.ArrowDown || 0) - (game.keys.ArrowUp || 0);
      const n = Math.max(1, Math.hypot(dx, dz));
      if (game.net) rooms.move(dx / n, dz / n);
      game.frame(elapsed / 1000, dx / n, dz / n);
      if (game.mode === 'play') {
        renderer.render(game, dx / n, dz / n, elapsed);
        g.save();
        drawEffects(dx / n, dz / n, view);
        g.restore();
      }
    }
    if (game.mode === 'pause') renderer.render(game, 0, 0, 0);
    if (reveal >= 0 && startup && game.mode === 'home' && ui.page === 'base') {
      const t = Math.min(1, Math.max(0, (now - reveal) / 454));
      if (t >= 0.61) ui.draw(g, game, now, view);
      g.save();
      g.globalAlpha = Math.min(1, (1 - t) / 0.39);
      paintLoading(t);
      g.restore();
      if (t === 1) reveal = -1;
    } else {
      reveal = -1;
      ui.draw(g, game, now, view);
    }
    renderer.compose();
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
    rooms.leave();
    audio.dispose();
    platform.dispose();
    renderer.dispose();
  });
}
