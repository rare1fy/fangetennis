import {chromium} from 'playwright';
import {createServer} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const round=process.argv[2]||'latest';
assert.match(round,/^[\w-]+$/);
const root='qa-output/m3/night5/boxes',dir=root+'/'+round;
const route=JSON.parse(await readFile(root+'/route.json','utf8'));
await mkdir(dir,{recursive:true});
const server=await createServer({server:{port:5679,host:'127.0.0.1',watch:null,hmr:false},cacheDir:root+'/cache',logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const errors=[],results=[];
try {
for(const height of [640,800]){
 const p=await browser.newPage({viewport:{width:360,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const edge=height===640?0:135;
 const tap=async(x,y,w=730)=>{await p.touchscreen.tap(.4*x,.4*y+(height-640)/2);await p.waitForTimeout(w)};
 const back=async()=>{await p.keyboard.press('Escape');await p.waitForTimeout(600)};
 const snap=async name=>p.screenshot({path:dir+'/'+height+'-'+name+'.png',scale:'css'});
 const status=()=>p.evaluate(()=>{const g=window.tennis,s=g.islands;return {mode:g.mode,slot:g.activitySlot,held:s.deferredGold,boxes:s.boxes.length,pick:s.m1.firstPick[0],credits:g.tour.islandCredits.length,used:s.offers.used}});
 const home=async()=>{await p.waitForFunction(()=>window.tennis?.mode==='home');await p.waitForTimeout(1660)};
 const album=async()=>{await tap(811,686-edge*.52);await tap(740,220-edge);await tap(141,999+edge*.29)};
 await p.addInitScript(save=>{
   if(localStorage.getItem('tennis.island-tour.1'))return;
   const data=JSON.parse(save['tennis.island-tour.1']);
   data.boxes.forEach(b=>b.readyAt=0);
   save['tennis.island-tour.1']=JSON.stringify(data);
   for(const [k,v] of Object.entries(save))localStorage.setItem(k,v);
 },route);
 await p.goto(server.resolvedUrls.local[0]);await home();
 await tap(640,1485+edge);await tap(140,203-edge,1280);
 await tap(360,277-edge,1060);await snap('cabinet');await back();await back();
 await album();await snap('gift');
 assert.equal((await status()).held,63);
 if(!round.startsWith('before')){
   await tap(190,1494+edge*.78,950);await snap('full-stage');
   await tap(450,1475+edge*.8);await snap('full-dialog');
   assert.equal((await status()).mode,'home');
   await p.reload();await home();await album();
 }
 await tap(451,1494+edge*.78,900);await snap('reward');
 await tap(563,1474+edge);await snap('select');
 await tap(624,1470+edge*.77,1080);await snap('earned');
 assert.equal((await status()).pick,true);
 await p.evaluate(()=>{
   const g=window.tennis;g.home();g.takeChest(0);
   g.islands.m1.stars.fill(7,0,9);g.islands.m1.claimed[0]=31;g.saveIsland();
 });
 await p.reload();await home();
 await album();await snap('ready');
 await tap(450,1494+edge*.78,920);
 await snap('stage');
 await tap(445,1471+edge*.8,1090);
 const entered=await status();
 console.log(height,entered);
 assert.equal(entered.mode,'play');assert.equal(entered.slot,9);assert.equal(entered.held,63);assert.equal(entered.boxes,3);
 await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.won(0)});
 await p.reload();await home();
 const settled=await status();
 assert.equal(settled.held,62);assert.equal(settled.boxes,4);assert.equal(settled.pick,true);assert.equal(settled.credits,60);assert.equal(settled.used,0);
 await album();await snap('paid');results.push({height,entered,settled});
 await p.close();
}
}finally{
 await writeFile(dir+'/results.json',JSON.stringify({errors,results},null,2));await browser.close();await server.close()
}
assert.deepEqual(errors,[]);
