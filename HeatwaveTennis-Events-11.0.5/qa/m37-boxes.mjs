import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const out='qa-output/m3/night5/boxes';
mkdirSync(out,{recursive:true});
buildSync({
  stdin: {contents:`export * from './src/core/islandTour';export {Match} from './src/core/match';
    export {unlockedPrize} from './src/core/m1';`,resolveDir:process.cwd()},
  bundle:true,format:'cjs',platform:'node',outfile:out+'/game.cjs',
  define:{'import.meta.env.DEV':'false','import.meta.env.VITE_WX_REWARDED_ID':'undefined'}
});
const { Match, islandKey, unlockedPrize, chestSeconds, chestPayout } = createRequire(import.meta.url)('../'+out+'/game.cjs');
let now=new Date(2026,11,29,0,0,0).getTime();
Date.now=()=>now;
function storage(disk=new Map()){
 const history=[];
 let down=false;
 const store={readStore:k=>disk.get(k)??null, writeStore:(k,v)=>{
   if(down && k===islandKey)throw Error('no space');
   disk.set(k,v);history.push([k,new Map(disk)]);
 }};
 return {disk,history,load:()=>new Match(store),offline:v=>down=v};
}
function finish(g,slot,side=0){
 g.beginActivity('island',slot,false,g.islands.boxes.length===4);
 assert.equal(g.mode,'play'); assert.equal(g.activitySlot,slot);
 g.score[side]=g.target-1; g.score[1-side]=1;
 const old=Math.random;
 try{ Math.random=()=>.01; g.won(side) }finally{Math.random=old}
 assert.ok(g.finalPoint);
 assert.equal(g.mode,'play'); // terminate at the decisive point, before showResult
}
function summary(g){
 const s=g.islands;
 return {mask:s.deferredGold,slots:s.boxes.map(b=>b.seq),seq:s.m1.chestSeq,stars:s.m1.stars[9],
   firstPick:unlockedPrize(s.m1,0).includes(0),tickets:s.m1.tickets,
   credits:g.tour.islandCredits.length,miss:s.m1.goldMiss,used:s.offers.used};
}
const a=storage(),report={full:[],cashOut:[],partialWrites:[]};
let held;
for(let slot=0;slot<60;slot++){
 const g=a.load();
 a.history.length=0;
 finish(g,slot);
 if(slot===3)held=structuredClone(g.islands.boxes);
 if(slot===9) {
   for(const [k,d] of a.history) {
     if(JSON.parse(d.get(islandKey)).cleared[0]!==10)continue;
     const partial=storage(d),h=partial.load(),snapshot=summary(h);
     report.partialWrites.push({k,...snapshot});
     assert.equal(snapshot.credits,10); assert.equal(snapshot.tickets,1);
     assert.equal(snapshot.mask,1); assert.ok(snapshot.firstPick);
     assert.deepEqual(snapshot,summary(partial.load()));
   }
 }
 const h=a.load(),s=summary(h);
 if(slot>=3)assert.deepEqual(h.islands.boxes,held);
 assert.equal(s.credits,slot+1);
 assert.equal(s.mask,(1<<Math.floor((slot+1)/10))-1);
 assert.equal(s.used,0);
 if(slot%10===9)report.full.push(s);
}
assert.deepEqual(a.load().islands.cleared,[10,10,10,10,10,10,0,0,0,0]);
assert.ok(report.partialWrites.length>=3);
writeFileSync(out+'/route.json',JSON.stringify(Object.fromEntries(a.disk)));
let h=a.load();
finish(h,9);
assert.deepEqual(summary(a.load()),report.full.at(-1));
now+=301000;
assert.ok(a.load().takeChest(0).length);
finish(a.load(),9,1);
assert.equal(a.load().islands.deferredGold,63);
finish(a.load(),0);
assert.equal(a.load().islands.deferredGold,63);
now+=7200000;
for(const gym of [0,5,3,1,4,2]){
 const slot=gym*10+9;
 const g=a.load();
 if(g.islands.boxes.length===4)assert.ok(g.takeChest(0).length);
 if(gym===0){
   const b=storage(new Map(a.disk)),trial=b.load();
   b.offline(true);finish(trial,slot); assert.ok(trial.islandDirty);
   b.offline(false);assert.equal(b.load().islands.deferredGold,63);
   assert.ok(trial.saveIsland());assert.equal(b.load().islands.deferredGold,62);
 }
 const mask=g.islands.deferredGold;
 finish(g,slot);
 const next=a.load(),box=next.islands.boxes.at(-1);
 assert.equal(next.islands.deferredGold,mask&~(1<<gym));
 assert.ok(box.items.some(id=>id>=60));
 assert.equal(chestSeconds(box),7200);
 assert.equal(next.islands.m1.goldMiss,0);
 report.cashOut.push({gym:gym+1,items:box.items,...summary(next)});
 assert.equal(next.takeChest(next.islands.boxes.length-1).length,0);
 assert.deepEqual(a.load().islands.boxes.at(-1),box);
 now+=7200000;
}
h=a.load();assert.equal(h.islands.deferredGold,0);assert.equal(h.islands.m1.tickets,5);
assert.ok(h.claimPrize(0,0,1));assert.equal(a.load().claimPrize(0,0,1),false);
assert.equal(h.tour.islandCredits.length,60);
for(let i=1;i<=5;i++){
 const g=a.load(); assert.ok(g.takeChest(0).length);
 finish(g,9);
 const next=a.load();
 const epic=next.islands.boxes.at(-1).items.some(id=>id>=60);
 assert.equal(epic,i===5);
 assert.equal(next.islands.m1.goldMiss,i%5); now+=7200000;
}
report.nextGold=summary(a.load());
const b=storage();
for(let slot=0;slot<10;slot++){
 const g=b.load();
 if(g.islands.boxes.length===4){now+=7200000;assert.ok(g.takeChest(0).length)}
 finish(g,slot);
}
const first=b.load(),gold=first.islands.boxes.at(-1);
assert.equal(first.islands.deferredGold,0);assert.ok(gold.items.some(i=>i>=60)); assert.equal(chestSeconds(gold),7200);
assert.ok(unlockedPrize(first.islands.m1,0).includes(0)); assert.equal(first.takeChest(3).length,0);
const balls=first.islands.m1.balls;
const duplicateSticker=first.islands.m1.stickers.includes(gold.sticker)?3:0;
now+=7199999;
assert.equal(b.load().takeChest(3).length,0);
now++;const ready=b.load();
b.offline(true);assert.equal(ready.takeChest(3).length,0);
assert.deepEqual(ready.islands.boxes[3],gold);assert.equal(ready.islands.m1.balls,balls);
b.offline(false);assert.deepEqual(ready.takeChest(3).map(l=>l.id),gold.items);
assert.equal(b.load().takeChest(3).length,0);
assert.equal(b.load().islands.m1.balls,balls+chestPayout(gold)+duplicateSticker);
report.first={gold,duplicateSticker,paid:chestPayout(gold),...summary(b.load())};
writeFileSync(out+'/core.json',JSON.stringify(report,null,2));
console.log(report);
