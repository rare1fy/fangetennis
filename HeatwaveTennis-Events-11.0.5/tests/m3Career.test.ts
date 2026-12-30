import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { canField, honorTier, joins, revisitSlot, tourTarget, nextRecruit, stampRewards, reunions } from '../src/core/m3Career';
import { m1From } from '../src/core/m1';
import { hasLook, legendFrame, wearLook } from '../src/core/m1Cosmetics';
import { unlockedFace } from '../src/core/identity';

it('recruits in stage order, and a failed attempt, replay or star is not a new recruit',()=>{
  const g=new Match();
  expect(nextRecruit(g)).toBe(1);
  expect(g.circuit.xp.map((_,i)=>canField(g,i))).toEqual([true,false,false,false,false,false]);
  for(let n=1;n<=40;n++) {
    for (const win of [false,true,true]) {
      g.beginActivity('island',n-1);
      const side=win?0:1;
      g.score[side]=g.target-1;
      g.won(side);
      g.showResult(side);
      const id=joins.findIndex(v=>v===n);
      expect(g.m1Result?.recruit).toBe(win && !((g.m1Result?.before??0)&1) && id>0 ? id : undefined);
      if(id>0) expect(canField(g,id)).toBe(win);
      g.islands.boxes=[];
      g.home();
    }
  }
  expect(nextRecruit(g)).toBe(-1);
});

it('tracks every grade using existing XP, preserving a returning player and both avatar routes',()=>{
 const g=new Match();
 expect([0,29,30,99,100,249,250,499,500,999].map(honorTier)).toEqual([0,0,1,1,2,2,3,3,4,4]);
 g.tour.appearances[3]=1;
 expect(canField(g,3)).toBe(true);
 expect(canField(g,4)).toBe(false);
 expect(canField(g,6)).toBe(false);
 g.circuit.xp[4]=100;
 expect(canField(g,4)).toBe(true);
 expect(unlockedFace(4,g.islands.cleared,g.circuit.xp)).toBe(true);
 expect(unlockedFace(1,[10])).toBe(true);
 expect(unlockedFace(1,[0],g.circuit.xp)).toBe(false);
});

it('legendary frame can be worn and removed, survives save, and never changes equipment',()=>{
 const saves=new Map<string,string>();
 const store={readStore:(k:string)=>saves.get(k)??null,writeStore:(k:string,v:string)=>{saves.set(k,v)}};
 const g=new Match(store);
 const kit=JSON.stringify(g.gear);
 expect(wearLook(g,legendFrame.id)).toBe(false);
 g.circuit.xp[2]=500;
 expect(wearLook(g,legendFrame.id)).toBe(true);
 const reload=new Match(store);
 expect(hasLook(reload,legendFrame)).toBe(true);
 expect(reload.islands.m1.wear.frame).toBe(legendFrame.id);
 expect(wearLook(reload,legendFrame.id,false)).toBe(true);
 expect(JSON.stringify(g.gear)).toBe(kit);
});

it('reconstructs missing stamp items and suppresses damaged receipts',()=>{
 for(let bits=0;bits<32;bits++){
   const old=m1From({stamps:bits},Array(10).fill(10));
   const n=bits.toString(2).split('1').length-1;
   expect(stampRewards(bits).length).toBe(Math.ceil(n/2));
   for(const id of stampRewards(bits))expect(old.owned).toContain(id);
 }
 expect(m1From({stamps:-1}).stamps).toBe(0);
 expect(m1From({stamps:32}).stamps).toBe(0);
});

it('requires the specific return objective, victory and no duplicate stamps',()=>{
 const g=new Match();
 g.islands.cleared.fill(10);
 g.hero=2;
 for(const [perfect,win] of [[0,1],[1,0],[1,1],[1,1]]) {
  g.beginActivity('island',reunions[1].slot);
  g.stat.perfect=perfect;
  const side=1-win;
  g.score[side]=g.target-1;
  g.won(side);
  g.showResult(side);
  expect(g.islands.m1.stamps).toBe(perfect && win ? 2 : 0);
  expect(g.islands.m1.owned.filter(id=>id==='trail-tide').length).toBe(perfect && win ? 1 : 0);
  g.home();
 }
});

it('hands off recruitment to six distinct goals and stops promising a completed tour',()=>{
 const cleared=new Array(10).fill(0);
 const names=new Set<string>();
 for(let stage=0;stage<100;stage++) {
   const g=Math.floor(stage/10), t=tourTarget(cleared);
   if (stage<40) expect(t).toBeUndefined();
   else {
     expect(t?.gym).toBe(g);
     expect(t?.left).toBe(10-stage%10);
     names.add(t!.name);
   }
   cleared[g]++;
 }
 expect(names.size).toBe(6);
 expect(tourTarget(cleared)).toBeUndefined();
});

it('jumps straight to the missing star without crossing a chosen gym',()=>{
 const stars=new Array(100).fill(7);
 expect(revisitSlot(stars)).toBe(99);
 stars[82]=5;
 stars[19]=3;
 expect(revisitSlot(stars)).toBe(19);
 expect(revisitSlot(stars,8)).toBe(82);
 expect(revisitSlot(stars,3)).toBe(39);
});
