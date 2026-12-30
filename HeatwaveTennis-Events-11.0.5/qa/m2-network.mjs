// Start the loopback release server before running this test. No public matchmaking.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { build } from 'esbuild';
import WebSocket from 'ws';

const out = 'qa-output/m2';
await mkdir(out, { recursive: true });
const base = { bundle: true, platform: 'node', format: 'cjs', logLevel: 'silent' };
const ref = '698baa4:HeatwaveTennis-Events-11.0.5/src/net/prediction.ts';
await build({
  ...base,
  stdin: { contents: execFileSync('git', ['show', ref], { encoding: 'utf8' }), resolveDir: resolve('src/net'), loader: 'ts' },
  outfile: out + '/old.cjs',
});
await build({
  ...base,
  stdin: {
    contents: "export {Match} from './src/core/match';export {createPrediction} from './src/net/prediction'",
    resolveDir: process.cwd(), loader: 'ts',
  },
  outfile: out + '/current.cjs',
});
const before = (await import('../qa-output/m2/old.cjs')).default;
const { Match, createPrediction } = (await import('../qa-output/m2/current.cjs')).default;
const frames = [[], []], sockets = [], timers = [];
try {
  let code;
  for (let i = 0; i < 2; i++) {
    const ws = new WebSocket('ws://127.0.0.1:8787/room');
    sockets.push(ws);
    await once(ws, 'open', { signal: AbortSignal.timeout(5000) });
    ws.on('message', buf => {
      const q = JSON.parse(buf.toString());
      if (q.frame) frames[i].push({ at: performance.now(), q });
    });
    ws.send(JSON.stringify({ op: i ? 'join' : 'create', id: i, code }));
    const msg = JSON.parse((await once(ws, 'message', { signal: AbortSignal.timeout(5000) }))[0].toString());
    if (!i) { code = msg.code; assert.ok(code); }
    let seq = 0;
    timers.push(setInterval(() => {
      const p = frames[i].at(-1)?.q;
      let dx = 0, dz = 0;
      if (p?.phase === 'live' && p.time < 10) {
        dx = (p.ball.to ? 0 : p.ball.tx) - p.x;
        dz = (p.ball.to ? 9 : p.ball.tz) - p.z;
      }
      const d = Math.max(.5, Math.hypot(dx, dz));
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ op: 'input', seq: ++seq, move: [dx/d, dz/d] }));
    }, 40));
  }
  await wait(17500);
} finally {
  timers.forEach(clearInterval);
  sockets.forEach(s => s.close());
}
const a = frames[0];
const other = new Map(frames[1].map(o => [o.q.frame, o.q]));
let mirrored = 0;
for (const { q } of a) {
  if (!other.has(q.frame)) continue;
  assert.deepEqual(other.get(q.frame).score, q.score.slice().reverse());
  mirrored++;
}
assert.ok(mirrored > 200 && a.at(-1).q.score.some(Boolean));
for (const side of frames) assert.ok(side.some(o => Math.abs(o.q.x) > .1 || Math.abs(o.q.z - side[0].q.z) > .1));
const round = n => Math.round(n * 100) / 100;
const gaps = a.slice(1).map(({at},i) => at - a[i].at).sort((x,y) => x-y);

// Replay exactly the same server trace on a 60 Hz display clock. Compare
// the position supplied to the overlay, excluding hitstop and shot changes.
function replay(old, jitter) {
  let until = 0;
  const stream = a.map(({at,q},i) => ({
    at: until = Math.max(until, at + (jitter ? 45 + Math.sin(i * 31.9) * 14 + (i % 21 === 0 ? 42 : 0) : 0)),
    q: structuredClone(q),
  }));
  const c = new Match(), r = old ? before.createPrediction() : createPrediction();
  c.net = true;
  const s = {started:false, done:false};
  let prev, i = 0, live = 0, stationary = 0, lag = 0;
  for (let t = stream[0].at; t < stream.at(-1).at; t += 1000/60) {
    while (i < stream.length && stream[i].at <= t) {
      const { q, at } = stream[i++];
      c.receiveLan(q, s);
      r.receive(c, q.frame, at);
    }
    const v = r.sample(c, 0, 0, t);
    const { x, z, h } = old ? c.ball : v.ball;
    if (prev && v.phase === 'live' && prev.phase === 'live' && v.turns === prev.turns && !v.hitstop && !prev.hitstop) {
      live++;
      if (prev.x === x && prev.z === z && prev.h === h) stationary++;
      lag += 1000 * (c.time - v.time);
    }
    prev = { x, z, h, phase:v.phase, turns:v.turns, hitstop:v.hitstop };
  }
  assert.ok(live > 100);
  return { live, stationary, repeatedPercent:round(stationary * 100 / live), meanViewBehindLatestMs:round(lag/live) };
}
const report = {
  packets:frames.map(f => f.length), mirrored, score:a.at(-1).q.score,
  maxTurns:Math.max(...a.map(f => f.q.turns)),
  hz:round(1000 * (a.length-1) / (a.at(-1).at-a[0].at)),
  p95GapMs:round(gaps[Math.floor(gaps.length * .95)]),
  local:{ baseline:replay(true,false), current:replay(false,false) },
  jitter:{ baseline:replay(true,true), current:replay(false,true) },
};
console.log(report);
await writeFile(out + '/network.json', JSON.stringify(report,null,2) + '\n');
for (const run of [report.local,report.jitter]) assert.ok(run.current.stationary < run.baseline.stationary);
