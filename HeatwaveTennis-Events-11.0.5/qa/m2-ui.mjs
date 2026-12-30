// Run with the local development server. All saves belong to isolated browser contexts.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir = 'qa-output/m2/ui-' + (process.argv[2] || 'review');
await mkdir(dir,{recursive:true});
const browser = await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors = [];
try {
  for (const height of [640,800]) {
    const page = await browser.newPage({viewport:{width:360,height}, isMobile:true,hasTouch:true,deviceScaleFactor:2});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const edge = height===640?0:135;
    const tap = async(x,y)=>{await page.touchscreen.tap(x*.4,y*.4+(height-640)/2);await page.waitForTimeout(490);};
    const snap = async(label)=>{await page.screenshot({path:dir+'/'+height+'-'+label+'.png',scale:'css'});};
    const back = async()=>{await page.keyboard.press('Escape');await page.waitForTimeout(520);};
    await page.goto(process.env.QA_URL || 'http://127.0.0.1:5174/');
    await page.waitForFunction(()=>window.tennis?.mode==='home');
    await page.waitForTimeout(1900);
    await tap(636,1480+edge);await snap('story');
    for(let i=1;i<=4;i++)await tap(450,1480+edge*.78);
    await snap('stage1');
    assert.ok(await page.evaluate(()=>window.tennis.islands.m1.introSeen));
    await back();await back();
    await page.evaluate(()=>{
      const g=window.tennis;
      g.islands.cleared[0]=2;
      Object.assign(g.islands.voyage,{day:Math.floor((Date.now()+28800000)/86400000),count:1,remaining:3,open:true});
    });
    await tap(636,1480+edge);await snap('map');
    await tap(632,1480+edge); await page.waitForTimeout(590);await snap('stage3');
    await tap(804,85-edge);await snap('encounter');
    await tap(720,224-edge);await snap('locked');
    await page.evaluate(()=>window.tennis.islands.cleared.fill(10,0,5));
    await tap(149,224-edge);await snap('daily');
    await tap(721,224-edge);await snap('revenge');
    await tap(433,224-edge);await tap(602,1485+edge*.82);
    assert.equal(await page.evaluate(()=>window.tennis.activity),'encounter');
    await page.waitForTimeout(950);await snap('versus');
    await page.evaluate(()=>{
      const g=window.tennis;
      g.score=[g.target-1,0];g.won(0);g.showResult(0);
    });
    await page.waitForTimeout(1650);await snap('reward');
    assert.equal(await page.evaluate(()=>window.tennis.islands.m1.balls),3);
    await tap(410,1485+edge*.72);await snap('map2');
    await tap(380,1490+edge); await tap(430,226-edge); await snap('claimed');await back();
    await back();
    await page.evaluate(()=>{
      const g=window.tennis;
      g.islands.boxes=[{items:[1],seq:1,readyAt:0},{items:[3,4],seq:2,readyAt:0}];
    });
    await tap(810,510-edge*.52);await tap(642,1490+edge*.8);await page.waitForTimeout(1900);
    await tap(244,1490+edge*.8);await snap('tray');
    await tap(639,1490+edge*.8);await page.waitForTimeout(2100);await back();await snap('empty');
    assert.equal(await page.evaluate(()=>window.tennis.islands.boxes.length),0);
    await page.close();
    console.log(height,'OK');
  }
  assert.deepEqual(errors,[]);
} finally {console.log(errors);await browser.close()}
