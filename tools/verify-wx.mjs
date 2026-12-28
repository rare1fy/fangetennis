import { looks } from './roster.mjs';
import { jerseyAsset, nativeJersey } from './jerseys.mjs';
import { previewCast } from './preview.mjs';
import sharp from 'sharp';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
// Chromium's dedicated worker provides real WebGL, Canvas2D and PNG decoding,
// without a browser document. Input, storage, audio and the host clock are simulated.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const file = (name, format = 'utf8') => readFileSync(new URL(name, root), format);
const { values } = parseArgs({ options: { out: { type: 'string' }, 'platform-only': { type: 'boolean' } } });
const fromPack = (name, format = 'utf8') =>
  values.out ? readFileSync(join(values.out, name), format) : file('dist-wx/' + name, format);

async function runGame({ code, probe, sprites, packages, legacy = false }) {
  const check = (ok, msg) => {
    if (!ok) throw new Error(msg);
  };
  const verifyHost = () =>
    check(
      typeof window === 'undefined' && typeof document === 'undefined' && typeof localStorage === 'undefined',
      'Expected a DOM-free worker',
    );
  verifyHost();
  let info = {
    windowWidth: 390,
    windowHeight: 844,
    pixelRatio: 1,
    safeArea: { top: 47, bottom: 810 },
    menu: 88,
  };
  const listeners = {},
    store = new Map(),
    decoded = [],
    loaded = new Set();
  let screen,
    frame,
    samples = 0,
    played = 0,
    clock = Date.now();
  const decode = self.atob.bind(self);
  const bytes = (data) => Uint8Array.from(decode(data), (c) => c.charCodeAt(0));
  const importCode = (source) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      importScripts(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  self.GameGlobal = self;
  Date.now = () => clock;
  self.requestAnimationFrame = (callback) => {
    frame = callback;
    return 1;
  };
  self.cancelAnimationFrame = () => {
    frame = undefined;
  };
  const audio = {
    state: 'running',
    get currentTime() {
      return clock / 1000;
    },
    suspend() {
      this.state = 'suspended';
    },
    resume() {
      this.state = 'running';
    },
    close() {
      this.state = 'closed';
    },
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createBuffer(channels, count, rate) {
      check(channels === 1 && count > 0 && rate === 24000, 'Invalid audio format');
      const pcm = new Float32Array(count);
      return { getChannelData: () => pcm };
    },
    createBufferSource() {
      return {
        playbackRate: { value: 1 },
        connect() {},
        stop() {
          this.onended?.();
        },
        start(at) {
          check(Number.isFinite(at) && this.playbackRate.value > 0, 'Bad cue timing or pitch');
          check(
            this.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.001),
            'Empty clip',
          );
          played++;
        },
      };
    },
  };
  self.wx = {
    createCanvas() {
      const c = new OffscreenCanvas(300, 150);
      screen ??= c;
      return c;
    },
    getWindowInfo: () => info,
    getMenuButtonBoundingClientRect: () => ({ bottom: info.menu }),
    getStorageSync: (key) => store.get(key) ?? '',
    setStorageSync: (key, value) => store.set(key, value),
    createWebAudioContext: () => audio,
    base64ToArrayBuffer(data) {
      samples++;
      return bytes(data).buffer;
    },
    loadSubpackage({ name, success }) {
      check(packages[name], 'Unknown subpackage ' + name);
      check(!loaded.has(name), 'Duplicate package request ' + name);
      importCode(packages[name]);
      loaded.add(name);
      success();
    },
    createImage() {
      // OffscreenCanvas can stand in for a drawable native image in the worker.
      const image = new OffscreenCanvas(1, 1);
      Object.defineProperty(image, 'src', {
        set(path) {
          check(sprites[path], 'Unexpected resource ' + path);
          check(!path.includes('/') || loaded.has(path.split('/')[0]), 'Image read before package was ready');
          const work = createImageBitmap(
            new Blob([bytes(sprites[path])], { type: path.endsWith('.jpg') ? 'image/jpeg' : 'image/png' }),
          );
          decoded.push(
            work.then((bitmap) => {
              image.width = bitmap.width;
              image.height = bitmap.height;
              image.getContext('2d').drawImage(bitmap, 0, 0);
              bitmap.close();
              image.onload();
            }),
          );
        },
      });
      return image;
    },
  };
  for (const event of [
    'Hide',
    'Show',
    'WindowResize',
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
  ]) {
    listeners[event] = new Set();
    wx['on' + event] = (cb) => listeners[event].add(cb);
    wx['off' + event] = (cb) => listeners[event].delete(cb);
  }
  const emit = (event, data) => {
    for (const cb of listeners[event]) cb(data);
  };
  function touch(type, x, y, identifier = 0) {
    const width = info.windowWidth,
      height = info.safeArea.bottom - info.menu;
    const scale = Math.min(width / 900, height / 1600);
    const clientX = (x - 450) * scale + width / 2;
    const clientY = (y - 800) * scale + height / 2 + info.menu;
    emit('Touch' + type, {
      changedTouches: [{ identifier, clientX, clientY }],
    });
  }
  const tap = (x, y) => {
    touch('Start', x, y);
    touch('End', x, y);
  };
  const rotate = () => {
    info = {
      windowWidth: 360,
      windowHeight: 680,
      pixelRatio: 1,
      safeArea: { top: 16, bottom: 670 },
      menu: 48,
    };
    emit('WindowResize', info);
  };

  if (legacy) {
    self.WebGL2RenderingContext = undefined;
    self.atob = undefined;
    delete wx.base64ToArrayBuffer;
    OffscreenCanvasRenderingContext2D.prototype.roundRect = undefined;
    OffscreenCanvasRenderingContext2D.prototype.ellipse = undefined;
  }
  // Capture the actual package's room requests without opening a socket.
  let request, clipboard, answer, endpoint;
  const events = {};
  wx.connectSocket = ({ url }) => {
    endpoint = url;
    return {
      onOpen(cb) {
        events.open = cb;
      },
      onMessage(cb) {
        events.message = cb;
      },
      onClose(cb) {
        events.close = cb;
      },
      onError(cb) {
        events.error = cb;
      },
      send({ data }) {
        request = data;
      },
      close() {
        events.close();
      },
    };
  };
  wx.getLaunchOptionsSync = () => ({ query: probe ? { join: '123456' } : {} });
  wx.setClipboardData = ({ data, success }) => {
    clipboard = data;
    success();
  };
  const draws = new Set();
  const print = OffscreenCanvasRenderingContext2D.prototype.fillText;
  OffscreenCanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    draws.add(String(text));
    print.call(this, text, ...rest);
  };
  importCode(code);
  verifyHost();
  if (probe) {
    const api = self.courtProbe;
    const socket = api.openSocket(
      api.roomURL(),
      () => socket.send(api.invitation()),
      (value) => {
        answer = value;
      },
      () => {
        answer = 'closed';
      },
    );
    events.open();
    events.message({ data: 'accepted' });
    check(
      endpoint === 'wss://court.invalid/room' && request === '123456' && answer === 'accepted',
      'Room transport mismatch',
    );
    socket.close();
    check(answer === 'closed', 'Room close callback missing');
    await api.copyURL('https://court.invalid/?join=123456');
    check(clipboard.endsWith('?join=123456'), 'Invitation copy failed');
    const p = self.courtProbe.createPlatform();
    const a = self.courtProbe.createAudio();
    const log = [],
      dimensions = [];
    p.onResize((...args) => dimensions.push(args.join('/')));
    p.onPointer((type, x, y, id) => log.push([type, id, Math.round(x), Math.round(y)].join('/')));
    p.onActive((on) => a.setActive(on));
    check(p.name === 'wx' && screen === p.canvas && p.makeCanvas(64, 64) !== screen, 'Wrong display canvas');
    p.writeStore('k', 'v');
    check(p.readStore('k') === 'v' && p.readStore('missing') === null, 'Storage mismatch');
    // The usable display continues past the 1600-unit design frame.
    touch('Start', 757, 1620);
    touch('End', 757, 1620);
    check(log.join(' ') === 'down/0/757/1620 up/0/757/1620', 'Thumb area below HUD is inactive');
    log.length = 0;
    touch('Start', 40, 100);
    touch('Move', 90, 110);
    touch('Start', 850, 90, 1);
    a.unlock(true);
    a.strike(4, 3, 0.62, {
      x: 1,
      finisher: 2,
      blade: true,
      volleyId: 1,
      united: true,
      mix: 5,
    });
    a.bounce({ tx: 1, tz: 3 });
    a.cue('ready');
    const voices = played;
    check(samples === 39 && voices >= 7, 'Missing sounds');
    emit('Hide');
    touch('End', 40, 100);
    a.cue('win');
    check(played === voices && audio.state === 'suspended', 'Background sound');
    emit('Show');
    a.cue('win');
    check(played > voices && audio.state === 'running', 'Resume did not restore sound');
    touch('Start', 20, 21);
    emit('TouchCancel', { changedTouches: [] });
    touch('Start', 50, 51);
    rotate();
    tap(400, 1100);
    check(
      log.join(' ') ===
        'down/0/40/100 move/0/90/110 down/1/850/90 cancel/0/90/110 cancel/1/850/90 down/0/20/21 cancel/0/20/21 down/0/50/51 cancel/0/50/51 down/0/400/1100 up/0/400/1100',
      log.join(' '),
    );
    check(dimensions[0] === '390/844/88/34' && dimensions.at(-1) === '360/680/48/10', 'Safe area mismatch');
    p.dispose();
    a.dispose();
    check(
      Object.values(listeners).every((set) => set.size === 0),
      'Event listener leak',
    );
    return { test: 'platform', samples, played, socket: 'mock' };
  }

  const bootCount = 7; // splash and six resident sheets
  for (let attempts = 0; attempts < 300; attempts++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (decoded.length === bootCount && frame) break;
  }
  await Promise.all(decoded);
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(loaded.size === 1 && loaded.has('club') && decoded.length === bootCount, 'Unexpected startup load');
  if (!legacy) check(samples === 39, 'Missing inline audio');
  const tick = (n = 1) => {
    while (n--) {
      const draw = frame;
      frame = undefined;
      check(typeof draw === 'function', 'Game loop stopped');
      clock += 50;
      draw(clock);
    }
  };
  const picture = () => {
    const gl = screen.getContext(legacy ? 'webgl' : 'webgl2');
    check(gl && !gl.isContextLost(), 'First canvas did not provide WebGL');
    const pixels = new Uint8Array(screen.width * screen.height * 4);
    gl.readPixels(0, 0, screen.width, screen.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    check(gl.getError() === gl.NO_ERROR, 'WebGL error in package');
    const colors = new Set();
    for (let i = 0; i < pixels.length; i += 388) {
      if (pixels[i + 3]) colors.add(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
    }
    check(colors.size > 128, 'No visible match or lobby');
    return screen.width + 'x' + screen.height;
  };
  tick(13);
  const lobby = picture();
  check(draws.has('赤焰'), 'Missing online match entry');
  check(loaded.size === 2 && loaded.has('blue'), 'Initial lobby should load only the selected outfit');
  tap(157, 1485);
  tick();
  check(draws.has('＋ 创建房间'), 'Online match screen did not open');
  tap(240, 1466);
  tick();
  check(/^wss?:\/\//.test(endpoint), 'No WebSocket room endpoint');
  events.open();
  check(JSON.parse(request).op === 'create', 'Create-room message missing');
  const invite = 'https://court.invalid/?join=123456';
  events.message({ data: JSON.stringify({ code: '123456', url: invite }) });
  tick();
  tap(628, 1475);
  tick();
  check(clipboard === invite, 'Copy invitation failed');
  tap(180, 1450);
  tick();
  tap(280, 1340);
  tick();
  tap(828, 1007);
  tick();
  tap(600, 1480);
  tick();
  tap(814, 76);
  tick();
  const muted = () => JSON.parse(store.get('heat95') || '{}').sound === false;
  touch('Start', 740, 942);
  touch('Cancel', 740, 942);
  tick();
  check(!muted(), 'Cancelled tap changed sound preferences');
  tap(740, 942);
  tick();
  check(muted(), 'Settings tap failed');
  tap(740, 942);
  tick();
  check(!muted(), 'Sound failed to resume');
  tap(450, 1485);
  tick();
  tap(585, 1485);
  tick(2);
  check(store.has('tennis91:rival1'), 'Player select or start failed');
  await Promise.all(decoded);
  check(decoded.length >= bootCount + 1, 'Chosen player did not request the high resolution map');
  check(played > 0, 'Match produced no audio');
  tick(91);
  check(draws.has('开赛！') && draws.has('热身 1/5'), 'Missing first-run warm-up');
  check(!draws.has('压') && !draws.has('挑'), 'Second shot control appeared during play');
  tap(671, 81);
  tick();
  touch('Start', 350, 1100);
  touch('Move', 550, 1040);
  tick(91);
  check(draws.has('开赛！') && draws.has('导师'), 'Actual court HUD did not appear after the intro');
  const match = picture();
  emit('Hide');
  check(audio.state === 'suspended', 'Background audio was not suspended');
  clock += 30000;
  emit('Show');
  tick();
  touch('End', 550, 1040);
  check(audio.state === 'running', 'Audio failed to resume');
  rotate();
  tick();
  const resized = picture();
  check(resized !== match, 'Resize did not reach the display');
  verifyHost();
  return {
    test: legacy ? 'pack-WebGL1' : 'pack-WebGL2',
    lobby,
    match,
    resized,
    sprites: decoded.length,
    loaded: [...loaded],
    played,
  };
}

const probe = await build({
  stdin: {
    contents: `export {createPlatform} from "./src/platform";
      export {createAudio} from "./src/audio";
      export * from "./src/platform/socket";`,
    resolveDir: fileURLToPath(root),
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'courtProbe',
  define: {
    __ROOM_URL__: JSON.stringify('https://court.invalid'),
    'import.meta.env.DEV': 'false',
  },
  loader: { '.wav': 'dataurl', '.png': 'empty' },
});
const runs = [{ probe: true, code: probe.outputFiles[0].text }];
if (!values['platform-only']) {
  assert.equal(JSON.parse(fromPack('project.config.json')).compileType, 'game');
  const config = JSON.parse(fromPack('game.json'));
  assert.equal(config.deviceOrientation, 'portrait');
  const packages = {},
    sprites = {};
  for (const { name, root } of config.subpackages) packages[name] = fromPack(root + 'game.js');
  for (const name of ['splash', ...Object.keys(packages)]) {
    const group = name === 'prize' || name === 'defeat' ? name : 'club';
    const path = name === 'splash' ? name + '.png' : group + '/' + name + '.png';
    sprites[path] = fromPack(path, 'base64');
    const original = file('src/assets/' + name + '.png', null);
    const expected =
      name === 'club' || name === 'blue'
        ? await sharp(original).png({ palette: true, quality: 98, dither: 0.15 }).toBuffer()
        : original;
    assert.ok(expected.toString('base64') === sprites[path], 'Stale image ' + name);
  }
  const records = JSON.parse(file('src/assets/cast.txt'));
  const paths = [];
  for (const id of looks.keys()) {
    const { buffer, extension } = await jerseyAsset(new URL('src/assets/jerseys/' + id + '.png', root));
    const path = nativeJersey(id, extension);
    sprites[path] = fromPack(path, 'base64');
    assert.ok(buffer.toString('base64') === sprites[path], 'Stale jersey ' + id);
    paths[id] = path;
  }
  const previews = await previewCast(records, (_, id) => {
    const group = paths[id].split('/')[0];
    const body = 'GameGlobal.__tennisFull[' + id + ']=' + JSON.stringify(records[id].data) + ';';
    assert.ok(packages[group].includes(body), 'Missing or stale skin ' + id);
    return group;
  });
  assert.ok(
    packages.club.includes('GameGlobal.__tennisCast=' + JSON.stringify(previews) + ';'),
    'Stale previews',
  );
  assert.ok(
    packages.club.includes('GameGlobal.__tennisJerseys=' + JSON.stringify(paths) + ';'),
    'Stale jersey paths',
  );
  const code = fromPack('game.js');
  assert.ok(!code.includes('data:image/png;base64,'), 'Unexpected inline PNG in main package');
  runs.push({ code, sprites, packages }, { code, sprites, packages, legacy: true });
}

const browser = await chromium.launch({
  ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
      console.error(msg.text().slice(0, 700));
    }
  });
  const source =
    'onmessage = event => (' +
    runGame.toString() +
    ')(event.data).then(result => postMessage({result}), err => postMessage({error:err.stack || String(err)}))';
  for (const run of runs) {
    const result = await page.evaluate(
      ({ source, run }) =>
        new Promise((resolve, reject) => {
          const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
          const worker = new Worker(url);
          const timeout = setTimeout(() => finish({ error: 'Worker timeout' }), 120000);
          function finish({ result, error }) {
            clearTimeout(timeout);
            worker.terminate();
            URL.revokeObjectURL(url);
            if (error) reject(new Error(error));
            else resolve(result);
          }
          worker.onmessage = (e) => finish(e.data);
          worker.onerror = (e) => finish({ error: e.message });
          worker.postMessage(run);
        }),
      { source, run },
    );
    assert.deepEqual(errors, []);
    console.log('[wx mock]', result);
  }
} finally {
  await browser.close();
}
