import { canField, selectedHeroKey } from '../core/m3Career';
import { openSocket, roomURL } from '../platform/socket';
import { loadLooks, selectedLook } from '../present/looks';
import { rollSoloSeason } from '../core/progress';
import { progressFrom, circuitKey } from '../core/circuit';
import type { Match } from '../core/match';
import type { Board, SaveStore } from '../core/types';
const identityKey = 'tennis.guest.1';

export function snapshot(g: Match) {
  const { elo, games, wins, appearances, perfect, mp, start, best, history } = g.tour;
  return {
    version: 1,
    circuit: g.circuit,
    hero: g.hero,
    records: g.records,
    looks: Array.from({ length: 6 }, (_, i) => selectedLook(i)),
    rules: [g.selectedTarget, g.selectedDifficulty, g.guided] as const,
    tour: { soloScore: g.rank10(), elo, games, wins, appearances, perfect, mp, start, best, history },
  };
}
type Save = ReturnType<typeof snapshot>;
type Reply = {
  uid?: string;
  rev?: number;
  at?: number;
  save?: Save;
  code?: string;
  secret?: string;
  error?: string;
};
export type CloudView = {
  message: string;
  uid?: string;
  score?: number;
  at?: number;
  code?: string;
  busy?: boolean;
  input?: string;
  confirm?: string;
};
export function requestOnce(packet: object) {
  return new Promise<{ profile?: Reply; leaderboard?: Board }>((resolve, reject) => {
    let socket: ReturnType<typeof openSocket>,
      closed = false;
    const stop = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      socket?.close();
      reject(Error('连接失败，请稍后重试'));
    };
    const timeout = setTimeout(stop, 10000);
    try {
      const url = roomURL();
      if (!/^wss:\/\//.test(url) && !/^ws:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(url)) {
        clearTimeout(timeout);
        reject(Error('请使用 HTTPS 版进入排位或云存档'));
        return;
      }
      socket = openSocket(
        url,
        () => socket.send(JSON.stringify(packet)),
        (raw) => {
          if (closed) return;
          try {
            const data = JSON.parse(raw);
            if (data.msg || data.profile?.error) reject(Error(data.msg || data.profile.error));
            else if (data.profile || data.leaderboard) resolve(data);
            else return;
            closed = true;
            clearTimeout(timeout);
            socket.close();
          } catch {
            stop();
          }
        },
        stop,
      );
    } catch {
      stop();
    }
  });
}
const keyOK = (v?: string) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
export function profileClient(game: Match, store: SaveStore, reset: () => void) {
  let cached: Reply = {},
    session = 0;
  async function call(action: string, params: object = {}) {
    return (await requestOnce({ op: 'profile', action, ...params })).profile!;
  }
  function storeKey(secret: string) {
    if (!keyOK(secret)) throw Error('无效账号');
    store.writeStore(identityKey, secret);
    if (store.readStore(identityKey) !== secret) throw Error('无法保存游客身份');
    return secret;
  }
  let opening: Promise<string> | undefined;
  async function guest() {
    const key = store.readStore(identityKey);
    if (keyOK(key)) return key;
    if (!opening)
      opening = call('new')
        .then((v) => storeKey(v.secret))
        .finally(() => {
          opening = undefined;
        });
    return opening;
  }
  function apply(s: Save) {
    const [target, level, guided] = s.rules;
    const circuit = progressFrom(s.circuit, game.islands.cleared[0]);
    // Cloud reads and local undo share this path. Only compare counters from
    // the incoming snapshot, using the same bound as the profile service.
    const count = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1e13 ? v : 0;
    const vector = (values: number[]) =>
      Array.from({ length: 6 }, (_, i) => count(Array.isArray(values) ? values[i] : 0));
    const t = s.tour;
    const games = vector(t.games), wins = vector(t.wins);
    const appearances = vector(t.appearances).map((n, i) => Math.max(n, games[i], wins[i]));
    circuit.xp = vector(t.mp).map((n, i) => Math.max(n, circuit.xp[i]));
    // Keep device-only fields such as island receipts out of imported data.
    // Recover lifetime appearances before season rollover clears games.
    const tour = {
      ...game.tour,
      soloScore: t.soloScore == null ? undefined : count(t.soloScore),
      elo: vector(t.elo), games, wins, appearances, perfect: vector(t.perfect), mp: circuit.xp.slice(),
      start: count(t.start), best: count(t.best),
      history: Array.isArray(t.history) ? t.history.map(count) : [],
    };
    rollSoloSeason(tour, Date.now());
    const hero = canField({islands:game.islands, tour, circuit}, s.hero) ? s.hero : 0;
    const entries = Object.entries({
      [selectedHeroKey]: hero,
      'tennis.rules.2': s.rules,
      [circuitKey]: circuit,
      tour10: tour,
      sun8: s.records,
      'fangetennis.looks.1': s.looks,
    });
    const old = entries.map(([key]) => store.readStore(key) ?? '');
    let written = 0;
    try {
      for (const [key, value] of entries) {
        const next = JSON.stringify(value);
        store.writeStore(key, next);
        written++;
        if (store.readStore(key) !== next) throw Error();
      }
    } catch {
      let restored = true;
      while (written > 0) {
        const i = --written;
        try {
          store.writeStore(entries[i][0], old[i]);
        } catch {
          restored = false;
        }
      }
      throw Error(restored ? '本机写入失败，进度未切换' : '写入失败，请检查空间并恢复本机备份');
    }
    game.guided = guided;
    game.selectedTarget = target;
    game.selectedDifficulty = level;
    game.circuit = circuit;
    game.courtId = circuit.venue;
    Object.assign(game.tour, tour);
    game.hero = hero;
    game.records = s.records;
    loadLooks(store);
    reset();
  }
  function cancel() {
    session++;
  }
  async function open(action: string = 'read', code = '') {
    if (game.lan.cloud?.busy && game.lan.status === 'cloud') return;
    const ticket = ++session;
    const c: CloudView = { message: '正在连接…', busy: true };
    game.reset('lan');
    game.lan = { status: 'cloud', cloud: c };
    try {
      let secret = action === 'undo' ? '' : await guest();
      if (ticket !== session) return;
      if (action === 'claim') {
        const next = await call('claim', { code });
        if (ticket !== session) return;
        if (secret !== next.secret) store.writeStore('tennis.previous.1', secret);
        secret = storeKey(next.secret);
      }
      if (action === 'restore') {
        const old = store.readStore('tennis.previous.1');
        if (!keyOK(old)) throw Error('本机没有历史账号');
        storeKey(old);
        store.writeStore('tennis.previous.1', secret);
        secret = old;
      }
      if (action === 'write') {
        const save = snapshot(game);
        const result = await call('write', { secret, save, rev: cached.rev });
        if (ticket !== session) return;
        cached = { uid: cached.uid, save, ...result };
        c.message = '当前进度已备份';
      } else if (action === 'download') {
        const latest = await call('read', { secret });
        if (ticket !== session) return;
        if (!latest.save || cached.rev !== latest.rev || cached.uid !== latest.uid)
          throw Error('云端进度变动，请刷新');
        store.writeStore('tennis.backup.1', JSON.stringify(snapshot(game)));
        apply(latest.save);
        c.message = '已读取云端，旧进度保留在本机';
      } else if (action === 'undo') {
        const old = JSON.parse(store.readStore('tennis.backup.1') || 'null');
        if (!old?.version) throw Error('没有可还原的本机进度');
        apply(old);
        c.message = '已恢复读取前的本机进度';
      } else if (action === 'pair') {
        const result = await call('pair', { secret });
        c.code = result.code;
        c.message = '三分钟有效，仅在自己的设备输入';
      } else {
        const result = await call('read', { secret });
        if (ticket !== session) return;
        cached = result;
        c.message =
          action === 'claim' || action === 'restore'
            ? '已切换账号，请选择是否读取进度'
            : cached.save
              ? '已找到备份'
              : '还未上传进度';
      }
      c.uid = cached.uid;
      c.at = cached.at;
      c.score = cached.save?.tour.soloScore;
    } catch (e) {
      c.message = e instanceof Error ? e.message : '无法连接，请重试';
    } finally {
      c.busy = false;
    }
  }
  return { guest, open, cancel };
}
