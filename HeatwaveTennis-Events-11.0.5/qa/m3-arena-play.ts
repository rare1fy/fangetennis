// Bundle with esbuild for Node. No preset scores or in-flight state changes.
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Match } from '../src/core/match';
import { arenaSlot, choices, nextArena, pickCard, retire, weekEnds } from '../src/core/m3Arena';

const rng = (seed: number) => () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const originalDate = Date.now, random = Math.random;
const samples: Array<Record<string, number>> = [];
const misses: Record<string, number | string>[] = [];
const size = Number(process.argv[3] ?? 6);
assert([3, 6].includes(size));
const label = process.argv[4] || 'simulation';
const stage = Array<number>(size).fill(0), wins = stage.slice();
const rounds = Number(process.argv[2] ?? 4);
const seedOffset = Number(process.argv[5] ?? 0);
try {
  for (let week = 2970; week < 2976; week++) {
    Date.now = () => weekEnds(week) - 86400000;
    // The sixth recruit is still locked in an ordinary third-island save.
    for (let hero = 0; hero < (size === 3 ? 5 : 6); hero++) {
      const g = new Match();
      g.hero = hero;
      g.islands.cleared.fill(10, 0, size);
      for (let i = 0; i < rounds; i++) {
        const seed = week * 11807 + hero * 109 + (i + seedOffset) * 9379;
        const tier = i % 3, speed = [.76, .86, .96][tier];
        Math.random = rng(seed);
        const rand = rng(seed + 722);
        for (let n = 0; n < size; n++) {
          g.beginActivity('arena', arenaSlot(nextArena(g)));
          assert.equal(g.mode, 'play');
          assert.equal(g.arena.skills.length, n);
          let prev = g.ball, delay = 0.225, error = 0, depth = 0, frames = 0;
          let bounce: { x: number; z: number; age: number; reach: number } | undefined;
          const won = g.won.bind(g);
          g.won = (side: number) => {
            if (side && g.phase === 'live') {
              const p = g.ball;
              const b = bounce ?? { x: g.x, z: g.z, age: p.touchAge, reach: g.contactZone().reach };
              const x = Math.abs(b.x - p.tx), z = Math.abs(b.z - p.tz);
              const lane = x > b.reach;
              const issue = p.fakeTarget != null || p.dest ? 'split' : lane && x >= z ? 'wide' :
                z > 1 ? b.z > p.tz ? 'short' : 'deep' : 'timing';
              misses.push({ seed, tier, week, hero, game: n + 1, rival: g.opponent(),
                event: g.eventId, deciding: Number(g.score[1] === 2), issue,
                hit: p.combo ? 'fusion' : p.finisher >= 0 ? 'ultimate' : 'normal',
                ms: Math.round(b.age * 1000), lateral: +x.toFixed(2), depth: +z.toFixed(2), rally: g.turns });
            }
            won(side);
          };
          while (g.mode === 'play' && frames++ < 16000) {
            const p = g.ball;
            if (p !== prev) {
              prev = p;
              bounce = undefined;
              delay = [.38, .285, .195][tier] + .1 * (rand() - .5);
              error = (rand() * 2 - 1) * [1.24, .78, .42][tier];
              depth = (rand() * 2 - 1) * [.94, .64, .32][tier];
            }
            if (!p.to && p.bounced && !bounce)
              bounce = { x: g.x, z: g.z, age: p.touchAge, reach: g.contactZone().reach };
            const see = !p.to && !p.hidden && p.age > delay;
            const x = (see ? (p.forecast ?? p.tx) + error : 0) - g.x;
            const z = (see ? Math.abs(p.tz) + depth : 8.2) - g.z;
            const d = Math.max(.53, Math.hypot(x, z));
            g.frame(1 / 30, speed * x / d, speed * z / d);
            assert(Number.isFinite(g.x + g.z + g.ai + g.ball.x + g.ball.z));
          }
          assert.equal(g.mode, 'end');
          g.won = won;
          assert(g.islands.m1.balls <= 24);
          assert(g.islands.offers.used === 0);
          assert(!g.arena);
          const win = Number(!g.lastWin);
          samples.push({ seed, tier, week, hero, game: n + 1, event: g.eventId, rival: g.opponent(),
            frames, points: g.score[0], conceded: g.score[1], win, wallet: g.islands.m1.balls });
          stage[n]++;
          wins[n] += win;
          g.home();
          const a = g.islands.arena;
          if (!win) {
            assert(retire(g, a));
            break;
          }
          if (n + 1 < size) assert(pickCard(g, a, choices(a)[Math.floor(rand() * 3)]));
          else assert.equal(a.phase, 'won');
        }
      }
    }
  }
} finally {
  Date.now = originalDate;
  Math.random = random;
}
const output = 'qa-output/m3/arena';
mkdirSync(output, { recursive: true });
const result = { runs: stage[0], games: samples.length, stage, wins, clears: wins[size - 1] };
writeFileSync(output + '/' + label + '.json', JSON.stringify({ ...result, samples, misses }));
console.log(result);
for (let tier = 0; tier < 3; tier++) {
  console.log(tier, stage.map((_, i) => {
    const games = samples.filter(s => s.game === i + 1 && s.tier === tier);
    return games.filter(s => s.win).length + '/' + games.length;
  }));
}
