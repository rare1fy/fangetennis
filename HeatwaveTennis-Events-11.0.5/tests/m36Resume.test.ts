import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { chestSeconds, skipChestWait, upgradeSilverChest } from '../src/core/islandTour';
import { nextArena, openArena, revive } from '../src/core/m3Arena';
import { playVideo, runOffer, sponsor } from '../src/platform/rewarded';

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => {release = resolve});
  return {promise,release};
}

function fixture() {
  const disk = new Map<string,string>();
  const store = {
    readStore: (k:string) => disk.get(k) ?? null,
    writeStore(k:string,v:string) {disk.set(k,v)},
  };
  const load = () => new Match(store);
  const game = load();
  const box = {seq:1,items:[1],readyAt:Date.now()+300000};
  game.islands.boxes=[box];
  game.saveIsland();

  const hide = new Set<()=>void>(), show = new Set<()=>void>();
  const close = new Set<(event?:{isEnded?:boolean})=>void>(), errors = new Set<()=>void>();
  const player:Parameters<typeof playVideo>[0] = {
    load: async()=>{},
    show: async()=>{},
    onClose:f=>close.add(f), offClose:f=>close.delete(f),
    onError:f=>errors.add(f), offError:f=>errors.delete(f),
  };
  const host:Parameters<typeof playVideo>[1] = {
    onHide:f=>hide.add(f), offHide:f=>hide.delete(f),
    onShow:f=>show.add(f), offShow:f=>show.delete(f),
  };
  sponsor.init(store,undefined,()=>playVideo(player,host));
  return {
    game,box,load,player,host,
    skip:()=>sponsor.run('skipChest',()=>skipChestWait(game,0,box)),
    hide:()=>hide.forEach(f=>f()),resume:()=>show.forEach(f=>f()),
    callbacks:()=>({close:[...close][0],resume:[...show][0],hide:[...hide][0],error:[...errors][0]}),
    settled:()=>{
      expect(sponsor.busy).toBe(false);
      expect([hide.size,show.size,close.size,errors.size,vi.getTimerCount()]).toEqual([0,0,0,0,0]);
    }
  };
}
beforeEach(()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026,11,31,23,59,55));
});
afterEach(()=>{ vi.useRealTimers(); vi.restoreAllMocks() });

it('cancels a hidden load without popping up later or interrupting the next reward',async()=>{
  const f=fixture();
  const first=deferred();
  vi.spyOn(f.player,'load').mockReturnValueOnce(first.promise);
  const display=vi.spyOn(f.player,'show');
  const pending=f.skip();
  const old=f.callbacks();
  f.hide();
  expect(await pending).toBe(false);
  f.settled();
  const next=sponsor.run('silver',()=>upgradeSilverChest(f.game,0,1,()=>0.8));
  await vi.advanceTimersByTimeAsync(0);
  first.release();
  old.resume();old.hide();old.close({isEnded:true});old.error();
  await vi.advanceTimersByTimeAsync(0);
  expect(display).toHaveBeenCalledTimes(1);
  expect(f.load().islands.offers.used).toBe(0);
  expect(sponsor.busy).toBe(true);
  f.callbacks().close({isEnded:true});
  expect(await next).toBe(true);
  expect(f.load().islands.offers.used).toBe(1);
  expect(f.load().islands.boxes[0].items).toHaveLength(2);
  f.settled();
});

it('accepts a native player hiding the app inside show and only pays once across midnight',async()=>{
  const f=fixture();
  f.player.show=async()=>f.hide();
  const pending=f.skip();
  expect(await f.skip()).toBe(false);
  await vi.advanceTimersByTimeAsync(0);
  vi.setSystemTime(Date.now()+15000);
  f.resume();
  const {close}=f.callbacks();
  close({isEnded:true});close({isEnded:true});
  expect(await pending).toBe(true);
  expect(f.load().islands.offers).toMatchObject({date:20270101,used:1});
  expect(chestSeconds(f.load().islands.boxes[0])).toBe(0);
  f.settled();
});

it.each(['resume','late load','late show','late close'])('rejects %s after the deadline even if timers are still suspended',async action=>{
  const f=fixture();
  const gate=deferred();
  const display=vi.spyOn(f.player,'show');
  if(action==='late load')f.player.load=()=>gate.promise;
  if(action==='late show')display.mockReturnValueOnce(gate.promise);
  const pending=f.skip();
  await vi.advanceTimersByTimeAsync(0);
  const {close}=f.callbacks();
  if(action==='late show')close({isEnded:true});
  vi.setSystemTime(Date.now()+125000);
  if(action==='resume')f.resume();
  else if(action==='late close')close({isEnded:true});
  else gate.release();
  expect(await pending).toBe(false);
  close({isEnded:true});
  expect(display).toHaveBeenCalledTimes(action==='late load'?0:1);
  expect(f.load().islands.offers.used).toBe(0);
  expect(chestSeconds(f.load().islands.boxes[0])).toBe(175);
  f.settled();
});

it('keeps only the remaining deadline on resume and allows a fresh arena retry',async()=>{
  const f=fixture();
  const g=f.game;
  g.islands.cleared.fill(10,0,6);
  const lost=g.islands.arena={...nextArena(g,openArena(g)),phase:'loss' as const};
  g.saveIsland();
  const retry=()=>runOffer(g,'revive',()=>revive(g,lost));
  const pending=retry();
  await vi.advanceTimersByTimeAsync(0);
  const old=f.callbacks();
  f.hide();vi.setSystemTime(Date.now()+120000);f.resume();
  await vi.advanceTimersByTimeAsync(4999);
  expect(sponsor.busy).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(await pending).toBe(false);
  f.settled();
  const next=retry();
  await vi.advanceTimersByTimeAsync(0);
  old.close({isEnded:true});
  expect(f.load().islands.arena.phase).toBe('loss');
  expect(f.load().islands.offers.used).toBe(0);
  f.callbacks().close({isEnded:true});
  expect(await next).toBe(true);
  expect(f.load().islands.arena).toMatchObject({phase:'ready',revived:true});
  expect(f.load().islands.offers.used).toBe(1);
  f.settled();
});

it('does not charge when the chest unlocks naturally during a valid ad',async()=>{
  const f=fixture();
  f.box.readyAt=Date.now()+3000;
  f.game.saveIsland();
  const pending=f.skip();
  await vi.advanceTimersByTimeAsync(0);
  f.hide();vi.setSystemTime(Date.now()+10000);f.resume();
  f.callbacks().close({isEnded:true});
  expect(await pending).toBe(false);
  expect(chestSeconds(f.load().islands.boxes[0])).toBe(0);
  expect(f.load().islands.offers.used).toBe(0);
  f.settled();
});

it('defers a completed revive until the game is visible, even when close fires inside show',async()=>{
  const f=fixture();
  const g=f.game;
  g.islands.cleared.fill(10,0,6);
  const lost=g.islands.arena={...nextArena(g,openArena(g)),phase:'loss' as const};
  g.saveIsland();
  f.player.show=async()=>{
    f.hide();
    f.callbacks().close({isEnded:true});
  };
  const pending=runOffer(g,'revive',()=>revive(g,lost));
  await vi.advanceTimersByTimeAsync(10000);
  expect(sponsor.busy).toBe(true);
  expect(f.load().islands.arena.phase).toBe('loss');
  expect(f.load().islands.offers.used).toBe(0);
  f.resume();f.resume();
  expect(await pending).toBe(true);
  expect(f.load().islands.arena).toMatchObject({phase:'ready',revived:true});
  expect(f.load().islands.offers.used).toBe(1);
  f.settled();
});

it.each(['onShow','offShow','offHide'] as const)('never waits for unobservable foreground events without %s',async method=>{
  const f=fixture();
  delete f.host[method];
  f.player.show=async()=>{
    f.hide();
    f.callbacks().close({isEnded:true});
  };
  expect(await f.skip()).toBe(true);
  expect(f.load().islands.offers.used).toBe(1);
  f.settled();
});

it('releases partial subscriptions on host failure, retaining the chest',async()=>{
  const f=fixture();
  f.player.onError=()=>{throw Error('registration failed')};
  expect(await f.skip()).toBe(false);
  expect(f.load().islands.offers.used).toBe(0);
  expect(chestSeconds(f.load().islands.boxes[0])).toBe(300);
  f.settled();
});

it('releases UI immediately on explicit cancellation even if show never settles',async()=>{
  const f=fixture();
  const gate=deferred();
  f.player.show=()=>gate.promise;
  const pending=f.skip();
  await vi.advanceTimersByTimeAsync(0);
  const old=f.callbacks();
  f.hide();
  old.close({isEnded:false});
  f.resume();
  await vi.advanceTimersByTimeAsync(0);
  expect(sponsor.busy).toBe(false);
  expect(await pending).toBe(false);
  f.settled();
  gate.release();
  old.close({isEnded:true});
  await vi.advanceTimersByTimeAsync(0);
  expect(f.load().islands.offers.used).toBe(0);
  f.settled();
});
