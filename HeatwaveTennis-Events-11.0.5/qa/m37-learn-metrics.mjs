import { readFileSync, writeFileSync } from 'node:fs';
const out = 'qa-output/m3/night5/learn/',
  tag = process.argv[2] || 'after';
const { games, paths, returns, stages } = JSON.parse(readFileSync(out + tag + '.json', 'utf8'));
const sum = (a, f = (x) => x) => a.reduce((v, x) => v + f(x), 0);
const round = (x) => Math.round(x * 10) / 10;
const avg = (a, f) => round(sum(a, f) / a.length);
const pct = (a, p = 0.5) => a.slice().sort((x, y) => x - y)[Math.ceil(a.length * p) - 1];
const directions = ['left', 'right', 'short', 'deep', 'near', 'fake'];
const count = (a, f) => a.filter(f).length;
const latest = (g) => g.hero === (g.stage <= 3 ? 0 : g.stage <= 10 ? 1 : 2);
function stats(gs) {
  const lost = gs.flatMap((g) => g.misses),
    first = gs.flatMap((g) => g.misses.slice(0, 1)),
    points = gs.flatMap((g) => g.points);
  const wide = lost.filter((m) => m.type === 'left' || m.type === 'right');
  const finals = gs.filter((g) => !g.won).map((g) => g.misses.at(-1));
  const aligned = (m) => m.tip.includes(m.type === 'left' ? '左' : '右');
  const opposite = (m) => m.tip.includes(m.type === 'left' ? '右' : '左');
  return {
    n: gs.length,
    wins: count(gs, (g) => g.won),
    clean: count(gs, (g) => !g.score[1]),
    allStars: count(gs, (g) => g.earned === 7),
    perfect: count(gs, (g) => g.perfect),
    zero: count(gs, (g) => !g.score[0]),
    points: points.length,
    loss: lost.length,
    first: count(first, (m) => m.point === 1),
    firstDirection: Object.fromEntries(directions.map((k) => [k, count(first, (m) => m.type === k)])),
    seconds: avg(gs, (g) => g.seconds),
    drag: avg(gs, (g) => g.drag),
    status: Object.fromEntries(directions.map((k) => [k, count(lost, (m) => m.type === k)])),
    wrong: count(wide, opposite),
    correct: count(wide, aligned),
    wide: wide.length,
    missed: count(lost, (m) => m.missed),
    finalCenter: count(finals, (m) => m.tip.includes('早点回中')),
    finalSide: count(finals, (m) => m.type === 'left' || m.type === 'right'),
  };
}
const profiles = [...new Set(games.map((g) => g.profile))];
const rows = [],
  summary = [],
  sequences = [];
for (const profile of profiles) {
  const gs = games.filter((g) => g.profile === profile);
  for (const stage of [0, ...stages.map((_, i) => i + 1)]) {
    const data = gs.filter((g) => !stage || g.stage === stage);
    const current = data.filter((g) => latest(g) && !g.loss);
    rows.push({
      profile,
      stage,
      ...stats(current),
      after5: stats(data.filter((g) => g.loss === 5)),
      starter: stats(data.filter((g) => g.hero === 0 && !g.loss)),
    });
  }
  for (const [lo, hi] of [
    [1, 5],
    [6, 10],
    [11, 20],
    [1, 20],
  ]) {
    const data = gs.filter((g) => g.stage >= lo && g.stage <= hi);
    summary.push({
      profile,
      lo,
      hi,
      ...stats(data.filter((g) => latest(g) && !g.loss)),
      starter: stats(data.filter((g) => !g.hero && !g.loss)).wins,
      after5: stats(data.filter((g) => g.loss === 5)).wins,
    });
  }
  const grouped = paths.filter((g) => g.profile === profile);
  if (grouped.length) {
    const visits = returns.filter((g) => g.profile === profile);
    const seq = grouped.flatMap((s) => s.path);
    const firstLoss = grouped.map((s) => s.path.find((g) => !g.won)?.stage || null);
    const firstPoint = grouped.map((s) => s.path.find((g) => g.misses.length)?.stage || null);
    sequences.push({
      profile,
      n: grouped.length,
      games: seq.length,
      complete: grouped.filter((s) => s.cleared[1] === 10).length,
      maxRetry: Math.max(...seq.map((s) => s.loss)),
      firstLoss,
      firstPoint,
      stars: avg(grouped, (s) => sum(s.stars, (m) => m.toString(2).replaceAll('0', '').length)),
      visits: visits.length,
      stamps: count(visits, (v) => v.stamped),
      med: round(pct(grouped.map((s) => sum(s.path, (g) => g.seconds))) / 60),
      revisit: [1, 2, 3].map((hero) => count(visits, (v) => v.hero === hero && v.stamped)),
    });
  }
}
console.table(
  summary
    .filter((s) => s.hi !== 20 || s.lo === 1)
    .map(
      ({ profile, lo, hi, n, wins, clean, allStars, zero, loss, wide, correct, wrong, starter, after5 }) => ({
        profile,
        lo,
        hi,
        n,
        wins,
        clean,
        allStars,
        zero,
        loss,
        wide,
        correct,
        wrong,
        starter,
        after5,
      }),
    ),
);
console.log(sequences);
writeFileSync(out + tag + '-stats.json', JSON.stringify({ rows, summary, sequences }, null, 2));
