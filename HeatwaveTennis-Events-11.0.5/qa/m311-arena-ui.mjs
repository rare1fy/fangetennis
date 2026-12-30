import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const root = 'qa-output/m3/night9/arena/', tag = process.argv[2] || 'after', before = tag === 'before';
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
  server: { host: '127.0.0.1', port: 5687, strictPort: true, watch: null, hmr: false },
  cacheDir: root + 'cache', logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11'] });
const errors = [], screens = [];
try {
  for (const h of [640, 800]) {
    const e = h === 640 ? 0 : 135, footer = 1480 + e * .83, resultY = 1485 + e * .72;
    const p = await browser.newPage({
      viewport: { width: 360, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    });
    p.on('pageerror', (err) => errors.push(err.message));
    const tap = async (x, y=footer, delay=500) => {
      await p.touchscreen.tap(.4 * x, .4 * y + (h-640)/2);
      await p.waitForTimeout(delay);
    };
    const enter = async (double=false) => {
      await tap(636,1480+e); await tap(380,1490+e);
      if (double) await tap(791,74-e,110);
      await tap(791,74-e);
    };
    const snap = async (key) => {
      const state = await p.evaluate(() => {
        const g = window.tennis;
        return {arena:g.islands.arena, used:g.islands.offers.used, balls:g.islands.m1.balls,
          mode:g.mode, hero:g.hero, gear:g.gear.slots, score:g.score, milestone:g.milestone, advice:g.coachHint};
      });
      await p.screenshot({path: dir + '/' + h + '-' + key + '.png', scale:'css'});
      screens.push({key,h,...state});
      console.log(h,key,state.mode,state.hero,state.arena.stage,state.arena.phase,state.used,state.milestone);
      return state;
    };
    const settle = async (winner) => {
      await p.evaluate((winner) => {
        const g = window.tennis;
        if(g.mode!=='play')throw Error('expected a playing match');
        g.score=[2,2];
        Object.assign(g.ball,{tx:-5,tz:g.z,hidden:false,split:false,fooled:false,lift:false});
        g.won(winner);
        g.showResult(winner);
      },winner);
      await p.waitForTimeout(1600);
    };
    const back = async (double=false,x=600) => {
      if(double)await tap(x,resultY,110);
      await tap(x,resultY,630);
    };
    const reload = async () => {
      await p.reload();await p.waitForFunction(()=>window.tennis?.mode==='home');
      await p.waitForTimeout(1350);
      await enter();
    };
    const save = async (a) => {
      await p.evaluate((a)=>{
        const g=window.tennis;
        if(g.mode!=='home')g.home();
        g.islands.arena=a;
        g.saveIsland();
      },a);
      await reload();
    };
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home');
    await p.waitForTimeout(1400);
    await p.evaluate(async()=>{
      const {arenaWeek,choices,arenaFrom} = await import('/src/core/m3Arena.ts');
      const g=window.tennis;
      g.islands.cleared.fill(10,0,6);
      g.islands.m1.introSeen=true;
      g.gear.slots[1]=[3,4,5];
      g.selectHero(0);
      const a={...arenaFrom(),week:arenaWeek(),hero:0,length:6,serial:1,phase:'pick',best:3,wins:3,skills:[]};
      for(let i=1;i<=3;i++){a.stage=i;a.skills.push(choices(a)[0]);}
      a.phase='ready';
      g.islands.arena=a;
      g.islands.m1.balls=12;
      g.saveIsland();
    });
    await enter(true);
    const initial=await snap('entry-double');
    if (before) {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(600);
    }
    await tap(450);await settle(0);await snap('semi-in');
    await back();await snap('semi-pick');
    await tap(440,825);await tap(450);await snap('semi-ready');
    await tap(450);await settle(0);await snap('final-in');
    await back();await snap('final-pick');
    await tap(440,825);await tap(450);
    const ready=await snap('final-ready');
    await tap(450);await settle(1);await snap('final-loss');
    await back();await snap('loss');
    await tap(650);await settle(1);
    const out=await snap('last-loss');
    assert.equal(out.arena.phase,'out');assert.equal(out.used,1);
    await back(true);
    const outDouble=await snap('out-double');
    if(!before)assert.equal(outDouble.mode,'home');
    if(outDouble.mode==='play')await save(out.arena);
    await snap('restart');
    // Restore the same legal final fixture to cover the winning branch too.
    await save(ready.arena);
    await tap(450);await settle(0);
    const crown=await snap('crown');
    assert.equal(crown.balls,24);assert.equal(crown.arena.champions,1);
    await back(true,tag==='pass2' && h===800?205:600);
    const after=await snap('crown-double');
    if(!before){assert.equal(after.mode,'home');assert.equal(after.hero,0);}
    if(after.mode==='play')await save(crown.arena);
    await snap('winner');
    if(!before){
      await tap(205,footer,110);await tap(205);
      const changed=await snap('switch-double');
      assert.equal(changed.hero,1);assert.equal(changed.mode,'home');
      assert.deepEqual(changed.arena,crown.arena);assert.deepEqual(changed.gear,initial.gear);
      await reload();
      const persisted=await snap('switch-reload');
      assert.equal(persisted.hero,1);assert.deepEqual(persisted.gear,initial.gear);
      assert.equal(persisted.balls,24);assert.equal(persisted.used,1);
      await tap(600);
      const next=await snap('new-run');
      assert.equal(next.arena.hero,1);assert.equal(next.arena.stage,0);assert.equal(next.arena.serial,2);
      await settle(0);await back();await snap('replay-pick');
    }
    await save({...crown.arena,champions:63});
    await snap('all');
    await p.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
  await browser.close();
  await server.close();
}
