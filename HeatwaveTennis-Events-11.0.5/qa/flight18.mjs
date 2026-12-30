// Reproducible, paired skill samples. Optionally pass a previous Match CJS bundle.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const dir = 'qa-output/m3/ice18';
await mkdir(dir, { recursive: true });
await build({
  entryPoints: ['src/core/match.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: dir + '/current.cjs',
});
const require = createRequire(import.meta.url);
function stages(file) {
  const { Match } = require(resolve(file));
  const rows = [];
  for (let slot = 0; slot < 100; slot++) {
    let seed = slot + 73419;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const g = new Match();
    g.home();
    for (let i = 0; i < 10; i++) g.islands.cleared[i] = Math.min(10, Math.max(0, slot - i * 10));
    g.hero = slot % 6;
    g.islands.m1.introSeen = true;
    g.beginActivity('island', slot);
    assert.equal(g.activitySlot, slot);
    assert.equal(g.mode, 'play');
    const beats = [];
    let previous, last;
    for (let step = 0; step < 60 * 40; step++) {
      const b = g.ball;
      const read = g.phase === 'live' && !b.hidden && !b.split && !b.to;
      const x = (read ? b.tx : 0) - g.x,
        z = (read ? b.tz : 8) - g.z;
      const n = Math.max(0.45, Math.hypot(x, z));
      g.frame(1 / 60, x / n, z / n);
      if (g.phase === 'point' || g.mode !== 'play') break;
      if (g.phase !== 'live') continue;
      assert.ok(Number.isFinite(g.ball.h + g.ball.z + g.ball.x + g.ai + g.x));
      if (previous !== g.ball) {
        if (last != null) beats.push((step - last) / 60);
        previous = g.ball;
        last = step;
      }
    }
    assert.ok(last != null);
    rows.push({ slot, event: g.eventId, beats });
  }
  const gaps = rows.flatMap((d) => d.beats).sort((a, b) => a - b);
  console.log(
    '100 opening rallies, intervals',
    gaps.length,
    'p05/50/95',
    ...[0.05, 0.5, 0.95].map((q) => gaps[Math.floor(q * gaps.length)].toFixed(3)),
  );
  return rows;
}
function audit(file) {
  const { Match } = require(resolve(file));
  const data = [];
  for (let event = -1; event < 13; event++)
    for (let side = 0; side <= 1; side++)
      for (let id = 0; id < 6; id++)
        for (let type = -5; type < 12; type++) {
          if (type >= 0 && type % 6 === id) continue;
          let seed = 32411 + event * 100 + id * 12 + type;
          Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
          const g = new Match();
          g.home();
          g.roomEngine(side ? [0, id] : [id, 0], 0);
          const united = type >= 6 || type === -1,
            z = type === -3 ? 4 : 9,
            sgn = side ? -1 : 1;
          Object.assign(g, {
            phase: 'live',
            time: 6,
            secondInput: [0, 0],
            eventId: event,
            x: 0,
            ai: 0,
            z,
            aiZ: z,
          });
          g.ball = {
            x: 0,
            tx: 0,
            tz: z * sgn,
            z: z * sgn,
            h: 1.2,
            speed: 17,
            finisher: -1,
            element: -1,
            to: side,
          };
          g.hits[side] = type === -4 ? 2 : 1;
          g.growth[side].perfect = 1;
          if (type >= 0) Object.assign(g.growth[side], { level: united ? 2 : 1, perks: [type % 6], meter: 2 });
          g.energy[side] = united ? 4 : 0;
          g.fire(side, type >= -2 ? 2 : 1, 0.2);
          const b = g.ball;
          if (type >= 0) assert.equal(b.combo, '' + id + (type % 6));
          const away = -Math.sign(b.tx || 1) * 7;
          if (side) g.x = away;
          else g.ai = away;
          const curve = [];
          const dt = 1 / 240;
          let step = 0,
            start = 0,
            prev = 0,
            peak = 0,
            dip = 0,
            jerk = 0,
            touch = 0,
            speedIn = 0,
            speedOut = 0,
            lastZ = b.z;
          while (step++ < 800) {
            let old = b.z;
            g.time += dt;
            g.advance(dt, 0, 0);
            assert.ok(Number.isFinite(b.h + b.x + b.z));
            if (!b.bounced && step % 4 === 1)
              curve.push([+(((old - b.z) * sgn) / dt).toFixed(3), +b.h.toFixed(3), +b.x.toFixed(3)]);
            if (b.bounced) {
              if (!touch) {
                touch = step;
                lastZ = b.z;
                assert.ok(Math.hypot(b.x - b.tx, b.z - b.tz) < 0.001);
              }
              if (step - touch === 12) {
                speedOut = Math.abs(lastZ - b.z) / 0.05;
                break;
              }
            } else if (b.finisher !== 1) {
              const v = ((old - b.z) * sgn) / dt;
              if (step === 1) start = v;
              if (step > 1) {
                dip = Math.max(dip, prev - v);
                jerk = Math.max(jerk, Math.abs(v - prev));
              }
              peak = Math.max(peak, v);
              prev = v;
              speedIn = v;
            }
          }
          assert.ok(touch);
          data.push({
            curve,
            event,
            side,
            id,
            type,
            skill: b.skill,
            combo: b.combo,
            ult: b.finisher,
            drop: b.drop,
            start,
            peak,
            dip,
            jerk,
            speedIn,
            speedOut,
            time: touch * dt,
          });
        }
  const normal = data.filter((d) => d.ult !== 1);
  const stats = (k, rows = normal) => {
    const a = rows.map((r) => r[k]).sort((a, b) => a - b);
    return [0, 0.05, 0.5, 0.95, 1].map((x) => +a[Math.floor(x * (a.length - 1))].toFixed(4));
  };
  console.log(file, data.length, normal.length, {
    start: stats('start'),
    stepDelta: stats('jerk'),
    drops: normal.filter((d) => d.dip > 0.001).length,
    in: stats('speedIn'),
    out: stats('speedOut'),
    time: stats('time', data),
  });
  return data;
}
const rand = Math.random;
try {
  const old = process.argv[2] ? audit(process.argv[2]) : null;
  const beforeStages = old ? stages(process.argv[2]) : null;
  const afterStages = stages(dir + '/current.cjs');
  const now = audit(dir + '/current.cjs');
  if (old)
    console.log(
      'timing differences > 1 step',
      now.filter((d, i) => Math.abs(d.time - old[i].time) > 0.0042).length,
    );
  if (old) {
    const g = new (require(resolve(dir + '/current.cjs')).Match)();
    const figures = now.map((n, i) => {
      const label =
        n.type < 0
          ? n.type === -5
            ? '普通回击'
            : n.ult >= 0
              ? '大招 · ' + g.ult[n.id][0]
              : g.upgrades[n.skill][0]
          : (n.type >= 6 ? '合体' : '融合') +
            ' · ' +
            g.names[n.type % 6] +
            ' / ' +
            g.pairs[n.combo][+(n.type >= 6)];
      const rows = [old[i], n].map((d) => [Math.round(d.time * 1000), +d.speedOut.toFixed(2), d.curve]);
      return [n.event, n.side, n.id, n.type, label, n.ult === 1, ...rows];
    });
    const { readFile } = await import('node:fs/promises');
    const html = await readFile(new URL('./flight18.html', import.meta.url), 'utf8');
    await writeFile(
      dir + '/compare.html',
      html.replace('/*DATA*/', JSON.stringify([g.names, ['标准球场', ...g.events.map((e) => e[0])], figures])),
    );
  }
  await writeFile(dir + '/audit.json', JSON.stringify({ old, now, beforeStages, afterStages }));
} finally {
  Math.random = rand;
}
