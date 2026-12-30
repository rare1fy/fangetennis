// Isolated browser fixtures for the avatar gallery, including actual touch and save/reload.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const run=process.argv[2] || 'review';
assert.match(run,/^[a-z0-9_-]+$/i);
const out='qa-output/m3/profile18/'+run;
await mkdir(out,{recursive:true});
const server=await createServer({
  cacheDir:'qa-output/m3/profile18/cache',logLevel:'error',
  server:{host:'127.0.0.1',port:5763,hmr:false,watch:null},
});
let b;
const errors=[],reports=[];
try{
  await server.listen();
  b=await chromium.launch({channel:'msedge',args:['--disable-renderer-backgrounding','--disable-background-timer-throttling']});
  await Promise.all([640,800].map(async h=>{
    const p=await b.newPage({viewport:{width:360,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    p.on('pageerror',err=>errors.push(err.message));
    const e=h===640?0:135;
    const tap=async(x,y,ms=495)=>{await p.touchscreen.tap(.4*x,.4*y+(h-640)/2);await p.waitForTimeout(ms)};
    const snap=async k=>p.screenshot({path:out+'/'+h+'-'+k+'.png',scale:'css'});
    const ready=async()=>{
      await p.waitForFunction(()=>window.tennis?.mode==='home');
      await p.waitForTimeout(1800);
    };
    const profile=()=>tap(105,76-e,715);
    const footer=()=>tap(622,1495+e*.49,610);
    const tile=id=>tap(135+126*(id%6),790+169*Math.floor(id/6)+e*.19);
    const state=()=>p.evaluate(()=>{
      const g=window.tennis;
      return {avatar:g.identity.avatar,hero:g.hero,owned:g.islands.m1.stickers.length,slots:g.stickerSlots};
    });
    await p.goto(server.resolvedUrls.local[0]);
    await ready();
    const init=await state();
    assert.equal(init.avatar,0);
    await profile();
    await snap('new');
    await tile(1);await snap('legacy');
    await tile(17);await snap('locked');
    await footer();
    assert.deepEqual(await state(),init);
    await p.evaluate(()=>{
      const g=window.tennis;
      g.circuit.xp=[29,30,99,100,249,250];
      g.saveCircuit();
    });
    await profile();
    await tile(7);await snap('prerequisite');await footer();
    assert.deepEqual(await state(),init);
    await p.evaluate(()=>{
      const g=window.tennis;
      g.islands.cleared[0]=10;
      g.saveIsland();
    });
    await profile();await tile(7);await snap('master');await footer();
    assert.deepEqual(await state(),{...init,avatar:7});
    await snap('lobby');
    await profile();
    await tile(16);await snap('almost');
    await tile(17);await snap('ace');
    await footer();
    assert.deepEqual(await state(),{...init,avatar:17});
    await p.reload();await ready();
    const reloaded=await state();
    assert.deepEqual(reloaded,{...init,avatar:17});
    await snap('reload');
    await p.evaluate(()=>window.tennis.circuit.xp.fill(250));
    await profile();await snap('full');
    await tile(0);await footer();
    assert.deepEqual(await state(),init);
    reports.push({height:h,init,reloaded,restored:await state()});
    await p.close();
  }));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(reports));
}finally{
  await writeFile(out+'/report.json',JSON.stringify({errors,reports},null,2));
  await b?.close();
  await server.close();
}
