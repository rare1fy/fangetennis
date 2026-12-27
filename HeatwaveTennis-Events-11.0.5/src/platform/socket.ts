import { mini } from './mini';

declare const __ROOM_URL__: string;
interface SocketTask {
  onOpen(cb: () => void): void;
  onMessage(cb: (e: { data: string }) => void): void;
  onClose(cb: () => void): void;
  onError(cb: () => void): void;
  send(args: { data: string; fail: () => void }): void;
  close(): void;
}
interface MiniNetwork {
  connectSocket(opts: { url: string; success: () => void; fail: () => void }): SocketTask;
  getLaunchOptionsSync?(): { query?: { join?: string } };
  setClipboardData(args: { data: string; success: () => void; fail: () => void }): void;
}
const host = mini as unknown as MiniNetwork;
export function roomURL() {
  if (__ROOM_URL__)
    return __ROOM_URL__
      .replace(/^http/, 'ws')
      .replace(/\/$/, '')
      .replace(/^(wss?:\/\/[^/]+)$/, '$1/room');
  if (host) return 'wss://save.sanplay.asia/fangetennis/room';
  if (location.protocol === 'file:') return 'wss://save.sanplay.asia/fangetennis/room';
  if (import.meta.env.DEV) return 'ws://' + location.hostname + ':8787/room';
  const u = new URL('./room', location.href);
  u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return u.href;
}
export function invitation() {
  if (host) return host.getLaunchOptionsSync?.()?.query?.join;
  return new URLSearchParams(location.search).get('join');
}
export async function copyURL(data: string) {
  if (host)
    return new Promise<void>((resolve, reject) =>
      host.setClipboardData({ data, success: resolve, fail: reject }),
    );
  await navigator.clipboard.writeText(data);
}
export function openSocket(
  url: string,
  onOpen: () => void,
  onMessage: (data: string) => void,
  onClose: () => void,
) {
  if (host) {
    const socket = host.connectSocket({ url, success() {}, fail: () => Promise.resolve().then(onClose) });
    socket.onOpen(onOpen);
    socket.onMessage((e) => onMessage(e.data));
    socket.onClose(onClose);
    socket.onError(onClose);
    return {
      send: (data: string) => {
        try {
          socket.send({ data, fail: onClose });
        } catch {
          onClose();
        }
      },
      close: () => {
        try {
          socket.close();
        } catch {
          /* already closed */
        }
      },
    };
  }
  const socket = new WebSocket(url);
  socket.onopen = onOpen;
  socket.onmessage = (e) => onMessage(e.data);
  socket.onclose = onClose;
  socket.onerror = onClose;
  return {
    send: (data: string) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(data);
    },
    close: () => socket.close(),
  };
}
