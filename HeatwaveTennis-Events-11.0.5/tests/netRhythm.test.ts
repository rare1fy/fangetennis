import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { it, expect, vi } from 'vitest';
import WebSocket from 'ws';
import { attachRooms } from '../server/rooms';
import { Match } from '../src/core/match';
import { bounceRatio, tapeHeight } from '../src/core/flight';
import { createRooms } from '../src/net/client';
import { createPrediction } from '../src/net/prediction';
import * as platform from '../src/platform/socket';

function launch(game: Match, drop: boolean) {
  game.phase = 'live';
  game.time = Math.max(8, game.time);
  game.ai = -6;
  game.aiZ = 10;
  game.eventId = -1;
  game.ball = {
    x: 2,
    sx: 2,
    tx: 4.5,
    z: 7,
    sz: 7,
    tz: drop ? -5 : -8,
    h: 1.2,
    sh: 1.2,
    age: 0,
    to: 1,
    duration: 0.78,
    spin: 0,
    finisher: drop ? 2 : -1,
    element: drop ? 2 : -1,
    mix: -1,
    skill: -1,
    drop,
  };
}

it('replicates ice tape and follow-through coordinates through both real room sockets', async () => {
  const server = createServer();
  const dispose = attachRooms(server, '');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const url = vi.spyOn(platform, 'roomURL').mockReturnValue('ws://127.0.0.1:' + port + '/room');
  vi.stubGlobal('WebSocket', WebSocket);
  // Only seed the two shots; room tick, JSON transport and client are real.
  const engine = Match.prototype.roomEngine;
  let host: Match;
  const init = vi.spyOn(Match.prototype, 'roomEngine').mockImplementation(function (this: Match, ...args) {
    const room = engine.apply(this, args);
    host = this;
    launch(this, true);
    return room;
  });
  const received = [new Map<number, Match['ball']>(), new Map<number, Match['ball']>()];
  const a = new Match();
  const clients = received.map((log, side) =>
    createRooms(side ? new Match() : a, (game, frame) => log.set(frame, game.ball)),
  );
  try {
    clients[0].join();
    await vi.waitFor(() => expect(a.lan.code).toBeTruthy(), { timeout: 3000 });
    clients[1].join(a.lan.code);
    await vi.waitFor(
      () => expect(received.every((log) => [...log.values()].some((p) => p.bounced))).toBe(true),
      { timeout: 4000 },
    );
    const frames = [...received[0]].filter(([frame]) => received[1].has(frame));
    expect(frames.length).toBeGreaterThan(4);
    const clip = frames.find(([, p]) => p.clip);
    expect(clip).toBeDefined();
    expect(clip[1].clipAt).toBeCloseTo(8 + (0.78 * 7) / 12);
    expect(clip[1].clipX).toBeCloseTo(2 + (2.5 * 7) / 12);
    for (const [frame, p] of frames) {
      const peer = received[1].get(frame);
      expect(peer.z).toBeCloseTo(-p.z);
      expect(peer.x).toBeCloseTo(-p.x);
      if (p.clip) {
        expect(peer.clipAt).toBe(p.clipAt);
        expect(peer.clipX).toBeCloseTo(-p.clipX);
      }
      if (p.bounced) expect(peer.bounceSpan).toBeCloseTo(0.8);
    }
    launch(host, false);
    host.turns++;
    await vi.waitFor(
      () => expect(received.every((log) => [...log.values()].some((p) => p.carry > 0))).toBe(true),
      { timeout: 4000 },
    );
    const [frame, drive] = [...received[0]].find(([n, p]) => p.carry > 0 && received[1].has(n));
    const mirrored = received[1].get(frame);
    expect(mirrored.bounceSpan).toBeCloseTo(3.55);
    expect(mirrored.carry).toBeCloseTo(drive.carry);
    expect(mirrored.clipAt).toBeUndefined();
    expect(mirrored.clipX).toBeUndefined();
  } finally {
    clients.forEach((client) => client.leave());
    init.mockRestore();
    url.mockRestore();
    vi.unstubAllGlobals();
    dispose();
    server.close();
  }
}, 10000);

it.each([
  [0, 60],
  [1, 60],
  [0, 20],
  [1, 20],
])('retains the tape dip and bounce carry on seat %i at %i FPS', (side, fps) => {
  for (const drop of [true, false]) {
    const game = new Match(),
      room = game.roomEngine([2, 0], 0),
      client = new Match();
    launch(game, drop);
    client.net = true;
    const prediction = createPrediction(),
      session = { started: false, done: false };
    let maxError = 0,
      checked = 0;
    for (let f = 0; f < 64; f++) {
      if (f)
        room.step([
          [0, 0],
          [0, 0],
        ]);
      const ms = (f * 1000) / 60;
      // 10 Hz snapshots at full frame rate, then alternating packet gaps
      // of 50 and 100 ms while the display itself runs at 20 FPS.
      if (fps === 60 ? f % 6 === 0 : f % 9 === 0 || f % 9 === 3) {
        const q = JSON.parse(JSON.stringify(room.state(side)));
        client.receiveLan(q, session);
        prediction.receive(client, f, ms);
      }
      if (f % (60 / fps)) continue;
      const snapshot = client.ball,
        raw = { ...snapshot };
      const v = prediction.sample(client, 0, 0, ms),
        p = v.ball;
      if (drop && Math.abs(p.z) < 1 && !p.bounced) {
        const r = (p.z - p.sz) / (p.tz - p.sz);
        maxError = Math.max(maxError, Math.abs(p.h - tapeHeight(p, r, 7 / 12)));
        checked++;
      }
      if (!drop && p.bounced) {
        expect(p.carry).toBeGreaterThan(0);
        const progress = bounceRatio((p.age - p.touchAge) / p.airTime, p.carry);
        maxError = Math.max(maxError, Math.abs(p.z - p.tz - Math.sign(p.tz) * p.bounceSpan * progress));
        checked++;
      }
      expect(snapshot).toEqual(raw);
    }
    expect(checked).toBeGreaterThanOrEqual(fps === 60 ? 3 : 2);
    expect(maxError).toBeLessThan(0.001);
  }
});
