import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const tag = process.argv[2] || 'after',
  before = tag === 'before';
assert.match(tag, /^[a-z0-9-]+$/);
const root = 'qa-output/m3/night6/arena/',
  dir = root + tag;
await mkdir(dir, { recursive: true });
const plugins = before
  ? [
      {
        name: 'old-arena-ui',
        enforce: 'pre',
        async load(id) {
          if (id.endsWith('/src/ui/m3Arena.ts')) {
            const code = await readFile(root + 'pre-ui/m3Arena.ts', 'utf8');
            return code.replace(
              'export class ArenaScreen {',
              'export class ArenaScreen { dismissConfirm(){return false;}',
            );
          }
        },
      },
    ]
  : [];
const server = await createServer({
  plugins,
  server: { host: '127.0.0.1', port: 5683, strictPort: true, watch: null, hmr: false },
  cacheDir: root + 'cache',
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] });
const screens = [],
  errors = [];
try {
  for (const h of [640, 800]) {
    const e = h === 640 ? 0 : 135;
    const p = await browser.newPage({
      viewport: { width: 360, height: h },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    p.on('pageerror', (err) => errors.push(err.message));
    const tap = async (x, y, ms = 530) => {
      await p.touchscreen.tap(0.4 * x, 0.4 * y + (h - 640) / 2);
      await p.waitForTimeout(ms);
    };
    const footer = 1480 + e * 0.83;
    const state = () =>
      p.evaluate(() => {
        const g = window.tennis;
        return {
          mode: g.mode,
          hero: g.hero,
          gear: g.gear.slots,
          arena: g.islands.arena,
          offers: g.islands.offers.used,
          balls: g.islands.m1.balls,
          score: g.score,
        };
      });
    const snap = async (key) => {
      const s = await state();
      await p.screenshot({ path: dir + '/' + h + '-' + key + '.png', scale: 'css' });
      screens.push({ key, h, ...s });
      console.log(h, key, s.mode, s.hero, s.arena.phase, s.arena.stage, s.balls);
      assert.equal(s.offers, 0);
      return s;
    };
    const loseOrWin = async (side) => {
      await p.evaluate((side) => {
        const g = window.tennis;
        if (g.mode !== 'play') throw Error('expected play');
        g.score = [2, 2];
        g.won(side);
        g.showResult(side);
      }, side);
      await p.waitForTimeout(1510);
    };
    const returnArena = () => tap(450, 1486 + e * 0.72, 670);
    const start = () => tap(450, footer);
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1380);
    await p.evaluate(() => {
      const g = window.tennis;
      g.islands.cleared.fill(10, 0, 6);
      g.islands.m1.introSeen = true;
      g.gear.slots[1] = [3, 4, 5];
      g.selectHero(1);
      g.saveIsland();
    });
    await p.waitForTimeout(600);
    const enter = async () => {
      await tap(636, 1480 + e, 800);
      await tap(380, 1490 + e, 680);
      await tap(791, 74 - e, 640);
    };
    await enter();
    const initial = await snap('entry');
    await start();
    assert.equal((await state()).arena.phase, 'playing');
    await loseOrWin(0);
    await snap('result');
    await returnArena();
    const picked = await snap('pick');
    assert.equal(picked.arena.phase, 'pick');
    await tap(400, 821);
    await start();
    const ready = await snap('ready');
    assert.equal(ready.arena.phase, 'ready');
    await p.evaluate(() => window.tennis.selectHero(0));
    await p.reload();
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1450);
    await enter();
    const mismatch = await snap('mismatch');
    assert.equal(mismatch.hero, 0);
    assert.deepEqual(mismatch.arena, ready.arena);
    if (before) await p.evaluate(() => window.tennis.selectHero(1));
    else {
      await tap(450, footer, 115);
      await tap(450, footer, 400);
    }
    await p.waitForTimeout(480);
    const restored = await snap('restore');
    assert.equal(restored.mode, 'home');
    assert.equal(restored.hero, 1);
    assert.deepEqual(restored.gear, initial.gear);
    assert.deepEqual(restored.arena, ready.arena);
    await tap(777, 80 - e);
    await snap('end-confirm');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(600);
    const cancelled = await snap('back');
    assert.deepEqual(cancelled.arena, ready.arena);
    if (before) {
      await tap(380, 1490 + e, 640);
      await tap(791, 74 - e, 680);
    }
    await start();
    await loseOrWin(1);
    await returnArena();
    const failed = await snap('failed');
    assert.equal(failed.arena.phase, 'loss');
    await p.evaluate(() => window.tennis.selectHero(0));
    await p.waitForTimeout(430);
    await snap('loss-mismatch');
    if (before) await p.evaluate(() => window.tennis.selectHero(1));
    else {
      await tap(638, footer, 110);
      await tap(638, footer, 500);
      const revive = await snap('revive-ready');
      assert.equal(revive.hero, 1);
      assert.equal(revive.arena.phase, 'loss');
    }
    await tap(200, footer, 130);
    if (!before) await tap(200, footer, 510);
    await snap('restart');
    await tap(200, footer, 610);
    const fresh = await snap('new-round');
    assert.equal(fresh.arena.phase, 'playing');
    assert.equal(fresh.arena.serial, 2);
    assert.equal(fresh.arena.wins, 1);
    assert.equal(fresh.arena.stage, 0);
    assert.deepEqual(fresh.arena.skills, []);
    await p.evaluate(async () => {
      const g = window.tennis;
      const { choices, pickCard, arenaSlot } = await import('/src/core/m3Arena.ts');
      for (let i = 1; i < 5; i++) {
        g.score = [2, 1];
        g.won(0);
        g.showResult(0);
        g.home();
        const a = g.islands.arena;
        pickCard(g, a, choices(a)[0]);
        g.beginActivity('arena', arenaSlot(g.islands.arena));
      }
    });
    await loseOrWin(0);
    await returnArena();
    await snap('final-pick');
    await tap(400, 820);
    await tap(450, footer, 110);
    await tap(450, footer, 510);
    const double = await snap('double');
    if (!before) {
      assert.equal(double.arena.phase, 'ready');
      await start();
    } else if (double.arena.phase !== 'playing') await start();
    await loseOrWin(0);
    await snap('champion');
    await returnArena();
    const crown = await snap('next');
    assert.equal(crown.arena.phase, 'won');
    assert.equal(crown.arena.champions, 2);
    assert.equal(crown.balls, 24);
    assert.deepEqual(crown.gear, initial.gear);
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(dir + '/results.json', JSON.stringify({ screens, errors }, null, 2));
  await browser.close();
  await server.close();
}
