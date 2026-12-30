import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const tag=process.argv[2]??'ceremony';
assert.match(tag,/^[a-z0-9-]+$/);
const original=tag==='ceremony-before';
const root='qa-output/m3/night9/arena/',dir=root+tag;
await mkdir(dir,{recursive:true});
const server=await createServer({
  plugins:[{
    name:'qa-arena-ceremony',enforce:'pre',transform(source,id) {
      if(id.endsWith('/src/ui/index.ts'))
        return source.replace('const voyage = new Voyage(renderIslands);','$& window.arenaQA={voyage,open};');
      if(original&&id.endsWith('/src/ui/islandTour.ts')){
        // Only suppress forwarding the entry bounds to reproduce the pre-fix behavior.
        const old=source.replace('source => this.sea.showArena(source)','() => this.sea.showArena()');
        assert.notEqual(source,old);
        return old;
      }
    },
  }],
  server:{host:'127.0.0.1',port:5687,strictPort:true,watch:null,hmr:false},
  cacheDir:root+'cache',logLevel:'error',
});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--use-angle=d3d11']});
const errors=[],screens=[];
try {
  for(const h of [640,800]){
    const e=h===640?0:135,dy=(h-640)/2;
    const p=await browser.newPage({viewport:{width:360,height:h},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    p.on('pageerror',err=>errors.push(err.message));
    await p.goto(server.resolvedUrls.local[0]);
    await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.arenaQA);
    await p.waitForTimeout(1600);
    const tap=(x,y)=>p.touchscreen.tap(x*.4,y*.4+dy);
    for(const gym of [2,5]) {
      const snap=async(key)=>{
        const state=await p.evaluate(()=>{
          const g=window.tennis;
          return {mode:g.mode,arena:g.islands.arena,active:window.arenaQA.voyage.sea.active,
            used:g.islands.offers.used,balls:g.islands.m1.balls};
        });
        await p.screenshot({path:dir+'/'+h+'-gym'+(gym+1)+'-'+key+'.png',scale:'css'});
        screens.push({h,gym,key,...state});
        console.log(h,gym+1,key,state.mode,state.arena.phase,state.active);
        assert.equal(state.used,0);
        return state;
      };
      await p.evaluate(()=>window.tennis.home());
      await p.waitForTimeout(350);
      await p.evaluate(async(gym)=>{
        const {tourFrom}=await import('/src/core/islandTour.ts');
        const g=window.tennis,q=window.arenaQA;
        g.islands=tourFrom({cleared:Array(gym+1).fill(10),m1:{stars:Array((gym+1)*10).fill(3),firstPick:[true]}});
        g.islands.m1.introSeen=true;
        g.score=[11,7];
        g.lastWin=0;
        q.open('base');
        q.open('islands');
        q.voyage.init(g,gym*10+9);
        q.voyage.celebrate(gym,false);
      },gym);
      await p.waitForTimeout(1510);
      const initial=await snap('award');
      const y=1490+.77*e;
      await tap(190,y);
      await p.waitForTimeout(110);
      await tap(190,y);
      await p.waitForTimeout(540);
      const result=await snap('double');
      assert.equal(result.mode,original?'play':'home');
      if(original){
        assert.equal(result.arena.length,gym+1);
        continue;
      }
      assert.equal(result.arena.phase,'idle');
      assert(result.active);
      assert.equal(result.balls,initial.balls);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(540);
      const back=await snap('return');
      assert.equal(back.active,null);
      await tap(190,y);
      await p.waitForTimeout(110);
      await tap(600,1480+.83*e);
      await p.waitForTimeout(500);
      const start=await snap('start');
      assert.equal(start.mode,'play');
      assert.equal(start.arena.length,gym+1);
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
  await browser.close();
  await server.close();
}
