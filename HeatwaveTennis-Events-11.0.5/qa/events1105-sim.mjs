import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const out = 'review-tests/事件/';
mkdirSync(out, { recursive: true });
const {
  outputFiles: [bundle],
} = await build({
  stdin: {
    contents: `export {Match} from './src/core/match';export {gullSpan} from './src/core/courtRules'`,
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'cjs',
  bundle: true,
  write: false,
  loader: { '.png': 'empty', '.wav': 'empty' },
});
const mod = { exports: {} };
Function('module', 'exports', 'require', bundle.text)(mod, mod.exports, createRequire(import.meta.url));
const { Match, gullSpan } = mod.exports;
const original = Math.random;
function seeded(seed, fn) {
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}
function trace(id) {
  const hash = createHash('sha256');
  let frames = 0;
  for (let hero = 0; hero < 6; hero++)
    for (let who = 0; who < 2; who++)
      for (let trial = 0; trial < 4; trial++) {
        seeded(11 + hero * 123 + who * 221 + trial * 300, () => {
          const g = new Match();
          g.versus = true;
          g.hero = hero;
          g.rival = (hero + 1) % 6;
          g.play();
          g.phase = 'live';
          g.eventId = id;
          g.time = 1.5 + trial * 0.36;
          g.turns = trial;
          g.x = -1;
          g.ai = 1;
          g.z = g.aiZ = 8;
          g.ball = {
            x: who ? 1 : -1,
            z: who ? -8 : 8,
            to: who,
            h: 1.2,
            tx: 0,
            tz: who ? -8 : 8,
            speed: 16,
            element: -1,
            finisher: -1,
            mix: -1,
          };
          g.fire(who, 1, 0, trial === 0);
          const p = g.ball;
          for (let i = 0; i < 180 && g.phase === 'live' && g.ball === p; i++) {
            g.time += 1 / 120;
            g.advance(1 / 120, 0.22, 0.14);
            hash.update(
              JSON.stringify([
                g.x,
                g.z,
                g.ai,
                g.aiZ,
                g.phase,
                p.x,
                p.z,
                p.h,
                p.bounced,
                p.tx,
                p.tz,
                p.duration,
                g.energy,
                g.score,
                g.turns,
              ]),
            );
            frames++;
          }
          hash.update(String(Math.random()));
        });
      }
  return { frames, digest: hash.digest('hex') };
}
const traceIds = [-1, 0, 1, 2, 4, 8, 10];
const traces = Object.fromEntries(traceIds.map((id) => [id, trace(id)]));
const before = JSON.parse(readFileSync(out + '普通与保留事件-改前.json', 'utf8'));
writeFileSync(out + '普通与保留事件-改后.json', JSON.stringify(traces, null, 2));
assert.deepEqual(traces, before);
console.log(
  'same',
  Object.values(traces).reduce((s, b) => s + b.frames, 0),
);
function serve(id, who = 1, time = 1, turns = 0, serve = true, hero = 0) {
  const g = new Match();
  g.versus = true;
  g.hero = hero;
  g.rival = 1;
  g.play();
  g.phase = 'live';
  g.eventId = id;
  g.time = time;
  g.turns = turns;
  g.x = g.ai = 0;
  g.z = g.aiZ = 8;
  g.ball = {
    x: 0,
    z: who ? -8 : 8,
    to: who,
    h: 1.3,
    tx: 0,
    tz: who ? -8 : 8,
    speed: 16,
    element: -1,
    finisher: -1,
    mix: -1,
  };
  g.fire(who, 1, 0, serve);
  g.hitstop = 0;
  return g;
}
const one = (g, dt, dx = 0) => {
  g.time += dt;
  g.advance(dt, dx, 0);
};
function slip(hz, mode) {
  const dt = 1 / hz,
    g = serve(5, 0);
  g.time = g.growth[0].wait10 + 0.01;
  g.eventStep10(dt);
  const d = g.growth[0],
    b = d.peel;
  assert.ok(b);
  g.time = b.at;
  g.x = b.x;
  g.z = b.z;
  d.vx = 4;
  let max = g.x;
  for (let i = 0; i < 0.5 * hz; i++) {
    const dx = mode === 'brake' && i / hz >= 0.15 ? -0.55 : mode === 'forward' ? 0.55 : 0;
    one(g, dt, dx);
    max = Math.max(g.x, max);
  }
  assert.ok(!d.peel);
  return { hz, mode, end: g.x - b.x, peak: max - b.x, remaining: Math.max(0, d.slide10 - g.time) };
}
const slides = [30, 60, 120].flatMap((hz) =>
  ['coast', 'brake', 'forward'].map((mode) => seeded(102, () => slip(hz, mode))),
);

function flight(id, turns = 0, serveShot = true, time = 1) {
  const g = serve(id, 1, time, turns, serveShot);
  const p = g.ball;
  const summary = {
    id,
    turns: g.turns,
    tx: p.tx,
    tz: p.tz,
    duration: p.duration,
    element: p.element,
    jet: p.jet10 || 0,
    netH: 0,
    peak: 0,
    maxLeft: 0,
    maxRight: 0,
  };
  const points = [];
  let closest = 10;
  for (let i = 0; i < 240 && !p.bounced && g.ball === p; i++) {
    one(g, 1 / 120);
    if (Math.abs(p.z) < closest) {
      closest = Math.abs(p.z);
      summary.netH = p.h;
    }
    const bend = p.x - (p.sx + ((p.tx - p.sx) * (p.z - p.sz)) / (p.tz - p.sz));
    summary.maxLeft = Math.min(summary.maxLeft, bend);
    summary.maxRight = Math.max(summary.maxRight, bend);
    summary.peak = Math.max(summary.peak, p.h);
    points.push([p.age, p.x, p.z, p.h]);
  }
  return { summary: { ...summary, land: p.touchAge }, points };
}
const trials = [-1, 3, 6, 9, 12, 11].map((id) => seeded(514, () => flight(id)));
const crowd = [-1, 11].map((id) => seeded(514, () => flight(id, 3, false)));

assert.deepEqual(trials[0].points, trials[3].points);

function rally(id, hero, delay = 0.17, input = 1) {
  const g = new Match();
  g.hero = hero;
  g.demo10 = Math.max(id, 0);
  g.play();
  if (id < 0) g.eventId = -1;
  assert.equal(g.eventId, id);
  const seen = new Set(),
    observed = new Set();
  let returns = 0,
    slides = 0;
  let prevBall;
  let lastSlip = 0;
  let maxTurn = 0;
  for (let i = 0; i < 60 * 45 && g.mode === 'play' && g.score[0] + g.score[1] === 0; i++) {
    const p = g.ball;
    if (g.phase === 'live') {
      const step = g.growth[0];
      if (p !== prevBall) {
        prevBall = p;
        returns++;
        maxTurn = Math.max(maxTurn, g.turns);
      }
      if (
        id === 3 &&
        p.age > 0.2 &&
        !p.bounced &&
        p.finisher !== 1 &&
        Math.abs(p.x - p.sx - ((p.tx - p.sx) * (p.z - p.sz)) / (p.tz - p.sz)) > 1.5
      )
        seen.add('bend');
      if (id === 5 && step.peel) seen.add('warn');
      if (id === 5 && step.slide10 > g.time && step.slide10 !== lastSlip) {
        seen.add('slip');
        lastSlip = step.slide10;
        slides++;
      }
      if (id === 5 && g.growth[1].slide10 > g.time) seen.add('opponentSlip');
      if (id === 6 && p.wind10 && p.age > p.duration * 0.49 && !p.bounced) seen.add('turn');
      if (id === 7 && g.pace10(0, step) > 1.16) seen.add(Math.abs(g.x) < 1.65 ? 'center' : 'edge');
      if (id === 9 && p.age > 0 && p.age < gullSpan(p)) seen.add('decoy');
      if (id === 11 && p.jet10 === 0.12 && g.turns >= 4) seen.add('boost');
      if (id === 12 && Math.abs(p.z) < 1 && p.h > 4.2 && p.finisher < 0) seen.add('loft');
      if (p.to === 0 && p.bounced) observed.add(p);
    }
    let dx = 0,
      dz = 0;
    if (g.phase === 'live') {
      const chase = p.to === 0 && p.age > delay;
      dx = (chase ? p.tx : 0) - g.x;
      dz = (chase ? Math.min(10.85, Math.abs(p.tz) + 0.38) : 8.3) - g.z;
      const d = Math.max(0.24, Math.hypot(dx, dz));
      dx /= d;
      dz /= d;
    }
    g.frame(1 / 60, dx * input, dz * input);
    assert.ok([g.x, g.z, g.ai, g.aiZ, g.ball.x, g.ball.z, g.ball.h].every(Number.isFinite));
  }
  return {
    hero,
    seen: [...seen],
    shots: returns,
    turns: maxTurn,
    slides,
    points: g.score,
    landings: observed.size,
  };
}
const natural = {};
for (const id of [3, 5, 6, 7, 9, 11, 12]) {
  const runs = Array.from({ length: 48 }, (_, i) => seeded(410000 + i, () => rally(id, i % 6)));
  const keys = [...new Set(runs.flatMap((x) => x.seen))];
  natural[id] = {
    count: runs.length,
    complete: runs.filter((x) => x.points[0] + x.points[1] !== 0).length,
    trigger: Object.fromEntries(keys.map((k) => [k, runs.filter((x) => x.seen.includes(k)).length])),
    trials: runs,
  };
  console.log(id, natural[id].complete, natural[id].trigger);
}
const delayed = {};
for (const id of [-1, 3, 5, 6, 7, 9, 11, 12]) {
  const runs = Array.from({ length: 48 }, (_, i) => seeded(410000 + i, () => rally(id, i % 6, 0.35, 0.75)));
  delayed[id] = {
    delay: 0.35,
    input: 0.75,
    count: runs.length,
    reachedTwo: runs.filter((x) => x.turns >= 2).length,
    reachedFour: runs.filter((x) => x.turns >= 4).length,
    completed: runs.filter((x) => x.points[0] + x.points[1] !== 0).length,
  };
  assert.equal(delayed[id].completed, runs.length);
  console.log('delay', id, delayed[id].reachedTwo, delayed[id].reachedFour);
}

const steps = [];
for (const [time, x, boost] of [
  [1, 4.2, true],
  [1, 0, false],
  [3.61, 0, false],
  [5.1, 0, true],
  [5.1, 4.2, false],
  [8.6, 4.2, false],
]) {
  const walk = (id) =>
    seeded(91, () => {
      const g = serve(id, 0, time);
      g.x = x;
      for (let n = 0; n < 12; n++) one(g, 1 / 120, 0.5);
      return g.x - x;
    });
  const normal = walk(-1),
    wave = walk(7),
    ratio = wave / normal;
  assert.ok(Math.abs(ratio - (boost ? 1.18 : 1)) < 1e-6);
  steps.push({ time, x, normal, wave, ratio });
}
for (const skid of slides) {
  if (skid.mode === 'coast') assert.ok(Math.abs(skid.end - 2.1) < 1e-6);
  if (skid.mode === 'brake') assert.ok(skid.peak > 1 && skid.peak < 1.4 && skid.end < 0.7);
  if (skid.mode === 'forward') assert.ok(skid.end > 4);
}
assert.ok(trials[1].summary.maxLeft < -2.1);
assert.ok(trials[2].summary.maxLeft < -0.3 && trials[2].summary.maxRight > 2.65);
assert.ok(
  trials[4].summary.tz - trials[0].summary.tz > 1.3 && trials[4].summary.netH - trials[0].summary.netH > 2.3,
);
assert.ok(crowd[1].summary.land < crowd[0].summary.land);
for (const row of Object.values(natural)) {
  assert.ok(row.complete === 48);
  assert.ok(Object.values(row.trigger).length && Object.values(row.trigger).every((count) => count > 0));
}
assert.ok(natural[5].trigger.slip > 0 && natural[7].trigger.center > 0 && natural[7].trigger.edge > 0);
const sample = {
  delayed,
  rng: 'LCG 1664525,1013904223; shots seed 514; first-point seeds 410000-410047',
  slides,
  steps,
  trials,
  crowd,
  natural,
};
writeFileSync(
  out + '真实事件与对照.json',
  JSON.stringify(sample, (_, v) => (typeof v === 'number' ? +v.toFixed(7) : v), 2),
);
console.log(
  'PASS',
  slides.length,
  steps.length,
  trials.map((x) => x.summary.id),
  crowd[0].summary.land,
  crowd[1].summary.land,
);
