// Set up the last point of an island, then navigate only by touch.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const folder = 'qa-output/m3/arena/entry';
await mkdir(folder, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 5221, strictPort: true, watch: null, hmr: false } });
await server.listen();
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader'] });
const errors = [], record = [];
try {
  for (const [level, height, master, carry] of [[30,640,false,false], [60,800,false,false],
    [30,800,true,false], [60,640,true,false], [60,640,false,true]]) {
    const page = await browser.newPage({ viewport: { width: 360, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    page.on('pageerror', e => errors.push(e.message));
    const e = height === 640 ? 0 : 135;
    const name = level + '-' + height + (carry ? '-carry' : '');
    const taps = [];
    const snap = async tag => {
      await page.screenshot({ path: folder + '/' + name + '-' + tag + '.png', scale: 'css' });
      const values = await page.evaluate(() => {
        const g=window.tennis;
        return { mode:g.mode, activity:g.activity, arena:g.islands.arena, claimed:g.islands.m1.claimed,
          boxes:g.islands.boxes.length, encounter:g.islands.voyage.open, offers:g.islands.offers.used };
      });
      console.log(name,tag,taps.length,values.mode,values.activity,values.arena.phase);
      record.push({name,tag,taps:[...taps],...values});
      return values;
    };
    const tap = async (x,y,tag) => {
      const pos = [x*.4, y*.4 + (height-640)/2];
      taps.push(pos);
      await page.touchscreen.tap(...pos);
      await page.waitForTimeout(860);
      return snap(tag);
    };
    const decide = async () => {
      await page.evaluate(()=>{
        const g=window.tennis;
        g.stat.perfect=12;
        g.score=[g.target-1,1];
        g.won(0);
        g.showResult(0);
      });
      await page.waitForTimeout(1570);
    };
    await page.goto('http://127.0.0.1:5221');
    await page.waitForFunction(()=>window.tennis?.mode==='home');
    await page.waitForTimeout(1600);
    await page.evaluate(async ([level,master,carry]) => {
      const g=window.tennis, gym=level/10-1;
      const save=g.islands;
      save.m1.introSeen=true;
      save.cleared.fill(10,0,gym);
      save.cleared[gym]=9;
      save.m1.stars.fill(master?7:3,level-10,level-1);
      if (carry) {
        const {choices,pickCard}=await import('/src/core/m3Arena.ts');
        g.beginActivity('arena',16);
        g.score=[2,1];g.won(0);g.showResult(0);g.home();
        pickCard(g,save.arena,choices(save.arena)[0]);
      }
      if (master) {
        save.voyage={day:Math.floor((Date.now()+28800000)/86400000),remaining:1,open:false,count:0,paid:0};
        save.boxes=Array.from({length:4},()=>({items:[1]}));
      }
      g.beginActivity('island',level-1,false,master);
    },[level,master,carry]);
    await page.waitForTimeout(670);
    await decide();
    const end=await snap('end');
    assert.equal(end.activity,'island');
    const gold=1498+e*.77;
    await tap(620,gold,'trophy');
    const preview=await tap(187,gold,'schedule');
    assert.equal(preview.encounter,master);
    assert.equal(preview.boxes,master?4:1);
    const play=await tap(475,1481+e*.83,'start');
    assert.equal(taps.length,3);
    assert.equal(play.mode,'play');
    assert.equal(play.activity,'arena');
    assert.equal(play.arena.length,carry?3:level/10);
    assert.equal(play.arena.stage,+carry);
    assert.equal(play.offers,0);
    await decide();
    const picked=await tap(470,1481+e*.83,'pick');
    assert.equal(picked.arena.phase,'pick');
    await tap(83,80-e,'back');
    const next=await tap(610,gold,master?'master':'onward');
    if(master) {
      const claimed=await tap(610,gold,'onward');
      assert.notDeepEqual(claimed.claimed,next.claimed);
    }
    const stage=await tap(450,1480+e,'stage');
    assert.equal(stage.encounter,master);
    assert.equal(stage.boxes,end.boxes);
    assert.deepEqual(stage.arena,picked.arena);
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(folder+'/checks.json',JSON.stringify({errors,record},null,2));
  await browser.close();
  await server.close();
}
