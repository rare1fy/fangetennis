import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const tag = process.argv[2] || 'pass1';
assert.match(tag, /^[a-z0-9-]+$/);
const output = 'qa-output/m3/night5/learn/' + tag;
await mkdir(output, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 5637, strictPort: true, watch: null, hmr: false },
  cacheDir: 'qa-output/m3/night5/learn/cache',
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] });
const checks = [],
  errors = [];
const fixtures = [
  { stage: 2, loss: 0, x: -4.6, z: 8, key: 'first', expect: ['往左拖进落点圈', '技巧星已保留', '助阵'] },
  { stage: 4, loss: 0, x: 0, z: 4, key: 'short', expect: ['短球，往上拖进圈', '技巧星已保留', '助阵'] },
  {
    stage: 11,
    loss: 2,
    x: 0,
    z: 11,
    full: true,
    key: 'third',
    expect: ['深球，往下拖进圈', '技巧星已保留', '推荐 雷影'],
  },
  {
    stage: 30,
    loss: 2,
    x: 4.5,
    z: 8,
    full: true,
    key: 'middle',
    expect: ['提前往右，赶在落地前', '技巧星已保留', '推荐 雷影'],
  },
  {
    stage: 20,
    loss: 4,
    x: 4.5,
    z: 8,
    key: 'trial',
    expect: ['往右拖进落点圈', '技巧星已保留', '试用一局', '推荐 雷影'],
  },
];
try {
  for (const h of [640, 800]) {
    const p = await browser.newPage({
      viewport: { width: 360, height: h },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const edge = h === 640 ? 0 : 135;
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.fillText;
      window.words = {};
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        const [t, x, y, limit] = args;
        if (
          typeof t === 'string' &&
          /最后一球|已保留|助阵|试用一局|推荐|重赛|调整装备|再来一次|返回本关|史诗/.test(t)
        ) {
          window.words[t] = { x, y, limit, actual: this.measureText(t).width };
        }
        return draw.apply(this, args);
      };
    });
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(() => window.tennis?.mode === 'home');
    await p.waitForTimeout(1200);
    for (const v of fixtures) {
      await p.evaluate(({ stage, x, z, loss, full }) => {
        const g = window.tennis;
        if (g.mode !== 'home') g.home();
        const slot = stage - 1,
          gym = Math.floor(slot / 10);
        g.islands.cleared.fill(0);
        g.islands.cleared.fill(10, 0, gym);
        g.islands.cleared[gym] = slot % 10;
        g.islands.m1.introSeen = true;
        g.islands.losses[slot] = loss;
        g.islands.m1.stars[slot] = loss ? 6 : 0;
        g.islands.boxes = full ? [1, 2, 3, 4].map((seq) => ({ seq, items: [0] })) : [];
        g.hero = stage <= 3 ? 0 : stage <= 10 ? 1 : 2;
        if (stage === 2) g.circuit.xp[g.hero] = g.tour.mp[g.hero] = 29;
        g.beginActivity('island', slot, false, !!full);
        g.score = [2, g.target - 1];
        g.stat.perfect = 12;
        g.stat.longest = 8;
        g.phase = 'live';
        g.fire(1, 1, 0, true);
        g.x = 0;
        g.z = 8;
        Object.assign(g.ball, {
          tx: x,
          forecast: x,
          tz: z,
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
        if (!g.ball.firstGap) throw Error('No first bounce');
        g.x = x;
        g.z = z;
        g.won(1);
        g.showResult(1);
        window.words = {};
      }, v);
      await p.waitForTimeout(1780);
      const row = await p.evaluate(() => {
        const g = window.tennis;
        return {
          mode: g.mode,
          hero: g.hero,
          stage: g.activitySlot + 1,
          score: g.score,
          first: g.ball.firstGap,
          tip: g.coachHint,
          stars: g.m1Result.after,
          offers: g.islands.offers.used,
          words: window.words,
        };
      });
      checks.push({ h, key: v.key, ...row });
      await p.screenshot({ path: output + '/' + h + '-' + v.key + '.png', scale: 'css' });
      console.log(h, v.key, row.tip, row.stars);
      assert.equal(row.mode, 'end');
      assert.equal(row.stage, v.stage);
      assert.equal(row.offers, 0);
      assert(row.stars & 6);
      const words = Object.keys(row.words).join('|');
      for (const label of v.expect) assert(words.includes(label), label + ': ' + words);
      if (v.key === 'trial') {
        await p.touchscreen.tap(704 * 0.4, (1273 + edge * 0.48) * 0.4 + (h - 640) / 2);
        await p.waitForTimeout(750);
        const res = await p.evaluate(() => {
          const g = window.tennis;
          return [g.mode, g.islandTrial, g.islands.offers.used, g.coachHint];
        });
        assert.deepEqual(res, ['play', true, 0, '']);
        checks.push({ h, key: 'trial-tap', res });
      }
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(output + '/results.json', JSON.stringify({ checks, errors }, null, 2));
  await browser.close();
  await server.close();
}
