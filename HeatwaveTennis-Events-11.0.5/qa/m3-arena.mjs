// Run on a local Vite development preview, using isolated browser storage.
// The score setup is for UI and persistence checks only.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const dir = 'qa-output/m3/arena/' + (process.argv[2] || 'review');
await mkdir(dir, { recursive: true });
const server = process.env.QA_URL ? null : await createServer({
  server: { host: '127.0.0.1', port: 5219, strictPort: true, watch: null, hmr: false },
});
await server?.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const errors = [], log = [];
try {
  for (const height of process.argv[3] ? [Number(process.argv[3])] : [640, 800]) {
    const page = await browser.newPage({ viewport: { width: 360, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const e = height === 640 ? 0 : 135;
    const tap = async (x, y) => {
      await page.touchscreen.tap(x * .4, y * .4 + (height - 640) / 2);
      await page.waitForTimeout(480);
    };
    const state = () => page.evaluate(() => {
      const g = window.tennis;
      return { mode: g.mode, activity: g.activity, player: g.hero, balls: g.islands.m1.balls,
        offers: g.islands.offers.used, advice: g.coachHint, score: g.score, ...g.islands.arena };
    });
    const snap = async name => {
      await page.screenshot({ path: dir + '/' + height + '-' + name + '.png', scale: 'css' });
      const s = await state();
      log.push({ height, name, ...s });
      console.log(height, name, s.mode, s.activity, s.phase, s.stage);
    };
    const action = () => tap(484, 1481 + e * .83);
    const reload = async name => {
      const before = await page.evaluate(() => window.tennis.islands.arena);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
      await page.reload();
      await page.waitForFunction(() => window.tennis?.mode === 'home');
      await page.waitForTimeout(1450);
      await tap(636, 1480 + e);
      await tap(380, 1490 + e);
      await tap(791, 74 - e);
      await snap(name);
      assert.deepEqual(await page.evaluate(() => window.tennis.islands.arena), before);
    };
    const decide = async side => {
      assert.equal((await state()).activity, 'arena');
      await page.evaluate(side => {
        const g = window.tennis;
        g.score[side] = g.target - 1;
        g.won(side);
        g.showResult(side);
      }, side);
      await page.waitForTimeout(1450);
    };
    await page.goto(process.env.QA_URL || 'http://127.0.0.1:5219/');
    await page.waitForFunction(() => window.tennis?.mode === 'home');
    await page.waitForTimeout(1800);
    await page.evaluate(() => {
      const s = window.tennis.islands;
      s.cleared.fill(10, 0, 2);
      s.m1.introSeen = true;
    });
    await tap(636, 1480 + e);
    await tap(380, 1490 + e);
    await snap('challenge');
    await tap(791, 74 - e);
    await snap('locked');
    await page.evaluate(() => window.tennis.islands.cleared[2] = 10);
    await page.waitForTimeout(400);
    await snap('trial');
    await page.evaluate(() => window.tennis.islands.cleared.fill(10, 0, 6));
    await page.waitForTimeout(400);
    await snap('schedule');
    await action();
    await snap('versus');
    assert.equal((await state()).phase, 'playing');
    if (height === 640) {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.tennis.mode === 'pause', null, { timeout: 3000 });
      await page.waitForTimeout(560);
      await snap('paused');
      const paused = await state();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.tennis.mode === 'play', null, { timeout: 3000 });
      assert.deepEqual((await state()).score, paused.score);
    }
    await decide(0);
    await snap('won');
    await action();
    await snap('pick');
    assert.equal((await state()).phase, 'pick');
    if (height === 640) await reload('resume-pick');
    await tap(400, 821);
    await snap('choice');
    await action();
    await snap('second');
    assert.equal((await state()).phase, 'ready');
    if (height === 640) await reload('resume-ready');
    await tap(450, 1042 + e * .23);
    await snap('skill');
    await tap(779, 84 - e);
    await snap('confirm');
    await tap(658, 1481 + e * .83);
    await action();
    if (height === 640) {
      await page.evaluate(() => {
        const g = window.tennis;
        for (let i = 0; i < 12000 && g.mode === 'play'; i++) g.frame(1 / 30, 0, 0);
      });
      await page.waitForTimeout(1650);
      assert((await state()).advice);
    } else await decide(1);
    await snap('loss');
    await action();
    await snap('revive');
    assert.equal((await state()).phase, 'loss');
    if (height === 800) {
      await page.evaluate(() => Object.assign(window.tennis.islands.offers, { date: 99991231, used: 6 }));
      await page.waitForTimeout(420);
      await snap('daily-limit');
      await tap(779, 84 - e);
      await snap('retire-confirm');
      await tap(666, 1481 + e * .83);
      await page.evaluate(() => Object.assign(window.tennis.islands.offers, { date: 0, used: 0 }));
      await page.waitForTimeout(420);
    }
    await tap(633, 1481 + e * .83);
    const revived = await state();
    assert.equal(revived.revived, true);
    assert.equal(revived.skills.length, 1);
    await decide(1);
    await action();
    await snap('out');
    assert.equal((await state()).phase, 'out');
    if (height === 640) {
      await action();
      for (let i = 0; i < 6; i++) {
        await decide(0);
        await action();
        if (i === 5) break;
        await tap(390, 553);
        await action();
        if (i === 4) await snap('final');
        await action();
      }
      await snap('crown');
      assert.equal((await state()).balls, 24);
      assert.equal((await state()).champions, 1 << (await state()).player);
      await page.evaluate(() => window.tennis.islands.arena.champions = 63);
      await page.waitForTimeout(500);
      await snap('all-champions');
    } else {
      await action();
      await decide(1);
      await action();
      const lost = await state();
      await tap(206, 1481 + e * .83);
      await snap('restart-confirm');
      await tap(206, 1481 + e * .83);
      const fresh = await state();
      assert.equal(fresh.mode, 'play');
      assert.equal(fresh.stage, 0);
      assert.equal(fresh.serial, lost.serial + 1);
      assert.equal(fresh.offers, lost.offers);
      assert.equal(fresh.wins, lost.wins);
      await snap('free-restart');
      await decide(1);
      await action();
      await tap(779, 84 - e);
      await tap(206, 1481 + e * .83);
      await snap('retired');
      assert.equal((await state()).phase, 'out');
      assert.equal((await state()).offers, fresh.offers);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(dir + '/checks' + (process.argv[3] || '') + '.json', JSON.stringify({ errors, log }, null, 2));
  await browser.close();
  await server?.close();
}
