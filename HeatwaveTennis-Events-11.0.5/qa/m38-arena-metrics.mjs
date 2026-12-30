import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const root = 'qa-output/m3/night6/arena/';
const load = (name) => readFileSync(root + name + '.json', 'utf8');
const pct = (values, q) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return +sorted[Math.ceil(q * sorted.length) - 1].toFixed(1);
};
const report = {};
for (const n of [3, 6]) {
  const before = load('before' + n),
    after = load((process.argv[2] ?? 'after') + n);
  assert.equal(before === after, true, 'simulation changed at length ' + n);
  const { samples, misses, stage, wins, runs, games, clears } = JSON.parse(after);
  assert.equal(samples.length, games);
  const tiers = {};
  for (const [tier, name] of ['slow', 'normal', 'yaw'].entries()) {
    const bouts = samples.filter((s) => s.tier === tier);
    const byRun = new Map();
    for (const b of bouts) {
      const row = byRun.get(b.seed) ?? { games: 0, frames: 0, clear: false };
      assert.equal(b.game, ++row.games);
      row.frames += b.frames;
      row.clear = b.game === n && Boolean(b.win);
      byRun.set(b.seed, row);
    }
    const rounds = [...byRun.values()];
    const boutsSec = bouts.map((s) => s.frames / 30);
    const runSec = rounds.map((r) => r.frames / 30);
    const successful = rounds.filter((r) => r.clear).map((r) => r.frames / 30);
    const last = bouts.filter((b) => b.game === n);
    const finalMisses = misses.filter((s) => s.tier === tier && s.game === n);
    assert.equal(finalMisses.length, last.reduce((sum, b) => sum + b.conceded, 0));
    tiers[name] = {
      runs: rounds.length,
      bouts: bouts.length,
      finals: last.length,
      clears: successful.length,
      finalLossesAtTwo: last.filter((b) => !b.win && b.points === 2).length,
      finalMisses: finalMisses.length,
      finalWide: finalMisses.filter((m) => m.issue === 'wide').length,
      finalOrdinary: finalMisses.filter((m) => m.hit === 'normal').length,
      finalOpponents: Array.from({ length: 6 }, (_, i) => {
        const set = last.filter((s) => s.rival === i);
        return [set.filter((s) => s.win).length, set.length];
      }),
      boutMedianSec: pct(boutsSec, 0.5),
      boutP90Sec: pct(boutsSec, 0.9),
      runMedianSec: pct(runSec, 0.5),
      runP90Sec: pct(runSec, 0.9),
      clearedRunMedianSec: pct(successful, 0.5),
      movementChangesPerSec: pct(bouts.map((s) => (s.drags * 30) / s.frames), 0.5),
    };
  }
  assert.equal(Object.values(tiers).reduce((sum, t) => sum + t.runs, 0), runs);
  report[n] = { runs, games, clears, stage, wins, tiers };
  console.log(n, runs, games, clears);
  console.table(tiers);
}
report.ui = {};
for (const tag of ['before', 'pass1', 'pass2']) {
  const { screens, errors } = JSON.parse(load(tag + '/results'));
  assert.deepEqual(errors, []);
  assert(screens.every((s) => !s.offers));
  for (const h of [640, 800]) {
    const one = (key) => screens.find((s) => s.h === h && s.key === key);
    assert.equal(one('double').arena.phase, tag === 'before' ? 'playing' : 'ready');
    assert.deepEqual(one('ready').arena, one('back').arena);
    assert.deepEqual(one('entry').gear, one('next').gear);
    assert.equal(one('next').balls, 24);
    assert.equal(one('next').arena.champions, 2);
  }
  report.ui[tag] = { count: screens.length, errors };
}
writeFileSync(root + 'metrics.json', JSON.stringify(report, null, 2));
