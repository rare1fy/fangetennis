import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const output = 'qa-output/m3/night4/late/screens';
await mkdir(output, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5636, strictPort: true, watch: null, hmr: false },
  cacheDir: 'qa-output/m3/night4/late/cache',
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
  for (const h of [640, 800]) {
    const page = await browser.newPage({
      viewport: { width: 360, height: h },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const edge = h === 640 ? 0 : 135;
    page.on('pageerror', (err) => errors.push(err.message));
    const snap = async (name) => {
      const item = await page.evaluate(() => {
        const g = window.tennis;
        return {
          mode: g.mode,
          stage: g.activitySlot + 1,
          hint: g.coachHint,
          offered: g.islands.offers.used,
          loan: g.islands.offers.loan,
          trial: g.islandTrial,
          trialSet: g.islandGear?.three,
          fit: g.mode === 'end' ? window.hintWidth : undefined,
        };
      });
      checks.push({ h, name, ...item });
      await page.screenshot({ path: output + '/' + h + '-' + name + '.png', scale: 'css' });
      console.log(h, name, item.hint, item.mode);
      return item;
    };
    await page.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        const [t, x, y, limit] = args;
        if (String(t).includes('最后一球'))
          window.hintWidth = { t, limit, actual: this.measureText(t).width };
        return draw.apply(this, args);
      };
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => window.tennis?.mode === 'home');
    await page.waitForTimeout(1400);
    for (const kind of ['before', 'after']) {
      await page.evaluate(
        ([kind, h]) => {
          const g = window.tennis;
          if (g.mode !== 'home') g.home();
          const slot = h === 640 ? 95 : 99;
          g.islands.cleared.fill(10, 0, 9);
          g.islands.cleared[9] = slot % 10;
          g.islands.m1.introSeen = true;
          g.islands.losses[slot] = 4;
          g.islands.m1.stars[slot] = 4;
          g.islands.offers.loan = { hero: g.hero, id: 79, left: 3 };
          g.beginActivity('island', slot);
          g.phase = 'live';
          g.score = [2, g.target - 1];
          g.fire(1, 1, 0, true);
          g.x = 0;
          g.z = 8;
          const tx = h === 640 ? -4.6 : 4.6;
          Object.assign(g.ball, {
            tx,
            forecast: tx,
            tz: 8,
            to: 0,
            age: 0.995,
            duration: 1,
            bounced: false,
            finisher: -1,
            element: -1,
            mix: -1,
            split: false,
            hidden: false,
            fooled: false,
            lift: false,
          });
          g.advance(1 / 60, 0, 0);
          if (!g.ball.firstGap) throw Error('no first-bounce reading');
          // The player arrives after the first bounce. Hide only the saved
          // observation in the comparison, leaving the final positions identical.
          if (kind === 'before') delete g.ball.firstGap;
          g.x = tx;
          g.z = 8;
          g.won(1);
          g.showResult(1);
        },
        [kind, h],
      );
      await page.waitForTimeout(1880);
      const row = await snap(kind);
      assert.equal(row.mode, 'end');
      assert.equal(
        row.hint,
        kind === 'before'
          ? '早点回中，站稳再接'
          : h === 640
            ? '提前往左，赶在落地前'
            : '提前往右，赶在落地前',
      );
      assert.equal(row.offered, 0);
      assert.equal(row.loan.left, 2);
      assert(row.fit?.t.includes(row.hint));
    }
    await page.touchscreen.tap(704 * 0.4, (1273 + edge * 0.48) * 0.4 + (h - 640) / 2);
    await page.waitForTimeout(1180);
    const trial = await snap('free');
    assert.equal(trial.trial, true);
    assert.equal(trial.trialSet, 6);
    assert.equal(trial.mode, 'play');
    assert.equal(trial.offered, 0);
    assert.equal(trial.loan.left, 2);
    assert.equal(trial.hint, '');
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(output + '/results.json', JSON.stringify({ checks, errors }, null, 2));
  await browser.close();
  await server.close();
}
