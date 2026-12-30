import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { chestSeconds, islandKey, supplyChest } from '../src/core/islandTour';
import { claimExtra, localDate, offersLeft, scoreServe, serveRound, shopOffer } from '../src/core/m4Offers';
import { seasonDay, voyageBoard } from '../src/core/m2Voyage';
import { offerLabel, sponsor } from '../src/platform/rewarded';

function setup() {
  const disk = new Map<string,string>();
  const store = {
    fail: false,
    readStore: (k: string) => disk.get(k) ?? null,
    writeStore(k: string,v: string) {
      if (this.fail && k === islandKey) throw Error('storage full');
      disk.set(k,v);
    },
  };
  const load = () => new Match(store);
  return { day:localDate(), store, g:load(), load };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,31,12));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

it('banks an earned second hit through restart and never spends the free hit on a failed save', () => {
  const { g, day, store, load } = setup();
  expect(shopOffer(g,'replay',day)).toBe(false);
  store.fail = true;
  expect(scoreServe(g,day,'first',.5)).toBe(0);
  expect(g.islands.m1.balls).toBe(0);
  expect(serveRound(g.islands)).toBe('first');
  store.fail = false;
  for(const invalid of [NaN, 1.1, -.1]) expect(scoreServe(g,day,'first',invalid)).toBe(0);
  expect(scoreServe(g,day,'first',.61)).toBe(15);
  expect(scoreServe(g,day,'first',.5)).toBe(0);
  expect(g.islands.offers.used).toBe(0);
  expect(scoreServe(g,day,'second',.5)).toBe(0);
  expect(shopOffer(g,'replay',day)).toBe(true);
  const h = load();
  expect(serveRound(h.islands)).toBe('second');
  expect(scoreServe(h,day,'second',.8)).toBe(5);
  expect(shopOffer(h,'replay',day)).toBe(false);
  expect(scoreServe(h,day,'second',.4)).toBe(0);
  expect(serveRound(load().islands)).toBe('done');
  expect(load().islands.m1.balls).toBe(20);
  expect(load().islands.offers.used).toBe(1);
});

it.each(['gift','supply','replay'] as const)('requires completion and persists %s once with all other receipts', async kind => {
  const { g, store, day, load } = setup();
  if(kind==='replay') scoreServe(g,day,'first',.5);
  const apply = () => kind==='supply' ? supplyChest(g,day) : shopOffer(g,kind,day);
  const base = JSON.stringify(g.islands);
  for(const status of ['cancel','error'] as const) {
    sponsor.init(store,undefined,async()=>status);
    expect(offerLabel(g,kind)).toContain('看广告');
    expect(await sponsor.run(kind,apply)).toBe(false);
    expect(JSON.stringify(g.islands)).toBe(base);
  }
  sponsor.init(store,undefined,async()=>'complete');
  store.fail = true;
  expect(await sponsor.run(kind,apply)).toBe(false);
  expect(JSON.stringify(g.islands)).toBe(base);
  store.fail = false;
  g.saveIsland();
  expect(await sponsor.run(kind,apply)).toBe(true);
  expect(await sponsor.run(kind,apply)).toBe(false);
  const h = load();
  expect(offerLabel(h,kind)).toBe('');
  expect(h.islands.offers.used).toBe(1);
  if(kind==='gift') expect(h.islands.m1.balls).toBe(8);
  if(kind==='supply') {
    expect(h.islands.boxes).toHaveLength(1);
    expect(chestSeconds(h.islands.boxes[0])).toBe(0);
    expect(h.islands.m1.chestSeq).toBe(1);
    expect(h.takeChest(0)).toHaveLength(1);
    expect(supplyChest(h,day)).toBe(false);
  }
  vi.setSystemTime(new Date(2026,11,30));
  expect(offersLeft(h.islands,kind)).toBe(0);
  vi.setSystemTime(new Date(2027,0,1));
  expect(offersLeft(h.islands,kind)).toBe(1);
  expect(apply()).toBe(false);
  expect(serveRound(h.islands)).toBe('first');
});

it('reserves the free hit even when all video quota is used and hides unconfigured production offers',async()=>{
  const { g, store, day } = setup();
  sponsor.init(store);
  vi.stubEnv('DEV',false);
  for(const kind of ['supply','gift','replay','extra'] as const) {
    const callback = vi.fn(()=>true);
    expect(offerLabel(g,kind)).toBe('');
    expect(await sponsor.run(kind,callback)).toBe(false);
    expect(callback).not.toHaveBeenCalled();
  }
  Object.assign(g.islands.offers,{date:day,used:6});
  expect(shopOffer(g,'gift',day)).toBe(false);
  expect(supplyChest(g,day)).toBe(false);
  expect(scoreServe(g,day,'first',.5)).toBe(15);
  expect(shopOffer(g,'replay',day)).toBe(false);
});

it('keeps existing chests and pending rewards when an empty tray changes during a video',()=>{
  const {g,day} = setup();
  g.islands.pending = {items:[0]};
  expect(supplyChest(g,day)).toBe(false);
  g.islands.boxes.push(g.islands.pending);
  g.islands.pending = null;
  expect(supplyChest(g,day)).toBe(false);
  expect(g.islands.offers.used).toBe(0);
});

it.each([false,true])('awards a final encounter voucher or substitutes currency when covered=%s',covered=>{
  const {g,load} = setup();
  Object.assign(g.islands.voyage,{day:seasonDay(),count:3,remaining:0,open:true});
  if(covered) {
    g.islands.m1.stickers=Array.from({length:81},(_,i)=>i).filter(i=>i!==60 && i!==79);
    g.islands.boxes.push({items:[1],sticker:60,seq:1});
    g.islands.m1.tickets=1;
  }
  const card=voyageBoard(g.islands).encounter!;
  const expected=covered?30:16;
  expect(card.ticket).toBe(!covered);
  g.beginActivity('encounter',card.slot);
  g.score[0]=g.target-1;
  g.won(0);g.showResult(0);
  expect(load().islands.m1).toMatchObject({balls:expected,tickets:1});
  expect(claimExtra(g,card.slot)).toBe(true);
  expect(claimExtra(g,card.slot)).toBe(false);
  expect(load().islands.m1).toMatchObject({balls:2*expected,tickets:1});
  expect(voyageBoard(load().islands).encounter).toBeNull();
});
