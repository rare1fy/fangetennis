import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const base = "qa-output/m3/ice18";
await mkdir(base, { recursive: true });
import { createServer } from "vite";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5792, hmr: false, watch: null },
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
      const snap = async (k) => {
        await p.screenshot({ path: base + "/" + h + "-" + k + ".png" });
        console.log(h, k);
      };
      await p.goto(server.resolvedUrls.local[0]);
      await p.waitForFunction(() => window.tennis?.mode === "home");
      await p.waitForTimeout(1800);

      for (const side of [0, 1]) {
        await p.evaluate((side) => {
          const g = window.tennis;
          g.frame = () => {};
          g.home();
          g.roomEngine(side ? [0, 2] : [2, 0], 0);
          Object.assign(g, {
            phase: "live",
            time: 6,
            eventId: -1,
            x: 0,
            ai: 0,
            z: 8,
            aiZ: 8,
            secondInput: [0, 0],
          });
          g.hits[side] = 2;
          g.ball = {
            x: 0,
            tx: 0,
            tz: side ? -8 : 8,
            z: side ? -8 : 8,
            h: 1.2,
            speed: 17,
            finisher: -1,
            element: -1,
            to: side,
          };
          g.energy[side] = 4;
          g.fire(side, 2, 0.3);
          g.hitstop = 0;
          g.focus = undefined;
        }, side);
        for (const delay of [0, 0.07, 0.2]) {
          const state = await p.evaluate((delay) => {
            const g = window.tennis,
              b = g.ball;
            for (
              let i = 0;
              i < 400 && (!b.clip || g.time - b.clipAt < delay);
              i++
            ) {
              g.time += 1 / 240;
              g.advance(1 / 240, 0, 0);
              b.realAge = b.age;
            }
            return [b.finisher, b.clip, b.h, b.z, b.duration, b.age, g.mode];
          }, delay);
          console.log(state);
          assert.equal(state[0], 2);
          assert.equal(state[1], true);
          await p.waitForTimeout(400);
          await snap(side + "-" + Math.round(delay * 100));
        }
      }
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  await server.close();
}
