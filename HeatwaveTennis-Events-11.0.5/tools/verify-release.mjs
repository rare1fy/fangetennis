// Run npm run build, then npm run verify. Use a fresh offline browser context.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const file = new URL('../dist/index.html', import.meta.url);
const out = fileURLToPath(new URL('../review-release/', import.meta.url));
const digest = async () =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');
const sha256 = await digest().catch((error) => {
  if (error.code === 'ENOENT') throw new Error('缺少 dist/index.html，请先执行 npm run build。');
  throw error;
});
const viewport = { width: 360, height: 800 };
async function launchBrowser() {
  const args = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
  try {
    return { browser: await chromium.launch({ args }), name: 'Chromium' };
  } catch (chromiumError) {
    try {
      return { browser: await chromium.launch({ channel: 'msedge', args }), name: 'Edge' };
    } catch (edgeError) {
      throw new AggregateError(
        [chromiumError, edgeError],
        '无法启动 Chromium 或 Edge。请执行 npx playwright install chromium，或安装 Microsoft Edge。',
      );
    }
  }
}
const { browser, name: browserName } = await launchBrowser();
const errors = [];
const frames = [];
const photos = new Map();
try {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    offline: true,
  });
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250));
  });
  await page.addInitScript(() => {
    // Observe the 900 x 2000 overlay. Touch the actual rendered labels in CSS coordinates.
    const ui = CanvasRenderingContext2D.prototype;
    const { clearRect, fillText } = ui;
    const taps = [];
    let labels = [],
      started = false;
    ui.clearRect = function (...args) {
      if (this.canvas.width === 900 && this.canvas.height === 2000) labels = [];
      return clearRect.apply(this, args);
    };
    ui.fillText = function (text, x, y, ...args) {
      if (this.canvas.width === 900 && this.canvas.height === 2000 && this.globalAlpha > 0.8) {
        const point = this.getTransform().transformPoint({ x, y });
        labels.push({
          text: String(text),
          x: Math.round((point.x * innerWidth) / this.canvas.width),
          y: Math.round((point.y * innerHeight) / this.canvas.height),
        });
        if (text === '开赛！') started = true;
      }
      return fillText.call(this, text, x, y, ...args);
    };
    addEventListener(
      'pointerdown',
      (e) => {
        if (e.isTrusted && e.pointerType === 'touch' && e.target instanceof HTMLCanvasElement)
          taps.push([e.clientX, e.clientY]);
      },
      true,
    );

    // Parallel, unconnected analyser outputs leave the original audio routing intact.
    // music.ts connects the lobby gain directly. stage.ts uses a compressor for effects.
    const peaks = { music: 0, effects: 0 };
    const connect = AudioNode.prototype.connect;
    let context;
    AudioNode.prototype.connect = function (to, ...args) {
      const result = connect.call(this, to, ...args);
      if (to === this.context.destination) {
        context = this.context;
        const key = this instanceof DynamicsCompressorNode ? 'effects' : 'music';
        const meter = context.createAnalyser();
        // The first WebGL frame can block timer callbacks longer than the short unlock cue.
        meter.fftSize = 32768;
        connect.call(this, meter);
        const samples = new Float32Array(meter.fftSize);
        setInterval(() => {
          meter.getFloatTimeDomainData(samples);
          let peak = peaks[key];
          for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
          peaks[key] = peak;
        }, 80);
      }
      return result;
    };
    window.releaseView = () => ({ labels, started, taps, peaks, audio: context?.state });
    window.resetPeaks = () => {
      peaks.music = peaks.effects = 0;
    };
  });
  const view = () => page.evaluate(() => window.releaseView());
  const waitForLabels = (...names) =>
    page.waitForFunction(
      (names) => names.every((name) => window.releaseView().labels.some((l) => l.text === name)),
      names,
    );
  const tap = async (name) => {
    const button = (await view()).labels.find((label) => label.text === name);
    assert.ok(button, '找不到按钮 ' + name);
    await page.touchscreen.tap(button.x, button.y);
  };
  const capture = async (name) => {
    const { labels, audio, peaks } = await view();
    const frame = { name, labels: labels.map((l) => l.text), audio, peaks };
    console.log(frame);
    frames.push(frame);
    photos.set(name, await page.screenshot({ scale: 'css' }));
    assert.deepEqual(errors, []);
    assert.equal(audio, 'running', name + ' Web Audio 未启动');
    return frame;
  };
  await page.goto(file.href, { timeout: 60000 });
  assert.equal(page.url(), file.href);
  assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight })), viewport);
  assert.equal(await page.evaluate(() => 'tennis' in window || 'checkGame' in window), false);
  await page.waitForFunction(() =>
    window.releaseView().labels.some(({ text }) => /准备球场\s*100%|换人/.test(text)),
  );
  await page.touchscreen.tap(180, 150);
  await waitForLabels('换人', '开始挑战');
  await page.waitForTimeout(700);
  // Wait out the opening player's blink in lobbyRig.ts without changing the game's clock.
  await page.waitForFunction(() => {
    const t = performance.now() % 8370;
    return (t < 1200 || t > 2110) && (t < 5000 || t > 5880);
  });
  const home = await capture('01-大厅');
  assert.ok(home.peaks.music > 0.0001 && home.peaks.effects > 0.0001, '大厅音乐或音效无输出');
  const androidBack = async (consumed) => {
    assert.equal(await page.evaluate(() => window.heatwaveBack()), consumed);
    await page.waitForTimeout(320);
  };
  await androidBack(false);
  await tap('练习');
  await waitForLabels('单打与练习', '慢速接球', '原速接球');
  await page.waitForTimeout(400);
  await capture('01a-单打与接球');
  await tap('单打比赛');
  await waitForLabels('单打赛制');
  await androidBack(true);
  await waitForLabels('单打与练习');
  await androidBack(true);
  await waitForLabels('练习');
  await androidBack(false);
  await tap('球场');
  await waitForLabels('我的球场', '特效拖尾', '网球', '球拍', '光照');
  await page.waitForTimeout(680);
  const court = await capture('01b-球场试搭');
  assert.ok(!court.labels.some((text) => text.includes('熟练度')));
  await tap('光照');
  await waitForLabels('晴昼', '星夜');
  await tap('星夜');
  await page.waitForTimeout(500);
  await capture('01c-预览星夜');
  await tap('去挑战');
  await waitForLabels('海岛巡回赛', '进入道馆');
  await androidBack(true);
  await waitForLabels('我的球场', '星夜', '试搭 · 夺得熔岩岛奖杯');
  await androidBack(true);
  await waitForLabels('开始挑战');
  await tap('开始挑战');
  await waitForLabels('免费的午餐？', '跳过');
  await page.waitForTimeout(500);
  await capture('01d-序章');
  await tap('跳过');
  await waitForLabels('熔岩岛', '开始挑战');
  await androidBack(true);
  await waitForLabels('海岛巡回赛', '进入道馆');
  await page.waitForTimeout(750);
  const map = await capture('02-海岛巡回赛');
  await tap('进入道馆');
  await waitForLabels('熔岩岛', '开始挑战');
  await page.waitForTimeout(650);
  const stage = await capture('03-首关挑战');
  await tap('开始挑战');
  // On court the lobby loop crossfades into the match battle BGM.
  await waitForLabels('0', ':');
  assert.ok(!(await view()).labels.some(({text})=>text==='导师'), '首章不应出现导师');
  await page.evaluate(() => window.resetPeaks());
  await page.waitForFunction(() => window.releaseView().started);
  await page.waitForTimeout(180);
  const match = await capture('04-首关开赛');
  const { taps } = await view();
  assert.equal(taps.length, 11, '含序章跳过，应收到 11 次可信触控');
  assert.ok(match.peaks.effects > 0.0001, '开赛后音效无输出');
  assert.ok(match.peaks.music > 0.0001, '开赛后战斗音乐无输出');
  assert.ok(home.labels.includes('商店') && home.labels.includes('0/30'), '未检测到 M1 新档大厅');
  assert.ok(map.labels.includes('奖杯'), '未检测到 M1 奖杯入口');
  assert.ok(
    stage.labels.includes('赢得比赛') && stage.labels.some((s) => s.startsWith('第1关')),
    '未检测到 M1 首关目标',
  );
  await androidBack(true);
  await waitForLabels('比赛暂停', '继续比赛');
  await capture('05-暂停');
  await androidBack(true);
  await waitForLabels('0', ':');
  assert.ok(!(await view()).labels.some(({text})=>text==='导师'), '首章不应出现导师');
  assert.equal(await digest(), sha256, '验收中途成包已变更，请重新运行');
  assert.deepEqual(errors, []);
  await mkdir(out, { recursive: true });
  for (const [name, bytes] of photos) await writeFile(resolve(out, name + '.png'), bytes);
  const report = {
    date: new Date().toISOString(),
    file: 'dist/index.html',
    sha256,
    browser: browserName + ' ' + browser.version(),
    viewport,
    deviceScaleFactor: 2,
    offline: true,
    taps,
    started: true,
    frames,
    errors,
  };
  await writeFile(resolve(out, '验收.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('成包离线触控与音频通过', report.browser, 'review-release/', sha256);
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
