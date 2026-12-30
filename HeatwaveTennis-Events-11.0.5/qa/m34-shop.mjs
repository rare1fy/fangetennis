// Browser checks use seeded inventories and native taps. Exact millisecond
// boundaries are exercised with the canvas clock in tests/m34Shop.test.ts.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='qa-output/m3/returns/shop/'+(process.argv[2]||'review');
await mkdir(dir,{recursive:true});
const server=await createServer({
  server:{host:'127.0.0.1',port:5552,strictPort:true,hmr:false,watch:null},
  plugins:[{name:'shop-check',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/main.ts'))return code+'\nwindow.inspectShop=()=>({view,page:ui.page});';
  }}],
});
const visits=[],errors=[];
let browser;
try {
  await server.listen();
  browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  for(const height of [640,800]){
    const page=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(()=>window.tennis?.mode==='home'&&window.inspectShop?.().page==='base');
    await page.waitForTimeout(1500);
    const {view}=await page.evaluate(()=>window.inspectShop()),edge=view.edge;
    const tap=async (x,y,ms=440)=>{
      await page.touchscreen.tap((x-view.left)*360/view.width,(y-view.top)*height/view.height);
      await page.waitForTimeout(ms);
    };
    const snap=async label=>{
      const info=await page.evaluate(()=>{
        const g=window.tennis, m=g.islands.m1;
        return {page:window.inspectShop().page,motion:g.motionOK,balls:m.balls,tickets:m.tickets,
          owned:m.stickers.length,slots:g.stickerSlots,offers:g.islands.offers.used};
      });
      visits.push({height,label,...info});
      await page.screenshot({path:dir+'/'+height+'-'+label+'.png',scale:'css'});
      console.log(height,label,info.page,info.balls,info.tickets,info.owned);
      assert.equal(info.offers,0);
      return info;
    };
    const reduced=height===800;
    await page.evaluate(reduced=>{
      const g=window.tennis;
      g.motionOK=!reduced;
      g.stickerSlots[1]=0;
      Object.assign(g.islands.m1,{balls:60,tickets:+reduced,
        stickers:Array.from({length:81},(_,i)=>i).filter(i=>i!==48)});
    },reduced);
    await page.waitForTimeout(410);
    await tap(84,680-edge*.52);
    await tap(720,1490+edge);
    await tap(240,755);
    await snap('01-locked');
    const primary=()=>[625,1495+edge*.72];
    await tap(...primary(),120);
    await tap(...primary());
    const held=await snap('02-safe');
    assert.equal(held.owned,80);
    assert.equal(held.balls,60);
    assert.equal(held.tickets,+reduced);
    await tap(...primary(),1260);
    const paid=await snap('03-receipt');
    assert.equal(paid.owned,81);
    assert.equal(paid.balls,reduced?60:30);
    assert.equal(paid.tickets,0);
    await tap(625,1495+edge,660);
    const picker=await snap('04-focus');
    assert.equal(picker.page,'stickers');
    assert.equal(picker.slots[1],0);
    await tap(111,937+edge*.36);
    await tap(650,1495+edge*.68);
    const equipped=await snap('05-equipped');
    assert.equal(equipped.slots[1],48);
    await page.evaluate(()=>{
      const g=window.tennis;
      g.islands.m1.stickers=g.islands.m1.stickers.filter(id=>id!==61);
      g.islands.m1.tickets=1;
      g.islands.boxes=[{items:[9],seq:1},{items:[10,11],seq:2,sticker:61,readyAt:Date.now()+6500}];
      g.islands.m1.chestSeq=2;
    });
    await page.waitForTimeout(450);
    await tap(450,442);
    await snap('06-reserved');
    await tap(...primary(),650);
    await snap('07-pending');
    await tap(220,1495+edge*.68,1650);
    assert.equal((await snap('08-box')).page,'boxes');
    await tap(187,1495+edge*.80,1250);
    const returned=await snap('09-back');
    assert.equal(returned.page,'stickers');
    assert.equal(returned.tickets,1);
    assert.equal(returned.balls,paid.balls);
    await tap(220,1495+edge*.68,2100);
    await page.waitForFunction(()=>Date.now()>window.tennis.islands.boxes[1].readyAt+200);
    await tap(625,1495+edge*.8,3600);
    const loot=await snap('10-opened');
    assert.equal(loot.balls,returned.balls+12);
    assert.equal(loot.owned,81);
    assert.equal(loot.tickets,1);
    assert.deepEqual(await page.evaluate(()=>window.tennis.islands.boxes.map(b=>b.seq)),[1]);
    await tap(190,1495+edge*.8);
    await tap(190,1495+edge*.8,1400);
    const back=await snap('11-complete');
    assert.equal(back.page,'stickers');
    assert.equal(back.owned,81);
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(dir+'/visits.json',JSON.stringify({visits,errors},null,2));
  await browser?.close();await server.close();
}
