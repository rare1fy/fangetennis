// node qa/m2-court.mjs review-1
// Browser-only fixtures. Hold a real simulation tick while the game draws both canvases.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const run = process.argv[2] ?? 'review';
assert.match(run, /^[a-z0-9_-]+$/i);
const out = 'qa-output/m2/court/' + run;
await mkdir(out, { recursive: true });
const server = await createServer({
  cacheDir: 'qa-output/m2/court/cache',
  optimizeDeps: { entries: ['index.html'] },
  server: { host: '127.0.0.1', port: 5496, hmr: false, watch: null },
  plugins: [{
    name: 'court-qa',
    enforce: 'pre',
    transform(source, id) {
      if (id.endsWith('/src/main.ts')) return source +
        '\nwindow.courtQA=()=>ui && reveal<0 && {game,view,project:renderer.project};';
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'msedge',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  });
  const errors = [], report = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  page.on('console', m => {
    if (m.type() === 'error') { errors.push(m.text().slice(0, 180)); console.error(errors.at(-1)); }
  });
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit', timeout: 90000 });
  await page.waitForFunction(() => !!window.courtQA?.(), null, { timeout: 105000 });
  await page.evaluate(async () => {
    const { tourFrom } = await import('/src/core/islandTour.ts');
    const { courtCue, visibleZone, phantomGlint } = await import('/src/effects/m2Court.ts');
    const { game: g, project } = window.courtQA();
    const frame = g.frame.bind(g);
    g.frame = () => {};
    g.sound = g.music = false;
    window.sampleCourt = ({ slot, kind, age, state, round = 0, stars = 0, hero = 0 }) => {
      const original = Math.random;
      let seed = 105;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      try {
        g.home();
        g.hero = hero;
        g.islands = tourFrom({ cleared: Array(10).fill(10) });
        // This suite jumps between live points without acknowledging popups.
        // Keep the rules-reader fixture separate from the movement check.
        g.islands.m1.seenRules = (1 << 19) - 1;
        g.islands.m1.lessonsRead = 255;
        g.beginActivity('island', slot);
        const step = (dx = 0) => frame(1 / 60, dx, 0);
        if (state === 'baseline') {
          if (g.court) throw Error('Unexpected mechanic at ' + slot);
          for (let i = 0; i < 330 && (g.phase !== 'live' || g.ball.age < age); i++) step();
          if (g.phase !== 'live' || courtCue(g) || visibleZone(g)) throw Error('Baseline differs');
          return { cue: null, zone: null, eventId: g.eventId, time: g.time, phase: g.phase };
        }
        if (!g.court) throw Error('Missing mechanic at ' + slot);
        g.score = [Math.ceil(round / 2), Math.floor(round / 2)];
        g.ready();
        g.court.stars = stars;
        if (state === 'opener' && !g.grantIslandOpener()) throw Error('No guest');
        for (let i = 0; i < 500 && !g.court.zone; i++) step();
        const z = g.court.zone;
        if (!z || z.kind !== kind) throw Error(JSON.stringify({ slot, z, phase: g.phase, time: g.time, id: g.eventId }));
        for (let i = 0; i < 150 && g.time - z.born < age; i++) step();
        if (state === 'hit') {
          for (let i = 0; i < 27 && g.court.zone; i++) step(Math.sign(z.x - g.x));
          for (let i = 0; i < 7; i++) step();
          if (g.court.effect !== kind) throw Error('No activation ' + kind);
        } else if (state === 'miss' || state === 'reset') {
          for (let i = 0; i < 135 && g.phase === 'live'; i++) step(-Math.sign(g.ball.tx || 1));
          if (g.phase !== 'point' || g.court.zone || g.court.effect) throw Error('Uncleared point');
          if (state === 'reset') {
            for (let i = 0; i < 150 && g.phase === 'point'; i++) step();
            if (g.phase !== 'ready' || courtCue(g) || visibleZone(g)) throw Error('Uncleared serve');
            return { cue: null, zone: null, eventId: g.eventId, time: g.time, phase: g.phase };
          }
        } else if (!visibleZone(g)) throw Error('No live zone ' + slot);
        if (kind === 'phantom' && !state && !phantomGlint(g, 0)) throw Error('No genuine split');
        const cue = courtCue(g);
        if (cue?.kind !== kind) throw Error('Unexpected cue ' + JSON.stringify(cue));
        return { cue, zone: visibleZone(g), eventId: g.eventId, time: g.time, score: g.score, phase: g.phase,
          split: !!g.ball.split, effect: g.court.effect, stars: g.court.stars };
      } finally {
        Math.random = original;
      }
    };
    window.courtPositions = () => ({
      ball: project(g.ball.x, g.ball.z, g.ball.h),
      target: project(g.ball.tx, g.ball.tz),
      foot: project(g.x, g.z),
      edge: window.courtQA().view.edge,
    });
  });
  const cases = [
    ['01-熔岩预警', { slot: 2, kind: 'lava', age: 0.38 }],
    ['02-熔岩喷发', { slot: 2, kind: 'lava', age: 0.74 }],
    ['03-熔岩减速', { slot: 2, kind: 'lava', age: 0.66, state: 'hit' }],
    ['04-闪电带', { slot: 14, kind: 'boost', age: 0.52, hero: 1 }],
    ['05-闪电加速', { slot: 14, kind: 'boost', age: 0.34, hero: 1, state: 'hit' }],
    ['06-冰面', { slot: 24, kind: 'ice', age: 0.68, hero: 2 }],
    ['07-滑行', { slot: 24, kind: 'ice', age: 0.65, hero: 2, state: 'hit' }],
    ['08-左风', { slot: 38, kind: 'wind', age: 0.39, hero: 3, round: 2 }],
    ['09-右风', { slot: 38, kind: 'wind', age: 0.4, hero: 3, round: 3 }],
    ['10-真球高光', { slot: 48, kind: 'phantom', age: 0.19, hero: 4, round: 2 }],
    ['11-幻影误判', { slot: 48, kind: 'phantom', age: 0.16, state: 'miss', round: 2 }],
    ['12-收星', { slot: 52, kind: 'star', age: 0.45, hero: 5, stars: 1 }],
    ['13-双星强化', { slot: 52, kind: 'star', age: 0.3, hero: 5, stars: 1, state: 'hit' }],
    ['14-冠军战', { slot: 99, kind: 'lava', age: 0.42, hero: 2 }],
    ['15-无机制对照', { slot: 1, age: 0.38, state: 'baseline' }],
    ['16-冰面预警', { slot: 24, kind: 'ice', age: 0.29, hero: 1 }],
    ['17-首击助阵', { slot: 14, kind: 'boost', age: 0.49, state: 'opener' }],
    ['18-下一分', { slot: 48, kind: 'phantom', age: 0.16, state: 'reset', round: 2 }],
    ['19-精英七先避火', { slot: 62, kind: 'lava', age: 0.33 }],
    ['20-精英七再穿带', { slot: 62, kind: 'boost', age: 0.4, round: 1 }],
    ['21-精英八先穿带', { slot: 72, kind: 'boost', age: 0.38 }],
    ['22-精英八再辨球', { slot: 72, kind: 'phantom', age: 0.17, round: 3 }],
    ['23-精英九先避冰', { slot: 82, kind: 'ice', age: 0.41 }],
    ['24-精英九再读风', { slot: 82, kind: 'wind', age: 0.31, round: 3 }],
  ];
  const cdp = await page.context().newCDPSession(page);
  for (const height of [640, 800]) {
    await page.setViewportSize({ width: 360, height });
    for (const [name, spec] of cases) {
      const status = await page.evaluate(spec => window.sampleCourt(spec), spec);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      assert.deepEqual(errors, []);
      assert.equal(await page.evaluate(() => window.courtQA().game.mode), 'play');
      const positions = await page.evaluate(() => window.courtPositions());
      await page.screenshot({ path: out + '/' + height + '-' + name + '.png', scale: 'device' });
      report.push({ height, name, spec, status, positions });
      console.log(height, name, status.cue?.label || '无提示');
    }
    // Start on the visible mentor strip. This is a stick gesture, never a tap target.
    await page.evaluate(spec => window.sampleCourt(spec), cases[3][1]);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const edge = report.at(-1).positions.edge;
    const y = height / 2 + (1519 + edge - 800) * 0.4;
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
    await touch('touchStart', 180);
    await page.waitForTimeout(80);
    await touch('touchMove', 242);
    await page.waitForFunction(() => window.courtQA().game.joy?.[2] > 0.97, null, { timeout: 3500 });
    const stick = await page.evaluate(() => window.courtQA().game.joy);
    await touch('touchEnd');
    await page.waitForFunction(() => !window.courtQA().game.joy, null, { timeout: 3500 });
    report.push({ height, gesture: 'mentor', y, stick, released: true });
  }
  assert.deepEqual(errors, []);
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
