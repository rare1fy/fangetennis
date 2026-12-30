// Automated touches on a private Vite instance. Seed only the starting saves
// and final scores. All offer taps use the visible, unconfigured-preview flow.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = 'qa-output/m3/offers/' + (process.argv[2] || 'review');
await mkdir(out, { recursive: true });
const server = await createServer({
  server: { host:'127.0.0.1', port:5531, strictPort:true, hmr:false, watch:null },
  plugins: [{
    name:'offer-inspection', enforce:'pre',
    transform(source,id) {
      if (id.endsWith('/src/main.ts')) return source + '\nwindow.offerView=()=>view;';
      if (id.endsWith('/src/ui/index.ts')) return source.replace('const equipment = new EquipmentPicker();',
        '$& window.qaOffers={open,voyage,equipment,get page(){return page},get buttons(){return buttons}};');
    },
  }],
});
const errors = [], checks = [];
let browser;
try {
  await server.listen();
  browser = await chromium.launch({channel:'msedge', args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  for (const h of [640,800]) {
    const p=await browser.newPage({viewport:{width:360,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
    p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text())}});
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.qaOffers);
    await p.waitForTimeout(1900);
    const v=await p.evaluate(()=>window.offerView());
    const edge=v.edge;
    const tap=async(x,y)=>{
      await p.touchscreen.tap((x-v.left)*360/v.width,(y-v.top)*h/v.height);
      await p.waitForTimeout(610);
    };
    const snap=async name=>{
      await p.waitForTimeout(290);
      const state=await p.evaluate(()=>{
        const s=window.tennis, q=window.qaOffers;
        return {page:q.page,mode:s.mode,used:s.islands.offers.used,balls:s.islands.m1.balls,slots:s.islands.boxes.length,
          targets:q.buttons.map(b=>[b.x,b.y,b.w,b.h])};
      });
      checks.push({h,name,...state});
      console.log(h,name,state.page,state.mode,state.used,state.balls);
      await p.screenshot({path:out+'/'+h+'-'+name+'.png',scale:'css'});
      return state;
    };
    // Seed three independent no-drop settlements. Navigation uses actual taps.
    if (process.argv.includes('--late-only')) {
      for (const [slot,stars,claimed,name] of [
        [64,[7,7,7,7],0,'new-prize'],
        [79,[3,3,1,1,1,1,1,1,1],0,'near-prize'],
        [99,Array(9).fill(7),31,'final-prize'],
      ]) {
        await p.evaluate(({slot,stars,claimed})=>{
          const g=window.tennis,q=window.qaOffers,gym=Math.floor(slot/10);
          g.home();q.open('base');
          g.islands.cleared.fill(10,0,gym);
          g.islands.cleared[gym]=slot%10;
          const m=g.islands.m1;
          m.introSeen=true;
          m.stars.fill(7,0,gym*10);
          m.stars.splice(gym*10,stars.length,...stars);
          m.claimed.fill(63,0,gym);
          m.firstPick[0]=true;
          m.claimed[gym]=claimed;
          g.islands.boxes=[1,2,3,4].map(seq=>({items:[4],seq,readyAt:Date.now()+90000}));
          m.chestSeq=4;
          g.beginActivity('island',slot,false,true);
        },{slot,stars,claimed});
        await p.waitForTimeout(380);
        await p.evaluate(()=>{
          const g=window.tennis;
          g.stat.perfect=g.stat.longest=12;
          if(g.court)g.court.successes=g.court.opportunities=4;
          g.score=[g.target-1,2];g.won(0);g.showResult(0);
        });
        await p.waitForTimeout(1720);
        const before=await snap(name);
        assert.equal(before.mode,'end');
        assert.equal(before.used,0);
        assert.equal(before.slots,4);
        await tap(630,1490+edge*.76);
        await p.waitForTimeout(550);
        const after=await snap(name+'-next');
        assert.equal(after.page,'islands');
        assert.equal(after.used,0);
        assert.equal(after.balls,before.balls);
        if (slot===64) {
          await tap(799,202-edge);
          await snap(name+'-road');
          await tap(751,775-edge*.14);
          await p.waitForTimeout(680);
          const receipt=await snap(name+'-received');
          assert.equal(receipt.balls,before.balls+30);
          assert.equal(receipt.used,0);
          assert.equal(receipt.slots,4);
        }
      }
      await p.close();
      continue;
    }
    // Isolate the rare full-tray replay loss after a previous clear. This seeded
    // layout check is independent of the unmodified qa/m4-first-five.mjs run.
    if (process.argv.includes('--return-only')) {
      await p.evaluate(()=>{
        const g=window.tennis,q=window.qaOffers;
        g.islands.cleared[0]=1;
        g.islands.m1.introSeen=true;
        g.islands.m1.stars[0]=7;
        q.open('base');q.open('islands');q.voyage.visit(g,0);q.open('stages');
      });
      await p.waitForTimeout(890);
      await snap('stars');
      await p.evaluate(()=>{
        const g=window.tennis;
        g.islands.cleared[0]=4;
        g.islands.m1.stars.fill(7,0,4);
        g.islands.boxes=[1,2,3,4].map(seq=>({items:[4],seq,readyAt:Date.now()+90000}));
        g.islands.m1.chestSeq=4;
      });
      await snap('stars-full');
      await tap(451,1478+edge);
      await snap('full-repeat');
      await tap(592,1113);
      assert.equal(await p.evaluate(()=>window.tennis.islandSkipDrop),true);
      await p.evaluate(()=>{
        const g=window.tennis;g.score=[0,g.target-1];g.won(1);g.showResult(1);
      });
      await p.waitForTimeout(1730);
      await snap('repeat-loss');
      await tap(630,1490+edge*.76);
      assert.equal((await snap('return-stage')).page,'stages');
      assert.equal(await p.evaluate(()=>window.qaOffers.voyage.node),0);
      assert.equal(await p.evaluate(()=>window.tennis.islands.cleared[0]),4);
      await p.evaluate(()=>window.qaOffers.voyage.visit(window.tennis,4));
      await p.waitForTimeout(610);
      await tap(451,1478+edge);
      await snap('full-silver');
      await p.close();
      continue;
    }
    await p.evaluate(()=>{
      const g=window.tennis, q=window.qaOffers;
      g.gear.owned.push(7,38);
      q.open('gear0');q.equipment.begin(g,0,6);
    });
    await p.waitForTimeout(820);
    await snap('part');
    await tap(698,1390+edge*.49);
    assert.equal((await snap('received')).used,1);
    await p.waitForTimeout(1620);
    await tap(488,920+edge*.2);
    await snap('trial');
    await tap(698,1390+edge*.49);
    assert.equal((await snap('loan')).used,2);
    assert.deepEqual(await p.evaluate(()=>window.tennis.islands.offers.loan),{id:66,hero:0,left:3});
    await p.evaluate(()=>{
      const g=window.tennis,q=window.qaOffers;
      g.islands.cleared[0]=9;g.islands.m1.introSeen=true;
      g.islands.boxes=[1,2,3,1].map((n,i)=>({items:Array(n).fill(4),seq:i+1,readyAt:Date.now()+90000}));
      g.islands.m1.chestSeq=4;
      q.open('base');q.open('islands');q.voyage.init(g,9);q.open('stages');
    });
    await p.waitForTimeout(740);
    await snap('stage');
    await tap(451,1478+edge);
    await snap('full');
    await tap(569,1118);
    assert.equal(await p.evaluate(()=>window.tennis.islandSkipDrop),true);
    const win=async()=>{
      await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,0];g.won(0);g.showResult(0)});
      await p.waitForTimeout(1750);
    };
    await win();
    assert.equal((await snap('gold')).slots,4);
    assert.equal(await p.evaluate(()=>window.tennis.islands.deferredGold),1);
    await p.evaluate(()=>window.tennis.home());
    await p.waitForTimeout(650);
    await p.evaluate(()=>{
      const g=window.tennis,q=window.qaOffers;
      g.islands.losses[10]=5;
      q.open('base');q.open('islands');q.voyage.init(g,10);q.open('stages');
    });
    await p.waitForTimeout(640);
    await tap(451,1478+edge);
    await snap('safety');
    await tap(480,1244);
    assert.equal(await p.evaluate(()=>window.tennis.islandTrial),true);
    await p.evaluate(()=>window.tennis.home());
    await p.waitForTimeout(640);
    await p.evaluate(async()=>{
      const {voyageBoard,seasonDay}=await import('/src/core/m2Voyage.ts');
      const g=window.tennis;
      Object.assign(g.islands.voyage,{day:seasonDay(),open:true,count:1,remaining:3});
      g.beginActivity('encounter',voyageBoard(g.islands).encounter.slot);
    });
    await win();
    const basic=await snap('base');
    await tap(186,1480+edge*.72);
    const extra=await snap('extra');
    assert.equal(extra.balls,basic.balls+3);
    assert.equal(extra.used,3);
    await tap(460,1480+edge*.72);
    await p.waitForTimeout(1800);
    await p.evaluate(()=>window.qaOffers.open('boxes'));
    await p.waitForTimeout(850);
    await snap('silver');
    await tap(620,1062);
    assert.equal((await snap('upgraded')).used,4);
    await tap(616,1498+edge*.8);
    assert.equal((await snap('ready')).used,5);
    await p.evaluate(()=>{const q=window.qaOffers;q.open('base');q.open('album');});
    await p.waitForTimeout(720);
    await tap(450,226-edge);
    await tap(446,1492+edge*.78);
    await tap(450,1478+edge);
    await snap('return-full');
    await tap(203,1114);
    assert.equal((await snap('return-cancel')).page,'album');
    await tap(446,1492+edge*.78);
    await tap(450,1478+edge);
    await tap(601,1115);
    assert.equal(await p.evaluate(()=>window.tennis.islandSkipDrop),true);
    await win();
    const stamped=await snap('return-stamped');
    assert.equal(stamped.used,5);
    assert.equal(stamped.slots,4);
    assert.equal(await p.evaluate(()=>window.tennis.islands.m1.stamps),1);
    assert.ok(await p.evaluate(()=>window.tennis.islands.m1.owned.includes('trail-tide')));
    await p.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(out+'/checks.json',JSON.stringify({checks,errors},null,2));
  await browser?.close();
  await server.close();
}
