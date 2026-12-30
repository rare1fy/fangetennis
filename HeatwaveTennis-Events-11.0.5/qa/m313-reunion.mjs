// First-clear ceremony fixture only. All inputs after it use real mobile touch targets.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';

const run=process.argv[2]||'before';
assert.match(run,/^[a-z0-9-]+$/);
const root='qa-output/m3/night11/reunion', dir=root+'/'+run;
await mkdir(dir,{recursive:true});
const server=await createServer({
 plugins:[{name:'m313-invite',enforce:'pre',transform(source,id){
   if(id.endsWith('/src/ui/index.ts'))return source.replace('const voyage = new Voyage(renderIslands);','$& window.inviteQA={voyage,open,page:()=>page};');
 }}],
 server:{host:'127.0.0.1',port:5764,strictPort:false,watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error',
});
await server.listen();
const browser=await chromium.launch({channel:'msedge',args:['--use-angle=d3d11']});
const errors=[],screens=[];
try{
 for(const h of [640,800]){
  const e=h===640?0:135,dy=(h-640)/2;
  const p=await browser.newPage({viewport:{width:360,height:h},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  p.on('pageerror',err=>errors.push(err.message));
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.inviteQA);
  await p.waitForTimeout(1750);
  const tap=async(x,y,ms=530)=>{await p.touchscreen.tap(x*.4,y*.4+dy);await p.waitForTimeout(ms)};
  for(const gym of [3]){
    const kind='visit',y=1490+e*.77;
    const snap=async(key)=>{
      const state=await p.evaluate(()=>{
        const g=window.tennis,v=window.inviteQA.voyage;
        return {page:window.inviteQA.page(),node:v.node,gym:v.gym,mode:g.mode,activity:g.activity,active:v.sea.active,sheet:v.sheets.mode,hero:g.hero,
          used:g.islands.offers.used,balls:g.islands.m1.balls,claimed:g.islands.m1.claimed,board:g.islands.voyage};
      });
      await p.screenshot({path:dir+'/'+h+'-'+kind+'-'+key+'.png',scale:'css'});
      screens.push({h,gym,key,...state});
      console.log(h,kind,key,state.mode,state.active,state.sheet,state.activity);
      assert.equal(state.used,0);
      return state;
    };
    await p.evaluate(()=>window.tennis.home());
    await p.waitForTimeout(330);
    await p.evaluate(async({gym,full})=>{
      const {tourFrom}=await import('/src/core/islandTour.ts');
      const {seasonDay}=await import('/src/core/m2Voyage.ts');
      const g=window.tennis,q=window.inviteQA;
      g.islands=tourFrom({cleared:Array(gym+1).fill(10),m1:{stars:Array((gym+1)*10).fill(full?7:3),firstPick:[true]},
        voyage:{day:seasonDay(),count:1,remaining:2,open:true,paid:0}});
      g.islands.m1.introSeen=true;
      g.islands.m1.stamps=full?15:0;
      if(full)g.islands.m1.owned.push('boat-tide','trail-tide');
      g.selectHero(full?4:0);
      g.score=[7,4];g.lastWin=0;
      q.open('base');q.open('islands');q.voyage.init(g,gym*10+9);q.voyage.celebrate(gym,false);
    },{gym,full:(h===640)===(run!=='pass2')});
    await p.waitForTimeout(1520);
    const initial=await snap('award');
    if(run==='before'){
      await tap(129,y);
      assert.equal((await snap('pressed')).page,'islands');
      continue;
    }
    await tap(192,y,95);
    await tap(192,y);
    const seen=await snap('preview');
    assert.equal(seen.mode,'home');
    assert.equal(seen.page,'album');assert.equal(seen.hero,initial.hero);
    assert.equal(seen.sheet,'victory');
    assert.equal(seen.balls,initial.balls);
    assert.deepEqual(seen.claimed,initial.claimed);
    assert.deepEqual(seen.board,initial.board);
    await tap(84,84-e);
    const back=await snap('back');
    assert.equal(back.page,'islands');assert.equal(back.sheet,'victory');
    if(run==='pass2'){
      await tap(618,y,1200);
      assert.equal((await snap('onward')).sheet,h===640?'sail':'master');
      continue;
    }
    await tap(192,y,115);await tap(615,1480+.82*e,1020);
    const start=await snap('start');
    assert.equal(start.mode,'home');assert.equal(start.page,'stages');assert.equal(start.gym,3);assert.equal(start.node,8);
    assert.equal(start.balls,initial.balls);
    assert.equal(start.hero,5);
    assert.ok(start.board.open);
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({screens,errors},null,2));
 await browser.close();await server.close();
}
