// Run with node node_modules/vite-node/vite-node.mjs qa/m4-ops.ts
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Match } from '../src/core/match';
import { chestSeconds, skipChestWait, upgradeSilverChest } from '../src/core/islandTour';
import { unlockedPrize, goalsFor, prizeFor, starCount } from '../src/core/m1';
import { voyageBoard } from '../src/core/m2Voyage';
import { offersLeft, gearOffer, redeemGearOffer, claimExtra, type Offer } from '../src/core/m4Offers';
import { sponsor } from '../src/platform/rewarded';

const dir='qa-output/m3/offers';
mkdirSync(dir,{recursive:true});
const clock = mock.timers;
const start = new Date(2027,0,12,10).getTime();
const original = Math.random;
let seed=1;
Math.random=()=> ((seed = Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
const seeds=20;

async function route(index:number, mode:'free'|'six'|'skip') {
  clock.enable({apis:['Date'],now:start});
  seed=index+73;
  const disk=new Map<string,string>();
  const store={readStore:(k:string)=>disk.get(k)??null,writeStore:(k:string,v:string)=>disk.set(k,v)};
  let videos=0,blocked=0,wait=0,skipped=0,opened=0,extra=0,meet=0;
  sponsor.init(store,undefined,async()=>{videos++;return 'complete'});
  let g=new Match(store);
  const log:Record<string,number>={};
  const daily:number[]=[];
  async function offer(kind:Offer, apply:()=>boolean) {
    if(mode!=='six'||!offersLeft(g.islands,kind))return;
    assert.ok(await sponsor.run(kind,apply),kind);
    log[kind]=(log[kind]??0)+1;
  }
  function win() {
    assert.equal(g.mode,'play');
    if(g.activity==='island') {
      const goals=goalsFor(g.activitySlot);
      g.stat.perfect=g.stat.longest=50;
      if(g.court)g.court.opportunities=g.court.successes=goals[2].min;
    }
    g.score[0]=g.target-1;
    g.won(0);
    g.showResult(0);
  }
  function collect() {
    for(let i=g.islands.boxes.length-1;i>=0;i--)if(!chestSeconds(g.islands.boxes[i])){
      assert.ok(g.takeChest(i).length);
      opened++;
    }
  }
  for(let slot=0;slot<100;slot++) {
    const gym=Math.floor(slot/10);
    if(slot%10===0){
      clock.setTime(start+gym*86400000);
      g=new Match(store);
    }
    collect();
    if(g.islands.boxes.length===4) {
      blocked++;
      if(mode==='skip')skipped++;
      else{
        const seconds=Math.min(...g.islands.boxes.map(b=>chestSeconds(b)));
        wait+=seconds;
        clock.setTime(Date.now()+seconds*1000);
        collect();
      }
    }
    // Each paired stage gets the same random stream for the original drop.
    seed=(index+11)*9001 + slot*53;
    g.beginActivity('island',slot,false,mode==='skip' && g.islands.boxes.length===4);
    win();
    g.home();
    const box=g.islandAward;
    const i=g.islands.boxes.indexOf(box);
    if(box?.items.length===1)await offer('silver',()=>upgradeSilverChest(g,i,box.seq));
    for(const kind of ['part','trial'] as const) {
      if(mode==='six' && offersLeft(g.islands,kind)){
        const id=Array.from({length:90},(_,i)=>i).find(id=>gearOffer(g,id)===kind);
        if(id!==undefined)await offer(kind,()=>redeemGearOffer(g,id,g.hero));
      }
    }
    for(const n of unlockedPrize(g.islands.m1,gym)){
      const item=prizeFor(gym,n);
      const part=[0,1,2].find(j=>!g.gear.owned.includes(item.index+j))??0;
      assert.ok(g.claimPrize(gym,n,part));
    }
    const card=voyageBoard(g.islands).encounter;
    if(card) {
      meet++;
      g.beginActivity('encounter',card.slot);
      win();
      await offer('extra',()=>{extra+=3;return claimExtra(g,card.slot)});
      g.home();
    }
    // From the sixth win onwards use remaining slots for optional wait skips.
    if(slot%10>=5 && box)await offer('skipChest',()=>skipChestWait(g,i,g.islands.boxes[i]));
    clock.setTime(Date.now()+90000);
    if(slot%10===9) {
      const n=6-offersLeft(g.islands);
      daily.push(n);
      assert.equal(n, mode==='six'?6:0);
      assert.equal(starCount(g.islands.m1,gym),30);
    }
  }
  clock.setTime(Date.now()+7200000);
  collect();
  const h=new Match(store);
  assert.ok(h.islands.cleared.every(n=>n===10));
  assert.equal(h.tour.islandCredits.length,100);
  assert.equal(opened+skipped,100);
  assert.equal(h.islands.m1.balls,g.islands.m1.balls);
  assert.equal(videos,daily.reduce((a,b)=>a+b,0));
  clock.reset();
  return {index,mode,videos,log,daily,blocked,wait,skipped,opened,meet,extra,balls:h.islands.m1.balls,
    gear:h.gear.owned.length,shards:h.gear.shards,stickers:h.islands.m1.stickers.length,
    pendingGold:h.islands.deferredGold.toString(2).split('1').length-1};
}

const results=[];
try {
  for(let i=0;i<seeds;i++)for(const mode of ['free','six','skip'] as const)results.push(await route(i,mode));
} finally {clock.reset();Math.random=original}
const summary={};
for(const mode of ['free','six','skip']){
  const list=results.filter(r=>r.mode===mode);
  summary[mode]={};
  for (const key of ['videos','blocked','wait','skipped','opened','meet','extra','balls','gear','shards','stickers','pendingGold']){
    const a=list.map(r=>r[key]).sort((a,b)=>a-b);
    summary[mode][key]=[a[Math.ceil(seeds*.5)-1],a[Math.ceil(seeds*.9)-1]];
  }
}
writeFileSync(dir+'/operations.json',JSON.stringify({seeds,summary,results},null,2));
console.log(summary);
