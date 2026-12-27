import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'review-tests/事件/返回路径/';
const server = await createServer({
  cacheDir: 'review-tests/tmp/demo1105-vite-cache',
  optimizeDeps: { entries: ['index.html'] },
  server: { host: '127.0.0.1', port: 5501, strictPort: true, hmr: false, watch: null },
  plugins: [
    {
      name: 'event-return',
      enforce: 'pre',
      transform(text, id) {
        if (id.endsWith('/src/main.ts'))
          return (
            text + '\nwindow.readyUI=()=>!!ui && reveal<0;window.readPage=()=>ui.page;window.qaView=()=>view'
          );
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    channel: 'msedge',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const p = await browser.newPage({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 155));
  });
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'commit', timeout: 95000 });
  await p.waitForFunction(() => window.readyUI?.(), null, { timeout: 105000 });
  await p.evaluate(async () => {
    const { Paint } = await import('/src/ui/paint.ts');
    const button = Paint.prototype.button;
    Paint.prototype.button = function (...args) {
      if (window.labelFrame !== this.now) {
        window.labelFrame = this.now;
        window.actionNames = [];
      }
      window.actionNames.push(args[4]);
      return button.apply(this, args);
    };
    const g = window.tennis;
    g.frame = () => {};
    window.readDemo = () => ({
      page: window.readPage(),
      mode: g.mode,
      demo: g.demo10,
      event: g.eventId,
      reward: g.reward,
      buttons: window.actionNames,
      score: g.score,
    });
  });
  for (const height of [640, 800]) {
    const path = out + (height === 640 ? '常规/' : '长屏/');
    await mkdir(path, { recursive: true });
    await p.setViewportSize({ width: 360, height });
    await p.waitForTimeout(550);
    const view = await p.evaluate(() => window.qaView()),
      edge = view.edge || 0,
      log = [];
    const tap = async (x, y) => {
      await p.touchscreen.tap((360 * (x - view.left)) / view.width, (height * (y - view.top)) / view.height);
      await p.waitForTimeout(575);
    };
    const state = () => p.evaluate(() => window.readDemo());
    const shot = async (name, mode, page, label) => {
      const s = await state();
      console.log(name, s.mode, s.page, s.demo, s.buttons);
      assert.deepEqual(errors, []);
      assert.deepEqual([s.mode, s.page], [mode, page]);
      if (label) assert(s.buttons.includes(label));
      log.push({ name, ...s });
      await p.screenshot({ path: path + name + '.png', scale: 'device' });
    };
    await tap(820, 76 - edge);
    assert.equal((await state()).page, 'settings');
    await tap(417, 566 - 0.384 * edge);
    await tap(450, 577 - 0.18 * edge);
    await shot('01-香蕉试玩入口', 'home', 'events', '开始试玩');
    await tap(450, 1478 + 0.35 * edge);
    assert.equal((await state()).demo, 5);
    await p.evaluate(() => {
      const g = window.tennis;
      g.score = [g.target - 1, 1];
      g.won(0);
      g.showResult(0);
    });
    await p.waitForTimeout(1560);
    await shot('02-试玩结算', 'end', 'base', '换事件');
    assert((await state()).reward.includes('本场不计分'));
    await tap(181, 1488 + edge * 0.72);
    await shot('03-换事件返回选择', 'home', 'events', '开始试玩');
    await tap(161, 794);
    await tap(450, 1478 + 0.35 * edge);
    assert.equal((await state()).demo, 7);
    await p.evaluate(() => {
      window.tennis.delay = 1.6;
    });
    await p.waitForTimeout(510);
    await tap(80, 86 - edge);
    await shot('04-事件暂停', 'pause', 'settings', '退出比赛');
    await tap(420, 566 - 0.21 * edge);
    await shot('05-暂停查看事件', 'pause', 'events', '返回设置');
    await tap(450, 1478 + 0.35 * edge);
    assert.deepEqual([(await state()).mode, (await state()).page], ['pause', 'settings']);
    await tap(197, 1479 + edge);
    await shot('06-退出确认', 'pause', 'settings', '退出比赛');
    await tap(223, 987);
    assert.deepEqual([(await state()).mode, (await state()).page], ['pause', 'settings']);
    await tap(197, 1479 + edge);
    await tap(610, 985);
    await shot('07-暂停退出返回选择', 'home', 'events', '开始试玩');
    assert.equal((await state()).demo, -1);
    await tap(450, 1478 + 0.35 * edge);
    assert.equal((await state()).demo, 7);
    await p.evaluate(() => {
      window.tennis.delay = 1.45;
    });
    await p.waitForTimeout(560);
    await tap(818, 85 - edge);
    await tap(611, 982);
    await shot('08-叉号退出返回选择', 'home', 'events', '开始试玩');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(550);
    assert.equal((await state()).page, 'settings');
    await tap(450, 1474 + edge);
    assert.equal((await state()).page, 'base');
    await writeFile(path + '触控.json', JSON.stringify(log, null, 2));
  }
} finally {
  await browser?.close();
  await server.close();
}
