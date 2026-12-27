import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { it, expect, vi } from 'vitest';
import WebSocket from 'ws';
import { attachRooms } from '../server/rooms';
import { Match } from '../src/core/match';
import { createRooms } from '../src/net/client';
import * as platform from '../src/platform/socket';

it('measures each client round trip and clears it when away or disconnected', async () => {
  const server = createServer();
  const dispose = attachRooms(server, '');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const url = vi.spyOn(platform, 'roomURL').mockReturnValue('ws://127.0.0.1:' + port + '/room');
  vi.stubGlobal('WebSocket', WebSocket);
  const a = new Match(),
    b = new Match();
  const host = createRooms(a),
    guest = createRooms(b);
  try {
    host.join();
    expect(a.lan.ping).toBeUndefined();
    await vi.waitFor(() => expect(a.lan.ping).toBeGreaterThanOrEqual(0), { timeout: 4000 });
    guest.join(a.lan.code);
    await vi.waitFor(() => expect(b.lan.ping).toBeGreaterThanOrEqual(0), { timeout: 4000 });
    await vi.waitFor(() => expect(a.mode).toBe('play'), { timeout: 4000 });
    a.keys.ArrowRight = 1;
    a.joy = [400, 700, 0.6, 0.2, 1];
    guest.active(false);
    expect(b.lan.ping).toBeUndefined();
    await vi.waitFor(() => expect(a.mode).toBe('lan'), { timeout: 4000 });
    expect(a.lan.status).toBe('hold');
    expect(a.keys.ArrowRight).toBe(1);
    expect(a.joy?.[2]).toBe(0.6);
    // Releasing a finger during the hold must not resurrect an old stick.
    a.joy = null;
    a.keys.ArrowUp = 1;
    guest.active(true);
    await vi.waitFor(() => expect(a.mode).toBe('play'), { timeout: 4000 });
    expect(a.keys).toEqual({ ArrowRight: 1, ArrowUp: 1 });
    expect(a.joy).toBeNull();
    await vi.waitFor(() => expect(b.lan.ping).toBeGreaterThanOrEqual(0), { timeout: 4000 });
    guest.leave();
    expect(b.lan.ping).toBeUndefined();
    await vi.waitFor(() => expect(a.lan.status).toBe('error'));
    expect(a.lan.ping).toBeUndefined();
    expect(a.keys).toEqual({});
  } finally {
    guest.leave();
    host.leave();
    url.mockRestore();
    vi.unstubAllGlobals();
    dispose();
    server.close();
  }
}, 15000);

it('two real sockets join, reconnect, move, score, leave and see mirrored states', async () => {
  const server = createServer();
  const dispose = attachRooms(server, '');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const sockets: WebSocket[] = [];
  const connect = async (data: object) => {
    const ws = new WebSocket('ws://127.0.0.1:' + port + '/room');
    sockets.push(ws);
    await once(ws, 'open');
    ws.send(JSON.stringify(data));
    const packet = JSON.parse((await once(ws, 'message'))[0].toString());
    return { ws, packet };
  };
  const intervals: ReturnType<typeof setInterval>[] = [];
  try {
    const a = await connect({ op: 'create', id: 2 });
    const { code } = a.packet;
    expect(code).toMatch(/^\d{6}$/);
    const b = await connect({ op: 'join', id: 5, code });
    expect(b.packet.code).toBe(code);
    expect((await connect({ op: 'join', id: 0, code })).packet.msg).toContain('已满');
    b.ws.close();
    const c = await connect({ op: 'resume', code, token: b.packet.token });
    expect(c.packet.code).toBe(code);
    c.ws.send(JSON.stringify({ op: 'active', visible: false }));
    const hold = new Promise<void>((resolve) =>
      a.ws.on('message', (raw) => {
        const q = JSON.parse(raw.toString());
        if (q.hold) resolve();
      }),
    );
    await hold;
    c.ws.send(JSON.stringify({ op: 'active', visible: true }));
    const states = [new Map(), new Map()];
    await Promise.all(
      [a, c].map(async ({ ws }, side) => {
        let seq = 0;
        intervals.push(
          setInterval(
            () => ws.send(JSON.stringify({ op: 'input', seq: ++seq, move: side ? [-1, 0] : [1, 0] })),
            150,
          ),
        );
        const model = new Match();
        model.net = true;
        const client = { started: false, done: false };
        return new Promise<void>((resolve, reject) => {
          ws.on('message', (raw) => {
            const q = JSON.parse(raw.toString());
            if (q.frame === undefined) return;
            model.receiveLan(q, client);
            states[side].set(q.frame, q);
            if (model.score.some(Boolean)) resolve();
          });
          ws.once('close', () => reject(new Error('Disconnected early')));
        });
      }),
    );
    const q = [...states[0].values()].find((q) => q.phase === 'live' && states[1].has(q.frame));
    const other = states[1].get(q.frame);
    expect([q.hero, other.hero]).toEqual([2, 5]);
    expect(q.ball.x).toBe(-other.ball.x);
    expect(q.ball.z).toBe(-other.ball.z);
    expect(q.ball.to).toBe(1 - other.ball.to);
    expect([...states[0].values()].at(-1).score).toEqual(
      [...states[1].values()].at(-1).score.slice().reverse(),
    );
    expect([...states[0].values()].some((q) => Math.abs(q.x) > 0.2)).toBe(true);
    const left = new Promise<string>((resolve) =>
      a.ws.on('message', (raw) => {
        const { msg } = JSON.parse(raw.toString());
        if (msg) resolve(msg);
      }),
    );
    c.ws.send(JSON.stringify({ op: 'leave' }));
    expect(await left).toContain('离开');
  } finally {
    intervals.forEach(clearInterval);
    sockets.forEach((s) => s.terminate());
    dispose();
    server.close();
  }
}, 25000);

it('matches are isolated and can be restarted after a win', () => {
  const a = new Match(),
    b = new Match();
  const first = a.roomEngine([1, 3], 0),
    second = b.roomEngine([2, 4], 1);
  for (let f = 0; f < 350; f++)
    first.step([
      [0, 0],
      [0, 0],
    ]);
  expect(second.state(0).time).toBe(0);
  expect(first.state(1).time).toBeGreaterThan(0);
  a.score = [10, 9];
  a.ready();
  a.won(0);
  expect(first.state(1).finalPoint).toBe(true);
  expect(first.state(1).done).toBe(false);
  for (let i = 0; i < 87; ++i)
    first.step([
      [0, 0],
      [0, 0],
    ]);
  expect(first.state(1).done).toBe(true);
  const next = a.roomEngine([1, 3], 1);
  expect(next.state(0).score).toEqual([0, 0]);
  expect(next.state(0).done).toBe(false);
  expect(second.state(0).hero).toBe(2);
});
