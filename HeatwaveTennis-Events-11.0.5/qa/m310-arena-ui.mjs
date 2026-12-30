import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const root = 'qa-output/m3/night8/arena/', tag = process.argv[2] || 'after', before = tag === 'before';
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
  server: { host: '127.0.0.1', port: 5686, strictPort: true, watch: null, hmr: false },
  cacheDir: root + 'cache', logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] });
const errors = [], screens = [];
try {
  for (const h of [640, 800]) {
    const e = h === 640 ? 0 : 135, footer = 1480 + e * .83;
    const p = await browser.newPage({
      viewport: { width: 360, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    });
    p.on('pageerror', (err) => errors.push(err.message));
    const tap = async (x, y=footer, ms = 630) => {
      await p.touchscreen.tap(.4 * x, .4 * y + (h-640)/2);
      await p.waitForTimeout(ms);
    };
    const double = async () => { await tap(650,footer,110); await tap(650); };
    const cancel = async () => {
      if (tag !== 'pass2' || h === 640) return double();
      // A long held press should not consume the guard before it is released.
      await p.mouse.move(260,.4*footer+(h-640)/2);
      await p.mouse.down();
      await p.waitForTimeout(550);
      await p.mouse.up();
      await p.waitForTimeout(110);
      await tap(650);
    };
    const enter = async () => { await tap(636,1480+e); await tap(380,1490+e); await tap(791,74-e); };
    const snap = async (key) => {
      const state = await p.evaluate(() => {
        const g = window.tennis;
        return {arena:g.islands.arena, used:g.islands.offers.used, balls:g.islands.m1.balls,
          mode:g.mode, opponent:g.opponent(), hero:g.hero, count:window.ads??0, score:g.score};
      });
      await p.screenshot({path: dir + '/' + h + '-' + key + '.png', scale:'css'});
      screens.push({key,h,...state});
      console.log(h,key,state.mode,state.arena.stage,state.arena.phase,state.used,state.count);
      return state;
    };
    const settle = async (winner=1) => {
      await p.evaluate((winner) => {
        const g = window.tennis;
        if(g.mode!=='play')throw Error('not playing');
        g.score=[2,2];
        g.won(winner);
        g.showResult(winner);
      },winner);
      await p.waitForTimeout(1660);
    };
    const provider = (mode) => p.evaluate(async (mode) => {
      const {sponsor} = await import('/src/platform/rewarded.ts');
      const store = { readStore:()=>'', writeStore:()=>{} };
      sponsor.init(mode === 'unavailable' ? undefined : store, ()=>{}, mode === 'cancel' ? async()=>{
        window.ads = (window.ads ?? 0) + 1;
        return 'cancel';
      } : undefined);
    },mode);
    const back = () => tap(450,1486+e*.72,710);
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home');
    await p.waitForTimeout(1550);
    await p.evaluate(async()=>{
      const {arenaWeek,choices,arenaFrom} = await import('/src/core/m3Arena.ts');
      const {localDate} = await import('/src/core/m4Offers.ts');
      const g=window.tennis;
      g.islands.cleared.fill(10,0,6);
      g.islands.m1.introSeen = true;
      Object.assign(g.islands.offers,{date:localDate(),used:5});
      const a={...arenaFrom(),week:arenaWeek(),hero:0,length:6,serial:1,phase:'pick',best:5,wins:3,skills:[]};
      for(let i=1;i<=4;i++){a.stage=i;a.skills.push(choices(a)[0]);}
      a.stage=5;
      g.islands.arena=a;
      g.islands.m1.balls=12;
      g.saveIsland();
    });
    await enter();
    const pick=await snap('pick');
    assert.equal(pick.arena.phase,'pick');
    await tap(440,825);await tap(450);
    const ready=await snap('ready');
    await tap(782,74-e);
    await snap('end-confirm');
    await cancel();
    const cancelled=await snap('cancel-end');
    if(!before)assert.equal(cancelled.mode,'home');
    if(cancelled.mode==='home')await tap(450);
    const final=await snap('final');
    await settle();await snap('loss-result');await back();
    const loss=await snap('loss');
    assert.equal(loss.used,5);assert.equal(loss.arena.phase,'loss');
    await provider('unavailable');
    await p.waitForTimeout(470);await snap('unavailable');
    await provider('cancel');
    await p.waitForTimeout(480);await snap('video');
    await tap(650);
    const abort=await snap('aborted');
    assert.equal(abort.count,1);assert.equal(abort.used,5);assert.equal(abort.arena.phase,'loss');
    await provider('free');
    await p.waitForTimeout(520);
    await tap(200);
    await snap('restart-confirm');
    await cancel();
    const leave=await snap('cancel-restart');
    if(!before){
      assert.equal(leave.mode,'home');assert.equal(leave.used,5);
      assert.equal(leave.arena.phase,'loss');
    }
    if(leave.mode==='home')await tap(650);
    const revived=await snap('revived');
    assert.equal(revived.mode,'play');assert.equal(revived.used,6);assert.equal(revived.count,1);
    assert.equal(revived.opponent,final.opponent);assert.equal(revived.arena.revived,true);
    assert.deepEqual(revived.arena.skills,ready.arena.skills);
    await settle();await back();
    const out=await snap('out');
    assert.equal(out.arena.phase,'out');assert.equal(out.used,6);assert.deepEqual(out.arena.skills,[]);
    await tap(450);await settle();await back();
    const exhausted=await snap('exhausted');
    assert.equal(exhausted.arena.phase,'loss');assert.equal(exhausted.arena.serial,2);
    await tap(200);await tap(200);
    const fresh=await snap('free-restart');
    assert.equal(fresh.arena.phase,'playing');assert.equal(fresh.arena.serial,3);
    assert.equal(fresh.used,6);assert.equal(fresh.balls,12);assert.equal(fresh.arena.wins,3);
    await settle(0);await back();
    const again=await snap('advance');
    assert.equal(again.arena.phase,'pick');assert.equal(again.arena.stage,1);
    // Separately cover a new week's first three wins and the once-only weekly payment.
    await p.evaluate(()=>{
      const g=window.tennis;
      g.islands.arena={...g.islands.arena,wins:1};
      g.islands.m1.balls=0;
      g.saveIsland();
    });
    await p.waitForTimeout(530);
    await snap('first-win');
    for(const name of ['second-win','paid']){
      await tap(420,825);await tap(450);await tap(450);
      await settle(0);await back();
      const state=await snap(name);
      assert.equal(state.balls,name==='paid'?12:0);
      assert.equal(state.used,6);assert.equal(state.count,1);
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
  await browser.close();
  await server.close();
}
