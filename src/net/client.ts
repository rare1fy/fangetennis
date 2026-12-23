import { parseRoom } from './roomCode';
import { roomURL, copyURL, invitation, openSocket } from '../platform/socket';
import type { Match } from '../core/match';

export function createRooms(game: Match) {
  let socket: ReturnType<typeof openSocket>;
  let generation = 0;
  let heartbeat: ReturnType<typeof setInterval>;
  let pingAt = 0,
    pendingPing = 0;
  function resetPing() {
    pingAt = pendingPing = 0;
    game.lan.ping = undefined;
  }
  let seen = 0,
    last = 0,
    previous = '',
    current = [0, 0],
    sequence = 0;
  let online = false,
    visible = true,
    waitingAgain = false;
  function leave() {
    generation++;
    send({ op: 'leave' });
    clearInterval(heartbeat);
    resetPing();
    online = false;
    waitingAgain = false;
    socket?.close();
    socket = undefined;
    game.net = false;
    game.versus = false;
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
  function move(x: number, z: number, force = false) {
    if (!online) return;
    const now = Date.now();
    current = visible && game.mode === 'play' ? [+x.toFixed(2), +z.toFixed(2)] : [0, 0];
    const next = current.join(',');
    if (!force && (previous === next || now - last < 22)) return;
    previous = next;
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
  function join(value?: string) {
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
    game.lan = { status: 'connecting' };
    seen = Date.now();
    sequence = 0;
    last = 0;
    previous = '';
    current = [0, 0];
    let credentials: { code: string; token: string } | undefined,
      tries = 0;
    let expired = () => {};
    const connect = () => {
      seen = Date.now();
      const nonce = ++generation;
      const close = () => {
        if (nonce !== generation) return;
        online = false;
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
                ? { op: 'resume', ...credentials }
                : { op: code ? 'join' : 'create', id: game.hero, code },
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
                code: q.code,
                url: code ? '' : q.url,
              };
              if (!visible) send({ op: 'active', visible: false });
              if (waitingAgain) game.lan = { status: 'again' };
              return;
            }
            if (q.hold) {
              game.reset('lan', session.started && !session.done);
              game.lan.status = 'hold';
              return;
            }
            if (q.frame !== undefined) {
              if (waitingAgain && q.done) {
                send({ op: 'again' });
                return;
              }
              waitingAgain = false;
              game.receiveLan(q, session);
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
    if (!on) resetPing();
    current = [0, 0];
    send({ op: 'active', visible: on });
  }
  function again() {
    waitingAgain = true;
    game.reset('lan');
    game.lan = { status: 'again' };
    send({ op: 'again' });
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
  return { join, leave, menu, active, again, copy, openInvite, move };
}
