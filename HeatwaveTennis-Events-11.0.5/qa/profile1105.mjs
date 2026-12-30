import {createServer} from 'vite';
import {chromium} from 'playwright';
import fs from 'node:fs';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const src='review-tests/tmp/profile1105/';
const out='review-tests/个人资料/';
fs.mkdirSync(src,{recursive:true});fs.mkdirSync(out,{recursive:true});
const server=await createServer({cacheDir:'review-tests/tmp/isleBuild/vite-profile',server:{host:'127.0.0.1',port:5962,strictPort:true,hmr:false},plugins:[{name:'adapt',enforce:'pre',transform(s,id){
 if(id.endsWith('/src/ui/profileArt.ts')) return s.replace(/export function matchFace\([^{]+\{/,'$& window.onCourt=[...(window.onCourt||[]).slice(-15),[hero,cx]];');
 if(id.endsWith('/src/ui/index.ts'))return s.replace("buttons = mode === 'home' && pickerAt","Object.assign(window,{qaUI:{buttons:p.targets.map(({x,y,w,h})=>[x,y,w,h]),page,picker,details,showResult,shopView:shop.view,shopItem:shop.pick?.id,shopTab:shop.tab,selected:userProfile.selected,pending:userProfile.pending,error:userProfile.error,name:screen.identity.name,avatar:screen.identity.avatar,renamed:screen.identity.renamed,frameId:screen.islands.m1.wear.frame,cleared:screen.islands.cleared.slice(0,6),balls:screen.islands.m1.balls}});buttons = mode === 'home' && pickerAt");
 if(id.endsWith('/src/main.ts'))return s.replace('platform.raf(frame);', 'platform.raf(frame); if(window.qaFreeze) return;').replace('renderer.present(...args);','window.qaActor=[args[0],args[2],450+args[3],1142+args[4],args[6]];renderer.present(...args);')+`
 window.qaState=()=>({...qaUI,frame:view,actor:window.qaActor,hero:game.hero,ready:reveal<0,mode:game.mode});
 window.qaInsets=(a)=>{['left','top','right','bottom'].forEach((k,i)=>platform.canvas.style.setProperty('--safe-'+k,a[i]+'px'));window.dispatchEvent(new Event('resize'))};
 window.qaPick=i=>{game.hero=i;wake()};
 window.qaAt=(t)=>{resetOverlay();ui.draw(g,game,t,view);renderer.compose()};
 `;
}}]});
let b,p;const errors=[];
async function shot(name){await p.screenshot({path:src+name+'.png'});return await state()}
const state=()=>p.evaluate(()=>qaState());
const wait=t=>p.waitForTimeout(t);
const ready=()=>p.waitForFunction(()=>!!window.qaUI&&window.qaState().ready,null,{timeout:120000});
const page=async name=>{await p.evaluate(name=>qaUI.open(name),name);await wait(620)};
const tap=async (x,y,ms=510)=>{const {frame:v}=await state();const vp=p.viewportSize();await p.touchscreen.tap((x-v.left)*vp.width/v.width,(y-v.top)*vp.height/v.height);await wait(ms)};
const size=async(w,h,a=[0,0,0,0])=>{await p.setViewportSize({width:w,height:h});await p.evaluate(a=>qaInsets(a),a);await wait(550)};
try{
 await server.listen();
 b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 await p.goto(server.resolvedUrls.local[0],{waitUntil:'commit',timeout:90000});await ready();
 const frames=[['长屏',360,820,[0,0,0,0]],['胶囊',390,844,[0,88,0,34]],['短屏',375,667,[0,32,0,20]]];
 let edge=0,idx=1;const report=[]; const idKey='tennis.local.identity.v1';
 const fit=async i=>{idx=i;const [name,w,h,safe]=frames[i];await size(w,h,safe);edge=(await state()).frame.edge;console.log(name,w,h,edge)};
 const record=async label=>{const {page,name,avatar,renamed,selected,pending,error,frameId,hero,mode,showResult,cleared,balls}=await state();
 const id=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),idKey);
 assert.deepEqual(id,{name,renamed,avatar});
 const r={label,page,name,avatar,renamed,selected,pending,error,frameId,hero,mode,showResult,cleared,balls}; console.log(label,page,avatar,error||pending||'');report.push(r);fs.writeFileSync(src+'profile.json',JSON.stringify(report,null,2));return r};
 const photo=async label=>{await p.screenshot({path:out+label+'.png'});return record(label)};
 const check=async (page,mode='home')=>{const a=await state();assert.equal(a.page,page);assert.equal(a.mode,mode);if(page==='profile')for(const [x,y,w,h] of a.buttons)assert.ok(x>=0&&x+w<=900&&y>=-edge-.001&&y+h<=1600+edge+.001,JSON.stringify(a));return a};
 const profile=async()=>{await tap(100,80-edge);return check('profile')};
 const back=async()=>{await tap(75,71-edge)};
 const first=async()=>{await back();return check('base')};
 const nameForm=async v=>{await tap(717,421-edge*.46,300);const name=p.locator('#player-name');await name.waitFor({timeout:2000});assert.equal(await name.inputValue(),(await state()).name);await name.fill(v)};
 const enter=async (next=true)=>{await p.getByRole('button',{name:next?'下一步':'取消'}).tap({timeout:2500});await wait(590);assert.equal(await p.locator('#player-name').count(),0)};
 const select=async id=>{await tap(135+id%6*126,790+Math.floor(id/6)*169+edge*.19);const a=await check('profile');assert.equal(a.selected,id);return a};
 const equip=async id=>{await tap(605,1498+edge*.49);const a=await check('base');assert.equal(a.avatar,id);return a};
 const reload=async()=>{await p.reload({waitUntil:'commit'});await ready();await fit(idx);await check('base')};
 await fit(1); const made=await profile();const old=made.name;assert.equal(made.avatar,0);assert.equal(made.renamed,false);await photo('01-胶囊-新建资料');
 await select(1);await photo('02-胶囊-头像未解锁');await equip(0);await profile();
 await p.evaluate(()=>{window.ev=[];for(const n of ['pointerdown','pointerup','submit','click','focus','blur'])window.addEventListener(n,e=>{const row={kind:n,at:Math.floor(performance.now()),el:e.target.tagName,button:e.target.type,detail:e.detail,x:Math.round(e.clientX),y:Math.round(e.clientY),blocked:false};ev.push(row);setTimeout(()=>row.blocked=e.defaultPrevented,0)},true)});
 for(let i=0;i<3;i++){await nameForm('误触回归'+i);await wait(370);assert.equal(await p.locator('#player-name').count(),1);assert.equal(await p.evaluate(()=>document.activeElement.id),'player-name');await enter(false);const a=await check('profile');assert.equal(a.name,old);assert.equal(a.renamed,false);}
 await nameForm('不合法!');await photo('03-胶囊-改名输入');await enter();const trace=await p.evaluate(()=>ev);fs.writeFileSync(src+'tapguard.json',JSON.stringify(trace,null,2));console.log('blocked click',trace.filter(e=>e.kind==='click'&&e.blocked&&e.button==='submit').length);const inv=await photo('04-胶囊-非法输入');assert.ok(inv.error);assert.equal(inv.name,old);assert.equal(inv.renamed,false);
 await nameForm('星');await enter();assert.ok((await state()).error);await record('单字未通过');
 await nameForm(old);await enter();assert.equal((await state()).renamed,false);assert.equal((await state()).pending,'');await record('同名未消耗');
 await nameForm('');await enter();assert.ok((await state()).error);await record('空白未通过');
 await nameForm('键盘确认');await p.keyboard.press('Enter');await wait(450);assert.equal((await state()).pending,'键盘确认');await tap(220,915);assert.equal((await state()).pending,'');await nameForm('键盘取消');await p.keyboard.press('Escape');await wait(400);assert.equal(await p.locator('#player-name').count(),0);assert.equal((await state()).pending,'');await fit(2);await nameForm('海岛夜航');await photo('05-短屏-改名输入');await enter(false);const canceled=await record('输入取消');assert.equal(canceled.name,old);assert.equal(canceled.renamed,false);assert.equal(canceled.pending,'');
 await nameForm('海岛夜航');await enter();const dialog=await photo('06-短屏-二次确认');assert.equal(dialog.pending,'海岛夜航');await tap(211,906);const canceled2=await record('确认取消');assert.equal(canceled2.name,old);assert.equal(canceled2.renamed,false);assert.equal(canceled2.pending,'');
 await fit(0);const nick='网球小队_110';await nameForm(nick);await enter();await photo('07-长屏-确认改名');await tap(620,905);const changed=await photo('08-长屏-改名成功');assert.equal(changed.name,nick);assert.equal(changed.renamed,true);
 await tap(717,421-edge*.46,500);assert.equal(await p.locator('#player-name').count(),0);
 await tap(144,1496+edge*.49);await check('stats');await back();await check('profile');await first();await photo('09-长屏-返回大厅');
 await reload();const saved=await photo('10-长屏-重载保留');assert.equal(saved.name,nick);assert.equal(saved.renamed,true);await profile();await select(5);await photo('11-长屏-末项上锁');await equip(0);const advance=async(to)=>{
 const result=await p.evaluate(to=>{
 const g=window.tennis;
 let n=g.islands.cleared.reduce((a,b)=>a+b,0);
 for(let slot=n;slot<to;slot++){
  g.beginActivity('island',slot);
  if(g.mode!=='play')throw new Error('start '+slot+' '+g.mode);
  g.phase='live';g.score=[g.target-1,1];g.won(0);
  if(!g.finalPoint)throw new Error('end '+slot);
  g.showResult(0);g.home();
  if(g.islands.boxes.length)g.takeChest(0);
 }
 return {cleared:g.islands.cleared.slice(),balls:g.islands.m1.balls};
 },to);
 await wait(540);console.log('progress',result.cleared,result.balls);return result;
 };
 const faces=['热血赤焰','自信雷影','傲娇霜月','元气风铃','神秘夜瞳','闪耀星璃'];
 for(let id=1;id<=5;id++){
  await fit([1,2,0][(id-1)%3]);const r=await advance(id*10-1);
  assert.equal(r.cleared[id-1],9);await profile();await select(id);await record('第'+id+'座主岛第9关，未解锁'+faces[id]);await equip(id-1);
  const next=await advance(id*10);assert.equal(next.cleared[id-1],10);
  await profile();const choice=await select(id);assert.equal(choice.avatar,id-1);await photo((11+id)+'-主岛'+id+'通关-'+faces[id]);await equip(id);await record('换用'+faces[id]);
 }
 await reload();await profile();const all=await photo('17-短屏-头像重载');assert.equal(all.avatar,5);assert.equal(all.renamed,true);assert.equal(all.name,nick);
 await first();await fit(1);const fin=await advance(60);await tap(89,680-.52*edge);await check('shop');
 await tap(640,1172,730);const fs1=await state();assert.equal(fs1.shopItem,'frame-summer');assert.equal(fs1.shopView,'detail');await photo('18-胶囊-夏日框预览');
 await tap(614,1498+edge,1250);assert.equal((await state()).shopView,'success');assert.equal((await state()).balls,fin.balls-200);await photo('19-胶囊-夏日框购买');
 await tap(592,1150,680);const fs2=await state();assert.equal(fs2.shopItem,'frame-gold');assert.equal(fs2.shopView,'detail');await photo('20-胶囊-冠军框预览');
 await tap(614,1498+edge);assert.equal((await state()).frameId,'frame-gold');await first();await photo('21-胶囊-冠军框大厅');await profile();await photo('22-胶囊-冠军框资料');await first();
 await tap(258,1190+edge,860);const pick=await check('pick');console.log('pick',pick.hero);
 await tap(624,1241+edge*.62,590);const changedHero=await photo('23-胶囊-切换夜瞳');assert.equal(changedHero.hero,4);await tap(587,1473+edge,850);
 const lobby=await photo('24-胶囊-换人后大厅');assert.equal(lobby.avatar,5);assert.equal(lobby.name,nick);assert.equal(lobby.frameId,'frame-gold');assert.equal(lobby.hero,4);
 await tap(89,680-.52*edge);await check('shop');await tap(640,1172,652);assert.equal((await state()).shopItem,'frame-summer');await tap(614,1498+edge);
 assert.equal((await state()).frameId,'frame-summer');await first();
 await fit(2);await profile();await photo('25-短屏-夏日框资料');await first();
 await tap(602,1483+edge,833);await check('islands');await tap(622,1486+edge,830);await check('stages');await tap(454,1480+edge,6200);assert.equal((await state()).mode,'play');await photo('26-短屏-比赛中头像');
 const verifyHero=async x=>{const a=await p.evaluate(x=>(window.onCourt||[]).findLast(o=>o[1]===x),x);assert.deepEqual(a,[4,x]);};
 await verifyHero(215);
 await tap(76,83-edge);await check('settings','pause');await verifyHero(132);await photo('26b-短屏-暂停角色头像');await back();await check('base','play');
 await fit(0);await photo('27-长屏-比赛中头像');
 await p.evaluate(()=>{const g=window.tennis;g.score=[g.target-1,1];g.phase='live';g.won(0)});await wait(3660);assert.equal((await state()).mode,'end');await photo('28-长屏-比赛结算');
 await tap(806,998,706);assert.equal((await state()).showResult,true);await photo('29-长屏-比赛详情');await verifyHero(208);await fit(1);await photo('30-胶囊-比赛详情');await tap(445,1293);assert.equal((await state()).showResult,false);
 await reload();const loaded=await photo('31-胶囊-最终重载');assert.equal(loaded.name,nick);assert.equal(loaded.avatar,5);assert.equal(loaded.frameId,'frame-summer');assert.equal(loaded.renamed,true);await profile();await photo('32-胶囊-最终资料');
 await select(1);await equip(1);await reload();assert.equal((await state()).avatar,1);await photo('33-胶囊-更换头像后重载');
 const logs=await p.evaluate(()=>[localStorage.getItem('tennis.local.identity.v1'),JSON.parse(localStorage.getItem('tennis.island-tour.1'))?.m1?.wear?.frame]);console.log('persistent',logs);assert.equal(logs[1],'frame-summer');
 
 assert.deepEqual(errors,[])
}finally{await b?.close();await server.close()}
