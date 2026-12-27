import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Competitor {
  uid: string;
  id: number;
}
interface Standing extends Competitor {
  score: number;
  wins: number;
  losses: number;
}
interface Season {
  season: number;
  day: number;
  players: Standing[];
  pairs: Record<string, number>;
}

const dayMs = 86400000;
const seasonMs = dayMs * 28;
// A new season starts at midnight in China. Every host uses the same
// epoch, including a freshly provisioned host that has no matches yet.
const epoch = Date.UTC(2026, 11, 20, 16);
const initial = ({ uid, id }: Competitor): Standing => ({ uid, id, score: 1000, wins: 0, losses: 0 });
const order = (a: Standing, b: Standing) =>
  b.score - a.score || b.wins - a.wins || a.losses - b.losses || a.uid.localeCompare(b.uid);

// The room process is the only writer. Both records and their daily pairing
// counter share one atomic replacement so a partial result cannot be read.
export function createLadder(directory?: string) {
  const file = directory && join(directory, 'ladder.json');
  let data: Season;
  if (file && existsSync(file)) {
    data = JSON.parse(readFileSync(file, 'utf8'));
    if (!Number.isSafeInteger(data?.season) || !Array.isArray(data.players) || !data.pairs)
      throw Error('Invalid ranked standings');
  }
  function current(now: number) {
    const season = 1 + Math.max(0, Math.floor((now - epoch) / seasonMs));
    const day = Math.floor((now - epoch) / dayMs);
    if (data?.season !== season) data = { season, day, players: [], pairs: {} };
    if (data.day !== day) data = { ...data, day, pairs: {} };
    return data;
  }
  function row(p: Competitor, season: Season) {
    const idx = season.players.findIndex((r) => r.uid === p.uid);
    return { ...(season.players[idx] ?? initial(p)), rank: idx + 1 };
  }
  function board(p: Competitor, now = Date.now()) {
    const season = current(now);
    return {
      season: season.season,
      endsAt: epoch + season.season * seasonMs,
      me: row(p, season),
      rows: season.players.slice(0, 20).map((r, i) => ({ ...r, rank: i + 1 })),
    };
  }
  function settle(
    players: Competitor[],
    winner: number,
    forfeit: boolean,
    played: boolean,
    now = Date.now(),
  ) {
    if (players.length !== 2 || players[0].uid === players[1].uid || !(winner === 0 || winner === 1))
      throw Error('Invalid ranked pairing');
    const season = current(now);
    const pair = players
      .map((p) => p.uid)
      .sort()
      .join('/');
    const count = season.pairs[pair] ?? 0;
    const before = players.map((p) => row(p, season));
    const result = (next: Season, reason: string) =>
      players.map((p, i) => {
        const standing = row(p, next);
        return { ...standing, delta: standing.score - before[i].score, reason };
      });
    if (count >= 3) return result(season, '同一对手今天已计满三场');
    if (!played && !forfeit) return result(season, '缺少有效操作，本局不计分');
    const gap = before[winner].score - before[1 - winner].score;
    const step = Math.max(4, Math.round(40 / (1 + 10 ** (gap / 400))));
    // Keep forfeits at the original stake, including zero gain for a walkover.
    // A normal completed match gives a modest win bonus and a gentler loss.
    const gain = !played ? 0 : forfeit ? step : step + 6;
    const cost = forfeit ? step : Math.round(step * 0.6);
    const updated = players.map(({ uid, id }, i) => {
      const { score, wins, losses } = before[i];
      const win = i === winner;
      return {
        uid,
        id,
        score: Math.max(0, score + (win ? gain : -cost)),
        wins: wins + Number(win),
        losses: losses + Number(!win),
      };
    });
    const others = season.players.filter((r) => !players.some((p) => p.uid === r.uid));
    const next = {
      ...season,
      players: [...others, ...updated].sort(order),
      pairs: { ...season.pairs, [pair]: count + 1 },
    };
    if (file) {
      writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
      renameSync(file + '.tmp', file);
    }
    data = next;
    return result(next, forfeit ? (played ? '离场判负' : '离场判负，未有效交手胜方不加分') : '');
  }
  return { board, settle };
}
export type LadderResult = ReturnType<ReturnType<typeof createLadder>['settle']>;
