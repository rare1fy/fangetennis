// node qa/m3-render.mjs reference --snapshot    (run before the first edit)
// node qa/m3-render.mjs optimized
// node qa/m3-render.mjs repeat --base             (replay preserved sources)
// The instrumentation exists only on the isolated loopback Vite server.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'vite';
import { mkdir, writeFile, cp, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { createServer as roomServer } from 'node:http';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { recordStalls } from './m3-long.mjs';
const trace = process.argv.includes('--trace');

const label = process.argv[2] || 'current';
assert.match(label, /^[a-z0-9_-]+$/i);
const folder = resolve('qa-output/m3/render'),
  out = resolve(folder, label);
const snapshot = process.argv.includes('--snapshot');
const root = snapshot || process.argv.includes('--base') ? resolve(folder, 'base') : process.cwd();
await mkdir(out, { recursive: true });
if (snapshot) {
  await mkdir(root);
  await cp('src', resolve(root, 'src'), { recursive: true });
  await copyFile('index.html', resolve(root, 'index.html'));
}
const port = Number(process.env.QA_PORT || 5487);
const software = process.argv.includes('--software');
const cold = process.argv.includes('--cold');
const server = await createServer({
  root,
  configFile: resolve('vite.config.ts'),
  cacheDir: resolve(folder, 'cache', label),
  define: { __ROOM_URL__: JSON.stringify('ws://127.0.0.1:' + (port + 10) + '/room') },
  optimizeDeps: { entries: ['index.html'] },
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    watch: { ignored: ['**/src/**', '**/qa-output/**'] },
    fs: { allow: [process.cwd()] },
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
  },
  plugins: [
    {
      name: 'court-render-benchmark',
      enforce: 'pre',
      transform(code, id) {
        const inject = (target, before, after = '') => {
          assert(code.includes(target), 'Missing QA probe ' + target);
          code = code.replace(target, before + target + after);
        };
        if (id.endsWith('/src/main.ts')) {
          if (trace) inject('platform.raf(frame);', 'const beginQA=performance.now();');
          inject('readDrive();\n      if (game.net)', 'window.qaDrive?.();');
          inject(
            'renderer.render(displayed, moveX, moveZ, elapsed);',
            'window.stat={ts:performance.now(),gap:elapsed,phase:game.phase,turn:game.turns,guest:!!game.ball.combo,visible:document.visibilityState};',
            'window.stat.beforeFX=performance.now();',
          );
          inject('drawEffects(moveX, moveZ, view, displayed);', '', 'window.stat.afterFX=performance.now();');
          inject(
            'renderer.compose();\n    // Start',
            'if(window.stat?.afterFX){window.stat.end=performance.now();window.framesQA?.push(window.stat);window.stat=null;}',
          );
          if (process.argv.includes('--pressure')) {
            code = code.replace(
              'renderer.render(displayed, moveX, moveZ, elapsed);',
              'renderer.render(displayed,moveX,moveZ,window.pressure && game.phase==="live" ? 29 : elapsed);',
            );
          }
          if (trace) {
            code = code.replace(
              'window.stat.beforeFX=',
              'Object.assign(window.stat,{beginQA,enter:now,clock:game.time,fin:game.ball.finisher,element:game.ball.element,mix:game.ball.mix,split:game.ball.split,flash:game.ball.flashAt,event:game.eventId,hit:game.hitstop,age:game.ball.age});window.stat.beforeFX=',
            );
            code = code.replace(
              'window.stat.end=performance.now();',
              'window.stat.end=performance.now();window.sentQA=window.stat;',
            );
            code = code.replace(
              'renderer.compose();\n    // Start',
              'renderer.compose();if(window.sentQA)window.sentQA.composed=performance.now();\n    // Start',
            );
          }
          return code + '\nwindow.renderQA=()=>ui&&reveal<0&&{game,rooms,renderer,view,images,ui};';
        }
        if (id.endsWith('/src/ui/index.ts') && process.argv.includes('--art')) {
          return code.replace('Math.max(0, now - entered),', 'window.qaTime ?? Math.max(0, now - entered),');
        }
        if (trace && id.endsWith('/src/effects/index.ts')) {
          // QA_CASE=control,normal compares the cold path to prewarmed frames.
          // card,flash and clip,image are separate diagnostic exclusions.
          code = code.replace(
            'prepareCutIn(images, view);',
            'if(window.caseQA==="normal")prepareCutIn(images,view);',
          );
          code = code.replace(
            'ultimateCard(game, g, images, view);',
            'if(window.caseQA!=="card") ultimateCard(game, g, images, view);',
          );
          code = code.replace(
            'actionPulse(game, g, view, x, y);',
            'if(window.caseQA!=="flash") actionPulse(game, g, view, x, y);',
          );
          return code.replace(
            'if (game.motionOK && game.focus && game.phase',
            'if (window.caseQA!=="flash" && game.motionOK && game.focus && game.phase',
          );
        }
        if (trace && id.endsWith('/src/effects/presentation.ts')) {
          return code
            .replaceAll('g.clip();', 'if(window.caseQA!=="clip")g.clip();')
            .replace('g.drawImage(image,', 'if(window.caseQA!=="image")g.drawImage(image,')
            .replace('g.transform(1, -0.049,', 'if(window.caseQA!=="shear")g.transform(1, -0.049,');
        }
        if (id.endsWith('/src/present/eventsPose.ts') && process.argv.includes('--art')) {
          return code.replace(
            'seat.previous = p;',
            'if(!side)window.poseQA={k,t,relative,action};seat.previous = p;',
          );
        }
        if (id.endsWith('/src/present/court.ts')) {
          inject(
            'models.forEach((m) => (m.visible = false));',
            'if(window.stat)window.stat.beforeRig=performance.now();',
          );
          inject('clay.finish();', 'if(window.stat)window.stat.afterRig=performance.now();');
          inject(
            'drawCourt(scene, camera);',
            'if(window.stat)window.stat.submit=performance.now();',
            'if(window.stat)Object.assign(window.stat,{sent:performance.now(),programs:renderer.info.programs.length,shadows:renderer.shadowMap.autoUpdate,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,compact,w:renderer.domElement.width,h:renderer.domElement.height});',
          );
          return code;
        }
      },
    },
  ],
});
const file = resolve(out, 'room.cjs');
await build({
  entryPoints: ['server/rooms.ts'],
  outfile: file,
  platform: 'node',
  format: 'cjs',
  bundle: true,
  external: ['ws'],
});
const http = roomServer();
const detach = createRequire(import.meta.url)(file).attachRooms(http, '');
http.listen(port + 10, '127.0.0.1');
const browsers = [],
  errors = [],
  report = { clients: [], tests: {} };
const round = (n) => Math.round(n * 1000) / 1000;
function summary(data) {
  const s = {
    frames: data.length,
    live: data.filter((o) => o.phase === 'live').length,
    combos: data.filter((o) => o.guest).length,
    turns: Math.max(...data.map((o) => o.turn)),
    hidden: data.filter((o) => o.visible !== 'visible').length,
    slow33: data.filter((o) => o.gap > 34).length,
    slow50: data.filter((o) => o.gap > 50.1).length,
    resolutions: [...new Set(data.map((o) => o.w + 'x' + o.h + ' ' + (o.compact ? 'compact' : 'full')))],
  };
  for (const [key, fn] of Object.entries({
    gap: (o) => o.gap,
    scene: (o) => o.beforeRig - o.ts,
    actors: (o) => o.afterRig - o.beforeRig,
    extra: (o) => o.submit - o.afterRig,
    submit: (o) => o.sent - o.submit,
    fx: (o) => o.afterFX - o.beforeFX,
    hud: (o) => o.end - o.afterFX,
    total: (o) => o.end - o.ts,
    calls: (o) => o.calls,
    triangles: (o) => o.tris,
  })) {
    const xs = data.map(fn).sort((a, b) => a - b);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    s[key] = {
      mean: round(mean),
      p50: round(xs[Math.floor(xs.length * 0.5)]),
      p95: round(xs[Math.floor(xs.length * 0.95)]),
      max: round(xs.at(-1)),
    };
    if (key === 'gap') s.fps = round(1000 / mean);
  }
  return s;
}
async function client(i) {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: process.argv.includes('--headless'),
    args: [
      ...(software
        ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
        : ['--ignore-gpu-blocklist', '--enable-gpu']),
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--disable-features=CalculateNativeWinOcclusion',
      '--window-size=500,940',
      '--window-position=' + (i * 525 + 20) + ',40',
    ],
  });
  browsers.push(browser);
  const page = await browser.newPage({
    viewport: { width: 360, height: i ? 800 : 640 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  page.on('pageerror', (e) => {
    if (errors.length < 6) {
      errors.push(e.message.slice(0, 300));
      console.error(errors.at(-1));
    }
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && errors.length < 6) {
      errors.push(m.text().slice(0, 300));
      console.error(errors.at(-1));
    }
  });
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit' });
  await page.waitForFunction(() => !!window.renderQA?.(), null, { timeout: 25000, polling: 200 });
  const metadata = await page.evaluate((software) => {
    const { game: g, renderer } = window.renderQA();
    g.music = g.sound = false;
    g.qualityMode = software ? '自动' : '高清';
    const gl = [...document.querySelectorAll('canvas')]
      .map((c) => c.getContext('webgl2') || c.getContext('webgl'))
      .find(Boolean);
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    window.qaDrive = () => {
      const p = g.ball;
      const x = (p.to ? 0 : p.tx) - g.x,
        z = (p.to ? 9 : p.tz) - g.z;
      const d = Math.max(0.8, Math.hypot(x, z));
      g.joy = [438, 1295, x / d, z / d, 8];
    };
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'privacy',
      software: renderer.software,
      visible: document.visibilityState,
      rect: [screenX, screenY, outerWidth, outerHeight],
      viewport: [innerWidth, innerHeight],
      isolated: crossOriginIsolated,
    };
  }, software);
  const cdp = await page.context().newCDPSession(page);
  if (trace) {
    metadata.test = (process.env.QA_CASE || '').split(',')[i] || 'normal';
    await page.evaluate((test) => {
      window.caseQA = test;
    }, metadata.test);
  }
  const { windowId } = await cdp.send('Browser.getWindowForTarget');
  if (!process.argv.includes('--headless'))
    await cdp.send('Browser.setWindowBounds', {
      windowId,
      bounds: { left: i * 525 + 20, top: 40, width: 500, height: 940 },
    });
  metadata.window = (await cdp.send('Browser.getWindowBounds', { windowId })).bounds;
  console.log(metadata);
  report.clients.push({ ...metadata, version: browser.version() });
  return page;
}
async function measure(pages, name, seconds) {
  if (!(name === 'solo' && cold))
    await Promise.all(
      pages.map((p) =>
        p.evaluate(() => {
          window.framesQA = [];
        }),
      ),
    );
  await sleep(seconds * 1000);
  // Hold the two sample arrays in their clients, capture both windows together,
  // then transfer them. A structured clone of thousands of records can stall
  // the local benchmark server just before the screenshot.
  await Promise.all(
    pages.map((p) =>
      p.evaluate(() => {
        window.recordedQA = window.framesQA;
        delete window.framesQA;
      }),
    ),
  );
  const key = (i) => name + (pages.length > 1 ? i + 1 : '');
  await Promise.all(pages.map((p, i) => p.screenshot({ path: resolve(out, key(i) + '.png') })));
  const samples = await Promise.all(
    pages.map(async (p) =>
      JSON.parse(
        await p.evaluate(() => {
          const data = JSON.stringify(window.recordedQA);
          delete window.recordedQA;
          return data;
        }),
      ),
    ),
  );
  for (const i of pages.keys()) {
    const data = samples[i];
    assert(data.length > 2);
    const id = key(i);
    if (cold && pages.length === 1) {
      const live = data.filter((o) => o.phase === 'live');
      report.tests[id + 'Live'] = summary(live);
      report.tests[id + 'Ready'] = summary(data.filter((o) => o.phase === 'ready'));
    }
    const s = (report.tests[id] = summary(data));
    console.log(id, s.frames, s.fps, s.calls, s.total, s.gap);
    assert.equal(s.hidden, 0);
    assert(s.live > 0);
    await writeFile(resolve(out, id + '.json'), JSON.stringify(data));
  }
  await writeFile(resolve(out, 'summary.json'), JSON.stringify(report, null, 2));
}
try {
  await server.listen();
  const a = await client(0);
  if (process.argv.includes('--art')) {
    await a.evaluate(() => {
      const { game: g } = window.renderQA();
      const frame = g.frame.bind(g);
      g.frame = () => {};
      window.shotSample = ([hero, kind, age, wear]) => {
        let seed = 3003;
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        g.home();
        g.hero = hero;
        g.demo10 = 2;
        g.training = -1;
        if (kind === 'partner') g.startFusionPractice(43);
        else g.play();
        g.islands.m1.wear.racket = wear ? 'racket-tide' : undefined;
        g.islands.m1.wear.trail = wear ? 'trail-tide' : undefined;
        if (kind === 'victory') {
          g.mode = 'end';
          g.lastWin = 0;
          g.score = [5, 2];
          g.circuit.xp[g.hero] = 500;
          window.qaTime = age;
          return { hero, kind, age };
        }
        for (let i = 0; i < 1800; i++) {
          window.qaDrive();
          if (kind === 'backhand' && !g.ball.to)
            g.joy[2] = Math.max(-1, Math.min(1, (g.ball.tx + 0.52 - g.x) / 0.8));
          frame(1 / 120, g.joy[2], g.joy[3]);
          const b = g.ball,
            s = g.swings[0];
          if (g.phase !== 'live') continue;
          if (kind === 'ready' && g.turns === 0 && b.age >= age) break;
          if (
            kind === 'backhand' &&
            s &&
            !s.serve &&
            s.localGap > 0.08 &&
            !s.high &&
            !s.ult &&
            b.to === 1 &&
            g.time - s.t >= age
          )
            break;
          if (
            kind === 'drive' &&
            s &&
            !s.serve &&
            b.to === 1 &&
            g.time - s.t >= age &&
            (!wear || !(b.finisher >= 0 || b.mix >= 0 || b.element >= 0 || b.split || b.hidden))
          )
            break;
          if (kind === 'partner' && b.combo && b.age >= age) break;
        }
        const s = g.swings[0];
        return {
          hero: g.hero,
          kind,
          age,
          wear,
          phase: g.phase,
          time: g.time,
          turn: g.turns,
          shotAge: g.time - s?.t,
          combo: !!g.ball.combo,
          trail: g.trail.length,
          ball: [g.ball.x, g.ball.z, g.ball.h],
          xy: [g.x, g.z],
          element: g.ball.element,
          mix: g.ball.mix,
          finisher: g.ball.finisher,
          split: g.ball.split,
        };
      };
    });
    const shots = {};
    for (const h of [640, 800]) {
      await a.setViewportSize({ width: 360, height: h });
      for (const [name, ...args] of [
        ['court', 0, 'ready', 0.23],
        ['contact', 0, 'drive', 0.002],
        ['finish', 0, 'drive', 0.15],
        ['backhand', 2, 'backhand', 0.16],
        ['drive', 4, 'drive', 0.17],
        ['tide', 1, 'ready', 0.22, true],
        ['tide-back', 5, 'ready', 0.18, true],
        ['partner', 4, 'partner', 0.12],
        ['salute', 0, 'victory', 460],
        ['fist', 0, 'victory', 1200],
        ['legend', 5, 'victory', 1160],
      ]) {
        const key = h + '-' + name;
        shots[key] = await a.evaluate((args) => window.shotSample(args), args);
        await a.waitForTimeout(330);
        if (args[1] !== 'victory') shots[key].pose = await a.evaluate(() => window.poseQA);
        await a.screenshot({ path: resolve(out, key + '.png') });
      }
    }
    await writeFile(resolve(out, 'shots.json'), JSON.stringify(shots, null, 2));
  } else if (process.argv.includes('--pressure')) {
    await a.evaluate(() => {
      const { game: g } = window.renderQA();
      g.qualityMode = '自动';
      g.hero = 0;
      g.demo10 = 2;
      g.training = -1;
      g.play();
    });
    await a.waitForFunction(() => window.renderQA().game.phase === 'live');
    await a.evaluate(() => {
      window.pressure = true;
    });
    await measure([a], 'deferred', 2);
    await a.evaluate(() => {
      window.pressure = false;
    });
    await measure([a], 'restored', 2);
  } else if (!process.argv.includes('--dual-only')) {
    await a.evaluate((cold) => {
      const { game: g } = window.renderQA();
      let seed = 3003;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      if (cold) window.framesQA = [];
      g.hero = 0;
      g.demo10 = 2;
      g.training = -1;
      g.play();
    }, cold);
    if (!cold) await sleep(4950);
    await measure([a], 'solo', cold ? 12 : 7);
    await a.evaluate(() => {
      const { game: g } = window.renderQA();
      g.home();
      g.hero = 0;
      g.startFusionPractice(43);
    });
    await sleep(2450);
    await measure([a], 'fusion', 8);
    await a.evaluate(() => window.renderQA().game.home());
  }
  if (
    !process.argv.includes('--solo-only') &&
    !process.argv.includes('--art') &&
    !process.argv.includes('--pressure')
  ) {
    const b = await client(1);
    await a.evaluate(() => {
      const { game: g, rooms } = window.renderQA();
      g.hero = 0;
      rooms.join();
    });
    await a.waitForFunction(() => !!window.renderQA().game.lan.code);
    const code = await a.evaluate(() => window.renderQA().game.lan.code);
    await b.evaluate((code) => {
      const { game: g, rooms } = window.renderQA();
      g.hero = 1;
      rooms.join(code);
    }, code);
    await Promise.all(
      [a, b].map((p) =>
        p.waitForFunction(() => window.renderQA().game.net && window.renderQA().game.phase === 'live'),
      ),
    );
    await sleep(1250);
    const stop = trace ? await recordStalls([a, b], out) : undefined;
    await measure([a, b], 'dual', trace ? 7 : 11);
    if (stop) await stop();
    await Promise.all([a, b].map((p) => p.evaluate(() => window.renderQA().rooms.leave())));
  }
  assert.deepEqual(errors, []);
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  detach();
  http.close();
  await server.close();
}
