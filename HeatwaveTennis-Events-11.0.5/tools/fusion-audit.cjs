const fs = require('fs'),
  build = require('esbuild').buildSync;
const { Match } = new Function(
  'let module={exports:{}};' +
    build({ entryPoints: ['src/core/match.ts'], write: false, bundle: true, platform: 'node', format: 'cjs' })
      .outputFiles[0].text +
    ';return module.exports',
)();
// Run from project root. node tools/fusion-audit.cjs [0=mirrored,1=CPU] [pairs] [quality]
// Default: 65 branches vs an unfused stroke. Quality: six branches vs an ordinary fused stroke.
// Mirrored input is a simulation, not a measure of human skill.
const quality = process.argv[4] === 'quality';
let seed;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
let g = new Match();
const solo = +process.argv[2],
  events = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12],
  N = +process.argv[3] || (quality ? 3456 : 864);
const rows = [],
  file = require('node:path').join(
    require('node:os').tmpdir(),
    'tennis-' + (quality ? 'quality' : 'fusion') + '-' + solo + '-' + process.pid + '.json',
  );
let grade;
const fire = g.fire.bind(g);
g.fire = (k, q, ...rest) => {
  if (k === 1 && grade === -1) grade = q;
  fire(k, q, ...rest);
};
function sample(i, id, m, mode, on) {
  const opp = i % 6,
    ev = events[Math.floor(i / 6) % 12],
    style = Math.floor(i / 72) % 3,
    perfect = quality ? on : (id === 5 && mode > 0) || Math.floor(i / 216) % 2,
    q = perfect ? 2 : 1,
    late = Math.floor(i / 432) % 2;
  const key = (Math.imul(i + (quality ? 54011 : 321), 1274126177) ^ ((id + 11) * 7949) ^ 673531) >>> 0;
  seed = key;
  g.versus = !solo;
  g.hero = id;
  g.rival = opp;
  g.home();
  g.versus = !solo;
  g.target = 11;
  g.play();
  g.soloRival = opp;
  seed = key ^ 128754;
  g.score = late ? [8, 7] : [5, 4];
  g.eventId = ev;
  g.ready();
  g.phase = 'live';
  g.time = 8;
  g.turns = Math.floor(Math.random() * 14) + 2;
  g.eventId = ev;
  g.x = Math.random() * 10 - 5;
  g.z = 3.5 + Math.random() * 6.8;
  g.ai = Math.random() * 9 - 4.5;
  g.aiZ = 3.8 + Math.random() * 6.6;
  Object.assign(g.growth[0], {
    level: (quality || on) && mode ? 2 : 1,
    perks: [m],
    meter: !mode && (quality || on) ? 2 : 0,
    joined: [1],
    perfect: 1,
    united: true,
  });
  g.growth[1].vx = Math.random() * 12 - 6;
  g.growth[1].vz = Math.random() * 10 - 5;
  g.energy = [mode ? 4 : 0, Math.floor(5 * Math.random())];
  g.ball = {
    x: g.x,
    z: g.z,
    h: 1.2,
    speed: 14 + Math.random() * 8,
    finisher: mode === 2 ? opp : -1,
    element: mode === 2 ? opp : -1,
    to: 0,
    tx: g.x,
    tz: g.z,
  };
  grade = -1;
  fire(0, q, Math.random() * 1.6 - 0.8, false);
  const p = g.ball;
  if (!!p.combo !== !!(quality || on) || !!mode !== p.finisher >= 0 || (on && p.combo !== '' + id + m))
    throw Error(JSON.stringify([id, m, mode, i, p.combo, p.finisher, g.growth[0]]));
  g.growth[0].level = mode ? 2 : 1;
  g.growth[0].meter = 0;
  g.growth[0].united = true;
  let flight = 0,
    visible = 0,
    arc = 0,
    split = 0,
    queue = 0;
  const init = { id, m, mode, opp, q, late, style, ev };
  function input(k, j) {
    const b = g.ball,
      sg = k ? -1 : 1;
    let tx = 0,
      tz = 7.65;
    if (b.to === k && !b.hidden && b.age > [0.135, 0.195, 0.26][style]) {
      const e = Math.sin(i * 7.171 + j * 5.83) * [0.5, 0.83, 1.18][style];
      tx = sg * (b.forecast ?? b.tx) + e;
      if (b.split) tx = style === 1 ? 0 : Math.sign(e) * (b.dest ? 5 : Math.abs(b.tx)) + e;
      tz = Math.abs(b.tz) + 0.5 + 0.67 * Math.cos(13.23 * i + j);
    }
    const a = tx - (k ? -g.ai : g.x),
      d = tz - (k ? g.aiZ : g.z),
      len = Math.max(0.45, Math.hypot(a, d));
    return [a / len, d / len];
  }
  let ace = 0,
    push = 0,
    scars = 0,
    reply = 0,
    three = 0,
    won = 0,
    oppPerfect = 0;
  for (let j = 0; j < 300 && g.phase === 'live'; j++) {
    seed = (key + j * 137) >>> 0;
    const b = g.ball;
    for (let f = 0; f < 240 && g.phase === 'live' && g.ball === b; f++) {
      if (!j) {
        flight++;
        if (!b.hidden && !b.bounced) {
          visible++;
          if (b.split && Math.abs(b.x - b.ghost) > 0.85) split++;
          if (Math.abs(b.tz - b.sz) > 0.01)
            arc = Math.max(arc, Math.abs(b.x - b.sx - ((b.z - b.sz) * (b.tx - b.sx)) / (b.tz - b.sz)));
        }
      }
      g.secondInput = input(1, j);
      g.frame(1 / 30, ...input(0, j));
    }
    if (g.phase === 'live' && g.ball === b) throw Error('timeout');
    if (!j) {
      ace = +(g.phase === 'point');
      oppPerfect = +(grade === 2);
      push = g.growth[1].push || 0;
      scars = g.growth[1].scars || 0;
      reply = +(grade !== -1);
    }
    if (g.phase === 'point') {
      three = g.lastWin === 0 ? 1 : -1;
      won = +(g.lastWin === 0);
    }
  }
  if (g.phase !== 'point') throw Error('unresolved');
  return {
    ...init,
    ace,
    oppPerfect,
    push,
    scars,
    reply,
    three,
    won,
    flight: flight / 30,
    visible: visible / 30,
    split: split / 30,
    arc,
    ice: +!!p.iceCut,
    fast: +!!p.iceFast,
    lock: +(p.locked != null),
    zap: +!!p.zap,
    ward: +!!p.frozen,
    blade: +!!p.blade,
  };
}
for (const key of Object.keys(g.pairs).sort()) {
  const [id, m] = key.split('').map(Number);
  for (let mode = 0; mode <= (id === 5 ? 2 : 1); mode++) {
    if (quality && !['240', '510', '540', '421', '251', '210'].includes(key + mode)) continue;
    let samples = [];
    for (let i = 0; i < N; i++) samples.push([sample(i, id, m, mode, 0), sample(i, id, m, mode, 1)]);
    const metrics = [
      'ace',
      'oppPerfect',
      'push',
      'scars',
      'reply',
      'three',
      'won',
      'flight',
      'visible',
      'split',
      'arc',
      'ice',
      'fast',
      'lock',
      'zap',
      'ward',
      'blade',
    ];
    function summary(arr) {
      const r = { n: arr.length };
      if (!r.n) return r;
      for (let k of metrics) r[k] = [0, 1].map((j) => arr.reduce((v, s) => v + s[j][k], 0) / arr.length);
      for (let k of ['ace', 'three']) {
        let d = r[k][1] - r[k][0];
        r[k + 'd'] = d;
        r[k + 'ci'] =
          1.96 * Math.sqrt((arr.reduce((v, s) => v + (s[1][k] - s[0][k]) ** 2, 0) / r.n - d * d) / (r.n - 1));
      }
      return r;
    }
    const sub = (k, n) => Array.from({ length: n }, (_, i) => summary(samples.filter((s) => s[0][k] === i)));
    rows.push({
      key,
      mode,
      name: g.pairs[key][+!!mode],
      desc: g.pairs[key][2 + +!!mode],
      ...summary(samples),
      quality: sub('q', 3),
      byStyle: sub('style', 3),
      byOpp: sub('opp', 6),
      byTime: sub('late', 2),
    });
  }
  fs.writeFileSync(file, JSON.stringify(rows));
}
console.log(file, rows.length, rows.length * N);
