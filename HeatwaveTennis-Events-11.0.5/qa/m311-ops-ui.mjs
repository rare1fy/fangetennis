import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night9/ops',dir=root+'/'+round;
const before=round.startsWith('before');
await mkdir(dir,{recursive:true});
const server=await createServer({
  server:{port:5693,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error',
  plugins:[{name:'inspect-draw',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/main.ts'))return code+'\nwindow.peek=()=>({view,page:ui.page});';
  }}],
});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[],results=[];
try {
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const log={height,shots:{}};
 results.push(log);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.addInitScript(()=>{window.pressTimes=[];window.addEventListener('pointerdown',()=>window.pressTimes.push(performance.now()),true)});
 const interval=()=>p.evaluate(()=>Math.round(window.pressTimes.at(-1)-window.pressTimes.at(-2)));
 const wait=ms=>p.waitForTimeout(ms);
 const back=async()=>{await p.keyboard.press('Escape');await wait(565)};
 const status=()=>p.evaluate(()=>{
   const g=window.tennis,s=g.islands,m=s.m1;
   return {page:window.peek().page,mode:g.mode,used:s.offers.used,stickers:m.stickers,slots:g.stickerSlots,
     boxes:s.boxes.map(b=>b.seq),tickets:m.tickets,balls:m.balls,bubbles:g.stickerBubbles.map(b=>({...b})),score:g.score};
 });
 const snap=async name=>{
   log.shots[name]=await status();
   await p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 };
 const load=async reload=>{
   if(reload)await p.reload();else await p.goto(server.resolvedUrls.local[0]);
   await p.waitForFunction(()=>window.tennis?.mode==='home'&&window.peek?.().page==='base');await wait(1450);
 };
 await load(false);
 const {view}=await p.evaluate(()=>window.peek()),edge=view.edge;
 const tap=async(x,y,w=590)=>{await p.touchscreen.tap((x-view.left)*360/view.width,(y-view.top)*height/view.height);await wait(w)};
 await p.evaluate(()=>{
   const g=window.tennis,s=g.islands,m=s.m1;
   s.cleared[0]=2;m.introSeen=true;m.stars[0]=7;m.stars[1]=3;m.chestSeq=4;
   s.boxes=[0,1,2,3].map((item,k)=>({items:[item],seq:k+1,readyAt:k>1?Date.now()+250000:Date.now()-1000}));
   g.saveIsland();
 });
 await wait(600);await snap('full');assert.equal((await status()).stickers.length,0);
 await tap(813,504-edge*.52,1050);await snap('tray');
 const chestY=1495+edge*.80;
 await tap(622,chestY,2980);await snap('loot');assert.equal((await status()).boxes.length,3);
 const accept=height===640?187:625;
 await tap(accept,chestY,96);await tap(accept,chestY,780);log.receiptMs=await interval();await snap('return');
 const returned=await status();
 if(!before){assert.equal(returned.page,'boxes');assert.equal(returned.boxes.length,3)}
 if(returned.boxes.length===2){await wait(2000);await back()}
 if((await status()).page==='boxes')await tap(182,chestY,720);
 assert.equal((await status()).page,'base');
 await tap(445,1270+edge);await snap('star-reward');
 await tap(763,440-edge*.7,1020);await snap('ticket');
 assert.equal((await status()).tickets,1);
 await back();await back();
 if((await status()).page!=='base')await back();
 await tap(612,1190+edge,840);await snap('empty');
 const y=1495+edge*.68;
 await tap(220,y);await snap('draw');
 const balance=(await status()).balls;
 await tap(625,1495+edge*.72,1190);await snap('receipt');
 const paid=await status();
 assert.equal(paid.tickets,0);assert.equal(paid.stickers.length,1);assert.equal(paid.balls,balance);
 const id=paid.stickers[0];
 const twice=height===800;
 await tap(625,1495+edge,twice?94:720);
 if(twice){await tap(625,1495+edge,665);log.stickerMs=await interval()}
 await snap('first');
 if(!before)assert.equal((await status()).page,'stickers');
 if(!twice||(!before && round==='pass2')){
   if(!before){await tap(306,298-edge*.55);await snap('entry')}
   await tap(625,y,650);
 }
 await snap('saved');
 if(before){console.log(height,returned.page,returned.boxes.length,(await status()).slots);await p.close();continue}
 if(round==='pass1'&&twice){
   await back();await snap('declined');
   assert.deepEqual((await status()).slots,[-1,-1,-1,-1,-1]);
   await tap(612,1190+edge,810);await tap(306,298-edge*.55);await snap('entry');
   await tap(625,y,670);
 }
 await load(true);await snap('restart');
 const restored=await status();
 assert.deepEqual(restored.slots,[id,-1,-1,-1,-1]);assert.equal(restored.tickets,0);assert.equal(restored.used,0);
 assert.deepEqual(restored.boxes,[2,3,4]);assert.equal(restored.balls,balance);
 const go=()=>tap(640,1485+edge,675);
 await go();await go();await snap('stage');
 await tap(611,1484+edge*.78,280);
 await p.waitForFunction(id=>window.tennis.stickerBubbles.some(b=>!b.side&&b.slot===0&&b.id===id&&b.age>.32),id,{timeout:8500});
 await snap('playing');
 assert.equal(log.shots.playing.mode,'play');
 console.log(height,id,log.receiptMs,log.stickerMs,restored.slots);
 if(round==='pass2'){
   // With no other cards yet, use the first draw in every slot. Then simulate
   // five more stars on island two and claim its real ticket via the game.
   await p.evaluate(()=>window.tennis.home());await wait(950);
   await tap(612,1190+edge,800);
   const cell=id>=66?id-66:id%24;
   for(const [x,sy] of [[594,298],[306,580],[594,580],[450,422]]){
     await tap(x,sy-edge*.55,170);
     await tap(111+(cell%6)*135.6,937+Math.floor(cell/6)*130+edge*.36,220);
   }
   await snap('five');await tap(625,y);
   assert.deepEqual((await status()).slots,Array(5).fill(id));
   await p.evaluate(()=>{
     const g=window.tennis;
     g.islands.cleared[0]=10;g.islands.cleared[1]=2;
     g.islands.m1.stars.fill(1,2,10);g.islands.m1.stars[10]=7;g.islands.m1.stars[11]=3;
     if(!g.claimPrize(1,5))throw Error('second gym prize unavailable');
   });
   await tap(612,1190+edge,770);await tap(220,y);
   await tap(625,1495+edge*.72,960);await snap('second-receipt');
   const left=height===640;
   const x=left?202:625;
   await tap(x,1495+edge,104);await tap(x,y,740);log.secondMs=await interval();
   await snap('keep');
   assert.equal((await status()).page,'stickers');
   await tap(640,y);await load(true);await snap('preserved');
   const end=await status();
   assert.deepEqual(end.slots,Array(5).fill(id));assert.equal(end.stickers.length,2);
   assert.equal(end.tickets,0);assert.equal(end.balls,balance);assert.equal(end.used,0);
 }
 await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close();
}
assert.deepEqual(errors,[]);
