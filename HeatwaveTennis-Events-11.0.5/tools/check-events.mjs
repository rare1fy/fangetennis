import { parseArgs } from 'node:util';
import { looks } from './roster.mjs';
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const browser = await chromium.launch({
  channel: 'msedge',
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
  await page.goto(pathToFileURL(values.out?.endsWith('.html') ? resolve(values.out) : resolve(values.out || 'dist', 'index.html')).href);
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
  await click(276, 1217);
  await dump('select');
  for (let id of [2, 3, 4, 5, 1]) {
    await click(159 + 116 * id, 1225);
    await dump('player-' + id);
  }
  await click(570, 1460);
  await dump('chosen');
  await click(570, 1485);
  await dump('match');
  await page.waitForTimeout(2300);
  await dump('start');
  for (let i = 0; i < 7; i++) {
    await page.waitForTimeout(950);
    await dump('play' + i);
  }
  await page.waitForFunction(() => window.painted.some((s) => /得分|比分|领先了/.test(s)), null, {
    timeout: 60000,
  });
  await dump('point');
  console.log('finished', errors.length, requests.length);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

