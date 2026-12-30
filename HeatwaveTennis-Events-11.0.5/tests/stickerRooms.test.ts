import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { it, expect, vi } from 'vitest';
import WebSocket from 'ws';
import { attachRooms } from '../server/rooms';
import { Match } from '../src/core/match';
import { createRooms } from '../src/net/client';
import * as platform from '../src/platform/socket';

it('accepts legacy room snapshots without inheriting another opponent’s stickers', () => {
  vi.spyOn(platform, 'roomURL').mockReturnValue('ws://127.0.0.1/room');
  let receive: (packet: string) => void;
  vi.spyOn(platform, 'openSocket').mockImplementation((_url, _open, onMessage) => {
    receive = onMessage;
    return { send() {}, close() {} };
  });
  const game = new Match();
  const client = createRooms(game);
  const frame = new Match().roomEngine([2, 4], 1).state(0);
  try {
    client.join();
    receive(JSON.stringify({ code: '123456', token: 'test' }));
    game.rivalStickers = [1, 2, 3, 4, 5];
    game.rivalWins = 7;
    receive(JSON.stringify(frame));
    expect(game.mode).toBe('play');
    expect(game.rivalStickers).toBeNull();
    expect(game.rivalWins).toBe(0);
  } finally {
    client.leave();
    vi.restoreAllMocks();
  }
});

it('syncs cosmetic presets on the first frame, reconnect and rematch; ignores invalid choices', async () => {
  const server = createServer();
  const dispose = attachRooms(server, '');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  vi.spyOn(platform, 'roomURL').mockReturnValue('ws://127.0.0.1:' + port + '/room');
  const sockets: WebSocket[] = [];
  vi.stubGlobal(
    'WebSocket',
    class extends WebSocket {
      constructor(url: string) {
        super(url);
        sockets.push(this);
      }
    },
  );
  const created = vi.spyOn(Match.prototype, 'roomEngine');
  const a = new Match(),
    b = new Match();
  a.islands.m1.stickers = b.islands.m1.stickers = Array.from({ length: 48 }, (_, i) => i);
  a.stickerSlots = [47, 0, 1, 15, 17];
  a.stickerWins = 2;
  b.stickerSlots = [1, 7, 19, 42, 8];
  b.stickerWins = 9;
  const host = createRooms(a),
    guest = createRooms(b);
  const bothPlaying = () =>
    vi.waitFor(
      () => {
        expect([a.mode, b.mode]).toEqual(['play', 'play']);
      },
      { timeout: 4000 },
    );
  try {
    host.join();
    await vi.waitFor(() => expect(a.lan.code).toBeTruthy());
    guest.join(a.lan.code);
    await bothPlaying();
    expect([a.rivalStickers, b.rivalStickers]).toEqual([b.stickerSlots, a.stickerSlots]);
    expect([a.rivalWins, b.rivalWins]).toEqual([9, 2]);
    sockets[1].terminate();
    await vi.waitFor(() => expect(b.mode).toBe('lan'));
    b.rivalStickers = null;
    b.rivalWins = 0;
    await bothPlaying();
    expect(b.rivalStickers).toEqual(a.stickerSlots);
    expect(b.rivalWins).toBe(2);
    const game = created.mock.instances[0] as unknown as Match;
    game.score = [10, 4];
    game.ready();
    game.won(0);
    await vi.waitFor(() => expect([a.mode, b.mode]).toEqual(['end', 'end']), { timeout: 4000 });
    expect(a.stickerWins).toBe(3);
    expect(b.stickerWins).toBe(0);
    expect(a.stickerBubbles.map((item) => [item.side, item.id])).toEqual([
      [0, 15],
      [0, 17],
    ]);
    expect(b.stickerBubbles.map((item) => [item.side, item.id])).toEqual([
      [1, 15],
      [1, 17],
    ]);
    a.stickerSlots = [1, 2, 3, 4, 5];
    b.stickerSlots = [0, 1, 2, 3, 48];
    b.stickerWins = -1;
    host.again();
    guest.again();
    await bothPlaying();
    expect(b.rivalStickers).toEqual(a.stickerSlots);
    expect(b.rivalWins).toBe(3);
    expect(a.rivalStickers).toBeNull();
    expect(a.rivalWins).toBe(0);
    guest.leave();
    expect(b.rivalStickers).toBeNull();
    expect(b.rivalWins).toBe(0);
  } finally {
    guest.leave();
    host.leave();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    dispose();
    server.close();
  }
}, 15000);
