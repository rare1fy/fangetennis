import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const tag = process.argv[2] ?? 'pass1';
assert.match(tag, /^[a-z0-9-]+$/);
const root = 'qa-output/m3/night3/pace/' + tag;
await mkdir(root, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5638, watch: null, hmr: false, strictPort: true },
  cacheDir: 'qa-output/m3/night3/pace/cache',
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const checks = [],
  errors = [];
try {
  for (const ht of [640, 800]) {
    const p = await browser.newPage({
      viewport: { width: 360, height: ht },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    p.on('pageerror', (e) => errors.push(e.message));
    const e = ht === 640 ? 0 : 135;
    const snap = async (key) => {
      const record = await p.evaluate(() => {
        const g = window.tennis;
        return {
          labels: window.qaStats,
          score: g.score,
          activity: g.activity,
          slot: g.activitySlot,
          phase: g.phase,
          mode: g.mode,
        };
      });
      checks.push({ key, ht, ...record });
      await p.screenshot({ path: root + '/' + ht + '-' + key + '.png', scale: 'css' });
      return record;
    };
    const tap = async (x, y) => {
      await p.touchscreen.tap(x * 0.4, y * 0.4 + (ht - 640) / 2);
      await p.waitForTimeout(820);
    };
    await p.addInitScript(() => {
      window.qaStats = {};
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        const [text, x, y, max] = args;
        if (/分制|领先 2 分胜|赛点|一球决胜|避冰回击|接住风球|场内挑战|机会不足/.test(text)) {
          const w = this.measureText(text).width;
          window.qaStats[text] = { x, y, max, width: w, scale: Math.min(1, max / w) };
        }
        return draw.apply(this, args);
      };
    });
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1300);
    const seed = async (n) => {
      await p.evaluate((n) => {
        const g = window.tennis;
        g.islands.cleared = g.islands.cleared.map((_, i) => Math.min(10, Math.max(0, n - 1 - i * 10)));
        g.islands.m1.stars = g.islands.m1.stars.map((_, i) => Number(i < n - 1));
        g.islands.m1.introSeen = true;
        g.islands.offers.loan = { id: 60, hero: g.hero, left: 2 };
        window.qaStats = {};
      }, n);
      await p.waitForTimeout(720);
    };
    for (const n of [89, 100]) {
      await seed(n);
      await tap(443, 938 + e * 0.81);
      const shot = await snap('preview-' + n);
      assert(
        Object.keys(shot.labels).some(
          (s) => s.includes('分制') && s.includes('领先 2 分胜') && s.includes('试用余'),
        ),
      );
      if (n === 89) assert(Object.keys(shot.labels).some((s) => s.includes('避冰回击或接住风球')));
      if (n !== 100) {
        await p.keyboard.press('Escape');
        await p.waitForTimeout(640);
      }
    }
    await tap(450, 1477 + e * 0.8);
    for (const [key, n, score, expected] of [
      ['tie-11', 100, [10, 10], '平分 · 领先 2 分胜'],
      ['lead-11', 100, [11, 10], '我方赛点'],
      ['tie-7', 89, [7, 7], '平分 · 领先 2 分胜'],
      ['tie-5', 4, [4, 4], '一球决胜'],
    ]) {
      await p.evaluate(
        ({ n, score }) => {
          const g = window.tennis;
          const frame = (window.realFrame ??= g.frame.bind(g));
          g.frame = () => {};
          if (g.activitySlot !== n - 1) {
            g.home();
            g.beginActivity('island', n - 1);
          }
          for (let i = 0; i < 1600; i++) {
            frame(1 / 120, 0, 0);
            if (g.phase === 'live' && g.ball.age > 0.51) break;
          }
          g.score = score;
          g.round = score[0] + score[1];
          window.qaStats = {};
        },
        { n, score },
      );
      await p.waitForTimeout(1080);
      const shot = await snap(key);
      assert.equal(shot.slot, n - 1);
      assert.equal(shot.phase, 'live');
      assert(expected in shot.labels);
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(root + '/results.json', JSON.stringify({ checks, errors }, null, 2));
  await browser.close();
  await server.close();
  console.log(checks.length, 'screens');
}
