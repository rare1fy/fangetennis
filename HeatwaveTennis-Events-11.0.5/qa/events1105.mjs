import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'review-tests/事件/';
await mkdir(out, { recursive: true });
const server = await createServer({
  cacheDir: 'review-tests/tmp/events1105-vite-cache',
  optimizeDeps: { entries: ['index.html'] },
  server: {
    host: '127.0.0.1',
    port: 5495,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  plugins: [
    {
      name: 'events-qa',
      enforce: 'pre',
      transform(text, id) {
        if (id.endsWith('/src/main.ts')) return text + '\nwindow.eventsReady=()=>!!ui && reveal<0;';
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'msedge',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 125));
  });
  p.on('pageerror', (err) => errors.push(err.message));
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'commit', timeout: 90000 });
  await p.waitForFunction(() => window.eventsReady?.(), null, {
    timeout: 105000,
  });
  await p.evaluate(async () => {
    const { eventCue } = await import('/src/effects/eventCue.ts');
    const g = window.tennis;
    // Hold each chosen simulation tick for a browser screenshot. The game paints the HUD and court.
    g.frame = () => {};
    window.eventScene = ({ id, time, portion, kind, turns = 0 }) => {
      const original = Math.random;
      let seed = 514;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      try {
        g.hero = 0;
        g.rival = 1;
        g.demo10 = id;
        g.training = -1;
        g.versus = false;
        g.play();
        g.rival = 1;
        if (id === -1) g.eventId = -1;
        if (g.eventId !== id) throw Error('Wrong event ' + id);
        g.phase = 'live';
        g.time = time;
        g.delay = 0;
        g.round = kind === 'reverse' ? 1 : 0;
        g.turns = turns;
        g.x = 0;
        g.z = 8;
        g.ai = -1.3;
        g.aiZ = 8;
        g.ball = {
          x: g.ai,
          z: -8,
          to: 1,
          h: 1.3,
          tx: g.ai,
          tz: -8,
          speed: 16,
          element: -1,
          finisher: -1,
          mix: -1,
        };
        const d = g.growth[0];
        if (id === 5) {
          d.wait10 = g.time;
          g.growth[1].wait10 = Infinity;
          g.eventStep10(1 / 120);
          const b = d.peel;
          g.time = b.at - (kind === 'drop' ? 0.62 : kind === 'slide' ? 0 : 0.3);
          g.x = kind === 'slide' ? b.x : 0;
          g.z = b.z;
          d.vx = 2;
        }
        g.fire(1, 1, 0, !turns);
        const p = g.ball,
          n = Math.round(p.duration * 120 * portion);
        for (let i = 0; i < n; i++) {
          g.time += 1 / 120;
          g.advance(1 / 120, 0, 0);
        }
        if (g.ball !== p || g.phase !== 'live') throw Error('Shot ended too early');
        return {
          id,
          time: g.time,
          cue: eventCue(g),
          age: g.ball.age,
          h: g.ball.h,
          x: g.ball.x,
          z: g.ball.z,
          turns: g.turns,
        };
      } finally {
        Math.random = original;
      }
    };
  });
  const scenarios = [
    [-1, '00-无事件发球对照', 1, 0.49],
    [3, '01-海岛横风', 1, 0.52],
    [3, '01b-横风下一分反向', 1, 0.52, 'reverse'],
    [5, '02-香蕉落地预告', 5, 0.3, 'drop'],
    [5, '03-香蕉踩中滑行', 5, 0.22, 'slide'],
    [6, '04-热带龙卷', 1, 0.55],
    [7, '05-海浪边路', 1, 0.34],
    [7, '06-海浪中路预告', 3.65, 0.37],
    [7, '07-海浪中路加速', 5.4, 0.39],
    [7, '08-海浪边路预告', 8.64, 0.37],
    [9, '09-海鸥假球分路', 1, 0.41],
    [9, '09b-海鸥离场真球落地前', 1, 0.82],
    [11, '10-狂热观众第三拍', 1, 0.5, '', 2],
    [11, '11-狂热观众第四拍', 1, 0.61, '', 3],
    [12, '12-火山喷发', 1, 0.49],
  ];
  const controlsOnly = process.argv.includes('--controls-only');
  for (const [id, name, time, portion, kind, turns] of controlsOnly ? [] : scenarios) {
    const s = await p.evaluate((x) => window.eventScene(x), {
      id,
      time,
      portion,
      kind,
      turns,
    });
    await p.waitForTimeout(530);
    if (errors.length) console.error(errors);
    assert.deepEqual(errors, []);
    assert.equal(await p.evaluate(() => window.tennis.mode), 'play');
    await p.screenshot({ path: out + name + '.png', scale: 'device' });
    console.log(name, s.cue, s.turns, s.x.toFixed(2), s.z.toFixed(2), s.h.toFixed(2));
  }
  // Inject one finger through Edge's touch API. Only the clock and incoming ball are scripted.
  const cdp = await p.context().newCDPSession(p);
  const finger = (type, x = 210) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: 580, id: 1 }],
    });
  const advance = (n) =>
    p.evaluate((n) => {
      const g = window.tennis,
        dx = g.joy?.[2] ?? 0,
        dz = g.joy?.[3] ?? 0;
      for (let i = 0; i < n; i++) {
        g.time += 1 / 60;
        g.advance(1 / 60, dx, dz);
      }
      return {
        x: g.x,
        grade: g.grade?.quality,
        dx,
        dz,
        slip: !!g.ball.slipCounter,
        boost: g.ball.jet10,
      };
    }, n);
  const drag = async (sign) => {
    await finger('touchMove', 210 + sign * 68);
    await p.waitForFunction((sign) => window.tennis.joy?.[2] * sign > 0.99, sign, { timeout: 3000 });
  };
  const release = async () => {
    await finger('touchEnd');
    await p.waitForFunction(() => !window.tennis.joy, null, { timeout: 3000 });
  };
  await p.evaluate(() => {
    window.eventScene({ id: 5, time: 5, portion: 0, kind: 'slide' });
    const g = window.tennis;
    g.hitstop = 0;
    g.growth[0].vx = 4;
    g.tries = [true, true];
    g.x = 1.8;
    g.z = 8;
    g.growth[0].peel = { x: 1.8, z: 8, at: g.time };
    Object.assign(g.ball, {
      x: 1.8,
      sx: 1.8,
      tx: 1.8,
      sz: -8,
      z: 8 - (16 * 0.24) / 0.9,
      tz: 8,
      to: 0,
      element: -1,
      finisher: -1,
      mix: -1,
      spin: 0,
      cutSpin: 0,
      duration: 0.9,
      age: 0.66,
      skill: -1,
      emberServe: false,
    });
  });
  await p.waitForTimeout(450);
  await finger('touchStart');
  const before = await advance(9);
  await drag(-1);
  const after = await advance(6);
  console.log({ before, after });
  assert(before.x > 2.7 && after.x < before.x && after.grade === 2 && after.slip);
  if (!controlsOnly) {
    // Let the contact flash pass while the player is still braking.
    await advance(6);
    await p.waitForTimeout(420);
    await p.screenshot({ path: out + '03b-单指刹车反击.png', scale: 'device' });
  }
  await release();
  const slides = [];
  for (const [id, time] of [
    [-1, 5.4],
    [7, 4.2],
    [7, 5.4],
  ]) {
    const { cue } = await p.evaluate((x) => window.eventScene(x), {
      id,
      time,
      portion: 0,
    });
    await p.waitForTimeout(290);
    await finger('touchStart');
    await drag(1);
    const moved = await advance(6);
    await release();
    slides.push({ id, time, cue, ...moved });
  }
  console.log({ slides });
  assert(slides[0].x > 0 && Math.abs(slides[1].x - slides[0].x) < 1e-6);
  assert(Math.abs(slides[2].x / slides[0].x - 1.18) < 1e-6);
  assert.deepEqual(errors, []);
  await writeFile(out + '单指触控.json', JSON.stringify({ before, after, slides }, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
