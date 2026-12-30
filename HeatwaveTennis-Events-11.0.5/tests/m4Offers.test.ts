import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { islandKey, skipChestWait, tourFrom, upgradeSilverChest } from '../src/core/islandTour';
import { claimExtra, extraAvailable, gearOffer, localDate, offersLeft, redeemGearOffer } from '../src/core/m4Offers';
import { voyageBoard } from '../src/core/m2Voyage';
import { nextArena, openArena, revive } from '../src/core/m3Arena';
import { offerLabel, playVideo, rewardKey, runOffer, sponsor } from '../src/platform/rewarded';
import { gearStats } from '../src/equipment/gear';
import { canField, reunions, souvenirs } from '../src/core/m3Career';

function fixture() {
  const disk = new Map<string,string>();
  const store = {
    failed:false,
    readStore: (k:string) => disk.get(k) ?? null,
    writeStore(k:string,v:string) {
      if (this.failed && k===islandKey) throw new Error('full');
      disk.set(k,v);
    },
  };
  sponsor.init(store);
  const load = () => new Match(store);
  return { disk, store, load, g:load() };
}
const boxes = () => [1,2,3,4].map(seq => ({seq,items:[seq],readyAt:Date.now()+120000}));
function finish(g:Match, side = 0) {
  expect(g.mode).toBe('play');
  g.score[side] = g.target - 1;
  g.won(side);
  expect(g.finalPoint).toBe(true);
  g.showResult(side);
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,31,12));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

function fakePlayer() {
  type Close = (e?: {isEnded?: boolean}) => void;
  const closes = new Set<Close>(), errors = new Set<() => void>();
  const video = {
    load: vi.fn(async () => {}),
    show: vi.fn(async () => {}),
    onClose: (f: Close) => closes.add(f),
    offClose: (f: Close) => closes.delete(f),
    onError: (f: () => void) => errors.add(f),
    offError: (f: () => void) => errors.delete(f),
  };
  return {video, closes, errors,
    close: (isEnded: boolean) => closes.forEach(f => f({isEnded})),
    fail: () => errors.forEach(f => f()),
  };
}

it('ignores a previous ad closing before show on the same player, including a revive across midnight', async () => {
  vi.setSystemTime(new Date(2026,11,31,23,59,58));
  const {g,store,load}=fixture();
  g.islands.cleared.fill(10,0,6);
  g.hero=3;
  const previous=g.islands.arena={...nextArena(g,openArena(g)),phase:'loss' as const};
  g.saveIsland();
  const {video,closes,errors,close,fail}=fakePlayer();
  sponsor.init(store,undefined,()=>playVideo(video));
  const interrupted=sponsor.run('silver',()=>true);
  await vi.advanceTimersByTimeAsync(0);
  const late=[...closes][0];
  fail();
  expect(await interrupted).toBe(false);
  const pending=runOffer(g,'revive',()=>revive(g,previous));
  close(true); // The host dispatches the previous ad's event to the current listeners.
  await vi.advanceTimersByTimeAsync(3000);
  late({isEnded:true}); // Some hosts retain the old callback too.
  expect(video.show).toHaveBeenCalledTimes(2);
  expect(sponsor.busy).toBe(true);
  expect(load().islands.arena.phase).toBe('loss');
  expect(load().islands.offers.used).toBe(0);
  close(true);
  expect(await pending).toBe(true);
  expect(load().islands.arena).toMatchObject({phase:'ready',hero:3,revived:true});
  expect(load().islands.offers).toMatchObject({date:20270101,used:1});
  expect([closes.size,errors.size]).toEqual([0,0]);
});

it('a rejected show cannot pay a close delivered before or after the rejection', async () => {
  for(const early of [true,false]){
    const {video,closes,errors,close}=fakePlayer();
    video.show.mockImplementationOnce(async()=>{
      if (early) close(true);
      throw Error('interrupted');
    });
    const pending=playVideo(video);
    const late=[...closes][0];
    expect(await pending).toBe('error');
    late({isEnded:true});
    expect([closes.size,errors.size]).toEqual([0,0]);
  }
});

it('a timeout, then a late close, cannot grant a new offer while loading', async () => {
  const {video,close}=fakePlayer();
  const timedOut=playVideo(video);
  await vi.advanceTimersByTimeAsync(125001);
  expect(await timedOut).toBe('error');
  const next=playVideo(video);
  close(true);
  await vi.advanceTimersByTimeAsync(0);
  close(false);
  expect(await next).toBe('cancel');
});

it('keeps nonstarter legacy players eligible for free offers without a video provider', async () => {
  for(const hero of [1,2,3,4,5]) {
    const {disk,load,g}=fixture();
    g.tour.games[hero]=1;
    disk.set('tour10',JSON.stringify({...g.tour,appearances:undefined}));
    const h=load();
    expect(canField(h,hero)).toBe(true);
    h.hero=hero;
    expect(offerLabel(h,'trial')).toBe('免费试用');
    expect(await sponsor.run('trial',()=>redeemGearOffer(h,67,hero))).toBe(true);
    expect(load().islands.offers.loan).toEqual({hero,id:67,left:3});
  }
});

it('imports opener and silver receipts from different old keys exactly once', () => {
  const {disk,load} = fixture();
  disk.set(islandKey,JSON.stringify({silverDay:localDate(),silverUsed:1}));
  disk.set(rewardKey,JSON.stringify({date:localDate(),opener:2,silver:2}));
  const h = load();
  expect(h.islands.offers.used).toBe(3);
  expect(offersLeft(h.islands,'opener')).toBe(0);
  expect(offersLeft(h.islands,'silver')).toBe(1);
  h.saveIsland();
  disk.set(rewardKey,'{}');
  expect(load().islands.offers).toEqual(h.islands.offers);
});

it('caps all offer types together at six, preserves the cap on rollback and resets next day', async () => {
  const {g,load}=fixture();
  g.islands.boxes=boxes();
  g.gear.owned.push(7,38);
  expect(redeemGearOffer(g,6,0)).toBe(true);
  expect(redeemGearOffer(g,66,0)).toBe(true);
  expect(upgradeSilverChest(g,0,1)).toBe(true);
  expect(skipChestWait(g,1,g.islands.boxes[1])).toBe(true);
  expect(await runOffer(g,'opener',()=>true)).toBe(true);
  expect(await runOffer(g,'opener',()=>true)).toBe(true);
  const h=load();
  expect(h.islands.offers.used).toBe(6);
  expect(offerLabel(h,'revive')).toBe('');
  expect(offersLeft(h.islands,'extra')).toBe(0);
  const callback=vi.fn(()=>true);
  expect(await runOffer(h,'revive',callback)).toBe(false);
  expect(callback).not.toHaveBeenCalled();
  vi.setSystemTime(new Date(2026,11,9));
  expect(skipChestWait(h,3,h.islands.boxes[3])).toBe(false);
  expect(upgradeSilverChest(h,2,3)).toBe(false);
  vi.setSystemTime(new Date(2027,0,1));
  expect(offersLeft(h.islands)).toBe(6);
  expect(upgradeSilverChest(h,2,3)).toBe(true);
  expect(h.islands.offers).toMatchObject({used:1,opener:0,trial:0,part:0,loan:{id:66,left:3}});
  vi.setSystemTime(new Date(2026,11,30));
  expect(offersLeft(load().islands,'silver')).toBe(1);
});

it('only supplements the actual missing common part and excludes reservations, duplicates and wrong heroes', () => {
  const {g,load,store}=fixture();
  g.hero=5;
  expect(redeemGearOffer(g,66,5)).toBe(false);
  g.hero=0;
  g.gear.owned.push(7,37);
  expect(gearOffer(g,6)).toBeNull();
  g.gear.owned.push(38);
  g.islands.boxes=[{items:[36]}];
  expect(gearOffer(g,6)).toBeNull();
  g.islands.pending=g.islands.boxes.pop();
  expect(gearOffer(g,6)).toBeNull();
  g.islands.pending=null;
  for (const id of [-1,7,8,36,89.5,90]) expect(gearOffer(g,id)).toBeNull();
  g.islands.m1.wish=6;
  expect(redeemGearOffer(g,6,1)).toBe(false);
  store.failed=true;
  expect(redeemGearOffer(g,6,0)).toBe(false);
  expect(g.islands.m1.wish).toBe(6);
  expect(g.gear.owned).not.toContain(6);
  expect(g.islands.offers.used).toBe(0);
  store.failed=false;
  expect(redeemGearOffer(g,6,0)).toBe(true);
  expect(load().gear.owned).toContain(6);
  expect(load().islands.m1.wish).toBe(-1);
  g.gear.owned.push(10,11);
  expect(redeemGearOffer(g,9,0)).toBe(false);
  expect(g.gear.shards).toBe(0);
});

it('credits all five return stamps exactly once without opening boxes or accepting any incentive', () => {
  const {g,load}=fixture();
  g.islands=tourFrom({cleared:[10,10,10,10],boxes:boxes()});
  const initial=JSON.stringify(g.islands.boxes);
  for(const [i,card] of reunions.entries()){
    g.hero=i+1;
    for(const repeat of [false,true]) {
      g.beginActivity('island',card.slot,false,true);
      g.stat.perfect=3;
      g.stat.longest=5;
      if (g.court) g.court.opportunities=g.court.successes=1;
      finish(g);
      expect(!!g.m1Result.stamped).toBe(!repeat);
      expect(g.islands.m1.stamps).toBe((1<<(i+1))-1);
    }
  }
  const h=load();
  expect(JSON.stringify(h.islands.boxes)).toBe(initial);
  for(const id of souvenirs)expect(h.islands.m1.owned.filter(item=>item===id)).toHaveLength(1);
  expect(h.islands.offers.used).toBe(0);
  expect(h.tour.islandCredits).toEqual([]);
});

it('does not spend a revive when an in-flight video crosses the week boundary', async () => {
  const {g,store}=fixture();
  g.islands.cleared.fill(10,0,6);
  const previous=g.islands.arena={...nextArena(g,openArena(g)),phase:'loss' as const};
  let finishVideo:(v:'complete')=>void;
  sponsor.init(store,undefined,()=>new Promise(r=>{finishVideo=r}));
  const pending=runOffer(g,'revive',()=>revive(g,previous));
  vi.setSystemTime(Date.now()+7*86400000);
  finishVideo('complete');
  expect(await pending).toBe(false);
  expect(openArena(g).phase).toBe('expired');
  expect(g.islands.offers.used).toBe(0);
});

it('applies the selected epic only to three completed island games of its hero, preserving five-loss help', () => {
  const {g,load}=fixture();
  const inventory=JSON.stringify(g.gear);
  expect(redeemGearOffer(g,66,0)).toBe(true);
  expect(redeemGearOffer(g,67,0)).toBe(false);
  g.beginActivity('island',0);
  expect(g.islandGear.stats).toEqual(gearStats(0,[66,1,2]));
  g.pauseGame();
  g.home();
  g.beginActivity('daily');
  finish(g);
  g.hero=2;
  g.beginActivity('island',0);
  finish(g,1);
  g.hero=0;
  g.islands.losses[0]=5;
  g.beginActivity('island',0,true);
  expect(g.islandTrial).toBe(true);
  expect(g.islandGear.three).toBeGreaterThanOrEqual(0);
  finish(g,1);
  expect(load().islands.offers.loan.left).toBe(3);
  for (let i=0;i<3;i++) {
    const h=load();
    h.beginActivity('island',0);
    expect(h.islandGear.stats).toEqual(gearStats(0,[66,1,2]));
    finish(h,i%2);
    h.award10(i%2===0);
    expect(h.islands.offers.loan?.left ?? 0).toBe(2-i);
    expect(JSON.stringify(h.gear)).toBe(inventory);
  }
  const h=load();
  expect(h.islands.offers.loan).toBeNull();
  expect(redeemGearOffer(h,67,0)).toBe(false);
  h.beginActivity('island',0);
  expect(h.islandGear.stats).toEqual(gearStats(0,[0,1,2]));
});

it('keeps the encounter base payment even after failed, stale and repeated extra claims at midnight', async () => {
  const {g,load,store}=fixture();
  Object.assign(g.islands.voyage,{day:voyageBoard(g.islands).day,open:true,count:1,remaining:4});
  const slot=voyageBoard(g.islands).encounter.slot;
  g.beginActivity('encounter',slot);
  expect(claimExtra(g,slot)).toBe(false);
  vi.setSystemTime(new Date(2027,0,1,0,1));
  finish(g);
  expect(load().islands.m1.balls).toBe(8);
  expect(claimExtra(g,slot+1)).toBe(false);
  sponsor.init(store,undefined,async()=>'cancel');
  expect(await sponsor.run('extra',()=>claimExtra(g,slot))).toBe(false);
  store.failed=true;
  expect(claimExtra(g,slot)).toBe(false);
  expect(g.islands.m1.balls).toBe(8);
  expect(extraAvailable(g)).toBe(true);
  store.failed=false;
  expect(claimExtra(g,slot)).toBe(true);
  expect(claimExtra(g,slot)).toBe(false);
  expect(load().islands.m1.balls).toBe(16);
  expect(load().islands.offers).toMatchObject({extra:slot,used:1});
});

it('keeps the revival and its daily use atomic through cancellation, failed storage and duplicate completion', async () => {
  const {g,store,load}=fixture();
  g.islands.cleared.fill(10,0,6);
  const previous=g.islands.arena={...nextArena(g,openArena(g)),phase:'loss' as const};
  g.saveIsland();
  const apply=()=>revive(g,previous);
  for(const status of ['cancel','error'] as const){
    sponsor.init(store,undefined,async()=>status);
    expect(await runOffer(g,'revive',apply)).toBe(false);
    expect(g.islands.arena).toBe(previous);
  }
  sponsor.init(store,undefined,async()=>'complete');
  store.failed=true;
  expect(await runOffer(g,'revive',apply)).toBe(false);
  expect(g.islands.arena).toBe(previous);
  expect(g.islands.offers.used).toBe(0);
  store.failed=false;
  g.saveIsland();
  expect(await runOffer(g,'revive',apply)).toBe(true);
  expect(await runOffer(g,'revive',apply)).toBe(false);
  expect(load().islands.arena).toMatchObject({serial:previous.serial,phase:'ready',revived:true});
  expect(load().islands.offers.used).toBe(1);
});

it('ignores an old video after changing profile and never spends the new profile quota', async () => {
  const {g,store}=fixture();
  let finishVideo:(v:'complete')=>void;
  sponsor.init(store,undefined,()=>new Promise(r=>{finishVideo=r}));
  const apply=vi.fn(()=>true);
  const pending=runOffer(g,'revive',apply);
  fixture();
  finishVideo('complete');
  expect(await pending).toBe(false);
  expect(apply).not.toHaveBeenCalled();
  expect(g.islands.offers.used).toBe(0);
});

it('requires explicit consent for every no-drop game, and never bypasses a pending legacy box or locked gym', () => {
  const {g}=fixture();
  g.islands.boxes=boxes();
  g.beginActivity('island',0);
  expect(g.mode).toBe('home');
  g.islands.pending={items:[73]};
  g.beginActivity('island',0,false,true);
  expect(g.mode).toBe('home');
  g.islands.pending=null;
  g.beginActivity('island',10,false,true);
  expect(g.mode).toBe('home');
  g.beginActivity('island',0,false,true);
  finish(g,1);
  expect(g.islands.losses[0]).toBe(1);
  g.replay();
  expect(g.mode).toBe('end');
  g.home();
  expect(g.islandSkipDrop).toBe(false);
});

it('delays the first golden guarantee only for its own gym while preserving first-clear gifts and score once', () => {
  const {g,load}=fixture();
  g.islands=tourFrom({cleared:[9],boxes:boxes()});
  Object.assign(g.islands.m1,{party:3,aurora:2,goldMiss:1});
  const held=JSON.stringify(g.islands.boxes);
  g.beginActivity('island',9,false,true);
  finish(g);
  g.award10(true);
  expect(g.islandAward).toBeNull();
  expect(g.m1Result.boss).toBe(true);
  expect(g.islands.cleared[0]).toBe(10);
  expect(g.islands.m1).toMatchObject({party:3,aurora:2,goldMiss:1,chestSeq:4,tickets:1});
  expect(g.islands.m1.stars[9]&1).toBe(1);
  expect(JSON.stringify(g.islands.boxes)).toBe(held);
  const h=load();
  expect(h.islands.deferredGold).toBe(1);
  expect(h.tour.islandCredits).toEqual([9]);
  vi.setSystemTime(Date.now()+150000);
  h.takeChest(0);h.takeChest(0);h.takeChest(0);
  h.islands.cleared[1]=9;
  vi.spyOn(Math,'random').mockReturnValue(0.01);
  h.beginActivity('island',19);
  finish(h);
  expect(h.islands.deferredGold).toBe(1);
  const tickets=h.islands.m1.tickets;
  h.beginActivity('island',9);
  finish(h);
  expect(h.islandAward.items.some(i=>i>=60)).toBe(true);
  expect(load().islands.deferredGold).toBe(0);
  h.beginActivity('island',9);
  finish(h);
  expect(h.islandAward.items.every(i=>i<60)).toBe(true);
  expect(h.tour.islandCredits).toEqual([9,19]);
  expect(h.islands.m1.tickets).toBe(tickets);
});


it('shows the new opener quota immediately after New Year and retains it after a rollback', async()=>{
  vi.setSystemTime(new Date(2026,11,31,23,59,58));
  const {disk,load,store}=fixture();
  disk.set(rewardKey,JSON.stringify({date:localDate(),opener:2,silver:1}));
  const game=load();
  sponsor.init(store);
  expect(offerLabel(game,'opener')).toBe('');
  expect(await runOffer(game,'opener',()=>true)).toBe(false);
  vi.setSystemTime(new Date(2027,0,1));
  expect(offerLabel(game,'opener')).toBe('免费助阵');
  expect(await runOffer(game,'opener',()=>true)).toBe(true);
  expect(load().islands.offers).toMatchObject({date:20270101,used:1,opener:1});
  vi.setSystemTime(new Date(2026,11,31,23,59,59));
  sponsor.init(store);
  const rollback=load();
  expect(offerLabel(rollback,'opener')).toBe('免费助阵');
  expect(await runOffer(rollback,'opener',()=>true)).toBe(true);
  expect(await runOffer(load(),'opener',()=>true)).toBe(false);
  vi.setSystemTime(new Date(2027,0,1));
  expect(offersLeft(load().islands,'opener')).toBe(0);
  expect(offerLabel(load(),'opener')).toBe('');
});

it('invalid legacy dates cannot permanently hide openers or overwrite island receipts',async()=>{
  const {disk,store,load}=fixture();
  disk.set(rewardKey,JSON.stringify({date:Date.now(),opener:2}));
  sponsor.init(store);
  expect(sponsor.openerLeft).toBe(2);
  const game=load();
  expect(await runOffer(game,'opener',()=>true)).toBe(true);
  disk.set(rewardKey,JSON.stringify({date:localDate(),opener:2}));
  sponsor.init(store);
  expect(sponsor.openerLeft).toBe(0); // Standalone host still enforces its own cap.
  expect(await sponsor.run('opener',()=>true)).toBe(false);
  const restored=load();
  expect(offerLabel(restored,'opener')).toBe('免费助阵');
  expect(await runOffer(restored,'opener',()=>true)).toBe(true);
  expect(await runOffer(load(),'opener',()=>true)).toBe(false);
});
