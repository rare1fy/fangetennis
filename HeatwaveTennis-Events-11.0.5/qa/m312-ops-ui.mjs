import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night10/ops',dir=root+'/'+round;
const before=round.startsWith('before');
await mkdir(dir,{recursive:true});
const server=await createServer({
 server:{port:5694,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error',
 plugins:[{name:'inspect-route',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/main.ts'))return code+'\nwindow.statusNow=()=>({view,page:ui.page});';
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
 const back=async()=>{await p.keyboard.press('Escape');await wait(561)};
 const status=()=>p.evaluate(()=>{
   const g=window.tennis,s=g.islands,m=s.m1;
   return {page:window.statusNow().page,mode:g.mode,hero:g.hero,used:s.offers.used,stickers:m.stickers,slots:g.stickerSlots,
     tickets:m.tickets,balls:m.balls,frame:m.wear.frame,xp:g.circuit.xp,cleared:s.cleared};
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
   s.cleared.splice(0,3,10,10,7);m.introSeen=true;m.stars.fill(1,0,27);
   g.circuit.xp[1]=552;
   for(const gym of [0,1,2])if(!g.claimPrize(gym,5))throw Error('ticket unavailable');
   g.saveCircuit();g.saveIsland();
 });
 const open=()=>tap(612,1190+edge,740);
 const y=1495+edge*.68;
 const draw=async()=>{
   await tap(218,y);await tap(625,1495+edge*.72,1010);
   await tap(625,1495+edge,770);
 };
 await open();await snap('empty');await draw();await snap('first');await back();await snap('cancelled');
 assert.deepEqual((await status()).slots,[-1,-1,-1,-1,-1]);
 await open();await draw();await snap('second');
 const second=(await status()).stickers[1];await tap(625,y);await snap('accepted');
 if(!before){
   assert.deepEqual((await status()).slots,[-1,second,-1,-1,-1]);
   await open();await snap('worn');
   await tap(758,69-edge);await snap('removed-draft');await back();
   assert.equal((await status()).slots[1],second);
   await open();await tap(758,69-edge);await tap(625,y);await load(true);await snap('removed');
   assert.deepEqual((await status()).slots,[-1,-1,-1,-1,-1]);
   await open();await snap('after-removal');await tap(625,y);
   assert.deepEqual((await status()).slots,[-1,second,-1,-1,-1]);
   await open();await draw();await snap('third');
   const third=(await status()).stickers[2];
   await tap(593,298-edge*.55);
   await snap('switched');
   const cell=third>=66?third-66:third%24;
   await tap(111+cell%6*135.6,937+Math.floor(cell/6)*130+edge*.36);
   await tap(625,y);await load(true);await snap('replaced');
   assert.deepEqual((await status()).slots,[-1,third,-1,-1,-1]);
 }
 await tap(809,686-edge*.52);await tap(146,225-edge);
 await tap(773,1268+edge*.53);await snap('locked');
 if(round==='pass2'){
   await tap(128,1268+edge*.53);await tap(789,1163+edge*.34);await snap('shared');
   await tap(451,1163+edge*.34);await snap('elite');
 }
 await tap(257,1268+edge*.53);await snap('legend');
 const frame=()=>tap(789,566-edge,670);
 await frame();await snap('preview');
 const wear=ms=>tap(612,1495+edge*.72,ms);
 await wear(94);await wear(740);log.wearInterval=await interval();
 await snap('double');
 if(!before){
   assert.equal((await status()).page,'album');assert.equal((await status()).hero,0);
   assert.equal((await status()).frame,'frame-legend');
   await frame();await snap('using');
   const cancel=ms=>tap(155,1495+edge*.72,ms);
   await cancel(106);await cancel(720);log.cancelInterval=await interval();
   await snap('double-back');
   assert.equal((await status()).page,'album');assert.equal((await status()).hero,0);
   await tap(536,1494+edge*.78);await load(true);await snap('fielded');
   assert.equal((await status()).hero,1);assert.equal((await status()).frame,'frame-legend');
   assert.equal((await status()).tickets,0);assert.equal((await status()).balls,0);
   assert.equal((await status()).used,0);
 }
 console.log(height,log.shots.accepted.slots,log.shots.double.hero,log.wearInterval);
 await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close();
}
assert.deepEqual(errors,[]);
