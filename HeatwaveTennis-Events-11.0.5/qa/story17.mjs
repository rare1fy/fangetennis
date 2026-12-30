import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const base = "qa-output/m3/story17";
await mkdir(base, { recursive: true });
import { createServer } from "vite";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5774, hmr: false, watch: null },
  cacheDir: base + "/cache",
  logLevel: "error",
});
await server.listen();
const b = await chromium.launch({
  channel: "msedge",
  args: [
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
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
      p.on("pageerror", (err) => errors.push(err.message));
      const e = h === 640 ? 0 : 135;
      const tap = async (x, y, wait = 550) => {
        await p.touchscreen.tap(0.4 * x, 0.4 * y + (h - 640) / 2);
        await p.waitForTimeout(wait);
      };
      const snap = async (k) => {
        await p.screenshot({ path: base + "/" + h + "-" + k + ".png" });
        console.log(h, k);
      };
      const back = async () => {
        await p.keyboard.press("Escape");
        await p.waitForTimeout(600);
      };
      await p.goto(server.resolvedUrls.local[0]);
      await p.waitForFunction(() => window.tennis?.mode === "home");
      await p.waitForTimeout(1800);

      const enter = async (slot) => {
        await p.evaluate((n) => {
          const g = window.tennis;
          g.home();
          g.islands.m1.introSeen = true;
          for (let i = 0; i < 10; i++)
            g.islands.cleared[i] = Math.min(10, Math.max(0, n - i * 10));
          g.beginActivity("island", n);
        }, slot);
        await p.waitForFunction(
          () => window.tennis.mode === "play" && window.tennis.delay <= 2.7,
        );
        await p.waitForTimeout(250);
      };
      const state = () =>
        p.evaluate(() => {
          const g = window.tennis;
          return [
            g.delay,
            g.time,
            g.islands.m1.seenRules,
            g.islands.m1.lessonsRead,
            g.phase,
            !!g.joy,
          ];
        });
      await tap(636, 1480 + e, 800);
      for (let i = 1; i <= 4; i++) {
        await snap("intro" + i);
        await tap(450, 1480 + e * 0.78);
      }
      assert.ok(await p.evaluate(() => window.tennis.islands.m1.introSeen));
      await back();
      await back();
      await enter(2);
      const before = await state();
      await snap("lava");
      await tap(92, 75, 850);
      await tap(400, 655, 450);
      assert.deepEqual(await state(), before);
      await tap(450, 1140, 400);
      assert.equal((await state())[2], 8192);
      assert.ok((await state())[0] < before[0]);
      await p.reload();
      await p.waitForFunction(() => window.tennis?.mode === "home");
      await p.waitForTimeout(1100);
      await enter(2);
      assert.ok((await state())[0] < 2.6);
      await p.waitForFunction(() => window.tennis.phase !== "ready");
      await enter(3);
      await snap("volcano");
      await tap(450, 1010);
      assert.equal((await state())[2], 12288);
      await enter(10);
      await snap("mentor");
      await p.keyboard.press("Enter");
      await p.evaluate(() => window.tennis.won(0));
      await p.waitForFunction(() => window.tennis.round === 1);
      await p.waitForTimeout(420);
      await snap("teacher");
      const rules = (await state())[2];
      await tap(450, 1140);
      assert.equal((await state())[3] & 128, 128);
      assert.equal((await state())[2], rules);
      await p.evaluate(() => {
        const g = window.tennis;
        g.home();
        g.gear.owned.push(7);
      });
      await p.waitForTimeout(700);
      await tap(819, 534 - e * 0.52, 950);
      await snap("gear");
      assert.equal((await state())[3] & 256, 0);
      await tap(595, 1108, 800);
      await snap("equip");
      assert.equal((await state())[3] & 256, 256);
      await tap(640, 1480 + 0.78 * e, 650);
      assert.equal(
        await p.evaluate(() => window.tennis.gear.slots[window.tennis.hero][1]),
        7,
      );
      await snap("equipped");
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  await server.close();
}
