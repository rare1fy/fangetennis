import { parseRoom } from './roomCode';
import { unpackGrowth } from './roomGrowth';
import { roomURL, copyURL, invitation, openSocket } from '../platform/socket';
import type { Match } from '../core/match';
import { baseSticker, validSlots } from '../core/stickers';

export function createRooms(game: Match, onFrame?: (game: Match, frame: number) => void) {
  let socket: ReturnType<typeof openSocket>;
  let generation = 0;
  let lastAim = 0,
    pendingAim: ReturnType<typeof setTimeout> | undefined;
  function clearAim() {
    clearTimeout(pendingAim);
    pendingAim = undefined;
    lastAim = 0;
  }
  let heartbeat: ReturnType<typeof setInterval>;
  let pingAt = 0,
    pendingPing = 0;
  function resetPing() {
    pingAt = pendingPing = 0;
    game.lan.ping = undefined;
  }
  let seen = 0,
    last = 0,
    nextEdge = 0,
    previous: number[] | undefined,
    current = [0, 0],
    sequence = 0;
  let online = false,
    visible = true,
    waitingAgain = false;
  // Leave room for 30 aims/s, heartbeats and room controls under the
  // 100-message server limit, even during continuous stick reversals.
  const sampleMs = 22, edgeMs = 60;
  let pendingMove: ReturnType<typeof setTimeout> | undefined;
  function cancelMove() {
    if (pendingMove === undefined) return;
    clearTimeout(pendingMove);
    pendingMove = undefined;
  }
  function resetMove() {
    cancelMove();
    previous = undefined;
    current = [0, 0];
    last = nextEdge = 0;
  }
  function flushMove() {
    pendingMove = undefined;
    if (online && visible && game.mode === 'play') move(current[0], current[1]);
  }
  function leave() {
    generation++;
    resetMove();
    clearAim();
    send({ op: 'leave' });
    clearInterval(heartbeat);
    resetPing();
    online = false;
    waitingAgain = false;
    socket?.close();
    socket = undefined;
    game.net = false;
    game.versus = false;
    game.rivalStickers = null;
    game.rivalWins = 0;
  }
  function menu(prefill = '') {
    leave();
    game.reset('lan');
    game.lan = {
      status: 'menu',
      prefill,
      message: roomURL() ? '' : '联机需要配置房间服务地址',
    };
  }
  function error(message: string) {
    leave();
    game.reset('lan');
    game.lan = { status: 'error', message };
  }
  function send(data: object) {
    if (online) socket?.send(JSON.stringify(data));
  }
  const reactions = () => ({
    stickers: validSlots(game.stickerSlots, game.islands.m1.stickers)
      ? game.stickerSlots.map(baseSticker)
      : null,
    stickerWins: game.stickerWins,
  });
  function move(x: number, z: number, force = false) {
    if (!online) return;
    const now = Date.now();
    current = visible && game.mode === 'play' ? [+x.toFixed(2), +z.toFixed(2)] : [0, 0];
    if (now < last) last = nextEdge = 0;
    if (!force && previous) {
      const [px, pz] = previous;
      const [nx, nz] = current;
      if (px === nx && pz === nz) return cancelMove();
      const wait = last + sampleMs - now;
      if (wait > 0) {
        // Allow one immediate brake after a sharp turn, charging the next
        // early packet against the same burst budget. Finger-up always forces zero.
        const brake = nx === 0 && nz === 0;
        if (px * nx + pz * nz > 0 || now < nextEdge - (brake ? edgeMs : 0)) {
          // Send the latest thumb position even if there is no next draw.
          // Further samples replace current without postponing this deadline.
          if (pendingMove === undefined) pendingMove = setTimeout(flushMove, wait);
          return;
        }
        nextEdge = Math.max(now, nextEdge) + edgeMs;
      }
    }
    cancelMove();
    previous = current;
    last = now;
    // Piggyback a round trip on an existing input. Older room servers simply ignore the flag.
    const seq = ++sequence;
    if (pendingPing && now - pingAt > 4500) resetPing();
    const ping = visible && game.net && !pendingPing && now - pingAt >= 2000;
    if (ping) {
      pingAt = now;
      pendingPing = seq;
    }
    send({ op: 'input', move: current, seq, ping: ping || undefined });
  }
  function join(value?: string, secret?: string) {
    const code = value === undefined ? undefined : parseRoom(value);
    if (code !== undefined && !/^\d{6}$/.test(code)) {
      game.lan.message = '请输入六位房间号';
      return;
    }
    const url = roomURL();
    if (!url) {
      error('此版本尚未配置联机服务器');
      return;
    }
    leave();
    const session = { started: false, done: false };
    game.reset('lan');
    game.lan = { status: 'connecting', ranked: !!secret };
    seen = Date.now();
    sequence = 0;
    let credentials: { code: string; token: string } | undefined,
      tries = 0;
    let expired = () => {};
    const connect = () => {
      seen = Date.now();
      const nonce = ++generation;
      const close = () => {
        if (nonce !== generation) return;
        online = false;
        resetMove();
        clearAim();
        resetPing();
        generation++;
        socket?.close();
        if (!credentials || ++tries > 5) {
          error(session.started ? '网络连接已断开' : '无法连接房间服务，请检查网络后重试');
          return;
        }
        game.reset('lan', session.started && !session.done);
        game.lan.status = 'hold';
        const retry = generation;
        setTimeout(
          () => {
            if (retry === generation) connect();
          },
          Math.min(2000, 350 * tries),
        );
      };
      expired = close;
      try {
        socket = openSocket(
          url,
          () => {
            if (nonce !== generation) return;
            online = true;
            send(
              credentials
                ? { op: 'resume', ...credentials, compact: 1 }
                : secret
                  ? { op: 'match', id: game.hero, secret, compact: 1, ...reactions() }
                  : {
                      op: code ? 'join' : 'create',
                      compact: 1,
                      id: game.hero,
                      code,
                      ...reactions(),
                    },
            );
          },
          (raw) => {
            if (nonce !== generation) return;
            seen = Date.now();
            const q = JSON.parse(raw);
            if (pendingPing && q.pong === pendingPing) {
              const elapsed = seen - pingAt;
              game.lan.ping = elapsed >= 0 && elapsed <= 4500 ? elapsed : undefined;
              pendingPing = 0;
            }
            if (q.msg) {
              error(q.msg);
              return;
            }
            if (q.code) {
              credentials = { code: q.code, token: q.token };
              tries = 0;
              game.net = true;
              game.lan = {
                status: session.started ? 'hold' : 'waiting',
                ranked: !!secret,
                code: q.code,
                url: code ? '' : q.url,
              };
              if (!visible) send({ op: 'active', visible: false });
              if (waitingAgain) game.lan = { status: 'again' };
              return;
            }
            if (q.hold) {
              resetMove();
              game.reset('lan', session.started && !session.done);
              game.lan.status = 'hold';
              return;
            }
            if (q.frame !== undefined) {
              if (q.g1) q.growth = unpackGrowth(q.g1);
              if (waitingAgain && q.done) {
                send({ op: 'again', ...reactions() });
                return;
              }
              waitingAgain = false;
              // Each new round of matchmaking starts with a fresh cosmetic profile.
              // Old room services omit it; never reuse the last opponent's selections.
              if (!session.started || (session.done && !q.done) || 'rivalStickers' in q) {
                game.rivalStickers = validSlots(q.rivalStickers) ? q.rivalStickers : null;
                game.rivalWins = Number.isSafeInteger(q.rivalWins) && q.rivalWins >= 0 ? q.rivalWins : 0;
              }
              if (q.done) resetMove();
              game.receiveLan(q, session);
              if (q.ladder) {
                game.lan.ladder = q.ladder;
                const { delta, score, rank, reason } = q.ladder;
                game.reward =
                  '排位  ' +
                  score +
                  '  (' +
                  (delta >= 0 ? '+' : '') +
                  delta +
                  ')' +
                  (rank ? '  ·  第 ' + rank + ' 名' : '');
                game.milestone = reason
                  ? reason.replace('离场判负', q.lastWin === 0 ? '对手离场判负' : '我方离场判负')
                  : '本赛季  ' + q.ladder.wins + ' 胜  ' + q.ladder.losses + ' 负';
              }
              onFrame?.(game, q.frame);
              if (q.done && secret) {
                clearInterval(heartbeat);
                generation++;
                online = false;
                socket?.close();
                socket = undefined;
              }
            }
          },
          close,
        );
      } catch {
        close();
      }
    };
    connect();
    if (!socket) return;
    heartbeat = setInterval(() => {
      if (Date.now() - seen > (credentials ? 4500 : 10000)) {
        expired();
        return;
      }
      move(current[0], current[1], true);
    }, 220);
  }
  function active(on: boolean) {
    visible = on;
    if (!on) {
      resetPing();
      clearAim();
    }
    resetMove();
    send({ op: 'active', visible: on });
  }
  function again() {
    resetMove();
    waitingAgain = true;
    game.reset('lan');
    game.lan = { status: 'again' };
    send({ op: 'again', ...reactions() });
  }
  async function copy() {
    const room = game.lan;
    try {
      await copyURL(room.url);
      room.message = '邀请链接已复制';
    } catch {
      room.message = '请将下方地址和房间号发给对手';
    }
  }
  function openInvite() {
    const code = invitation();
    if (code && /^\d{6}$/.test(code)) menu(code);
  }
  function reserve(hold: boolean) {
    if (online && visible && game.net) send({ op: 'reserve', hold });
  }
  function aim(x: number, z: number) {
    if (!online || !visible || !game.net) return;
    // Coalesce high-frequency pointer events, preserving the final direction.
    const round = game.round,
      turn = game.turns,
      token = generation;
    const flush = () => {
      pendingAim = undefined;
      if (token !== generation || !online || !visible || game.round !== round || game.turns !== turn) return;
      lastAim = Date.now();
      send({ op: 'aim', x, z, round, turn });
    };
    const wait = lastAim + 34 - Date.now();
    clearTimeout(pendingAim);
    if (wait > 0) pendingAim = setTimeout(flush, wait);
    else flush();
  }
  return {
    join,
    leave,
    menu,
    active,
    again,
    copy,
    openInvite,
    move,
    aim,
    reserve,
  };
}
