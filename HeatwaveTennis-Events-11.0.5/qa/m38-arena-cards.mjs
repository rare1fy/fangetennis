import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = 'qa-output/m3/night6/arena/';
const load = (file) => JSON.parse(readFileSync(root + file + '.json', 'utf8'));
const base = load('after6');
const openers = (d) => d.samples.filter((s) => s.game === 1).map(({wallet, ...rest}) => rest);
const wins = (d) => new Set(d.samples.filter((s) => s.game === 6 && s.win).map((s) => s.seed));
const original = wins(base);
function compare(file) {
  const data = load(file);
  assert.equal(data.runs, 216);
  assert.deepEqual(openers(data), openers(base));
  const final = data.samples.filter((s) => s.game === 6);
  const set = wins(data);
  const stats = (tier) => {
    const rows = final.filter((s) => s.tier === tier);
    return rows.filter((s) => s.win).length + '/' + rows.length;
  };
  return {
    file,
    offered: data.offered ?? 0,
    changed: data.changed ?? 0,
    finalists: final.length,
    champions: set.size,
    gained: [...set].filter((seed) => !original.has(seed)).length,
    lost: [...original].filter((seed) => !set.has(seed)).length,
    normal: stats(1),
    slow: stats(0),
    yaw: stats(2),
    finalWide: data.misses.filter((m) => m.game === 6 && m.issue === 'wide').length,
    finalMisses: data.misses.filter((m) => m.game === 6).length,
  };
}
const rows = [compare('after6'), compare('mobility6')];
if (process.argv[2] === 'all') {
  for (let i = 0; i < 12; i++) rows.push(compare('card-' + i));
}
console.table(rows);
writeFileSync(root + 'card-metrics.json', JSON.stringify(rows, null, 2));
