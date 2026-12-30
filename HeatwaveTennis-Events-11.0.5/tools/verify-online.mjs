import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
const target = process.argv[2] || 'http://127.0.0.1:8787/';
async function launchBrowser() {
  const args = [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ];
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel, headless: true, args });
    } catch {
      /* try next installed browser channel */
    }
  }
  return await chromium.launch({ headless: true, args });
}
const browser = await launchBrowser();
const errors = [];
const snapshots = [];
const expected = gunzipSync(readFileSync(join(process.env.WEB_DIR || 'dist-server', 'index.html.gz')));
async function client() {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  snapshots.push(page);
  const data = { page, frames: new Map(), code: '', url: '', moves: 0, pings: 0 };
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 180));
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
      console.error(m.text().slice(0, 180));
    }
  });
  page.on('websocket', (socket) => {
    const pending = new Set();
    socket.on('framesent', ({ payload }) => {
      const q = JSON.parse(payload.toString());
      if (q.op === 'input' && q.ping) pending.add(q.seq);
      if (q.op === 'input' && q.move.some(Boolean)) {
        if (!data.moves++) console.log('Direction sent', q.move, 'frame count', data.frames.size);
      }
    });
    socket.on('framereceived', ({ payload }) => {
      const q = JSON.parse(payload.toString());
      if (pending.delete(q.pong)) data.pings++;
      if (q.code) {
        data.code = q.code;
        data.url = q.url;
      }
      if (q.msg) data.msg = q.msg;
      if (q.frame !== undefined) data.frames.set(q.frame, q);
    });
  });
  await page.addInitScript(() => {
    const text = CanvasRenderingContext2D.prototype.fillText;
    window.seen = new Set();
    let digits = '',
      lastX,
      lastY;
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      if (this.canvas.width === 900) {
        const s = String(label);
        window.seen.add(s);
        // The six room-code slots are painted separately on the same baseline.
        if (/^\d$/.test(s)) {
          const {x, y} = this.getTransform().transformPoint({x:args[0],y:args[1]});
          digits = y === lastY && x > lastX ? digits + s : s;
          lastX = x;
          lastY = y;
          if (digits.length === 6) window.seen.add(digits);
        }
      }
      return text.call(this, label, ...args);
    };
  });
  data.until = async (text) =>
    page.waitForFunction((t) => [...window.seen].some((s) => s.includes(t)), text, { timeout: 150000 });
  data.tap = async (x, y) => {
    await page.mouse.click(x * 0.4, y * 0.4);
  };
  data.visit = async (url) => {
    const response = await page.goto(url, { timeout: 100000 });
    assert.equal(response.status(), 200);
    assert.equal(new URL(response.url()).origin, new URL(target).origin);
  };
  return data;
}
const wait = async (check, why) => {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await pause(100);
  }
  throw Error(why + ' ' + errors.join(';').slice(0, 300));
};
try {
  const [a, b] = await Promise.all([client(), client()]);
  const file = await a.page.request.get(target, { timeout: 100000 });
  assert.equal(file.status(), 200);
  assert.ok(expected.equals(await file.body()), 'Public HTML differs from production build');
  const etag = file.headers().etag;
  await file.dispose();
  assert.ok(etag, 'Missing revalidation tag');
  const cached = await a.page.request.get(target, { headers: { 'If-None-Match': etag } });
  assert.equal(cached.status(), 304);
  await cached.dispose();
  const boot = Date.now();
  await a.visit(target);
  await a.until('开始挑战');
  await a.until('商店');
  await a.until('联机对战');
  await a.until('0/30');
  await pause(1100);
  await a.page.screenshot({path:'home-1105.png'});
  const assets = await a.page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((entry) => entry.name.includes('/assets/'))
      .map((entry) => entry.name),
  );
  const pack = readFileSync(join(process.env.WEB_DIR || 'dist-server', 'assets.pack'));
  const index = new Map(JSON.parse(pack.subarray(0, pack.indexOf(10)).toString()));
  const names = new Set(assets.map(u=>u.split('/').at(-1)));
  console.log('Lobby loaded',Date.now()-boot,'ms;', names.size,'assets, bytes', [...names].reduce((n,k)=>n+index.get(k),0));
  assert.ok([...names].every(key=>index.has(key)), 'Asset missing from release');
  const atlases = [...names].filter((name) => !name.endsWith('.wav'));
  const bgms = [...names].filter((name) => name.endsWith('.wav'));
  assert.equal(atlases.length, 37, 'Expected first island and M3 album button without the medal sheet');
  assert.equal(bgms.length, 3, 'Expected 3 external BGM loops');
  assert.ok(atlases.reduce((bytes, name) => bytes + index.get(name), 0) < 12_000_000, 'Lobby atlas budget exceeded');
  assert.ok(bgms.reduce((bytes, name) => bytes + index.get(name), 0) < 1_100_000, 'BGM asset budget exceeded');
  assert.ok(
    assets.every((url) => !url.endsWith('.mesh')),
    'Unselected players downloaded at startup',
  );
  const sheet = await a.page.request.head(assets[0]);
  assert.equal(sheet.status(), 200);
  assert.match(sheet.headers()['cache-control'], /immutable/);
  assert.ok(Number(sheet.headers()['content-length']) > 0);
  const etagAsset = sheet.headers().etag;
  assert.ok(etagAsset);
  await sheet.dispose();
  const reused = await a.page.request.get(assets[0], { headers: { 'If-None-Match': etagAsset } });
  assert.equal(reused.status(), 304);
  await reused.dispose();
  await a.tap(184, 1474);
  await a.until('创建房间');
  await pause(480);
  await a.tap(230, 1480);
  await a.until('等待对手');
  await wait(() => a.code, 'Create failed');
  assert.match(a.code, /^\d{6}$/);
  await a.until(a.code);
  assert.ok(a.url.endsWith('/?join=' + a.code));
  console.log('First client created a room, verified invite URL and web build.');
  // The guest has earned the first recruit. Keep the host on a fresh account.
  await b.page.addInitScript(() => localStorage.setItem('tennis.island-tour.1', JSON.stringify({cleared:[3]})));
  await b.visit(a.url);
  await b.until('加入房间');
  await b.until(a.code);
  await pause(480);
  await b.tap(745, 297);
  await b.until('雷影');
  await b.tap(660, 1480);
  await wait(() => b.code, 'Guest did not join');
  assert.equal(a.code, b.code);
  await wait(() => a.pings && b.pings, 'Missing ping echoes');
  await Promise.all(
    [a, b].map(({ page }) =>
      page.waitForFunction(() => [...window.seen].some((s) => /^\d+ms$/.test(s)), null, { timeout: 45000 }),
    ),
  );
  await a.page.keyboard.down('ArrowRight');
  await b.page.keyboard.down('ArrowLeft');
  const shared = (predicate) => [...a.frames.values()].find((q) => b.frames.has(q.frame) && predicate(q));
  await wait(() => shared((q) => q.phase === 'live'), 'Did not start');
  const serve = shared((q) => q.phase === 'live');
  const other = b.frames.get(serve.frame);
  assert.deepEqual([serve.hero, other.hero], [0, 1]);
  assert.equal(serve.ball.to, 1 - other.ball.to);
  assert.ok(serve.ball.x === -other.ball.x && serve.ball.z === -other.ball.z);
  await wait(() => shared((q) => q.score.some(Boolean)), 'No score');
  const scored = shared((q) => q.score.some(Boolean));
  const mirror = b.frames.get(scored.frame);
  assert.deepEqual(scored.score, mirror.score.slice().reverse());
  await wait(
    () => a.moves && b.moves && shared((q) => Math.abs(q.x) > 0.1 && Math.abs(q.ai) > 0.1),
    'No player motion',
  );
  assert.ok(a.moves > 0 && b.moves > 0, 'Both participants must send movement');
  console.log('Movement verified through network state', a.moves, b.moves, 'ping echoes', a.pings, b.pings);
  console.log(
    'Two browser clients verified. Frame',
    scored.frame,
    'mirrored score',
    scored.score,
    mirror.score,
  );
  await a.page.keyboard.up('ArrowRight');
  await b.page.keyboard.up('ArrowLeft');
  await b.tap(75, 82);
  await b.until('退出比赛');
  await pause(480);
  await b.tap(640, 966);
  await wait(() => a.msg?.includes('离开'), 'Exit did not notify host');
  assert.deepEqual(errors, []);
  console.log('Exit and room cleanup passed. No page errors.');
} catch(e) {
  for (const [i,p] of snapshots.entries()) {
    console.log('Last labels',i, await p.evaluate(()=>[...(window.seen||[])].slice(-35)).catch(()=>[]));
    await p.screenshot({path:'inspect-'+i+'.png',timeout:4000}).catch(()=>{});
  }
  throw e;
} finally {
  await browser.close();
}
