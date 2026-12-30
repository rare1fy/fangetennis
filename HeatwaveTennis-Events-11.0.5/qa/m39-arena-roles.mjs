import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const root = 'qa-output/m3/night7/arena/';
const file = process.argv[2] ?? 'paired';
const { results } = JSON.parse(readFileSync(root + file + '.json', 'utf8'));
if (file !== 'paired') {
  const baseline = JSON.parse(readFileSync(root + 'paired.json', 'utf8')).results;
  assert.equal(results.length, baseline.length);
  for (const [i, row] of results.entries())
    for (const key of ['trial', 'cards', 'hero', 'rival', 'serial', 'event', 'week', 'seed'])
      assert.deepEqual(row[key], baseline[i][key]);
}
const report = {};
for (const mode of ['normal', 'slow', 'earlier']) {
  const rows = results.filter(r => r.trial === mode);
  const grouped = new Map();
  for (const row of rows) {
    const group = grouped.get(row.seed) ?? [];
    if (group.length) {
      for (const key of ['cards', 'rival', 'serial', 'event', 'week'])
        assert.deepEqual(row[key], group[0][key]);
    }
    assert.equal(group.length, row.hero);
    group.push(row);
    grouped.set(row.seed, group);
  }
  assert([...grouped.values()].every(g => g.length === 6));
  const summary = {};
  for (const [hero,name] of ['赤焰','雷影','霜月','风铃','夜瞳','星璃'].entries()) {
    const sub = rows.filter(r => r.hero === hero);
    const sum = (key) => sub.reduce((n,r) => n + r[key],0);
    const vsRed = sub.map(r => r.won - grouped.get(r.seed)[0].won);
    summary[name] = {
      count: sub.length, wins: sum('won'), gained: vsRed.filter(d=>d===1).length,
      lost: vsRed.filter(d=>d===-1).length, conceded: sum('conceded'), wide: sum('wide'),
      split: sum('split'), ordinary: sum('ordinary'), scored: sum('scored'),
      duration: +(sum('frames') / 30 / sub.length).toFixed(1),
    };
  }
  report[mode] = summary;
  console.log(mode);
  console.table(summary);
}
writeFileSync(root + (file === 'paired' ? 'role' : file) + '-metrics.json', JSON.stringify(report, null, 2));
