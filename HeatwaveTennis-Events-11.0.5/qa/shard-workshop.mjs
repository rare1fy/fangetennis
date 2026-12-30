import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const base = 'qa-output/m3/workshop';
await mkdir(base, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5767, hmr: false, watch: null },
  cacheDir: base + '/cache',
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
});
const errors = [];
try {
  await Promise.all(
    [640, 800].map(async (h) => {
      const p = await browser.newPage({
        viewport: { width: 360, height: h },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      });
      p.on('pageerror', (e) => {
        console.error(e);
        errors.push(e.message);
      });
      const e = h === 640 ? 0 : 135;
      const tap = async (x, y, wait = 370) => {
        await p.touchscreen.tap(0.4 * x, 0.4 * y + (h - 640) / 2);
        await p.waitForTimeout(wait);
      };
      const snap = async (key) => {
        await p.screenshot({ path: base + '/' + h + '-' + key + '.png' });
        console.log(h, key);
      };
      const back = async () => {
        await p.keyboard.press('Escape');
        await p.waitForTimeout(530);
      };
      await p.goto(server.resolvedUrls.local[0]);
      await p.waitForFunction(() => window.tennis?.mode === 'home');
      await p.waitForTimeout(1850);
      await p.evaluate((h) => {
        const g = window.tennis;
        g.islands.cleared[0] = 7;
        g.islands.m1.introSeen = true;
        if (h === 640) g.islands.m1.lessonsRead |= 256;
        if (h === 640) g.gear.owned = Array.from({ length: 90 }, (_, i) => i);
        else g.gear.owned.push(30, 60);
        g.gear.shards = 200;
        g.islands.boxes = [
          { seq: 1, items: [20], readyAt: 0 },
          { seq: 2, items: [32, 44], readyAt: Date.now() + 1800000 },
          { seq: 3, items: [71, 22, 30], readyAt: Date.now() + 7200000 },
        ];
        g.islands.m1.chestSeq = 3;
      }, h);
      await tap(300, 1190 + e, 850);
      await tap(515, 1010 + e * 0.25, 820);
      await snap('gear');
      await tap(730, 922 + e * 0.2);
      await snap('shop');
      const before = await p.evaluate(() => window.tennis.islands.boxes);
      await tap(690, 685);
      await snap('exchange');
      await tap(250, 1042);
      assert.equal(await p.evaluate(() => window.tennis.gear.shards), 200);
      await back();
      await snap('equipped');
      await back();
      await back();
      await tap(85, 500 - e * 0.52, 630);
      await tap(188, 1480 + e);
      await snap('court');
      await tap(680, 855);
      await snap('party');
      await tap(600, 1042);
      assert.ok(await p.evaluate(() => window.tennis.gear.shards < 200 && window.tennis.islands.m1.party > 0));
      assert.deepEqual(await p.evaluate(() => window.tennis.islands.boxes), before);
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
