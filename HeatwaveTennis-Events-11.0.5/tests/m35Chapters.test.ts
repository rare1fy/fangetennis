import { it, expect } from 'vitest';
import { tourProfile, tourStageName } from '../src/core/tourAI';
import { stageInfo } from '../src/core/islandTour';
import { goalsFor } from '../src/core/m1';
import { courtKinds } from '../src/core/m2Court';

it('gives every stop a short, stable title regardless of retries',()=>{
  const titles = Array.from({length:100},(_,i)=>tourStageName(i));
  expect(new Set(titles).size).toBe(100);
  for(const [i,label] of titles.entries()){
    expect(label.length).toBeGreaterThan(2);
    expect(label.length).toBeLessThanOrEqual(6);
    expect(tourProfile(i,5).name).toBe(label);
    expect(stageInfo(i).slot).toBe(i);
  }
  expect(titles[99]).toBe('冠军决战');
});
it('explains both valid ways to earn the alternating court star',()=>{
  for(let slot=60;slot<90;slot++){
    const kinds=courtKinds(slot);
    if(kinds.length!==2)continue;
    const goal=goalsFor(slot).find(g=>g.key==='court')!;
    expect(goal.label).toContain(['避火回击或穿过黄带','穿过黄带或接住真球','避冰回击或接住风球'][Math.floor(slot/10)-6]);
    expect(goal.label.endsWith('×'+goal.min)).toBe(true);
  }
});
