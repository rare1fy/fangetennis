import { it, expect, vi } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { createVault, identify } from '../server/accounts';
import { attachRooms } from '../server/rooms';
import { Match } from '../src/core/match';
import { canField } from '../src/core/m3Career';
import { hasLook, legendFrame } from '../src/core/m1Cosmetics';
import { profileClient, snapshot } from '../src/net/profile';
import * as sockets from '../src/platform/socket';
function restoreFixture() {
  const data = new Map<string, string>();
  const store = {
    readStore: (k: string) => data.get(k) ?? null,
    writeStore: (k: string, v: string) => { data.set(k, v); },
  };
  const game = new Match(store);
  const profile = profileClient(game, store, () => {});
  const restore = async (backup: object) => {
    store.writeStore('tennis.backup.1', JSON.stringify(backup));
    await profile.open('undo');
    expect(game.lan.cloud.message).toContain('已恢复');
    return new Match(store);
  };
  return {game,restore};
}

it('recovers split mastery and pre-rollover appearances from the selected backup only', async () => {
  const {game,restore} = restoreFixture();
  game.circuit.xp[1] = game.tour.mp[1] = 800;
  game.tour.appearances[1] = 30;
  game.tour.islandCredits = [0, 1];
  const saved = snapshot(new Match());
  saved.hero = 4;
  saved.circuit.xp[2] = 256;
  saved.tour.mp[2] = 125;
  saved.tour.mp[4] = 510;
  saved.tour.games[3] = 3;
  saved.tour.wins[5] = 1;
  saved.tour.start = Date.now() - 30 * 86400000;
  const reload = await restore({...saved,tour:{...saved.tour,appearances:undefined,islandCredits:[99]}});
  expect(game.hero).toBe(4);
  expect(reload.hero).toBe(4);
  for (const g of [game,reload]) {
    expect(g.circuit.xp).toEqual([0,0,256,0,510,0]);
    expect(g.tour.mp).toEqual(g.circuit.xp);
    expect(g.tour.appearances).toEqual([0,0,0,3,0,1]);
    expect(g.tour.games[3]).toBe(0);
    expect(g.tour.islandCredits).toEqual([0,1]);
    expect(hasLook(g,legendFrame)).toBe(true);
    expect(g.circuit.xp.map((_,i)=>canField(g,i))).toEqual([true,false,true,true,true,true]);
  }
});

it('does not carry old mastery, invalid counters or untrusted receipts across restores', async () => {
  const {game,restore} = restoreFixture();
  const first = snapshot(new Match());
  first.tour.mp[5] = 510;
  await restore(first);
  expect(hasLook(game,legendFrame)).toBe(true);
  const second = snapshot(new Match());
  const reload = await restore({...second,hero:5,tour:{...second.tour,
    mp:[0,'510',-1,500.2,1e13+1,null,90], games:{5:1}, wins:[0,-2], appearances:['3'],
    xpReceipts:{bossXp:1023,daily:999999},
  }});
  for (const g of [game,reload]) {
    expect(g.circuit.xp).toEqual([0,0,0,0,0,0]);
    expect(g.tour.mp).toEqual(g.circuit.xp);
    expect(g.hero).toBe(0);
    expect(canField(g,5)).toBe(false);
    expect(hasLook(g,legendFrame)).toBe(false);
    expect(g.circuit.bossXp).toBe(0);
  }
});
it('restores solo progress after restarting, checks revisions and expires pairing codes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'heatwave-account-'));
  try {
    const guest = createVault(dir);
    const send = (action: string, params: object = {}, now = 1) =>
      guest({ action, ...params }, 'test', now).profile as any;
    const { secret } = send('new');
    expect(identify(secret)).toHaveLength(24);
    expect(identify(123)).toBe('');
    const g = new Match();
    g.circuit.crowns = 3;
    const save = { ...snapshot(g), ladder: { score: 999999 } };
    expect(send('write', { secret, rev: 0, save })).toMatchObject({ rev: 1 });
    expect(send('write', { secret, rev: 0, save }).error).toBeTruthy();
    const second = createVault(dir);
    const result = second({ action: 'read', secret }).profile as any;
    expect(result.save.circuit.crowns).toBe(3);
    expect(result.save).not.toHaveProperty('ladder');
    expect(send('read', { secret: send('new').secret }).rev).toBe(0);
    const { code } = send('pair', { secret });
    expect(send('claim', { code })).toMatchObject({ secret });
    expect(send('claim', { code }).error).toBeTruthy();
    const pair = send('pair', { secret });
    expect(send('claim', { code: pair.code }, 180002).error).toBeTruthy();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
it('moves a real save between two clients over WS without putting a secret into a room invitation', async () => {
  const server = createServer();
  const dispose = attachRooms(server, '');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = vi
    .spyOn(sockets, 'roomURL')
    .mockReturnValue('ws://127.0.0.1:' + (server.address() as AddressInfo).port + '/room');
  vi.stubGlobal('WebSocket', WebSocket);
  function client() {
    const data = new Map<string, string>();
    const store = {
      readStore: (k: string) => data.get(k),
      writeStore: (k: string, v: string) => data.set(k, v),
    };
    const game = new Match(store);
    return { game, profile: profileClient(game, store, () => {}), store };
  }
  try {
    const a = client(),
      b = client();
    a.game.hero = 3;
    a.game.circuit.xp[3] = 34;
    a.game.tour.mp[4] = 510;
    a.game.guided = true;
    a.game.tour.soloScore = 1278;
    await a.profile.open();
    await a.profile.open('write');
    expect(a.game.lan.cloud?.score).toBe(1278);
    await a.profile.open('pair');
    expect(a.game.lan.cloud?.code).toHaveLength(12);
    await b.profile.open('claim', a.game.lan.cloud.code);
    expect(b.game.lan.cloud?.uid).toBe(a.game.lan.cloud?.uid);
    expect(b.game.rank10()).toBe(1000);
    const writer = b.store.writeStore;
    b.store.writeStore = (key, value) => {
      if (key === 'tour10') throw Error('full');
      return writer(key, value);
    };
    await b.profile.open('download');
    expect(b.game.lan.cloud.message).toContain('写入失败');
    expect(b.game.rank10()).toBe(1000);
    expect(new Match(b.store).circuit.xp[3]).toBe(0);
    expect(new Match(b.store).hero).toBe(0);
    b.store.writeStore = writer;
    await b.profile.open();
    await b.profile.open('download');
    expect(b.game.rank10()).toBe(1278);
    expect(new Match(b.store).circuit.xp[3]).toBe(34);
    expect(new Match(b.store).hero).toBe(3);
    expect(new Match(b.store).circuit.xp[4]).toBe(510);
    expect(hasLook(b.game,legendFrame)).toBe(true);
    expect(new Match(b.store).guided).toBe(true);
    await b.profile.open('undo');
    expect(b.game.rank10()).toBe(1000);
    expect(new Match(b.store).circuit.xp[4]).toBe(0);
    expect(hasLook(b.game,legendFrame)).toBe(false);
    await b.profile.open('restore');
    expect(a.game.lan.cloud?.uid).not.toBe(b.game.lan.cloud?.uid);
  } finally {
    dispose();
    server.close();
    url.mockRestore();
    vi.unstubAllGlobals();
  }
}, 15000);
