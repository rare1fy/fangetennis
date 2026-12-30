import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { createRooms } from '../src/net/client';
import * as socket from '../src/platform/socket';

function connected() {
  vi.useFakeTimers();
  vi.setSystemTime(10000);
  const game = new Match();
  const rooms = createRooms(game);
  const packets: { op: string; move?: number[]; seq?: number; at: number }[] = [];
  let open: () => void, incoming: (message: string) => void, disconnect: () => void;
  vi.spyOn(socket, 'roomURL').mockReturnValue('ws://localhost/room');
  vi.spyOn(socket, 'openSocket').mockImplementation((_url, opened, receive, close) => {
    open = opened;
    incoming = receive;
    disconnect = close;
    return {
      send: raw => packets.push({ ...JSON.parse(raw), at: Date.now() }),
      close() {},
    };
  });
  rooms.join();
  open();
  incoming(JSON.stringify({ code: '123456', token: 'test' }));
  game.reset('play');
  game.net = true;
  const inputs = () => packets.filter(p => p.op === 'input');
  const moves = () => inputs().map(p => p.move);
  return { game, rooms, inputs, moves, packets, incoming, disconnect, reconnect: () => open() };
}

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('flushes only the latest direction at the original deadline without a draw or another touch', () => {
  const { rooms, inputs } = connected();
  rooms.move(1, 0);
  vi.advanceTimersByTime(4);
  rooms.move(0.95, 0.06);
  vi.advanceTimersByTime(11);
  rooms.move(0.608, 0.783);
  vi.advanceTimersByTime(6);
  expect(inputs()).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(inputs()[1]).toMatchObject({ at: 10022, seq: 2, move: [0.61, 0.78] });
  vi.advanceTimersByTime(195);
  expect(inputs()).toHaveLength(2);
  vi.advanceTimersByTime(3);
  expect(inputs()[2]).toMatchObject({ at: 10220, seq: 3, move: [0.61, 0.78] });
});

it('immediately centres a thumb after a fast reversal and never replays a direction after lift', () => {
  const { game, rooms, moves } = connected();
  game.joy = [450, 1240, 0, 0, 1];
  for (const dx of [75, -75, 0]) {
    game.steer(450 + dx, 1240);
    rooms.move(game.joy[2], game.joy[3]);
    vi.advanceTimersByTime(4);
  }
  expect(moves()).toHaveLength(3);
  expect(moves()[0][0]).toBeGreaterThan(0);
  expect(moves()[1][0]).toBeLessThan(0);
  expect(moves()[2]).toEqual([0, 0]);
  rooms.move(0.4, 0.5);
  vi.advanceTimersByTime(3);
  rooms.move(0, 0, true);
  vi.advanceTimersByTime(160);
  expect(moves().slice(3)).toEqual([[0, 0]]);
});

it('cancels the pending sample on a return to the already sent value', () => {
  const { rooms, moves } = connected();
  rooms.move(1, 0);
  vi.advanceTimersByTime(6);
  rooms.move(0.8, 0.1);
  rooms.move(1, 0);
  vi.advanceTimersByTime(100);
  expect(moves()).toEqual([[1, 0]]);
});

it.each(['hide', 'hold', 'again', 'leave', 'reconnect'])('never reuses pending input after %s', reason => {
  const { rooms, game, moves, incoming, disconnect, reconnect } = connected();
  rooms.move(1, 0);
  vi.advanceTimersByTime(7);
  rooms.move(0.6, 0.8);
  if (reason === 'hide') { rooms.active(false); rooms.active(true); }
  if (reason === 'hold') incoming('{"hold":true}');
  if (reason === 'again') rooms.again();
  if (reason === 'leave') { rooms.leave(); rooms.join(); reconnect(); }
  if (reason === 'reconnect') { disconnect(); vi.advanceTimersByTime(351); reconnect(); }
  game.reset('play');
  vi.advanceTimersByTime(240);
  expect(moves()).toEqual([[1, 0], [0, 0]]);
});

it('recovers after a backwards wall clock adjustment', () => {
  const { rooms, moves } = connected();
  rooms.move(1, 0);
  vi.advanceTimersByTime(6);
  rooms.move(0.75, 0.36);
  vi.setSystemTime(4000);
  vi.advanceTimersByTime(17);
  expect(moves()).toEqual([[1, 0], [0.75, 0.36]]);
});

it('keeps the room packet limit under sustained analogue noise, sudden stops and aiming', () => {
  const { rooms, packets } = connected();
  for (let t = 0; t < 3000; t++) {
    const dx = t % 11 < 2 ? 0 : t % 2 ? 1 : -1;
    rooms.move(dx, 0);
    rooms.aim(0.25, 0.65);
    vi.advanceTimersByTime(1);
  }
  const peak = Math.max(...packets.map(p => packets.filter(q => q.at >= p.at && q.at <= p.at + 1000).length));
  expect(peak).toBeLessThanOrEqual(100);
});
