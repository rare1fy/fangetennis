// node node_modules/vite-node/vite-node.mjs qa/m34-economy.ts
// Settlement scenarios, not bots or measurements of human difficulty.
import {mock} from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync, mkdirSync} from 'node:fs';
import {Match} from '../src/core/match';
import {stageInfo,chestSeconds} from '../src/core/islandTour';
import {firstGifts,prizeFor,starCount,unlockedPrize} from '../src/core/m1';
import {tourTarget} from '../src/core/m3Career';
const now=new Date(2027,0,5,10).getTime();
const clock=mock.timers, random=Math.random;
let seed=0;
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
type Route='collect'|'skip'|'hold';
function scenario(route:Route, perfect:boolean) {
  clock.enable({apis:['Date'],now});
  const disk = new Map<string,string>();
  const store={readStore:(k:string)=>disk.get(k)??null,writeStore:(k:string,v:string)=>disk.set(k,v)};
  let g=new Match(store);
  let waited=0, opened=0, prizeBalls=0;
  function collect(){
    for(let i=g.islands.boxes.length-1;i>=0;i--)if(!chestSeconds(g.islands.boxes[i])){
      assert.ok(g.takeChest(i).length>0);
      opened++;
    }
  }
  function win(slot:number,playWell:boolean) {
    seed=7301+slot*397;
    g.beginActivity('island',slot,false,g.islands.boxes.length===4);
    assert.equal(g.mode,'play');
    g.stat.perfect=playWell?10:4;
    g.stat.longest=playWell?12:6;
    if(g.court){g.court.opportunities=4;g.court.successes=playWell?4:1}
    g.score[1]=2;
    g.score[0]=g.target-1;
    g.won(0);g.showResult(0);
    assert.ok(g.m1Result);
    assert.equal(g.islands.offers.used,0);
    g.home();
  }
  function claim(gym:number) {
    const before=g.islands.m1.balls;
    const claims=unlockedPrize(g.islands.m1,gym);
    for(const n of claims){
      const item=prizeFor(gym,n);
      const part=[0,1,2].find(j=>!g.gear.owned.includes(item.index+j))??0;
      assert.ok(g.claimPrize(gym,n,part));
    }
    prizeBalls+=g.islands.m1.balls-before;
    return claims;
  }
  const results=[];
  for(let gym=0;gym<10;gym++){
    clock.setTime(now+86400000*gym);
    g=new Match(store);
    const held=route==='hold'&&gym>=4;
    if(!held)collect();
    const balls=g.islands.m1.balls, xp=g.circuit.xp[0], open=opened, oldWait=waited, oldPrizes=prizeBalls;
    const target=tourTarget(g.islands.cleared);
    const wins=[];
    for(let slot=gym*10;slot<gym*10+10;slot++){
      if(!held)collect();
      if(g.islands.boxes.length===4&&(route==='collect'||gym<4)) {
        const t=Math.min(...g.islands.boxes.map(b=>chestSeconds(b)));
        waited+=t;
        clock.setTime(Date.now()+t*1000);
        collect();
      }
      win(slot,perfect||gym<4);
      const count=starCount(g.islands.m1,gym);
      const claims=claim(gym);
      wins.push({stage:slot+1,points:stageInfo(slot).length,count,claims,chest:g.islandAward?.items.length??0});
      clock.setTime(Date.now()+90000);
    }
    // All runs use identical first 40 stages, with 4 chests at stage 40.
    if(gym===3) {
      assert.equal(g.islands.boxes.length,4);
    }
    if(gym<4) continue;
    if(!held) {
      clock.setTime(Date.now()+7200000);
      collect();
    }
    const extra=g.islands.m1.balls-balls;
    const fromStars=prizeBalls-oldPrizes;
    const missingStars=wins.filter(w=>g.islands.m1.stars[w.stage-1]!==7);
    results.push({gym:gym+1,target:target?.name,points:wins.reduce((n,w)=>n+w.points,0),xp:g.circuit.xp[0]-xp,
      firstGifts:firstGifts(gym).map(f=>f.label),stars:starCount(g.islands.m1,gym),
      replayCount:missingStars.length,replayPoints:missingStars.reduce((n,w)=>n+w.points,0),
      opened:opened-open, waitedMinutes:(waited-oldWait)/60,fromStars,fromChests:extra-fromStars,balls:extra,
      noDropClaims:wins.filter(w=>!w.chest&&w.claims.length>0).length,wins});
  }
  assert.equal(g.tour.islandCredits.length,100);
  const sum = (key:string)=>results.reduce((n,r)=>n+r[key],0);
  const keys=['points','stars','xp','replayCount','replayPoints','opened','waitedMinutes','fromStars','fromChests','balls','noDropClaims'];
  const totals=Object.fromEntries(keys.map(k=>[k,sum(k)]));
  const deferred=results.filter(gym=>g.islands.deferredGold & (1<<(gym.gym-1)));
  totals.deferred=deferred.length;
  totals.deferredPoints=deferred.reduce((n,r)=>n+r.wins[9].points,0);
  if (!perfect && route==='hold') {
    const balls=g.islands.m1.balls;
    for(let gym=6;gym<10;gym++) {
      assert.equal(starCount(g.islands.m1,gym),14);
      win(gym*10,true);
      assert.equal(starCount(g.islands.m1,gym),15);
      assert.deepEqual(claim(gym),[15]);
      assert.equal(g.islands.boxes.length,4);
      assert.equal(g.tour.islandCredits.length,100);
    }
    totals.ballsFromFourOptionalReplays=g.islands.m1.balls-balls;
    assert.equal(totals.ballsFromFourOptionalReplays,120);
  }
  // Validate all deferred rewards using real victory settlements, one replay per boss.
  for(const gym of deferred){
    clock.setTime(Date.now()+7200000); collect();
    const slot=gym.gym*10-1;
    win(slot,true);
    assert.ok(g.islandAward?.items.some(i=>i>=60));
    assert.equal(g.islands.deferredGold & (1<<(gym.gym-1)),0);
    assert.equal(g.tour.islandCredits.length,100);
  }
  clock.reset();
  return {route,perfect,totals,results};
}
try {
  const rows=[];
  for(const perfect of [true,false])for(const route of ['collect','skip','hold'] as const)rows.push(scenario(route,perfect));
  const dir='qa-output/m3/offers';
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/后程结算.json',JSON.stringify(rows,null,2));
  console.table(rows.map(r=>({route:r.route,perfect:r.perfect,...r.totals})));
} finally {clock.reset();Math.random=random}
