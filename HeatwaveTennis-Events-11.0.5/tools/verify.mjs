import { parseArgs } from 'node:util';
import { looks } from './roster.mjs';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-networking'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 405, height: 720 },
    offline: true,
  });
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('page', e.message, e.stack?.slice(0, 420));
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
      console.log('error', m.text().slice(0, 450));
    }
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('tennis.rules.classic', '[11,1,true]');
    localStorage.setItem('fangetennis.looks.1', '[0,1,2,3,4,5]');
    const fill = CanvasRenderingContext2D.prototype.fillText;
    window.painted = [];
    CanvasRenderingContext2D.prototype.fillText = function (...a) {
      if (this.canvas.width === 900) {
        if (window.painted.length > 1000) window.painted.splice(0, 500);
        window.painted.push(a[0]);
      }
      return fill.apply(this, a);
    };
  });
  await page.goto(pathToFileURL(resolve(values.out || 'dist', 'index.html')).href);
  const dump = async (name) => {
    await page.waitForTimeout(560);
    console.log(name, await page.evaluate(() => [...new Set(window.painted)].slice(-18)));
    if (process.env.TENNIS_SCREENSHOTS)
      await page.screenshot({
        path: resolve(process.env.TENNIS_SCREENSHOTS, 'new-' + name + '.png'),
      });
  };
  const click = async (x, y) => {
    await page.evaluate(() => (window.painted.length = 0));
    await page.mouse.click(0.45 * x, 0.45 * y);
  };
  await page.waitForFunction(() => window.painted.some((s) => String(s).includes('赤焰')), null, {
    timeout: 20000,
  });
  await dump('home');
  assert.equal(await page.locator('canvas').count(), 1);
  assert.equal(await page.locator('button,section,form,input,div').count(), 0);
  await click(276, 1342);
  await dump('select');
  async function checkVariants(id) {
    const available = looks.has(12 + id);
    await page.waitForFunction(() => window.painted.includes('确认出场'));
    const visible = await page.evaluate(() => window.painted.slice(window.painted.lastIndexOf('选择球员')));
    assert(available && !looks.has(id));
    assert(!visible.includes('动物') && !visible.includes('Q版人形'));
  }
  await checkVariants(0);
  for (let id = 2; id < 6; id++) {
    if (!looks.has(id + 12)) continue;
    await click(86 + 145 * id, 1226);
    await dump('player-' + id);
    await checkVariants(id);
  }
  await click(86 + 145, 1226);
  await dump('hero');
  await page.waitForFunction(() => window.painted.includes('速度＋救球'));
  await checkVariants(1);
  await click(160, 1480);
  await dump('skills');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(420);
  await click(572, 1485);
  await dump('chosen');
  await click(572, 1485);
  await dump('match');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.painted.some((s) => String(s).includes('开赛')), null, {
    timeout: 90000,
  });
  await page.keyboard.up('ArrowRight');
  await dump('play');
  assert(
    !(await page.evaluate(() => window.painted.some((x) => ['压', '挑', '自动大招', '留大招'].includes(x)))),
  );
  for (const x of [115, 757]) {
    await page.mouse.move(x * 0.45, 1440 * 0.45);
    await page.mouse.down();
    await page.mouse.move((x + 104) * 0.45, 1440 * 0.45, { steps: 5 });
    await page.waitForTimeout(220);
    await page.mouse.up();
  }
  await click(73, 82);
  await dump('pause');
  assert(await page.evaluate(() => window.painted.includes('比赛暂停')));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await click(825, 82);
  await dump('exit');
  assert(await page.evaluate(() => window.painted.includes('退出比赛？')));
  await click(630, 970);
  await dump('back');
  assert(await page.evaluate(() => window.painted.includes('雷影')));
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
