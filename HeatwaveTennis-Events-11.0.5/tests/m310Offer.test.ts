import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Match} from '../src/core/match';
import {redeemGearOffer} from '../src/core/m4Offers';
import {gearStats} from '../src/equipment/gear';
import {activeRacket} from '../src/present/rackets';
import {offerLabel, sponsor} from '../src/platform/rewarded';
import {assistSets} from '../src/core/tourAI';

function fixture(){
  const disk = new Map<string,string>();
  const store = {
    readStore:(k:string)=>disk.get(k) ?? null,
    writeStore(k:string,v:string){disk.set(k,v)},
  };
  const load=()=>new Match(store);
  sponsor.init(store);
  return {store,g:load(),load};
}
function finish(g:Match) {
  g.score[0]=g.target-1;
  g.won(0);
  g.showResult(0);
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,31,12));
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();vi.restoreAllMocks()});

it.each([60,66,87])('uses the same racket for rendering and scoring for all three games of loan %s',id=>{
  const {g,load}=fixture();
  expect(redeemGearOffer(g,id,0)).toBe(true);
  for(let i=0;i<3;i++){
    const h=load();
    expect(activeRacket(h,0)).toBe(0);
    h.beginActivity('island',0);
    expect(h.islandGear.stats).toEqual(gearStats(0,[id,1,2]));
    expect(h.islandGear.three).toBe(id===60 ? 0 : -1);
    expect(h.islandGear.two).toBe(0);
    expect(activeRacket(h,1)).toBe(-1);
    expect(activeRacket(h,0)).toBe(id);
    finish(h);
    expect(activeRacket(h,0)).toBe(id); // final point retains the snapshot
    expect(h.gear.slots[0]).toEqual([0,1,2]);
    expect(h.islands.offers.loan?.left??0).toBe(2-i);
  }
  const h=load();
  h.beginActivity('island',0);
  expect(activeRacket(h,0)).toBe(0);
  expect(h.islandGear.three).toBe(0);
  expect(h.islands.offers.used).toBe(1);
});

it('keeps normal gear in daily play and preserves all three matches during loss assistance',()=>{
  const {g,load}=fixture();
  expect(redeemGearOffer(g,66,0)).toBe(true);
  g.beginActivity('daily');
  expect(activeRacket(g,0)).toBe(0);
  finish(g);
  g.islands.losses[0]=5;
  g.beginActivity('island',0,true);
  expect(activeRacket(g,0)).toBe(60+assistSets[0]*3);
  finish(g);
  expect(load().islands.offers.loan.left).toBe(3);
});

it.each([67,68])('does not change the racket when borrowing part %s',id=>{
  const {g}=fixture();
  expect(redeemGearOffer(g,id,0)).toBe(true);
  g.beginActivity('island',0);
  expect(activeRacket(g,0)).toBe(0);
  expect(g.islandGear.three).toBe(-1);
});

it.each(['complete','error','cancel'] as const)('does not pin an offer message after clock rollback for %s',async status=>{
  const {store,g}=fixture();
  sponsor.init(store,undefined,async()=>status);
  await sponsor.run('trial',()=>redeemGearOffer(g,66,0));
  const at=Date.now();
  expect(sponsor.message).not.toBe('');
  vi.setSystemTime(at-3600000);
  expect(sponsor.message).toBe('');
  vi.setSystemTime(at+1);
  expect(sponsor.message).toBe('');
});
it('does not revive an expired message when returning to its original wall clock',async()=>{
  const {g}=fixture();
  await sponsor.run('trial',()=>redeemGearOffer(g,66,0));
  const at=Date.now();
  vi.setSystemTime(at+2400);
  expect(sponsor.message).toBe('');
  vi.setSystemTime(at+100);
  expect(sponsor.message).toBe('');
});

it.each(['complete','error','cancel'] as const)('keeps the provider on %s and never pays without completion',async status=>{
  const {store,g,load}=fixture();
  sponsor.init(store,undefined,async()=>status);
  expect(offerLabel(g,'trial')).toBe('看视频试用');
  expect(offerLabel(g,'part')).toBe('看视频补齐');
  expect(offerLabel(g,'skipChest')).toBe('看广告跳过');
  expect(await sponsor.run('trial',()=>redeemGearOffer(g,66,0))).toBe(status==='complete');
  expect(offerLabel(g,'trial')).toBe(status==='complete'?'':'看视频试用');
  expect(g.islands.offers.used).toBe(status==='complete'?1:0);
  expect(load().islands.offers.loan?.id).toBe(status==='complete'?66:undefined);
});

it.each([true,false])('only simulates skipping a chest in development, DEV=%s',async dev=>{
  vi.stubEnv('DEV',dev);
  const {g}=fixture();
  expect(offerLabel(g,'trial')).toBe('免费试用');
  expect(offerLabel(g,'part')).toBe('免费补齐');
  expect(offerLabel(g,'skipChest')).toBe(dev?'模拟广告跳过':'');
  const skip=vi.fn(()=>true);
  expect(await sponsor.run('skipChest',skip)).toBe(dev);
  expect(skip).toHaveBeenCalledTimes(dev?1:0);
  expect(g.islands.offers.used).toBe(0);
});

it.each([
  ['no unit','',true,false],
  ['whitespace unit','   ',true,false],
  ['unsupported host','ad-test',false,false],
  ['invalid factory','ad-test','invalid',false],
  ['valid unit with surrounding spaces',' ad-test ',true,true],
] as const)('selects the correct production route with %s',async(_,unit,capability,enabled)=>{
  vi.resetModules();
  vi.stubEnv('DEV',false);
  vi.stubEnv('VITE_WX_REWARDED_ID',unit);
  const factory=vi.fn(()=>{throw new Error('simulated provider failure')});
  vi.doMock('../src/platform/mini',()=>({mini:{createRewardedVideoAd:capability===true?factory:capability}}));
  try{
    const rewards=await import('../src/platform/rewarded');
    const {store,g}=fixture();
    rewards.setupRewards(store,()=>{});
    expect(rewards.offerLabel(g,'trial')).toBe(enabled?'看视频试用':'免费试用');
    expect(rewards.offerLabel(g,'skipChest')).toBe(enabled?'看广告跳过':'');
    const grant=vi.fn(()=>redeemGearOffer(g,66,0));
    expect(await rewards.sponsor.run('trial',grant)).toBe(!enabled);
    expect(factory).toHaveBeenCalledTimes(enabled?1:0);
    if(enabled)expect(factory).toHaveBeenCalledWith({adUnitId:'ad-test'});
    expect(grant).toHaveBeenCalledTimes(enabled?0:1);
    expect(g.islands.offers.used).toBe(enabled?0:1);
  }finally{vi.doUnmock('../src/platform/mini');vi.resetModules()}
});
