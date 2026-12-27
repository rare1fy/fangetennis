import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const before = process.argv.includes('--baseline');
const out = before ? 'review-tests/tmp/result1105/' : 'review-tests/对阵结算/';
const server = await createServer({
  cacheDir: 'review-tests/tmp/result1105-vite-cache',
  optimizeDeps: { entries: ['index.html'] },
  server: { host: '127.0.0.1', port: 5499, strictPort: true, hmr: false, watch: null },
  plugins: [
    {
      name: 'result-proof',
      enforce: 'pre',
      transform(text, id) {
        if (id.endsWith('/src/ui/match.ts'))
          return text.replace(
            'p.motion && !skip ? p.elapsed : 1700',
            'p.motion && !skip ? (window.resultMs ?? p.elapsed) : 1700',
          );
        if (id.endsWith('/src/main.ts'))
          return (
            text +
            '\nwindow.resultBoot=()=>!!ui&&reveal<0;window.qaView=()=>view;window.currentPage=()=>ui.page;'
          );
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
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'commit', timeout: 90000 });
  await p.waitForFunction(() => window.resultBoot?.(), null, { timeout: 105000 });
  await p.evaluate(async () => {
    const { tourFrom } = await import('/src/core/islandTour.ts');
    const { Paint } = await import('/src/ui/paint.ts');
    const original = Paint.prototype.hit;
    Paint.prototype.hit = function (...args) {
      window.buttons = this.targets;
      return original.apply(this, args);
    };
    const g = window.tennis;
    // Only the rally clock is stopped. The game's UI animation and touch input still run.
    g.frame = () => {};
    window.demoRound = ({
      slot = 0,
      hero = 0,
      solo = false,
      preloss = 0,
      tried = false,
      boxes = 0,
      allStars = false,
      replay = false,
    }) => {
      window.resultMs = undefined;
      g.home();
      g.hero = hero;
      g.guided = true;
      const n = replay ? 10 : slot % 10,
        gym = Math.floor(slot / 10);
      const cleared = [...Array(gym).fill(10), n];
      const stars = Array(gym * 10 + n).fill(allStars ? 7 : 3);
      if (replay) stars[slot] = 3;
      g.islands = tourFrom({ cleared, m1: { stars } });
      g.islands.losses[slot] = preloss;
      g.islands.tried[slot] = tried;
      g.islands.boxes = Array.from({ length: boxes }, () => ({ items: [1] }));
      if (solo) {
        g.soloRival = 4;
        g.startSolo();
      } else g.beginActivity('island', slot);
      if (g.mode !== 'play') throw Error('could not start ' + slot);
      g.delay = 3.55;
    };
    window.finishRound = (side) => {
      g.stat.longest = 10;
      g.stat.perfect = side === 1 ? 1 : g.target > 7 ? 8 : 3;
      g.score = side === 1 ? [0, g.target - 1] : [g.target - 1, 1];
      g.won(side);
      g.showResult(side);
      if (g.mode !== 'end') throw Error('not at results');
    };
    window.resultState = () => {
      const a = g.islands;
      return {
        mode: g.mode,
        page: window.currentPage(),
        activity: g.activity,
        slot: g.activitySlot,
        target: g.target,
        hero: g.hero,
        rival: g.opponent(),
        score: [...g.score],
        reward: g.reward,
        milestone: g.milestone,
        result: g.m1Result,
        boxes: a.boxes.length,
        losses: a.losses[g.activitySlot],
        trial: g.islandTrial,
        opener: g.growth[0]?.opener,
        tried: a.tried[g.activitySlot],
        buttons: (window.buttons ?? []).map(({ x, y, w, h }) => [x, y, w, h]),
      };
    };
  });
  for (const h of [640, 800]) {
    await p.setViewportSize({ width: 360, height: h });
    await p.waitForTimeout(460);
    const view = await p.evaluate(() => window.qaView()),
      edge = view.edge || 0;
    const dir = out + (h === 640 ? '常规/' : '长屏/');
    await mkdir(dir, { recursive: true });
    const states = [];
    const tap = async (x, y) => {
      await p.touchscreen.tap(((x - view.left) * 360) / view.width, ((y - view.top) * h) / view.height);
      await p.waitForTimeout(360);
    };
    const state = () => p.evaluate(() => window.resultState());
    const shot = async (name, mode = 'end', delay = 280) => {
      await p.waitForTimeout(delay);
      const s = await state();
      console.log(h, name, s.mode, s.page, s.slot, s.boxes, s.losses);
      assert.deepEqual(errors, []);
      assert.equal(s.mode, mode);
      if (mode === 'end')
        for (const [x, y, w, height] of s.buttons)
          assert(
            x >= view.left - 0.1 &&
              y >= view.top - 0.1 &&
              w > 0 &&
              height > 0 &&
              x + w <= view.left + view.width + 0.1 &&
              y + height <= view.top + view.height + 0.1,
            name + ' out of bounds ' + [x, y, w, height],
          );
      await p.screenshot({ path: dir + name + '.png', scale: 'device' });
      states.push({ name, ...s });
      return s;
    };
    const start = async (o = {}) => {
      await p.evaluate((o) => window.demoRound(o), o);
      await p.waitForTimeout(410);
    };
    const finish = async (side = 0) => {
      await p.evaluate((side) => window.finishRound(side), side);
      await p.waitForTimeout(1690);
    };
    const primary = () => tap(637, 1490 + edge * 0.79);
    await start();
    await shot('01-首关对阵', 'play');
    await finish();
    let s = await shot('02-首胜三星');
    assert.equal(s.result.after, 7);
    assert.equal(s.boxes, 1);
    const inventory = await p.evaluate(() => JSON.stringify(window.tennis.islands));
    await tap(789, 993 + edge * 0.2);
    s = await shot('03-胜利详情');
    assert(s.buttons.length >= 5);
    await tap(450, 1294);
    await tap(451, 990 + edge * 0.2);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(320);
    assert.equal(await p.evaluate(() => JSON.stringify(window.tennis.islands)), inventory);
    await primary();
    s = await state();
    assert.deepEqual([s.mode, s.slot, s.boxes], ['play', 1, 1]);
    await start({ slot: 1, hero: 1 });
    await finish();
    await shot('04-星奖可领');
    await start({ slot: 4, hero: 2, boxes: 3 });
    await finish();
    s = await shot('05-满箱胜利');
    assert.equal(s.boxes, 4);
    await primary();
    await p.waitForTimeout(460);
    assert.equal((await state()).page, 'islands');
    await start({ slot: 9, hero: 3 });
    await shot('06-馆主对阵', 'play');
    await finish();
    s = await shot('07-馆主首通');
    assert(s.result.boss);
    await primary();
    await shot('08-领取荣誉', 'home', 1150);
    await start({ slot: 0, hero: 4 });
    await finish(1);
    s = await shot('09-首次惜败');
    assert.equal(s.losses, 1);
    await tap(786, 987 + edge * 0.2);
    await shot('10-惜败详情');
    await tap(792, 258);
    await primary();
    s = await state();
    assert.deepEqual([s.mode, s.slot, s.boxes, s.trial], ['play', 0, 0, false]);
    await start({ slot: 0, hero: 5, preloss: 4 });
    if (!before) await p.evaluate(() => (window.resultMs = 210));
    await finish(1);
    if (!before) {
      await shot('11a-试用淡入前');
      await tap(726, 1282 + edge * 0.48);
      assert.deepEqual([(await state()).mode, (await state()).tried], ['end', false]);
      await p.evaluate(() => (window.resultMs = undefined));
    }
    s = await shot('11-五败试用');
    assert.equal(s.losses, 5);
    await tap(726, 1282 + edge * 0.48);
    s = await state();
    assert(s.trial && s.mode === 'play');
    await finish(1);
    s = await shot('12-已用试用');
    assert.equal(s.losses, 6);
    await start({ slot: 99, hero: 1, allStars: true });
    await shot('13-精英冠军战', 'play');
    await finish();
    s = await shot('14-百关通关');
    assert(s.result.boss && s.result.master);
    await start({ slot: 2, hero: 5, replay: true, allStars: true });
    await finish();
    s = await shot('15-补星大师');
    assert(s.result.master && !s.result.boss);
    await start({ solo: true, hero: 0 });
    await shot('16-普通单打对阵', 'play');
    await finish();
    await shot('17-普通单打胜');
    await primary();
    assert.equal((await state()).mode, 'play');
    await finish(1);
    await shot('18-普通单打败');
    await tap(176, 1494 + edge * 0.77);
    assert.equal((await state()).mode, 'home');
    if (!before) {
      await start({ slot: 2, hero: 1, preloss: 2 });
      await finish(1);
      await tap(160, 1494 + edge * 0.76);
      await p.waitForTimeout(680);
      assert.deepEqual([(await state()).mode, (await state()).page], ['home', 'gear0']);
      await start({ slot: 0, hero: 0 });
      await p.evaluate(() => (window.resultMs = 260));
      await finish(1);
      await shot('19-助阵淡入前');
      await tap(702, 1282 + edge * 0.48);
      assert.equal((await state()).mode, 'end');
      await p.evaluate(() => (window.resultMs = undefined));
      await shot('20-助阵可用');
      await tap(702, 1282 + edge * 0.48);
      s = await state();
      assert(s.mode === 'play' && s.opener >= 0);
      await p.evaluate(() => (window.tennis.delay = 2.2));
      await shot('21-助阵开局', 'play', 690);
    }
    await writeFile(dir + '结算触控.json', JSON.stringify(states, null, 2));
  }
} finally {
  await browser?.close();
  await server.close();
}
