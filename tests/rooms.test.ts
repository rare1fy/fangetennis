import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { it, expect, vi } from 'vitest';
import WebSocket from 'ws';
import { attachRooms } from '../server/rooms';
import { createCourtControls } from '../src/core/controls';
import { Match } from '../src/core/match';
import { createRooms } from '../src/net/client';
import * as platform from '../src/platform/socket';

it('sends a stop immediately and keeps steering separate from desktop line shortcuts', () => {
  vi.useFakeTimers();
  const packets: { op: string; x?: number; z?: number; round?: number; turn?: number }[] = [];
  const url = vi.spyOn(platform, 'roomURL').mockReturnValue('ws://127.0.0.1/room');
  const socket = vi.spyOn(platform, 'openSocket').mockReturnValue({
    send: (data) => packets.push(JSON.parse(data)),
    close: () => {},
  });
  const server = new Match(),
    client = new Match();
  const room = server.roomEngine([0, 0], 1);
  const rooms = createRooms(client);
  const input = createCourtControls(client, rooms.aim);
  try {
    rooms.join();
    const [, open, message, close] = socket.mock.calls[0];
    open();
    message(JSON.stringify({ code: '123456', token: 'test' }));
    server.phase = 'live';
    server.ball = { x: 0, z: 9, h: 1, to: 0, tx: 0, tz: 9, age: 0.35 };
    const snapshot = () => JSON.stringify(room.state(0));
    message(snapshot());
    input.touch('down', 757, 1440, 3);
    input.touch('move', 815, 1440, 3);
    rooms.move(client.joy[2], client.joy[3]);
    vi.advanceTimersByTime(8);
    input.touch('move', 757, 1440, 3);
    rooms.move(client.joy[2], client.joy[3]);
    expect(packets.slice(-2)).toMatchObject([
      { op: 'input', move: [1, 0] },
      { op: 'input', move: [0, 0] },
    ]);
    expect(packets.some((p) => p.op === 'aim')).toBe(false);
    input.touch('up', 757, 1440, 3);
    input.key('d');
    expect(packets.at(-1)).toMatchObject({ op: 'aim', x: 1, z: 0, round: 0, turn: 0 });
    message(snapshot()); // a neutral frame still in flight
    expect(client.aim[0]).toEqual([1, 0]);
    close();
    vi.advanceTimersByTime(350);
    const [, resume, receive] = socket.mock.calls[1];
    resume();
    receive(JSON.stringify({ code: '123456', token: 'test' }));
    receive(snapshot());
    expect(packets.at(-1)).toMatchObject({ op: 'aim', x: 1, z: 0 });
    room.aim(0, 1, 0, 0, 0);
    receive(snapshot());
    server.fire(0, 1, 0);
    receive(snapshot());
    expect(client.ball.tactic).toBe('右线');
    expect(client.aim[0]).toEqual([0, 0]);
  } finally {
    rooms.leave();
    socket.mockRestore();
    url.mockRestore();
    vi.useRealTimers();
  }
});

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
