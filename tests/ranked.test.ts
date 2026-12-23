import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import { afterEach, expect, it, vi } from 'vitest';
import { identify } from '../server/accounts';
import { createLadder } from '../server/ladder';
import { attachRooms } from '../server/rooms';
import { Match } from '../src/core/match';

const a = 'a'.repeat(64),
  b = 'b'.repeat(64);
const seats = [
  { uid: identify(a), id: 1 },
  { uid: identify(b), id: 4 },
];

it('commits both seats atomically, caps repeat pairings in either order and rolls a shared 28-day season', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tennis-ranked-'));
  const file = join(dir, 'ladder.json');
  const day = 86400000,
    now = Date.UTC(2026, 11, 22);
  try {
    const first = createLadder(dir);
    expect(first.board(seats[0], now).me.rank).toBe(0);
    expect(first.settle(seats, 0, false, false, now)[0].delta).toBe(0);
    expect(() => first.settle([seats[0], seats[0]], 1, false, true, now)).toThrow();
    const [winner, loser] = first.settle(seats, 0, false, true, now);
    expect([winner.delta, loser.delta]).toEqual([20, -20]);
    expect(readFileSync(file, 'utf8')).not.toContain(a);
    const reloaded = createLadder(dir);
    expect(reloaded.board(seats[1], now).me).toMatchObject({ losses: 1, rank: 2, score: 980 });
    reloaded.settle(seats, 0, false, true, now);
    reloaded.settle(seats, 0, false, true, now);
    const board = reloaded.board(seats[0], now);
    expect(board.me.wins).toBe(3);
    const capped = createLadder(dir);
    expect(capped.settle([...seats].reverse(), 0, false, true, now)[0].reason).toContain('计满');
    expect(capped.board(seats[0], now)).toEqual(board);
    expect(capped.settle(seats, 1, false, true, now + day)[1].delta).toBeGreaterThan(20);
    expect(capped.board(seats[0], board.endsAt - 1).me.losses).toBe(1);
    const reset = capped.board(seats[0], board.endsAt);
    expect(reset.season).toBe(board.season + 1);
    expect(reset.endsAt).toBe(board.endsAt + 28 * day);
    expect(reset.rows).toEqual([]);
    expect(reset.me).toMatchObject({ score: 1000, wins: 0, losses: 0, rank: 0 });
  } finally {
    if (existsSync(file)) unlinkSync(file);
    if (existsSync(file + '.tmp')) unlinkSync(file + '.tmp');
    rmdirSync(dir);
  }
});

it('shows only the top twenty while preserving the requesting player outside the cut', () => {
  const ladder = createLadder();
  for (let i = 0; i < 21; i++) ladder.settle([{ uid: 'player' + i, id: i % 6 }, seats[1]], 0, false, true);
  const { rows, me } = ladder.board(seats[1]);
  expect(rows).toHaveLength(20);
  expect(rows.map((r) => r.rank)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  expect(me).toMatchObject({ rank: 22, losses: 21 });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

// Exercise the real WS protocol. Only advance the simulation clock manually,
// so disconnects and the 16 second grace period are deterministic.
async function host(directory = '') {
  vi.stubEnv('STATE_DIRECTORY', directory);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
  const server = createServer();
  const dispose = attachRooms(server, '');
  const sockets: WebSocket[] = [];
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'ws://127.0.0.1:' + (server.address() as AddressInfo).port + '/room';
  async function open(packet: object) {
    const ws = new WebSocket(url);
    sockets.push(ws);
    await once(ws, 'open');
    const send = (data: object) => ws.send(JSON.stringify(data));
    const inbox: any[] = [];
    ws.on('message', (raw) => inbox.push(JSON.parse(raw.toString())));
    const take = async (field: string) => {
      const has = () => inbox.findIndex((q) => q[field] !== undefined);
      if (has() < 0)
        await new Promise<void>((resolve, reject) => {
          const check = () => {
            if (has() >= 0) {
              clearTimeout(expire);
              ws.off('message', check);
              resolve();
            }
          };
          const expire = setTimeout(() => reject(Error('Missing packet ' + field)), 2000);
          ws.on('message', check);
        });
      return inbox.splice(has(), 1)[0];
    };
    const next = once(ws, 'message');
    send(packet);
    await next;
    return { ws, send, take, reply: inbox.shift() };
  }
  const pair = async () => {
    const left = await open({ op: 'match', secret: a, id: 1 });
    const right = await open({ op: 'match', secret: b, id: 4 });
    vi.advanceTimersByTime(80);
    expect((await left.take('frame')).target).toBe(5);
    return [left, right];
  };
  const stop = () => {
    for (const ws of sockets) ws.terminate();
    dispose();
    server.close();
  };
  return { open, stop, pair };
}

it('binds the cloud account, isolates match tickets and scores an early exit once', async () => {
  const { open, stop } = await host();
  try {
    const profile = await open({ op: 'profile', action: 'new', pad: 'x'.repeat(800) });
    expect(profile.reply.profile.secret).toMatch(/^[a-f0-9]{64}$/);
    expect((await open({ op: 'match', id: 2 })).reply.msg).toContain('云存档');
    const first = await open({ op: 'match', id: 1, secret: a });
    const { code, token } = first.reply;
    expect(first.reply).toMatchObject({ ranked: true, url: '' });
    expect((await open({ op: 'join', id: 0, code })).reply.msg).toContain('没有找到');
    expect((await open({ op: 'match', id: 0, secret: a })).reply.msg).toContain('已在');
    const other = await open({ op: 'match', secret: b, id: 4 });
    expect(other.reply.code).toBe(code);
    first.send({ op: 'leave', winner: 0, score: [5, 0] });
    const result = await other.take('ladder');
    expect(result).toMatchObject({
      target: 5,
      lastWin: 0,
      done: true,
      ladder: { wins: 1, score: 1000, delta: 0 },
    });
    const again = await open({ op: 'resume', token, code });
    const receipt = await again.take('ladder');
    expect(receipt.ladder).toMatchObject({ losses: 1, score: 980, delta: -20 });
    again.send({ op: 'leave' });
    const leaderboard = (await open({ op: 'leaderboard', secret: a })).reply.leaderboard;
    expect(leaderboard.me).toMatchObject({ uid: seats[0].uid, id: 1, rank: 2, score: 980, losses: 1 });
    expect(leaderboard.rows).toHaveLength(2);
  } finally {
    stop();
  }
});

it('pairs a returning visible seat without orphaning its old ticket or changing its secret token', async () => {
  const { open, stop } = await host();
  try {
    vi.advanceTimersByTime(20);
    const left = await open({ op: 'match', id: 1, secret: a });
    left.send({ op: 'active', visible: false });
    left.send({ op: 'input', seq: 1, move: [0, 0], ping: true });
    await left.take('pong');
    const right = await open({ op: 'match', id: 4, secret: b });
    expect(right.reply.code).not.toBe(left.reply.code);
    left.send({ op: 'active', visible: true });
    const updated = await left.take('token');
    expect(updated).toMatchObject({ ranked: true, code: right.reply.code, token: left.reply.token });
    vi.advanceTimersByTime(80);
    expect((await right.take('frame')).rival).toBe(1);
    expect(
      (await open({ op: 'resume', code: left.reply.code, token: left.reply.token })).reply.msg,
    ).toContain('关闭');
  } finally {
    stop();
  }
});

it('keeps friend rooms running and leaves a damaged scoreboard untouched', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tennis-damaged-'));
  const file = join(dir, 'ladder.json');
  writeFileSync(file, 'broken');
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { open, stop } = await host(dir);
  try {
    expect(logged).toHaveBeenCalled();
    expect((await open({ op: 'match', id: 1, secret: a })).reply.msg).toContain('排位暂不可用');
    expect((await open({ op: 'create', id: 2 })).reply.code).toMatch(/^\d{6}$/);
    expect(readFileSync(file, 'utf8')).toBe('broken');
  } finally {
    stop();
    unlinkSync(file);
    rmdirSync(dir);
  }
});

it('resumes the same match and awards a timeout loss only after the grace period', async () => {
  const { open, pair, stop } = await host();
  try {
    const [left, right] = await pair();
    const { code, token } = right.reply;
    right.ws.close();
    await once(right.ws, 'close');
    vi.advanceTimersByTime(1400);
    expect((await left.take('hold')).hold).toBe(true);
    const fresh = await open({ op: 'resume', code, token });
    vi.advanceTimersByTime(420);
    expect((await fresh.take('frame')).target).toBe(5);
    fresh.ws.close();
    await once(fresh.ws, 'close');
    for (let seq = 1; seq <= 10; seq++) {
      vi.advanceTimersByTime(1500);
      left.send({ op: 'input', move: [0, 0], seq, ping: true });
      await left.take('pong');
    }
    expect((await open({ op: 'leaderboard', secret: b })).reply.leaderboard.me.losses).toBe(0);
    expect((await open({ op: 'leaderboard', secret: a })).reply.leaderboard.me.wins).toBe(0);
    vi.advanceTimersByTime(1100);
    expect((await left.take('ladder')).lastWin).toBe(0);
    expect((await open({ op: 'leaderboard', secret: b })).reply.leaderboard.me.losses).toBe(1);
  } finally {
    stop();
  }
});

it.each([true, false])(
  'settles a natural fifth point once, winner leaves during celebration = %s',
  async (leave) => {
    const created = vi.spyOn(Match.prototype, 'roomEngine');
    const { pair, stop } = await host();
    try {
      const [left, right] = await pair();
      for (const peer of [left, right]) {
        peer.send({ op: 'input', move: [1, 0], seq: 1, ping: true });
        await peer.take('pong');
      }
      const game = created.mock.instances[0] as unknown as Match;
      game.score = [4, 2];
      game.ready();
      game.won(0);
      expect(game.finalPoint).toBe(true);
      if (leave) left.send({ op: 'leave' });
      else vi.advanceTimersByTime(1700);
      const answer = await right.take('ladder');
      expect(answer).toMatchObject({
        lastWin: 1,
        score: [2, 5],
        done: true,
        ladder: { delta: -20, reason: '' },
      });
      expect((await left.take('ladder')).ladder).toMatchObject({ score: 1020, wins: 1, rank: 1 });
    } finally {
      stop();
    }
  },
);
