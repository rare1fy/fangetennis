import assert from 'node:assert/strict';
import {openArena,arenaSlot,nextArena,choices,pickCard,weekEnds,arenaWeek,revive} from '../src/core/m3Arena';
import {Match} from '../src/core/match';
import {islandKey,tourFrom} from '../src/core/islandTour';
import {offersLeft} from '../src/core/m4Offers';
import {rewardKey,runOffer,sponsor,offerLabel} from '../src/platform/rewarded';
const RealDate=Date;
let time=0;
globalThis.Date=class extends RealDate{
 static now(){return time}
 constructor(...a:any[]){super(...(a.length?a:[time]));}
} as any;
function account(){
 const disk=new Map<string,string>();
 const store={readStore:(key:string)=>disk.get(key)??null, writeStore:(key:string,value:string)=>disk.set(key,value)};
 const load=()=>new Match(store);
 return {disk,store,load};
}

function start(g:Match) {
  const run=nextArena(g,openArena(g));
  g.beginActivity('arena',arenaSlot(run));
  assert.equal(g.activity,'arena');
  assert.equal(g.islands.arena.phase,'playing');
}
function finish(g:Match,side=0) {
  g.score[side]=g.target-1;
  g.won(side);g.showResult(side);g.home();
}
function pick(g:Match){
  const a=openArena(g);
  assert.equal(pickCard(g,a,choices(a)[0]),true);
}
function win(g:Match,n:number){
  for(let i=0;i<n;i++){
    if(openArena(g).phase==='pick')pick(g);
    start(g);finish(g);
  }
}
function reportState(g:Match){
  const {week,phase,stage,champions,best,crown,wins}=g.islands.arena;
  return {week,phase,stage,champions,best,crown,wins,wallet:g.islands.m1.balls};
}
async function calendar(boundary:string){
  const log:any={};
  const reset=RealDate.parse(boundary);
  const {store,load}=account();
  time=reset-1000;
  assert.equal(weekEnds(arenaWeek()),reset);
  const g=load();g.islands=tourFrom({cleared:Array(6).fill(10)});
  g.hero=4;
  win(g,6);log.first=reportState(g);
  win(g,6);log.repeat=reportState(g);
  assert.equal(log.first.wallet,24);
  assert.equal(log.repeat.wallet,24);
  assert.equal(log.repeat.champions,16);
  win(g,1);
  const stale=g.islands.arena;
  time=reset;
  assert.equal(pickCard(g,stale,choices(stale)[0]),false);
  openArena(g);log.reset=reportState(g);
  assert.equal(log.reset.week,log.first.week+1);
  assert.equal(log.reset.phase,'expired');
  assert.equal(log.reset.wins,0);
  assert.equal(log.reset.best,6);
  assert.equal(log.reset.champions,16);
  time=reset-60000;
  const h=load();h.hero=3;
  openArena(h);log.rollback=reportState(h);
  assert.deepEqual(log.rollback,log.reset);
  time=reset+1;win(h,6);log.newRun=reportState(h);
  assert.equal(log.newRun.champions,24);
  assert.equal(log.newRun.wallet,48);
  time=weekEnds(h.islands.arena.week)-1;
  start(h);finish(h,1);
  let complete!:(r:'complete')=>void;
  sponsor.init(store,()=>{},()=>new Promise(resolve=>{complete=resolve}));
  const previous=h.islands.arena;
  const pending=runOffer(h,'revive',()=>revive(h,previous));
  time++;complete('complete');
  assert.equal(await pending,false);
  assert.equal(h.islands.offers.used,0);
  openArena(h);log.lateRevive=reportState(h);
  assert.equal(log.lateRevive.phase,'expired');
  assert.equal(log.lateRevive.wallet,48);
  assert.deepEqual(reportState(load()),log.lateRevive);
  return log;
}
function sameWeek() {
  const {load}=account();
  time=RealDate.parse('2026-12-31T23:59:58+08:00');
  const g=load();g.islands=tourFrom({cleared:Array(6).fill(10)});
  win(g,2);
  const before=reportState(g), offered=choices(g.islands.arena);
  time+=2000;
  const h=load();openArena(h);
  assert.deepEqual(reportState(h),before);
  assert.deepEqual(choices(h.islands.arena),offered);
  win(h,1);
  const after=reportState(h);
  assert.equal(after.wallet,12);
  win(h,3);
  assert.equal(h.islands.m1.balls,24);
  return {before,offered,after,final:reportState(h)};
}
async function run(){
 const report:any={};
 for(const [key,date] of [['valid',20261231],['bad',20261332],['millis',1798761580000]] as const){
  time=RealDate.parse('2026-12-31T23:59:58+08:00');
  const {disk,store,load}=account();
  disk.set(rewardKey,JSON.stringify({date,opener:2,silver:1}));
  const g=load();g.saveIsland();sponsor.init(store);
  const cases=[];
  for(const delta of [0,2,14,15,86400]){
    time=RealDate.parse('2026-12-31T23:59:58+08:00')+delta*1000;
    cases.push({delta,day:new Date().toString().slice(0,24),left:offersLeft(g.islands,'opener'),label:offerLabel(g,'opener')});
  }
  const ok=await runOffer(g,'opener',()=>true);
  report[key]={cases,ok,ledger:load().islands.offers};
 }
 assert.equal(report.valid.cases[0].left,0);
 assert.equal(report.valid.cases[0].label,'');
 assert.equal(report.valid.cases[1].label,'免费助阵');
 assert.equal(report.millis.ok,true);
 report.newYear=sameWeek();
 report.transitions={};
 for(const boundary of ['2027-01-04','2027-02-01','2027-03-01','2029-01-01'])
    report.transitions[boundary]=await calendar(boundary+'T00:00:00+08:00');
 console.log(JSON.stringify(report,null,2));
}
run().catch(e=>{console.error(e);process.exitCode=1});
