import { randomInt, randomBytes } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type { Server } from 'node:http';
import { Match } from '../src/core/match';

interface Player {
  id: number;
  token: string;
  socket: WebSocket;
  move: number[];
  seq: number;
  last: number;
  moved: number;
  rematch: boolean;
  awaySince: number;
}
interface Room {
  code: string;
  players: Player[];
  clock: number;
  sent: number;
  lastPing: number;
  engine?: ReturnType<Match['roomEngine']>;
  paused: boolean;
  done: boolean;
}
const send = (s: WebSocket, q: object) => {
  if (s.readyState === WebSocket.OPEN) s.send(JSON.stringify(q));
};

export function attachRooms(server: Server, publicURL: string, localURL = '') {
  const rooms = new Map<string, Room>();
  const io = new WebSocketServer({
    noServer: true,
    maxPayload: 512,
    perMessageDeflate: { threshold: 1024, concurrencyLimit: 4 },
  });
  const expected = publicURL ? new URL(publicURL).origin : null;
  const attempts = new Map<string, { since: number; n: number }>();
  server.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    const localOrigin = 'http://' + req.headers.host;
    const ip = expected
      ? String(req.headers['x-real-ip'] || req.socket.remoteAddress)
      : req.socket.remoteAddress;
    const now = Date.now();
    let budget = attempts.get(ip);
    if (!budget || now - budget.since > 60000) {
      budget = { since: now, n: 0 };
      attempts.set(ip, budget);
    }
    const trusted =
      !origin ||
      origin === 'null' ||
      origin === (expected || localOrigin) ||
      origin === 'https://servicewechat.com' ||
      (!expected && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
    if (!trusted || req.url !== '/room' || io.clients.size >= 80 || ++budget.n > 80) {
      socket.destroy();
      return;
    }
    io.handleUpgrade(req, socket, head, (ws) => io.emit('connection', ws, req));
  });

  function finish(room: Room, msg: string) {
    rooms.delete(room.code);
    for (const { socket } of room.players) {
      send(socket, { msg });
      socket.close();
    }
  }
  function start(room: Room) {
    room.engine = new Match().roomEngine(
      room.players.map((p) => p.id),
      randomInt(2),
    );
    // Both seats receive the opening matchup on the very first host tick.
    room.clock = performance.now();
    room.done = false;
    room.paused = false;
    room.sent = 0;
    for (const p of room.players) {
      p.move = [0, 0];
      p.rematch = false;
    }
  }
  io.on('connection', (socket, req) => {
    let room: Room,
      player: Player,
      budget = 0,
      since = Date.now();
    const refuse = (msg: string) => {
      send(socket, { msg });
      socket.close();
    };
    const connectTimer = setTimeout(() => {
      if (!player) socket.terminate();
    }, 10000);
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(connectTimer);
      if (player?.socket === socket) player.last = performance.now();
    });
    socket.on('message', (bytes, binary) => {
      if (binary || socket.readyState !== WebSocket.OPEN) return;
      if (Date.now() - since > 1000) {
        since = Date.now();
        budget = 0;
      }
      if (++budget > 100) return refuse('操作过于频繁');
      let body;
      try {
        body = JSON.parse(bytes.toString());
      } catch {
        return refuse('请求无效');
      }
      if (!body || typeof body !== 'object') return refuse('请求无效');
      const { op, id, code, move, seq, token } = body,
        now = performance.now();
      if (!player) {
        if (op === 'resume') {
          room = rooms.get(code);
          player = room?.players.find((p) => p.token === token);
          if (!player) return refuse('房间已关闭');
          const old = player.socket;
          player.socket = socket;
          old.terminate();
          player.last = now;
          player.awaySince = 0;
        } else {
          if (!Number.isInteger(id) || id < 0 || id >= 6) return refuse('请先选择球员');
          if (op === 'create') {
            if (rooms.size >= 32) return refuse('房间已满，请稍候再试');
            let key: string;
            do {
              key = String(randomInt(100000, 1000000));
            } while (rooms.has(key));
            room = { code: key, players: [], clock: 0, sent: 0, lastPing: 0, paused: false, done: false };
            rooms.set(key, room);
          } else if (op === 'join') {
            room = rooms.get(code);
            if (!room) return refuse('没有找到该房间，请检查房间号');
            if (room.players.length >= 2) return refuse('房间已满');
          } else return refuse('请求无效');
          player = {
            id,
            token: randomBytes(20).toString('hex'),
            socket,
            move: [0, 0],
            seq: 0,
            moved: 0,
            last: now,
            rematch: false,
            awaySince: 0,
          };
          room.players.push(player);
          if (room.players.length === 2) start(room);
        }
        clearTimeout(connectTimer);
        const url =
          publicURL ||
          (localURL && /^(localhost|127\.0\.0\.1):/.test(req.headers.host) ? localURL : '') ||
          'http://' + req.headers.host + '/';
        send(socket, { code: room.code, token: player.token, url: url + '?join=' + room.code });
        if (op === 'resume' && room.done) send(socket, room.engine.state(room.players.indexOf(player)));
        return;
      }
      if (player.socket !== socket || !rooms.has(room.code)) return;
      if (op === 'active') {
        player.awaySince = body.visible === false ? player.awaySince || now : 0;
        player.last = now;
        player.move = [0, 0];
        return;
      }
      if (op === 'leave') {
        finish(room, '对方已离开');
        return;
      }
      if (op === 'again' && room.done) {
        player.rematch = true;
        if (room.players.every((p) => p.rematch)) start(room);
      }
      if (
        op === 'input' &&
        Array.isArray(move) &&
        move.length === 2 &&
        move.every(Number.isFinite) &&
        Number.isSafeInteger(seq) &&
        seq > player.seq
      ) {
        const len = Math.max(1, Math.hypot(...move));
        player.move = move.map((v) => v / len);
        player.seq = seq;
        player.moved = now;
        player.last = now;
        if (body.ping === true) send(socket, { pong: seq });
      }
    });
  });
  // Authoritative movement and scoring, 60 simulation ticks per second, at most 30 snapshots/s.
  const timer = setInterval(() => {
    const now = performance.now();
    for (const room of rooms.values()) {
      try {
        const ps = room.players;
        const missing = ps.some(
          (p) => p.awaySince > 0 || p.socket.readyState !== WebSocket.OPEN || now - p.last > 2800,
        );
        if (
          ps.some(
            (p) =>
              (p.awaySince > 0 && now - p.awaySince > 16000) ||
              now - p.last >
                (p.socket.readyState !== WebSocket.OPEN
                  ? 16000
                  : !room.engine
                    ? 300000
                    : room.done
                      ? 60000
                      : 16000),
          )
        ) {
          finish(room, '连接超时');
          continue;
        }
        if (!room.engine || room.done || missing) {
          if (missing && room.engine && !room.done) room.paused = true;
          if (now - room.lastPing > 1200) {
            for (const p of ps) send(p.socket, room.paused ? { hold: true } : { waiting: true });
            room.lastPing = now;
          }
          continue;
        }
        if (room.paused) {
          room.clock = now + 300;
          room.paused = false;
        }
        if (now < room.clock) continue;
        const inputs = ps.map((p) => (now - p.moved > 650 ? [0, 0] : p.move));
        let n = 0;
        while (room.clock <= now && n++ < 5) {
          room.engine.step(inputs);
          room.clock += 1000 / 60;
        }
        if (room.clock < now - 100) room.clock = now;
        if (now - room.sent < 30) continue;
        room.sent = now;
        for (const [side, p] of ps.entries()) {
          const frame = room.engine.state(side);
          if (frame.done || p.socket.bufferedAmount < 65536) send(p.socket, frame);
          if (frame.done) room.done = true;
        }
      } catch (e) {
        console.error(e);
        finish(room, '比赛中断');
      }
    }
  }, 8);
  const gc = setInterval(() => {
    for (const [ip, b] of attempts) if (Date.now() - b.since > 60000) attempts.delete(ip);
  }, 60000);
  return () => {
    clearInterval(timer);
    clearInterval(gc);
    for (const s of io.clients) s.terminate();
    io.close();
  };
}
