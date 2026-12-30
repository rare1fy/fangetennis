import { randomInt, randomBytes } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type { IncomingMessage, Server } from 'node:http';
import { Match } from '../src/core/match';
import { validSlots } from '../src/core/stickers';
import { packGrowth } from '../src/net/roomGrowth';
import { cloud, identify } from './accounts';
import { createLadder, type LadderResult } from './ladder';

// Client-provided cosmetics only. They must never influence scoring or the ladder.
function reactions(body: { stickers?: unknown; stickerWins?: unknown }) {
  const wins = body.stickerWins;
  return {
    rivalStickers: validSlots(body.stickers) ? body.stickers : null,
    rivalWins: typeof wins === 'number' && Number.isSafeInteger(wins) && wins >= 0 ? wins : 0,
  };
}

interface Player {
  id: number;
  uid: string;
  engaged: boolean;
  token: string;
  socket: WebSocket;
  move: number[];
  seq: number;
  last: number;
  moved: number;
  reactions: ReturnType<typeof reactions>;
  rematch?: ReturnType<typeof reactions>;
  syncReactions: boolean;
  compact?: boolean;
  awaySince: number;
}
interface Room {
  code: string;
  ranked: boolean;
  result?: LadderResult;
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
  let ladder: ReturnType<typeof createLadder>;
  try {
    ladder = createLadder(process.env.STATE_DIRECTORY);
  } catch (error) {
    // Never overwrite damaged standings or stop serving friend matches.
    console.error('Ranked standings unavailable', error);
  }
  const io = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: { threshold: 1024, concurrencyLimit: 4 },
  });
  const expected = publicURL ? new URL(publicURL).origin : null;
  const remote = (req: IncomingMessage) =>
    String((expected && req.headers['x-real-ip']) || req.socket.remoteAddress);
  const attempts = new Map<string, { since: number; n: number }>();
  server.on('upgrade', (req, socket, head) => {
    const origin = req.headers.origin;
    const localOrigin = 'http://' + req.headers.host;
    const ip = remote(req);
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
  function createRoom(ranked: boolean) {
    let code: string;
    do {
      code = String(randomInt(100000, 1000000));
    } while (rooms.has(code));
    const room: Room = {
      code,
      ranked,
      players: [],
      clock: 0,
      sent: 0,
      lastPing: 0,
      paused: false,
      done: false,
    };
    rooms.set(code, room);
    return room;
  }
  function waiting(now: number, exclude?: Room) {
    for (const room of rooms.values()) {
      const p = room.players[0];
      if (
        room !== exclude &&
        room.ranked &&
        !room.engine &&
        p.socket.readyState === WebSocket.OPEN &&
        !p.awaySince &&
        now - p.last < 2800
      )
        return room;
    }
  }
  function start(room: Room) {
    room.engine = new Match().roomEngine(
      room.players.map((p) => p.id),
      randomInt(2),
      room.ranked ? 5 : 11,
    );
    // Both seats receive the opening matchup on the very first host tick.
    room.clock = performance.now();
    room.done = false;
    room.paused = false;
    room.sent = 0;
    for (const p of room.players) {
      p.move = [0, 0];
      if (p.rematch) p.reactions = p.rematch;
      p.rematch = undefined;
      p.syncReactions = true;
      p.engaged = false;
    }
  }
  // A decided point is authoritative even during its celebration. Cache the
  // two receipts for reconnects, never run score updates in the send loop.
  function endRanked(room: Room, quitter?: number) {
    if (!room.engine || room.done) return;
    const initial = room.engine.state(0);
    const forfeit = quitter !== undefined && !initial.finalPoint && !initial.done;
    if (forfeit) room.engine.forfeit(quitter);
    const frame = room.engine.state(0);
    const played = frame.score.some(Boolean) && room.players.every((p) => p.engaged);
    room.result = ladder.settle(room.players, frame.lastWin, forfeit, played);
    room.done = true;
    room.paused = false;
    room.sent = performance.now();
    for (const [side, p] of room.players.entries()) sendResult(room, side, p.socket);
  }
  function sendResult(room: Room, side: number, socket: WebSocket) {
    const frame = { ...room.engine.state(side), ...room.players[1 - side].reactions };
    send(socket, room.ranked ? { ...frame, done: true, ladder: room.result[side] } : frame);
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
    // A change of visibility can leave two queue tickets waiting for one
    // another. Keep this seat's resume token and issue the paired room code.
    const pairReturningSeat = (now: number) => {
      if (!room.ranked || room.engine || player.awaySince) return false;
      const other = waiting(now, room);
      if (!other) return false;
      rooms.delete(room.code);
      room = other;
      room.players.push(player);
      start(room);
      return true;
    };
    const sendRankedTicket = () =>
      send(socket, {
        code: room.code,
        token: player.token,
        ranked: true,
        url: '',
      });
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
      const raw = bytes.toString();
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return refuse('请求无效');
      }
      if (!body || typeof body !== 'object') return refuse('请求无效');
      if (Buffer.byteLength(raw) > 512 && (player || body.op !== 'profile')) return refuse('请求过大');
      const { op, id, code, move, seq, token } = body,
        now = performance.now();
      if (!player) {
        if (!ladder && (op === 'leaderboard' || op === 'match')) return refuse('排位暂不可用，请稍后再试');
        if (op === 'profile') {
          send(socket, cloud(body, remote(req)));
          return;
        }
        if (op === 'leaderboard') {
          const uid = identify(body.secret);
          if (!uid) return refuse('请先连接云存档');
          const hero = Number.isInteger(id) && id >= 0 && id < 6 ? id : 0;
          send(socket, { leaderboard: ladder.board({ uid, id: hero }) });
          socket.close();
          return;
        }
        if (op === 'resume') {
          room = rooms.get(code);
          player = room?.players.find((p) => p.token === token);
          if (!player) return refuse('房间已关闭');
          const old = player.socket;
          player.socket = socket;
          player.syncReactions = true;
          old.terminate();
          player.last = now;
          player.awaySince = 0;
          player.move = [0, 0];
          pairReturningSeat(now);
        } else {
          if (!Number.isInteger(id) || id < 0 || id >= 6) return refuse('请先选择球员');
          const uid = op === 'match' ? identify(body.secret) : '';
          if (op === 'create' || op === 'match') {
            if (op === 'match') {
              if (!uid) return refuse('请先连接云存档');
              for (const active of rooms.values()) {
                if (!active.done && active.players.some((p) => p.uid === uid))
                  return refuse('当前账号已在匹配或对战中');
              }
              room = waiting(now);
            }
            if (!room) {
              if ([...rooms.values()].filter((r) => !r.ranked || !r.done).length >= 32)
                return refuse('房间已满，请稍候再试');
              room = createRoom(op === 'match');
            }
          } else if (op === 'join') {
            room = rooms.get(code);
            if (!room || room.ranked) return refuse('没有找到该房间，请检查房间号');
            if (room.players.length >= 2) return refuse('房间已满');
          } else return refuse('请求无效');
          player = {
            id,
            uid,
            engaged: false,
            token: randomBytes(20).toString('hex'),
            socket,
            move: [0, 0],
            seq: 0,
            moved: 0,
            last: now,
            reactions: reactions(body),
            syncReactions: true,
            awaySince: 0,
          };
          room.players.push(player);
          if (room.players.length === 2) start(room);
        }
        // Context-takeover deflate already handles repeated fields. Native
        // sockets without that extension benefit from the compact format.
        player.compact = body.compact === 1 && !socket.extensions.includes('permessage-deflate');
        clearTimeout(connectTimer);
        const url =
          publicURL ||
          (localURL && /^(localhost|127\.0\.0\.1):/.test(req.headers.host) ? localURL : '') ||
          'http://' + req.headers.host + '/';
        if (room.ranked) sendRankedTicket();
        else
          send(socket, {
            code: room.code,
            token: player.token,
            url: url + '?join=' + room.code,
          });
        if (op === 'resume' && room.done) sendResult(room, room.players.indexOf(player), socket);
        return;
      }
      if (player.socket !== socket || !rooms.has(room.code)) return;
      if (op === 'reserve' && room.engine && !room.paused && !room.done) {
        room.engine.reserve(room.players.indexOf(player), body.hold);
        return;
      }
      if (
        op === 'aim' &&
        room.engine &&
        !room.paused &&
        !room.done &&
        Number.isFinite(body.x) &&
        Number.isFinite(body.z) &&
        Math.abs(body.x) <= 1 &&
        Math.abs(body.z) <= 1
      ) {
        if (room.engine.aim(room.players.indexOf(player), body.x, body.z, body.round, body.turn))
          player.engaged = true;
        return;
      }
      if (op === 'active') {
        player.awaySince = body.visible === false ? player.awaySince || now : 0;
        player.last = now;
        player.move = [0, 0];
        if (pairReturningSeat(now)) sendRankedTicket();
        return;
      }
      if (op === 'leave') {
        if (room.ranked && room.engine) {
          try {
            endRanked(room, room.players.indexOf(player));
          } catch (e) {
            console.error(e);
            finish(room, '排位存储暂不可用，本局未计分');
          }
          socket.close();
          return;
        }
        finish(room, '对方已离开');
        return;
      }
      if (op === 'again' && room.done && !room.ranked) {
        player.rematch = reactions(body);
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
        if (now - player.last >= 2800 && pairReturningSeat(now)) sendRankedTicket();
        const len = Math.max(1, Math.hypot(...move));
        player.move = move.map((v) => v / len);
        if (room.engine && !room.done && !room.paused && Math.hypot(...player.move) > 0.05)
          player.engaged = true;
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
        if (room.ranked && room.done) {
          // Keep a short receipt window for a final packet lost in transit.
          if (
            now - room.sent > 60000 ||
            (now - room.sent > 16000 && ps.every((p) => p.socket.readyState !== WebSocket.OPEN))
          ) {
            rooms.delete(room.code);
            for (const p of ps) p.socket.close();
          }
          continue;
        }
        const missing = ps.some(
          (p) => p.awaySince > 0 || p.socket.readyState !== WebSocket.OPEN || now - p.last > 2800,
        );
        const late = ps.findIndex(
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
        );
        if (late >= 0) {
          if (room.ranked && room.engine) endRanked(room, late);
          else finish(room, '连接超时');
          continue;
        }
        if (!room.engine || room.done || missing) {
          if (missing && room.engine && !room.done) room.paused = true;
          if (now - room.lastPing > 1200) {
            for (const p of ps)
              send(
                p.socket,
                room.paused ? { hold: true } : { waiting: true, ranked: room.ranked || undefined },
              );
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
        // Pace snapshots by simulation ticks. Using wall time here turns a
        // slightly early second tick into a three-tick gap on Windows.
        if (room.sent && room.clock - room.sent < 2 * (1000 / 60) - 0.01) continue;
        room.sent = room.clock;
        for (const [side, p] of ps.entries()) {
          const frame = room.engine.state(side);
          if (room.ranked && frame.done) {
            endRanked(room);
            break;
          }
          // Under backpressure prefer the next complete snapshot to a long
          // queue of obsolete poses. Scores and final packets must still go out.
          if (frame.done || p.socket.bufferedAmount < 16 * 1024) {
            // Send only once per game/connection, never on every simulation tick.
            const rows = p.compact && !p.syncReactions && !frame.done && packGrowth(frame.growth);
            if (rows) send(p.socket, { ...frame, growth: undefined, g1: rows });
            else send(p.socket, p.syncReactions ? { ...frame, ...ps[1 - side].reactions } : frame);
            p.syncReactions = false;
          }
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
