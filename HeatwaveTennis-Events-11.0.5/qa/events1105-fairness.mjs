import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const out = 'review-tests/事件/';
mkdirSync(out, { recursive: true });
const {
  outputFiles: [bundle],
} = await build({
  stdin: {
    contents: `export {Match} from './src/core/match';export {eventCue} from './src/effects/eventCue';export {tourProfile} from './src/core/tourAI'`,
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
const { Match, tourProfile, eventCue } = mod.exports;
const original = Math.random;
function seeded(seed, fn) {
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}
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

const launch = (seat, time, x, z) => {
  const g = serve(5, 1 - seat, time),
    p = g.ball,
    d = g.growth[seat];
  g.hero = g.rival = 0;
  const dir = seat ? -1 : 1;
  g.x = x;
  g.z = z;
  g.ai = -x;
  g.aiZ = z;
  g.tries = [true, true];
  Object.assign(p, {
    sx: x * dir,
    x: x * dir,
    tx: x * dir,
    sz: -8 * dir,
    tz: z * dir,
    element: -1,
    finisher: -1,
    mix: -1,
    spin: 0,
    cutSpin: 0,
    duration: 0.9,
    skill: -1,
    emberServe: false,
  });
  d.peel = { x: x * dir, z, at: g.time };
  d.vx = 4 * dir;
  g.growth[1 - seat].wait10 = Infinity;
  return g;
};
function forced(seat, hz, lead, mode = 'coast', target = 0, depth = 0, strength = 1) {
  const x = 1.8,
    z = 8,
    g = launch(seat, 5, x, z),
    p = g.ball,
    dir = seat ? -1 : 1,
    d = g.growth[seat];
  p.tx += dir * target;
  p.tz += dir * depth;
  p.age = p.duration - lead;
  p.z = p.sz + ((p.tz - p.sz) * p.age) / p.duration;
  p.x = p.sx + ((p.tx - p.sx) * p.age) / p.duration;
  let brakeAt = typeof mode === 'number' ? mode : Infinity,
    firstCorrection = 0,
    peak = -1,
    net = 0;

  for (let i = 0; i < hz * 0.95 && p === g.ball && g.phase === 'live'; i++) {
    const dx = i / hz >= brakeAt && dir * (seat ? g.ai : g.x) > x + target + 0.08 ? -strength : 0;
    if (dx && !firstCorrection) firstCorrection = i / hz;
    if (seat === 1 && g.versus) g.secondInput = [dx, 0];
    one(g, 1 / hz, !seat ? dx : 0);
    net = dir * (seat ? g.ai : g.x) - x;
    peak = Math.max(peak, net);
  }
  const returned = g.ball !== p && g.ball.to === 1 - seat;
  const quality = (seat ? g.otherGrade : g.grade)?.quality ?? -1;
  return {
    seat,
    hz,
    lead,
    mode,
    target,
    returned,
    quality,
    perfectCounter: !!g.ball.slipCounter,
    jet: g.ball.jet10 || 0,
    firstCorrection,
    peak,
    net,
    energy: g.energy[seat],
    onSlide: d.slide10 > g.time,
    early: !p.bounced,
    time: g.time - 5,
  };
}

const matrix = [];
for (const hz of [30, 60, 120])
  for (const lag of [0.15, 0.2, 0.25])
    for (const x of [-0.36, 0, 0.36])
      for (const z of [-0.75, 0, 0.75])
        for (const force of [0.35, 0.75, 1])
          for (const lead of [0.13, 0.16, 0.19, 0.22, 0.24, 0.28, 0.32, 0.36, 0.4, 0.44]) {
            const a = seeded(514, () => forced(0, hz, lead, lag, x, z, force));
            matrix.push([hz, lag, x, z, force, lead, a.quality, a.early, a.returned]);
          }
const stats = (m) => [
  m.length,
  m.filter((r) => r[8]).length,
  m.filter((r) => r[6] === 2).length,
  m.filter((r) => r[7] && r[8]).length,
];
console.log(stats(matrix));

const before = JSON.parse(readFileSync(out + '滑行逼近-修前.json', 'utf8'));
const worse = matrix.filter((a, i) => a[6] < before[i][6]);
const better = matrix.filter((a, i) => a[6] > before[i][6]);
const rescued = matrix.filter((a, i) => a[8] && !before[i][8]);
const dropped = matrix.filter((a, i) => !a[8] && before[i][8]);
console.log(
  stats(before),
  { worse: worse.length, better: better.length, rescued: rescued.length, dropped: dropped.length },
  worse.slice(0, 3),
);

assert.equal(worse.length, 0);
assert.equal(dropped.length, 0);
assert.equal(rescued.length, 0);
assert.ok(better.length > 0);
writeFileSync(out + '滑行逼近-修后.json', JSON.stringify(matrix));

function stillAI(hz, slot, hold = true) {
  const g = serve(5, 0);
  g.versus = false;
  if (slot !== -1) g.tourAI = tourProfile(slot);
  const p = g.ball,
    d = g.growth[1];
  g.ai = 2;
  g.aiZ = 8;
  d.vx = 0;
  d.peel = { x: 2, z: 8, at: g.time };
  Object.assign(p, { x: 2, sx: 2, tx: 2, sz: 8, tz: -8, duration: 1.1, element: -1 });
  if (hold) p.read = { aim: 2, depth: 8, at: 2, left: false, deviation: 0, pick: 0, delay: 0, depthError: 0 };
  let peak = 0,
    first,
    control;
  const sample = [];
  for (let i = 0; i < Math.ceil(0.48 * hz); i++) {
    one(g, 1 / hz);
    const shift = 2 - g.ai;
    peak = Math.max(peak, shift);
    if (i === 0) first = shift;
    if (control === undefined && d.vx > 0.03) control = i / hz;
    if (i % (hz / 10) === 0) sample.push(shift);
  }
  return { slot, hz, hold, peak, first, control, sample };
}
const aiResults = [-1, 0, 49, 99].flatMap((slot) =>
  [30, 60, 120].map((hz) => seeded(96, () => stillAI(hz, slot))),
);

const preAI = JSON.parse(readFileSync(out + 'AI停步-修前.json', 'utf8'));
for (const [n, r] of aiResults.entries()) {
  assert.ok(preAI[n].peak < 0.001 && r.first > 0 && r.peak > 0.65 && r.peak < 1.3);
  assert.ok(r.control + 1e-5 >= (r.slot === -1 ? 0.145 : tourProfile(r.slot).correction));
}
writeFileSync(out + 'AI停步-修后.json', JSON.stringify(aiResults, null, 2));
const matched = [];
for (const hz of [30, 60, 120])
  for (const lag of [0.12, 0.15, 0.2, 0.25]) {
    const pairs = Array.from({ length: 41 }, (_, i) =>
      [0, 1].map((seat) => seeded(514, () => forced(seat, hz, 0.05 + i * 0.01, lag))),
    );
    for (const [a, b] of pairs) {
      assert.equal(a.quality, b.quality);
      assert.equal(a.returned, b.returned);
      assert.ok(Math.abs(a.net - b.net) < 1e-6);
      assert.equal(a.perfectCounter, b.perfectCounter);
      assert.ok(!a.firstCorrection || !a.early);
    }
    matched.push({
      hz,
      lag,
      pairs: pairs.length,
      returned: pairs.filter(([a]) => a.returned).length,
      counter: pairs.filter(([a]) => a.perfectCounter).length,
    });
  }
const lanes = [];
for (const time of [0, 3.49, 3.5, 4.99, 5, 8.49, 8.5, 9.99, 10])
  for (const x of [-4.01, -4, -1.65, -1.64, 0, 1.64, 1.65, 4, 4.01]) {
    const g = seeded(104, () => serve(7, 0, time));
    g.x = x;
    g.ai = -x;
    g.versus = false;
    const active =
      time === 10 || time < 3.5 ? Math.abs(x) > 4 : time >= 5 && time < 8.5 && Math.abs(x) < 1.65;
    const prompt = eventCue(g),
      user = g.pace10(0, g.growth[0]),
      cpu = g.pace10(1, g.growth[1]);
    assert.equal(prompt[1], active);
    assert.equal(user, cpu);
    assert.ok(Math.abs(user - (active ? 1.18 : 1)) < 1e-6);
    lanes.push({ time, x, user, cpu, prompt });
  }
const summary = {
  columns: [
    'Hz',
    'brakeAt',
    'targetXOffset',
    'depthOffset',
    'input',
    'timeToLanding',
    'quality',
    'beforeBounce',
    'returned',
  ],
  stats: ['shots', 'returned', 'perfect', 'early'],
  before: stats(before),
  after: stats(matrix),
  better: better.length,
  worse: worse.length,
  matched,
  lanes,
};
writeFileSync(out + '单手公平性对照.json', JSON.stringify(summary, null, 2));
console.log(
  'PASS',
  matched.reduce((a, m) => a + m.pairs, 0),
  'pairs,',
  lanes.length,
  'tide boundaries,',
  aiResults.length,
  'stationary CPU cases',
);
