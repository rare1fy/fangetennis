import { readFileSync, writeFileSync } from 'node:fs';
const path = 'qa-output/m3/night4/late/',
  tag = process.argv[2] || 'after';
const { games, paths } = JSON.parse(readFileSync(path + tag + '.json', 'utf8'));
const round = (n) => Math.round(n * 10) / 10;
const add = (xs, fn) => xs.reduce((s, x) => s + fn(x), 0),
  wins = (xs) => add(xs, (x) => x.win);
const pct = (xs, k = 0.5) => xs.slice().sort((a, b) => a - b)[Math.max(0, Math.ceil(xs.length * k) - 1)];
const pick = (gs, mode, loss = 0) => gs.filter((g) => g.mode === mode && g.loss === loss);
function summarize(stage, tier) {
  const gs = games.filter((g) => (!stage || g.stage === stage) && g.tier === tier);
  const ps = paths.filter((g) => (!stage || g.stage === stage) && g.tier === tier).map((g) => g.path);
  const base = pick(gs, 'base'),
    loss = base.flatMap((g) => g.miss),
    active = base.flatMap((g) => g.every);
  const totals = ps.map((p) => add(p, (x) => x.seconds));
  const count = (fn) => loss.filter(fn).length;
  const reach = (idx) => ps.filter((p) => p.length > idx).length;
  const long = active.filter((t) => t >= 10).length;
  return {
    stage,
    tier,
    n: base.length,
    initial: wins(base),
    starter: wins(pick(gs, 'starter')),
    loan: wins(pick(gs, 'loan')),
    after3: wins(pick(gs, 'base', 3)),
    after5: wins(pick(gs, 'base', 5)),
    trial: wins(pick(gs, 'trial', 5)),
    lost: loss.length,
    wide: count((m) => m.issue === 'wide'),
    depth: count((m) => m.issue === 'depth'),
    trick: count((m) => m.issue === 'trick'),
    other: count((m) => m.issue === 'other'),
    lateralHint: count((m) => m.hint.includes('提前往')),
    fusion: count((m) => m.type === 'fusion' || m.type === 'united'),
    ultimate: count((m) => m.type === 'ultimate'),
    maxRounds: Math.max(...active),
    shortRate: round((100 * count((m) => m.turns < 10)) / (active.length - long)),
    longRate: round((100 * count((m) => m.turns >= 10)) / long),
    try2: reach(1),
    try3: reach(2),
    try4: reach(3),
    try5: reach(4),
    try6: reach(5),
    try7: reach(6),
    fail: ps.filter((p) => !p.at(-1).win).length,
    mins: round(pct(totals) / 60),
    p90min: round(pct(totals, 0.9) / 60),
    attempts: add(ps, (p) => p.length),
  };
}
const rows = [...new Set(games.map((g) => g.stage)), 0].flatMap((stage) =>
  [1, 0].map((tier) => summarize(stage, tier)),
);
writeFileSync(path + tag + '-stats.json', JSON.stringify(rows, null, 2));
console.table(
  rows.map(
    ({
      stage,
      tier,
      n,
      initial,
      starter,
      loan,
      after3,
      after5,
      trial,
      lost,
      wide,
      depth,
      trick,
      try4,
      try6,
      try7,
      mins,
      p90min,
    }) => ({
      stage,
      tier,
      n,
      initial,
      starter,
      loan,
      after3,
      after5,
      trial,
      lost,
      wide,
      depth,
      trick,
      try4,
      try6,
      try7,
      mins,
      p90min,
    }),
  ),
);
console.log(rows.slice(-2));
