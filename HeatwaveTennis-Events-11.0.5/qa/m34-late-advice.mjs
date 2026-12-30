// UI-only fixtures, with distinct initial and deciding misses.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const dir = "qa-output/m3/late/advice";
await mkdir(dir, { recursive: true });
const checks = [],
  errors = [];
const server = await createServer({
  server: {
    host: "127.0.0.1",
    port: 5221,
    strictPort: true,
    watch: null,
    hmr: false,
  },
});
await server.listen();
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  for (const [st, ht, losses, available] of [
    [83, 640, 0, true],
    [96, 800, 2, true],
    [100, 640, 4, true],
    [96, 800, 2, false],
    [61, 800, 0, true],
    [60, 640, 0, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 360, height: ht },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    page.on("pageerror", (e) => errors.push(e.message));
    const prefix = ht + "-" + st + "-" + (available ? "open" : "spent") + "-";
    const e = ht === 640 ? 0 : 135;
    await page.goto("http://127.0.0.1:5221");
    await page.waitForFunction(() => window.tennis?.mode === "home");
    await page.waitForTimeout(1200);
    await page.evaluate(
      ([st, losses, available]) => {
        const g = window.tennis;
        const i = Math.floor((st - 1) / 10);
        g.islands.m1.introSeen = true;
        g.islands.cleared.fill(10, 0, i);
        g.islands.cleared[i] = (st - 1) % 10;
        g.islands.losses[st - 1] = losses;
        if (!available)
          Object.assign(g.islands.offers, { date: 99991231, used: 6 });
        g.beginActivity("island", st - 1);
      },
      [st, losses, available],
    );
    await page.waitForTimeout(680);
    const snap = async (name) => {
      const entry = {
        st,
        ht,
        losses,
        available,
        name,
        ...(await page.evaluate(() => {
          const g = window.tennis;
          return {
            mode: g.mode,
            phase: g.phase,
            activity: g.activity,
            slot: g.activitySlot,
            losses: g.islands.losses[g.activitySlot],
            hint: g.coachHint,
            feedback: g.court?.feedback,
            award: g.m1Result?.earned,
            offers: g.islands.offers.used,
          };
        })),
      };
      checks.push(entry);
      console.log(prefix + name, entry.hint, entry.award);
      await page.screenshot({
        path: dir + "/" + prefix + name + ".png",
        scale: "css",
      });
      return entry;
    };
    await page.evaluate((st) => {
      const g = window.tennis;
      g.phase = "live";
      g.score = st === 83 ? [1, 0] : [2, 2];
      g.round = st === 83 ? 1 : 4;
      g.ball = {
        ...g.ball,
        tx: -4.6,
        tz: 8.2,
        to: 0,
        fooled: false,
        hidden: false,
        split: false,
        lift: false,
        finisher: -1,
      };
      if (g.court && st !== 60)
        g.court.zone = {
          kind: st === 83 ? "wind" : "phantom",
          x: -4.6,
          z: 8.2,
          born: g.time - 0.7,
          at: g.time - 0.7,
          until: g.time + 0.5,
          rx: 0,
          rz: 0,
          dir: -1,
        };
      g.won(1);
    }, st);
    await page.waitForTimeout(300);
    await snap("point");
    await page.evaluate((st) => {
      const g = window.tennis;
      g.ready();
      g.phase = "live";
      g.score = [2, g.target - 1];
      if (st === 61 || st === 100) g.stat.perfect = 12;
      g.ball = {
        ...g.ball,
        tx: st === 83 ? 0 : 4.6,
        tz: st === 83 ? 4.3 : 8.2,
        to: 0,
        fooled: false,
        hidden: false,
        split: false,
        lift: false,
        finisher: -1,
      };
      if (st === 60) g.stat.perfect = 12;
      if (g.court) {
        g.court.opportunities = 2;
        g.court.successes = 0;
        g.court.zone = null;
      }
      g.won(1);
      g.showResult(1);
    }, st);
    await page.waitForTimeout(1700);
    const end = await snap("end");
    assert.equal(end.mode, "end");
    assert.equal(
      end.hint,
      st === 83 ? "落点偏短，提前向前跑" : "提前往右，瞄准金环",
    );
    await page.touchscreen.tap(
      620 * 0.4,
      (1490 + e * 0.76) * 0.4 + (ht - 640) / 2,
    );
    await page.waitForTimeout(650);
    const retry = await snap("retry");
    assert.equal(retry.mode, "play");
    assert.equal(retry.hint, "");
    assert.equal(retry.offers, end.offers);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(
    dir + "/checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  await browser.close();
  await server.close();
}
