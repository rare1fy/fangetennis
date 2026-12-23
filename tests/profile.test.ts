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
import { profileClient, snapshot } from '../src/net/profile';
import * as sockets from '../src/platform/socket';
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
    b.store.writeStore = writer;
    await b.profile.open();
    await b.profile.open('download');
    expect(b.game.rank10()).toBe(1278);
    expect(new Match(b.store).circuit.xp[3]).toBe(34);
    expect(new Match(b.store).guided).toBe(true);
    await b.profile.open('undo');
    expect(b.game.rank10()).toBe(1000);
    await b.profile.open('restore');
    expect(a.game.lan.cloud?.uid).not.toBe(b.game.lan.cloud?.uid);
  } finally {
    dispose();
    server.close();
    url.mockRestore();
    vi.unstubAllGlobals();
  }
}, 15000);
