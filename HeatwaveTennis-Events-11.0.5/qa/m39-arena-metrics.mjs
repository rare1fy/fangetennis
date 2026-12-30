import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const root = 'qa-output/m3/night7/arena/';
const tag = process.argv[2] ?? 'after';
const load = (tag) => readFileSync(root + tag + '.json', 'utf8');
const raw = load(tag);
if (tag === 'after') assert.equal(load('before') === raw, true);
const { controls, results } = JSON.parse(raw);
const slow = results.filter(r => r.trial === 'slow');
const bySeed = new Map(slow.map(r => [r.seed, r]));
assert.equal(bySeed.size, slow.length);
const stats = {};
for (const trial of Object.keys(controls)) {
  const rows = results.filter(r => r.trial === trial);
  assert.equal(rows.length, slow.length);
  let gained = 0, lost = 0;
  for (const row of rows) {
    const base = bySeed.get(row.seed);
    for (const key of ['hero', 'rival', 'week', 'event', 'cards']) assert.deepEqual(row[key], base[key]);
    if (row.won > base.won) gained++;
    if (row.won < base.won) lost++;
  }
  const sum = (key) => rows.reduce((n, row) => n + row[key], 0);
  const splits = (key) => Array.from({length:6}, (_, i) => {
    const group = rows.filter(r => r[key] % 6 === i);
    assert.equal(group.length * 6, rows.length);
    return group.reduce((n,r) => n + r.won, 0);
  });
  stats[trial] = {
    count: rows.length, wins: sum('won'), gained, lost, conceded: sum('conceded'), wide: sum('wide'),
    split: sum('split'), depth: sum('depth'), other: sum('other'), ordinary: sum('ordinary'),
    duration: +(sum('frames') / 30 / rows.length).toFixed(1),
    hero: splits('hero'), rival: splits('rival'), theme: splits('week'),
  };
}
console.table(Object.entries(stats).map(([name,{hero,rival,theme,...rest}])=>({name,...rest})));
writeFileSync(root + tag + '-metrics.json', JSON.stringify(stats, null, 2));
