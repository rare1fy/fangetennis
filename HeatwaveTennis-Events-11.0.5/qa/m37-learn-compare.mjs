import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = 'qa-output/m3/night5/learn/';
const read = (n) => JSON.parse(readFileSync(dir + n + '.json', 'utf8'));
const base = read('base'),
  after = read('after');
const plain = (v) => JSON.stringify(v, (key, value) => (key === 'tip' ? undefined : value));
for (const key of ['games', 'returns', 'paths', 'stages'])
  assert(plain(base[key]) === plain(after[key]), 'unexpected diff in ' + key);
const groups = {},
  latest = (g) => g.hero === (g.stage <= 3 ? 0 : g.stage <= 10 ? 1 : 2);
function summarize(set) {
  const loss = set.flatMap((g) => g.misses);
  const horizontal = loss.filter((m) => ['left', 'right'].includes(m.type));
  const depth = loss.filter((m) => ['short', 'deep'].includes(m.type));
  const split = loss.filter((m) => m.type === 'fake');
  const first = set.flatMap((g) => g.misses.slice(0, 1));
  const matches = (m) => m.tip.includes(m.type === 'left' ? '左' : '右');
  const opposite = (m) => m.tip.includes(m.type === 'left' ? '右' : '左');
  const hit = (m) => (m.type === 'short' ? /往上|往前|向前/.test(m.tip) : /往下|往后|向后/.test(m.tip));
  return {
    n: set.length,
    points: set.reduce((c, g) => c + g.points.length, 0),
    lost: loss.length,
    horiz: horizontal.length,
    correct: horizontal.filter(matches).length,
    wrong: horizontal.filter(opposite).length,
    depth: depth.length,
    zCorrect: depth.filter(hit).length,
    split: split.length,
    decoy: split.filter((m) => m.tip.includes('真球')).length,
    first: first.length,
    firstRing: first.filter((m) => m.tip.includes('圈')).length,
    firstPointLoss: first.filter((m) => m.point === 1).length,
  };
}
for (const tag of ['base', 'after']) {
  const src = tag === 'base' ? base : after;
  const fs = src.games.filter((g) => !g.loss && latest(g));
  const stat = {};
  for (const key of ['normal', 'slow', 'drift', 'flight', 'horizontal', 'idle'])
    stat[key] = summarize(fs.filter((g) => g.profile === key));
  stat.noIdle = summarize(fs.filter((g) => g.profile !== 'idle'));
  stat.early4 = summarize(fs.filter((g) => g.stage === 4 && g.profile === 'horizontal'));
  stat.early2 = summarize(fs.filter((g) => g.stage === 2 && g.profile === 'flight'));
  stat.all = summarize([...src.games, ...src.paths.flatMap((p) => p.path), ...src.returns]);
  groups[tag] = stat;
  console.table(stat);
}
groups.mid = summarize(after.mid);
console.log('21-60', groups.mid);
writeFileSync(dir + 'compare.json', JSON.stringify(groups, null, 2));
