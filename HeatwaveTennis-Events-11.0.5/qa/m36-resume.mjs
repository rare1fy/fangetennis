import { buildSync } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const out = 'qa-output/m3/night4/resume';
mkdirSync(out,{recursive:true});
buildSync({
  stdin:{contents:`export * from './src/platform/rewarded'; export {Match} from './src/core/match';
    export {skipChestWait,chestSeconds} from './src/core/islandTour';`, resolveDir:process.cwd()},
  platform:'node',format:'cjs',bundle:true,outfile:out+'/fixture.cjs',
  define:{'import.meta.env.DEV':'false','import.meta.env.VITE_WX_REWARDED_ID':'"stub"'},
});
const onHide = new Set(), onShow = new Set(), close = new Set(), errors = new Set();
let loaded, displayed, shows = 0;
const video = {
  load:()=>new Promise(r=>loaded=r),
  show:()=>{shows++;return new Promise(r=>displayed=r)},
  onClose:f=>close.add(f),offClose:f=>close.delete(f),onError:f=>errors.add(f),offError:f=>errors.delete(f)
};
globalThis.wx = {
  createCanvas:()=>{}, createRewardedVideoAd:()=>video,
  onHide:f=>onHide.add(f),offHide:f=>onHide.delete(f),onShow:f=>onShow.add(f),offShow:f=>onShow.delete(f)
};
const {sponsor, setupRewards, Match, skipChestWait, chestSeconds}=createRequire(import.meta.url)('../'+out+'/fixture.cjs');
const RealDate=Date;
const initial=new RealDate(2026,11,31,23,59,55).getTime();
let time=initial;
globalThis.Date=class extends RealDate {
  static now(){return time}
  constructor(...a){super(...(a.length?a:[time]))}
};
const disk = new Map();
const store={readStore:k=>disk.get(k)??null,writeStore:(k,v)=>disk.set(k,v)};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
setupRewards(store,()=>{});
const factory=wx.createRewardedVideoAd;
wx.createRewardedVideoAd=()=>{throw Error('native player unavailable')};
const creation={result:await sponsor.run('skipChest',()=>true),busy:sponsor.busy,listeners:close.size+errors.size+onHide.size+onShow.size};
assert.deepEqual(creation,{result:false,busy:false,listeners:0});
writeFileSync(out+'/creation.json',JSON.stringify(creation,null,2));
wx.createRewardedVideoAd=factory;
const report = {};
const delays={
  loadingHidden:15000,
  resumeWithoutClose:126000,
  lateCloseBeforeShowEvent:126000,
  closeBeforeLateShowResolution:126000,
  normalMidnight:15000,
  cancel:15000,
  naturalExpiry:310000,
  completeWhileHidden:15000,
  cancelWhileShowPending:15000,
};
for (const [scenario,delay] of Object.entries(delays)) {
  disk.clear();
  time=initial;
  const g=new Match(store);
  const box={items:[1],seq:1,readyAt:time+300000};
  g.islands.boxes=[box];g.saveIsland();
  const previous=shows;
  const pending=sponsor.run('skipChest',()=>skipChestWait(g,0,box));
  const duplicate=await sponsor.run('skipChest',()=>skipChestWait(g,0,box));
  if(scenario!=='loadingHidden'){
    loaded();await tick();
    if(scenario!=='closeBeforeLateShowResolution' && scenario!=='cancelWhileShowPending'){displayed();await tick()}
  }
  const oldClose=[...close][0];
  onHide.forEach(f=>f());
  if(scenario==='closeBeforeLateShowResolution')oldClose({isEnded:true});
  time+=delay;
  if(scenario==='lateCloseBeforeShowEvent' || scenario==='completeWhileHidden')oldClose({isEnded:true});
  if(scenario==='cancelWhileShowPending')oldClose({isEnded:false});
  await tick();
  const paidWhileHidden=new Match(store).islands.offers.used;
  onShow.forEach(f=>f());
  if(scenario==='loadingHidden'){loaded();await tick();if(shows>previous)displayed()}
  if(scenario==='closeBeforeLateShowResolution')displayed();
  await tick();
  const lockedAfterResume=sponsor.busy;
  if(scenario==='cancelWhileShowPending')displayed();
  oldClose({isEnded:scenario!=='cancel'});
  const result=await pending;
  const reloaded=new Match(store);
  const used=reloaded.islands.offers.used;
  const seconds=chestSeconds(reloaded.islands.boxes[0]);
  report[scenario]={duplicate,paidWhileHidden,lockedAfterResume,result,used,seconds,shows:shows-previous,
    listeners:close.size+errors.size+onHide.size+onShow.size,day:reloaded.islands.offers.date};
}
writeFileSync(out+'/'+(process.argv[2]||'latest')+'.json',JSON.stringify(report,null,2));
console.table(report);
if (!process.argv[2]?.startsWith('before')) {
  for (const [name,r] of Object.entries(report)){
    const paid=name==='normalMidnight'||name==='completeWhileHidden';
    assert.equal(r.paidWhileHidden,0,name);
    assert.equal(r.result,paid,name);assert.equal(r.used,Number(paid),name);
    assert.equal(r.duplicate,false);assert.equal(r.listeners,0);
    assert.equal(r.shows,name==='loadingHidden'?0:1);
    assert.equal(r.lockedAfterResume,['normalMidnight','cancel'].includes(name));
  }
  assert.equal(report.normalMidnight.day,20270101);
  assert.equal(report.normalMidnight.seconds,0);
  assert.equal(report.naturalExpiry.seconds,0);
}
