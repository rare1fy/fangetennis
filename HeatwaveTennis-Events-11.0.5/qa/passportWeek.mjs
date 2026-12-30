// Deterministic fresh accounts. No changes to the live save or simulated win/claim flags.
import { buildSync } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const code = buildSync({
  stdin: {
    contents: `
  export {Match} from './src/core/match';
  export {prizeSteps,choices,claimRoute} from './src/core/passport';
  export {openIslandChest} from './src/core/islandTour';
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
});
const lib = { exports: {} };
new Function('module', 'require', code.outputFiles[0].text)(lib, createRequire(import.meta.url));
const { Match, prizeSteps, choices, claimRoute, openIslandChest } = lib.exports;
const n = Number(process.argv[2] || 32),
  cap = 6;
const configs = [
  ['steady', 0.34, 1.12],
  ['casual', 0.66, 1.6],
  ['slow', 0.78, 1.9],
  ['hesitant', 0.88, 2.1],
  ['late', 1, 2.4],
];
const out = 'qa-output/m3/passport';
mkdirSync(out, { recursive: true });
const week = (g) => prizeSteps(g.islands, 'week');
function run(profile, seed) {
  const [name, reaction, error] = profile;
  const mem = new Map(),
    store = { readStore: (key) => mem.get(key) ?? null, writeStore: (key, v) => mem.set(key, v) };
  let random = seed;
  Math.random = () => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 4294967296;
  const days = [];
  for (let d = 0; d < 7; d++) {
    Date.now = () => Date.UTC(2026, 10, 1 + d, 4);
    const g = new Match(store);
    g.home();
    while (g.islands.boxes.length) assert.ok(openIslandChest(g, 0).length);
    const row = week(g)[d],
      day = { day: d + 1, task: row.task, games: [], rewards: [], success: false };
    assert.ok(row.open && !row.taken);
    for (let j = 0; j < cap; j++) {
      const slot = g.islands.cleared.reduce((a, b) => a + b, 0);
      g.beginActivity('island', slot, false, g.islands.boxes.length === 4);
      assert.equal(g.mode, 'play');
      for (let step = 0; step < 60 * 190 && g.mode === 'play'; step++) {
        const b = g.ball,
          read = g.phase === 'live' && !b.hidden && !b.split && !b.to && b.age > reaction;
        const x = (read ? b.tx + Math.sin(g.round * 9 + step * 0.01 + seed) * error : 0) - g.x;
        const z = (read ? b.tz + 0.64 : 8) - g.z,
          m = Math.max(0.45, Math.hypot(x, z));
        g.frame(1 / 60, x / m, z / m);
      }
      assert.equal(g.mode, 'end');
      const { perfect, longest, ult } = g.stat;
      day.games.push({ slot: slot + 1, score: [...g.score], perfect, longest, ult, value: week(g)[d].value });
      g.home();
      for (const r of week(g).filter((x) => x.ready && !x.taken)) {
        const ids = choices(g, r)[0] || [];
        assert.ok(claimRoute(g, 'week', r.id, ids[0] ?? -1));
        assert.equal(claimRoute(g, 'week', r.id, ids[0] ?? -1), false);
        day.rewards.push({ id: r.id, ids });
        for (const id of ids) g.equipItem(id);
      }
      if (week(g)[d].taken) {
        day.success = true;
        break;
      }
    }
    days.push(day);
  }
  const final = week(new Match(store)).map((r) => r.taken);
  return { name, seed, days, final };
}
const all = [],
  summary = [];
for (const config of configs) {
  const users = Array.from({ length: n }, (_, i) => run(config, 70983 + i * 61));
  const games = users.flatMap((u) => u.days.flatMap((d) => d.games));
  console.log(
    config[0],
    games.length,
    'games',
    Math.round((100 * games.filter((g) => g.score[0] > g.score[1]).length) / games.length) + '% wins',
  );
  const rows = users[0].days.map(({ day, task }, i) => {
    const days = users.map((u) => u.days[i]),
      tries = days.map((d) => (d.success ? d.games.length : cap + 1)).sort((a, b) => a - b);
    const quant = (q) => (tries[Math.ceil(q * n) - 1] > cap ? '>' + cap : tries[Math.ceil(q * n) - 1]);
    return {
      day,
      task,
      p50: quant(0.5),
      p90: quant(0.9),
      by3: tries.filter((x) => x <= 3).length,
      by6: tries.filter((x) => x <= cap).length,
      byEnd: users.filter((u) => u.final[i]).length,
    };
  });
  const full = users.filter((u) => u.final.every(Boolean)).length;
  console.table(rows);
  console.log('Fully claimed', full, '/', n);
  summary.push({
    config,
    n,
    cap,
    games: games.length,
    wins: games.filter((g) => g.score[0] > g.score[1]).length,
    full,
    rows,
  });
  all.push({ config, users });
}
writeFileSync(out + '/summary.json', JSON.stringify(summary, null, 2));
writeFileSync(out + '/week.json', JSON.stringify(all, null, 2));
