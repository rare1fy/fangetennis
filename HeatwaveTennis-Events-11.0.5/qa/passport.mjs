import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const base = 'qa-output/m3/passport';
await mkdir(base, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5768, hmr: false, watch: null },
  cacheDir: base + '/cache',
  logLevel: 'error',
});
await server.listen();
const b = await chromium.launch({
  channel: 'msedge',
  args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
});
const errors = [];
try {
  await Promise.all(
    [640, 800].map(async (h) => {
      const p = await b.newPage({
        viewport: { width: 360, height: h },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      });
      p.on('pageerror', (err) => errors.push(err.message));
      const e = h === 640 ? 0 : 135;
      const tap = async (x, y, wait = 550) => {
        await p.touchscreen.tap(0.4 * x, 0.4 * y + (h - 640) / 2);
        await p.waitForTimeout(wait);
      };
      const snap = async (k) => {
        await p.screenshot({ path: base + '/' + h + '-' + k + '.png' });
        console.log(h, k);
      };
      const back = async () => {
        await p.keyboard.press('Escape');
        await p.waitForTimeout(640);
      };
      await p.goto(server.resolvedUrls.local[0]);
      await p.waitForFunction(() => window.tennis?.mode === 'home');
      await p.waitForTimeout(1600);
      await snap('lobby');
      await tap(809, 208 - e, 920);
      await snap('day1');
      await tap(798, 1058 + e * 0.5);
      await snap('day7');
      await back();
      await p.evaluate(() => {
        const g = window.tennis;
        g.islands.passport = {
          start: 20000,
          opened: 7,
          matches: [1, 2, 2, 2, 2, 2, 2],
          progress: [1, 2, 4, 1, 2, 4, 2],
          claimed: 0,
        };
        g.islands.cleared[0] = g.islands.cleared[1] = 10;
        g.islands.m1.stars.fill(7, 0, 20);
        g.islands.m1.introSeen = true;
        g.islands.m1.lessonsRead = 511;
      });
      await tap(809, 208 - e, 920);
      await tap(798, 1058 + e * 0.5);
      await tap(822, 489 - e * 0.42);
      await tap(546, 1470 + e * 0.8);
      await snap('got');
      assert.equal(await p.evaluate(() => window.tennis.islands.passport.claimed), 64);
      await tap(546, 1470 + e * 0.8);
      await snap('equip');
      await back();
      await back();
      await tap(627, 1481 + e, 1530);
      await tap(142, 200 - e, 1100);
      await snap('cabinet');
      await tap(680, 1335 + e * 0.37);
      await snap('cupgift');
      await tap(546, 1470 + e * 0.8);
      await snap('cupwin');
      assert.equal(await p.evaluate(() => window.tennis.islands.passport.claimed), 192);
      await back();
      await snap('cupback');
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  await server.close();
}
