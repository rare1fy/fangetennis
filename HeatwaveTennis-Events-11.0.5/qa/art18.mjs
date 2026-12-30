import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { createServer } from "vite";
const base = "qa-output/m3/art18";
await mkdir(base, { recursive: true });
const server = await createServer({
  server: { host: "127.0.0.1", port: 5788, hmr: false, watch: null },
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
        await p.waitForTimeout(640);
      };
      await p.goto(server.resolvedUrls.local[0]);
      await p.waitForFunction(() => window.tennis?.mode === "home");
      await p.waitForTimeout(1600);
      await p.evaluate(() => {
        const g = window.tennis;
        g.islands.cleared[0] = 10;
        g.islands.m1.stars.fill(7, 0, 10);
        g.islands.m1.claimed[0] = 63;
        g.islands.m1.introSeen = true;
        g.islands.m1.lessonsRead |= 256;
        g.gear.owned.push(33, 36, 42, 48);
        g.gear.slots[1][0] = 33;
        g.islands.m1.balls = 2800;
        g.islands.m1.owned = ["frame-summer"];
        g.islands.m1.wear.frame = "frame-summer";
        g.islands.boxes = [
          { seq: 1, items: [62, 34, 12], readyAt: Date.now() + 6800000 },
        ];
        g.islands.m1.chestSeq = 1;
        Object.assign(g.islands.voyage, {
          day: Math.floor((Date.now() + 28800000) / 86400000),
          count: 3,
          remaining: 0,
          open: true,
        });
      });
      await p.waitForTimeout(450);
      await snap("lobby");
      await tap(99, 84 - e, 920);
      await snap("profile");
      await tap(201, 1490 + e * 0.49, 770);
      await snap("stats");
      await back();
      await back();
      await tap(300, 1190 + e, 810);
      await tap(515, 1010 + e * 0.25, 650);
      await tap(295, 920 + e * 0.2);
      await tap(451, 1055 + e * 0.2);
      await snap("equipment");
      await tap(609, 1055 + e * 0.2);
      await snap("equipment-locked");
      await back();
      await back();
      await tap(84, 680, 860);
      await snap("shop");
      await tap(640, 1080);
      await snap("frame");
      await back();
      await tap(750, 1300 + e * 0.48);
      // Test complementary pairs across viewports, including every new frame and ball.
      let expectedBalance = 2800;
      const themes =
        h === 640 ? ["bolt", "wave", "leaf"] : ["bloom", "moon", "star"];
      for (const [i, key] of themes.entries()) {
        await tap(750, 1300 + e * 0.48, 790);
        await snap("series" + i);
        for (const [slot, x, price] of [
          ["ball", 250, 90],
          ["frame", 625, 150],
        ]) {
          await tap(x, h === 640 ? 810 : 1150, 540);
          await snap("preview-" + slot + "-" + key);
          await tap(592, 1490 + e * 0.72, 760);
          await tap(650, 1480 + e, 620);
          expectedBalance -= price;
          const actual = await p.evaluate((slot) => {
            const m = window.tennis.islands.m1;
            return [m.wear[slot], m.balls];
          }, slot);
          assert.deepEqual(actual, [slot + "-" + key, expectedBalance]);
        }
      }
      await tap(785, 1495 + e, 960);
      await snap("stickers");
      await tap(145, 810, 720);
      await snap("sticker");
      await back();
      await back();
      await snap("lobby2");
      // Owned looks sort first. Check the same ice ball as owned on one screen
      // and locked on the other, without changing the equipped ball in previews.
      if (h === 640) {
        await p.evaluate(() => window.tennis.islands.m1.owned.push("ball-ice"));
      }
      const courtY = e * 0.49;
      await tap(88, 521 - e * 0.52, 900);
      await tap(350, 808 + courtY, 790);
      await snap("court-balls-1");
      await tap(h === 640 ? 164 : 736, 1045 + courtY, 750);
      await snap("court-ice");
      if (h === 640) {
        await tap(633, 1490 + e, 640);
        assert.equal(
          await p.evaluate(() => window.tennis.islands.m1.wear.ball),
          "ball-ice",
        );
        await snap("court-ice-equipped");
        await tap(736, 1045 + courtY);
        await tap(633, 1490 + e, 640);
      }
      await tap(751, 928 + courtY, 740);
      await snap("court-balls-2");
      await tap(355, 1045 + courtY, 740);
      await snap("court-aurora");
      assert.equal(
        await p.evaluate(() => window.tennis.islands.m1.wear.ball),
        "ball-" + themes[2],
      );
      await back();
      await tap(804, 524, 1050);
      await snap("chest");
      await back();
      await tap(816, 681 - e * 0.52, 700);
      await snap("album");
      await p.evaluate(() => {window.tennis.circuit.xp[2]=165;});
      await tap(228,225-e);
      await tap(386,1268+e*.53);
      await snap("honor");
      await tap(789,390-e);
      await snap("rewards");
      await back();
      await snap("honor-return");
      await back();
      await tap(627, 1481 + e, 1450);
      await snap("map");
      await tap(142, 200 - e, 1030);
      await snap("cups");
      await tap(560, 285 - e, 950);
      await snap("elite");
      await back();
      await tap(380, 1490 + e, 1050);
      for (let i = 0; i < 3; i++) {
        await tap(160 + i * 283, 222 - e, 710);
        await snap("scene" + i);
      }
      await p.reload();
      await p.waitForFunction(() => window.tennis?.mode === "home");
      const saved = await p.evaluate(() => {
        const m = window.tennis.islands.m1;
        return [m.wear.frame, m.wear.ball, m.balls];
      });
      assert.deepEqual(saved, [
        "frame-" + themes[2],
        "ball-" + themes[2],
        expectedBalance,
      ]);
      await p.evaluate(() => {
        const g = window.tennis;
        g.hero = 2;
        g.islands.m1.seenRules = (1 << 19) - 1;
        g.islands.m1.lessonsRead = 511;
        g.beginActivity("island", 0);
      });
      await p.waitForFunction(
        () => window.tennis.mode === "play" && window.tennis.delay <= 1.35,
      );
      await p.waitForTimeout(350);
      await snap("score");
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  await server.close();
}
