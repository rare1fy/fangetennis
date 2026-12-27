import { randomBytes, randomInt, createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { progressFrom } from '../src/core/circuit';

export function identify(secret: unknown) {
  return typeof secret === 'string' && /^[a-f0-9]{64}$/.test(secret)
    ? createHash('sha256').update(secret).digest('hex').slice(0, 24)
    : '';
}
interface Entry {
  rev: number;
  at: number;
  save: ReturnType<typeof clean>;
}
function clean(data: any) {
  const vector = (source: any, n: number) => Array.from({ length: n }, (_, i) => count(source?.[i]));
  const count = (v: any) => (Number.isSafeInteger(v) && v >= 0 && v <= 1e13 ? v : 0);
  if (!data?.circuit || !data?.tour || !data?.records || data.version !== 1) throw Error('save');
  const t = data.tour;
  return {
    version: 1,
    circuit: progressFrom(data.circuit),
    records: vector(data.records, 3),
    hero: count(data.hero) % 6,
    looks: vector(data.looks, 6),
    rules: [5, 7, 11].includes(data.rules?.[0])
      ? [data.rules[0], count(data.rules[1]) % 3, !!data.rules[2]]
      : [5, 1, false],
    tour: {
      soloScore: Math.max(1000, count(t.soloScore)),
      elo: vector(t.elo, 6),
      games: vector(t.games, 6),
      wins: vector(t.wins, 6),
      appearances: vector(t.appearances, 6),
      perfect: vector(t.perfect, 6),
      mp: vector(t.mp, 6),
      start: count(t.start),
      best: count(t.best),
      history: vector(t.history, Math.min(50, count(t.history?.length))),
    },
  };
}
// Ranked results are never accepted from a client. Only solo progress is portable.
export function createVault(root?: string) {
  const memory = new Map<string, Entry>();
  const pairing = new Map<string, { secret: string; until: number }>();
  const traffic = new Map<string, { n: number; until: number }>();
  function read(id: string) {
    if (!root) return memory.get(id);
    const file = join(root, 'solo-' + id + '.json');
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Entry) : undefined;
  }
  function write(id: string, entry: Entry) {
    if (!root) {
      if (memory.size >= 4096 && !memory.has(id)) throw Error('full');
      memory.set(id, entry);
      return;
    }
    const file = join(root, 'solo-' + id + '.json');
    writeFileSync(file + '.tmp', JSON.stringify(entry), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  }
  function handle(body: any, ip: string, now: number) {
    const action = body?.action;
    const key = ip + (action === 'claim' ? '/pair' : '/sync');
    if (traffic.size > 8192) for (const [k, v] of traffic) if (v.until <= now) traffic.delete(k);
    if (traffic.size > 16384 && !traffic.has(key)) return { error: '服务繁忙，请稍后再试' };
    const prev = traffic.get(key);
    const rate = prev && prev.until > now ? prev : { n: 0, until: now + 60000 };
    traffic.set(key, rate);
    if (++rate.n > (action === 'claim' ? 6 : 48)) return { error: '请求频繁，请稍后再试' };
    if (action === 'new') return { secret: randomBytes(32).toString('hex') };
    if (action === 'claim') {
      const pair = pairing.get(body.code);
      if (!pair || pair.until <= now) return { error: '连接码无效或已过期' };
      pairing.delete(body.code);
      return { secret: pair.secret };
    }
    const id = identify(body?.secret);
    if (!id) return { error: '请重新进入云存档' };
    const old = read(id),
      rev = old?.rev ?? 0;
    if (action === 'read') return { uid: id, rev, at: old?.at, save: old?.save };
    if (action === 'write') {
      if (!root && process.env.NODE_ENV === 'production') return { error: '云存档暂不可用' };
      if (body.rev !== rev) return { error: '云端进度已变更，请刷新后重试' };
      const next = { rev: rev + 1, at: now, save: clean(body.save) };
      write(id, next);
      return { rev: next.rev, at: now };
    }
    if (action === 'pair') {
      for (const [k, v] of pairing) if (v.until <= now || v.secret === body.secret) pairing.delete(k);
      if (pairing.size >= 2048) return { error: '请稍后再试' };
      let code: string;
      do {
        code = String(randomInt(1e11, 1e12));
      } while (pairing.has(code));
      pairing.set(code, { secret: body.secret, until: now + 180000 });
      return { code };
    }
    return { error: '不支持的存档操作' };
  }
  return (body: unknown, ip = 'local', now = Date.now()) => {
    try {
      return { profile: handle(body, ip, now) };
    } catch {
      return { profile: { error: '存档暂不可用，请稍后重试' } };
    }
  };
}
export const cloud = createVault(process.env.STATE_DIRECTORY);
