import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const root = 'qa-output/m3/night7/arena/', tag = process.argv[2] || 'after', before = tag === 'before';
assert.match(tag, /^[a-z0-9-]+$/);
const dir = root + tag;
await mkdir(dir, { recursive: true });
const server = await createServer({
  plugins: before ? [{
    name: 'previous-arena', enforce: 'pre', async load(id) {
      for (const module of ['core','ui']) if (id.endsWith('/src/' + module + '/m3Arena.ts'))
        return readFile(root + 'pre/' + module + '.ts', 'utf8');
    },
  }] : [],
  server: { host: '127.0.0.1', port: 5684, strictPort: true, watch: null, hmr: false },
  cacheDir: root + 'cache', logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] });
const errors = [], screens = [];
try {
  for (const h of [640, 800]) {
    const e = h === 640 ? 0 : 135;
    const p = await browser.newPage({
      viewport: { width: 360, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    });
    p.on('pageerror', (err) => errors.push(err.message));
    await p.addInitScript(() => {
      const monday = Date.parse('2027-01-04T00:00:00+08:00');
      window.left = Number(sessionStorage.getItem('time-left') ?? 3600000);
      Date.now = () => monday - window.left;
    });
    const coords = (x, y) => [.4 * x, .4 * y + (h - 640) / 2];
    const tap = async (x, y, ms = 620) => {
      await p.touchscreen.tap(...coords(x, y));
      await p.waitForTimeout(ms);
    };
    const enter = async () => {
      await tap(636, 1480 + e);
      await tap(380, 1490 + e);
      await tap(791, 74 - e);
    };
    const snap = async (key) => {
      await p.waitForTimeout(420);
      const state = await p.evaluate(async () => {
        const { choices } = await import('/src/core/m3Arena.ts');
        const g = window.tennis;
        return { left: window.left, arena: g.islands.arena, choices: choices(g.islands.arena),
          used: g.islands.offers.used, balls: g.islands.m1.balls, mode: g.mode };
      });
      assert.equal(state.used, 0);
      assert.equal(state.balls, 0);
      assert.equal(state.mode, 'home');
      await p.screenshot({ path: dir + '/' + h + '-' + key + '.png', scale: 'css' });
      screens.push({ key, h, ...state });
      console.log(h, key, state.arena.phase, state.choices);
      return state;
    };
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1550);
    const draws = await p.evaluate(async () => {
      const g = window.tennis;
      g.islands.cleared.fill(10, 0, 6);
      g.islands.m1.introSeen = true;
      const { arenaWeek, choices, arenaFrom } = await import('/src/core/m3Arena.ts');
      const results = [];
      let mask = 0;
      for (let serial = 1; serial <= 500 && mask !== 4095; serial++) {
        const a = { ...arenaFrom(), week: arenaWeek(), hero: 0, length: 6, serial, phase:'pick',
          best: 6, champions: 4, stage: 1, wins: 3, skills: [] };
        for (let i = 1; i < 5; i++) {
          a.skills.push(choices(a)[(serial + i) % 3]);
          a.stage++;
        }
        const next = choices(a).reduce((bits,id) => bits | (1 << id), mask);
        if (next !== mask) { results.push(a); mask = next; }
      }
      if (mask !== 4095) throw Error('Missing one or more skills');
      g.islands.arena = results[0];
      g.saveIsland();
      return results;
    });
    await enter();
    for (const [i, a] of draws.entries()) {
      await p.evaluate((a) => { window.tennis.islands.arena = a; window.tennis.saveIsland(); }, a);
      await snap('cards-' + i);
    }
    await p.evaluate(() => { window.left = 299000; });
    await snap('pick-near');
    await p.evaluate(() => { window.left = 9000; sessionStorage.setItem('time-left', '9000'); });
    const pick = await snap('pick');
    await p.reload();
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1350);
    await enter();
    const saved = await snap('pick-reload');
    assert.deepEqual(saved.arena, pick.arena);
    assert.deepEqual(saved.choices, pick.choices);
    await tap(340, 840);
    await tap(450, 1480 + e * .83);
    const final = await snap('final');
    assert.equal(final.arena.phase, 'ready');
    await p.reload();
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1350);
    await enter();
    assert.deepEqual((await snap('final-reload')).arena, final.arena);
    await p.mouse.move(...coords(774, 78 - e));
    await p.mouse.down();
    await p.evaluate(() => { window.left = 0; sessionStorage.setItem('time-left', '0'); });
    await p.waitForTimeout(280);
    await p.mouse.up();
    const expired = await snap('expired');
    assert.equal(expired.arena.phase, 'expired');
    assert.equal(expired.arena.best, 6);
    assert.equal(expired.arena.champions, 4);
    assert.equal(expired.arena.wins, 0);
    await p.reload();
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1350);
    await enter();
    const fresh = await snap('expired-reload');
    assert.deepEqual(fresh.arena, expired.arena);
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(dir + '/results.json', JSON.stringify({ screens, errors }, null, 2));
  await browser.close();
  await server.close();
}
