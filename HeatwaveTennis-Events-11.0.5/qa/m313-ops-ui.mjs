import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night11/ops',dir=root+'/'+round;
const before=round.startsWith('before');
await mkdir(dir,{recursive:true});
const server=await createServer({
 server:{port:5695,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error',
 plugins:[{name:'inspect-route',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/main.ts'))return code+'\nwindow.statusNow=()=>({view,page:ui.page});';
 }}],
});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[],results=[];
const firstDay=JSON.parse(await readFile(root+'/ledger.json','utf8'))[1].days[0];
const states=firstDay.events.filter(e=>e.kind==='island');
try {
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const log={height,shots:{}};
 results.push(log);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.addInitScript(()=>{window.clock=Date.UTC(2026,11,28,4);Date.now=()=>window.clock});
 const wait=ms=>p.waitForTimeout(ms);
 const back=async()=>{await p.keyboard.press('Escape');await wait(561)};
 const status=()=>p.evaluate(()=>{
   const g=window.tennis,s=g.islands,m=s.m1;
   return {page:window.statusNow().page,mode:g.mode,hero:g.hero,used:s.offers.used,balls:m.balls,boxes:s.boxes.length,act:g.activity,voyage:s.voyage,cleared:s.cleared};
 });
 const snap=async name=>{
   log.shots[name]=await status();
   await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 };
 const load=async reload=>{
   if(reload)await p.reload();else await p.goto(server.resolvedUrls.local[0]);
   await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.statusNow?.().page==='base');await wait(1360);
 };
 await load(false);
 const {view}=await p.evaluate(()=>window.statusNow()),edge=view.edge;
 const tap=async(x,y,w=560)=>{await p.touchscreen.tap((x-view.left)*360/view.width,(y-view.top)*height/view.height);await wait(w)};
 await p.evaluate(()=>{
   const g=window.tennis,s=g.islands,m=s.m1;
   s.cleared.splice(0,4,10,10,10,3);m.introSeen=true;m.stars.fill(5,0,33);
   s.boxes=[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:Date.now()+300000}));
   m.balls=0;m.chestSeq=4;
   s.voyage={day:Math.floor((Date.now()+28800000)/86400000),paid:0,count:0,remaining:4,open:false};g.saveIsland();
 });
 const map=()=>tap(380,1490+edge);
 const tab=i=>tap(165+283*i,225-edge);
 const arena=()=>tap(791,85-edge);
 const stage=async n=>{
    await p.evaluate(n=>{const s=window.tennis.islands;s.cleared=s.cleared.map((v,i)=>Math.max(0,Math.min(10,n-i*10)));s.m1.stars.fill(5,0,n);window.tennis.saveIsland()},n);
    await wait(360)
 };
 const seed=async state=>{
    await p.evaluate(e=>{
      const g=window.tennis,v=g.islands.voyage;
      v.count=e.count;v.open=!!e.open;v.remaining=e.remaining;g.saveIsland()
    },state);
    await wait(380);
 };
 await tap(640,1485+edge);await map();await snap('daily');
 await tab(2);await snap('locked');
 await tab(1);await snap('waiting');
 await seed(states[3]);await snap('first');
 await seed(states[7]);await snap('urgent');
 await seed(states[8]);await snap('next');
 await seed(states[11]);await snap('last');
 if(!before){
   await p.evaluate(()=>{window.clock-=86400000});await wait(390);await snap('rollback-last');
   await p.evaluate(()=>{window.clock+=86400000});await wait(390);
   await tap(610,1480+edge*.82,690);
   assert.equal((await status()).mode,'play');assert.equal((await status()).act,'encounter');
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
   await wait(1750);await snap('paid');assert.equal((await status()).balls,3);
   await tap(610,1490+edge*.72);await map();await tab(1);await snap('done');
   await p.evaluate(()=>{window.clock-=86400000});await wait(390);await snap('rollback-done');
   await p.evaluate(()=>{window.clock+=86400000});await wait(390);
   await arena();await snap('weekly');await back();await map();
   await stage(49);await tab(2);await snap('near');
   await stage(50);await snap('open');
   await tap(610,1480+edge*.82,640);
   assert.equal((await status()).mode,'play');assert.equal((await status()).act,'revenge');
   await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0);g.showResult(0)});
   await wait(1740);await snap('revenge');
   await tap(179,1490+edge*.72);await map();await tab(2);await snap('receipt');
   await p.evaluate(()=>{window.clock+=86400000});await wait(540);await snap('tomorrow');
   assert.equal((await status()).balls,8);assert.equal((await status()).voyage.paid,0);
   assert.equal((await status()).used,0);assert.equal((await status()).boxes,4);
   await stage(19);await tab(0);await snap('early');
   await stage(20);await snap('newbie');
   await stage(60);await arena();await snap('crown');
 }
 console.log(height,await status());await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close();
}
assert.deepEqual(errors,[]);
