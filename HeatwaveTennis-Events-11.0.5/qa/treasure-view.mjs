// node qa/treasure-view.mjs review
// Browser-only fixtures. Hold a real simulation tick while the game draws both canvases.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const run = process.argv[2] ?? 'review';
assert.match(run, /^[a-z0-9_-]+$/i);
const out = 'qa-output/m3/treasure/' + run;
await mkdir(out, { recursive: true });
const server = await createServer({
  cacheDir: 'qa-output/m3/treasure/cache',
  optimizeDeps: { entries: ['index.html'] },
  server: { host: '127.0.0.1', port: 5819, hmr: false, watch: null },
  plugins: [
    {
      name: 'court-qa',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/src/ui/index.ts'))
          return source.replace(
            'const voyage = new Voyage(renderIslands);',
            "const voyage = new Voyage(renderIslands); window.stageQA=(slot)=>{voyage.visit(screen,slot);open('stages')};",
          );
        if (id.endsWith('/src/main.ts'))
          return source + '\nwindow.courtQA=()=>ui && reveal<0 && {game,view,project:renderer.project};';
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
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 180));
      console.error(errors.at(-1));
    }
  });
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit', timeout: 90000 });
  await page.waitForFunction(() => !!window.courtQA?.(), null, { timeout: 105000 });
  await page.evaluate(async () => {
    const { tourFrom } = await import('/src/core/islandTour.ts');
    const { game: g } = window.courtQA();
    g.frame = () => {};
    g.sound = g.music = false;

    window.treasureQA = ({ slot, n }) => {
      g.home();
      g.hero = 0;
      g.islands = tourFrom({ cleared: Array(10).fill(10) });
      g.islands.m1.seenRules = (1 << 19) - 1;
      g.islands.m1.lessonsRead = 255;
      g.doubleTreasure = slot;
      g.beginActivity('island', slot);
      g.ready();
      g.eventId = -1;
      g.phase = 'live';
      g.delay = 0;
      g.time = 6;
      g.ai = 0;
      g.aiZ = 9;
      g.x = 0.1;
      g.z = 8;
      for (let i = 0; i < n; i++) {
        g.fire(0, 1, 0, false);
        Object.assign(g.ball, {
          sx: 0,
          sz: 8,
          tx: i ? 3 : -3,
          tz: -6.35,
          to: 1,
          duration: 0.8,
          age: 0.795,
          finisher: -1,
          element: -1,
          mix: -1,
          combo: '',
          drop: false,
        });
        g.advance(1 / 60, 0, 0);
      }
      g.time += 0.21;
      g.phase = 'live';
      if (n > 1) {
        g.x = g.treasure.gem;
        g.z = 4.2;
        g.advance(1 / 60, 0, 0);
        g.time += 0.15;
      }
      Object.assign(g.ball, {
        x: 0,
        z: 0,
        h: 1.8,
        tx: 0,
        tz: 8,
        to: 0,
        age: 0.35,
        duration: 0.81,
        bounced: false,
        skill: -1,
        finisher: -1,
        element: -1,
        mix: -1,
        hidden: false,
      });
      g.trail = [];
      return { route: g.treasure.route, sides: g.treasure.sides, amount: g.treasure.amount };
    };
  });
  for (const [slot, n, height] of [
    [1, 0, 640],
    [33, 1, 640],
    [33, 2, 640],
    [6, 1, 800],
  ]) {
    await page.setViewportSize({ width: 360, height });
    const data = await page.evaluate((s) => window.treasureQA(s), { slot, n });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    assert.deepEqual(errors, []);
    await page.screenshot({ path: out + '/' + slot + '-' + n + '.png', scale: 'device' });
    console.log(slot, n, data);
  }
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(async () => {
    const g = window.courtQA().game;
    g.home();
    g.islands.cleared[3] = 3;
    g.doubleTreasure = -1;
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.stageQA(33));
  await page.waitForTimeout(1200);
  for (const mode of ['steady', 'double']) {
    await page.screenshot({ path: out + '/' + mode + '.png', scale: 'device' });
    if (mode === 'steady') {
      await page.touchscreen.tap(282, 431);
      await page.waitForTimeout(350);
    }
  }
  assert.equal(await page.evaluate(() => window.courtQA().game.doubleTreasure), 33);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
