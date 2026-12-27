// Build both snapshots with esbuild --bundle --platform=node. Run one process per snapshot.
import { Match } from '../src/core/match';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const output = process.argv[2];
const losses = Number(process.argv[3] || 0);
const sample = process.argv[4] || 'full';
const repeats = Number(process.argv[5] || 1);
assert(
  output && Number.isInteger(losses) && losses >= 0 && ['full', 'quick', 'boss', 'solo'].includes(sample),
);
const rng = (seed: number) => () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
// The final three profiles retain the original tour-balance.ts controls.
const levels = [
  [0.62, 0.48, 1.55, 1.14],
  [0.74, 0.38, 1.24, 0.94],
  [0.85, 0.285, 0.78, 0.64],
  [0.96, 0.195, 0.42, 0.32],
];
function match(slot: number, hero: number, level: number, repeat: number) {
  const seed = 4100001 + 139 * ((repeat * 100 + slot) * 6 + hero);
  Math.random = rng(seed);
  const control = rng(seed + 13291);
  const [speed, reaction, width, length] = levels[level];
  const g = new Match();
  g.hero = hero;
  if (sample === 'solo') {
    g.guided = true;
    g.selectedDifficulty = slot % 3;
    g.selectedTarget = [5, 7, 11][Math.floor(slot / 3)];
    g.startSolo();
    assert(!g.tourAI);
  } else {
    g.islands.cleared.fill(10);
    g.islands.cleared[Math.floor(slot / 10)] = slot % 10;
    g.islands.losses[slot] = losses;
    g.gear.slots[0] = [-1, -1, -1];
    g.gear.slots[hero] = [0, 1, 2];
    g.beginActivity('island', slot);
    assert(g.tourAI);
  }
  let returns = 0,
    perfect = 0,
    saves = 0,
    both = 0,
    casts = 0,
    frames = 0;
  const fire = g.fire.bind(g);
  g.fire = (who, quality, offset, serve = false) => {
    if (!serve) {
      both++;
      if (who) {
        returns++;
        if (quality === 2) perfect++;
        if (g.dive[1] === g.time) saves++;
      }
    }
    fire(who, quality, offset, serve);
    if (!who && g.ball.combo) casts++;
  };
  let previous: typeof g.ball,
    error = 0,
    depth = 0,
    delay = 0,
    wrong = false;
  for (; g.mode !== 'end' && frames < 26000; frames++) {
    const p = g.ball;
    if (p !== previous) {
      previous = p;
      error = (control() * 2 - 1) * width;
      depth = (control() * 2 - 1) * length;
      delay = reaction + 0.1 * (control() - 0.5);
      wrong = control() < 0.5;
    }
    const follow = p.to === 0 && p.age > delay && !p.hidden;
    const x = follow ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx)) + error : 0;
    const z = follow ? Math.abs(p.tz) + depth : 7.6;
    const dx = x - g.x,
      dz = z - g.z;
    g.frame(
      0.05,
      Math.abs(dx) < 0.52 ? 0 : Math.sign(dx) * speed,
      Math.abs(dz) < 0.54 ? 0 : Math.sign(dz) * speed,
    );
    assert(Number.isFinite(g.x + g.ai + g.z + g.aiZ));
  }
  assert.equal(g.mode, 'end', String(seed));
  return [
    slot + 1,
    hero,
    level,
    seed,
    +(g.score[0] > g.score[1]),
    ...g.score,
    returns,
    perfect,
    saves,
    both,
    casts,
    frames,
    Math.round((g.tourAI?.reaction ?? 0) * 1000),
  ];
}
const rows: number[][] = [];
const original = Math.random;
for (let repeat = 0; repeat < repeats; repeat++) {
  for (let slot = 0; slot < (sample === 'solo' ? 9 : 100); slot++) {
    if (sample === 'quick' && ![1, 4, 8, 9].includes(slot % 10)) continue;
    if (sample === 'boss' && slot % 10 !== 9) continue;
    for (let hero = 0; hero < 6; hero++) {
      if (sample === 'quick' && (slot + hero) % 2) continue;
      for (let level = 0; level < levels.length; level++) rows.push(match(slot, hero, level, repeat));
    }
  }
}
Math.random = original;
writeFileSync(
  output,
  [
    'stage,hero,level,seed,win,player,cpu,returns,perfect,saves,both,casts,frames,reactionMs',
    ...rows.map((row) => row.join(',')),
  ].join('\n') + '\n',
);
console.log(output, rows.length);
for (let gym = 0; gym < (sample === 'solo' ? 1 : 10); gym++) {
  const sampleRows = rows.filter((r) => Math.floor((r[0] - 1) / 10) === gym);
  const sum = (j: number) => sampleRows.reduce((n, r) => n + r[j], 0);
  console.log(
    gym + 1,
    levels
      .map((_, i) => {
        const group = sampleRows.filter((r) => r[2] === i);
        return ((100 * group.filter((r) => r[4]).length) / group.length).toFixed(1);
      })
      .join(' '),
    'perfect',
    ((100 * sum(8)) / sum(7)).toFixed(1),
    'rally',
    (sum(10) / (sum(5) + sum(6))).toFixed(2),
  );
}
