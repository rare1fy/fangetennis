import { Match } from '../src/core/match';
import { missHint } from '../src/core/coach';
import { assistSets } from '../src/core/tourAI';
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = 'qa-output/m3/night4/late';
mkdirSync(out, { recursive: true });
const rand = (n: number) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
const before = Math.random;
const games = [],
  paths = [],
  controls = [];
const N = Number(process.argv[2] || 30),
  tag = process.argv[3] || 'after';
const slots = Array.from({ length: 13 }, (_, i) => 87 + i);
function newGame(slot: number, id: number, loss: number) {
  Math.random = rand(911 * id + 907 * slot);
  const g = new Match(),
    gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = slot % 10;
  g.islands.m1.stars.fill(1, 0, slot);
  g.islands.losses[slot] = loss;
  g.hero = id % 6;
  return g;
}
function simulate(g: Match, slot: number, id: number, tier: number, mode: string, chain = 0) {
  const loss = g.islands.losses[slot];
  const seed = id * 8599 + slot * 71237 + 957493 + chain * 7151;
  Math.random = rand(seed);
  const control = rand(seed + 55543);
  const gym = Math.floor(slot / 10);
  if (mode === 'starter') {
    g.gear.slots[0] = [-1, -1, -1];
    g.gear.slots[g.hero] = [0, 1, 2];
  }
  if (mode === 'loan' || mode === 'trial') {
    g.islands.offers.loan = { hero: g.hero, id: 60 + 3 * assistSets[gym] + 1, left: 3 };
  }
  g.beginActivity('island', slot, mode === 'trial');
  assert.equal(g.mode, 'play');
  assert.equal(g.islandTrial, mode === 'trial');
  const miss = [],
    every = [];
  const won = g.won;
  const bounce = g.bounceSound;
  let snap = null;
  g.bounceSound = (p) => {
    if (p.to === 0 && !p.secondBounce && p === g.ball) {
      const zone = g.contactZone();
      snap = {
        dx: p.tx - g.x,
        dz: Math.abs(p.tz) - g.z,
        reach: zone.reach,
        halfDepth: zone.halfDepth,
        v: g.growth[0].vx,
      };
    }
    bounce.call(g, p);
  };
  const target = g.target;
  let prev = null,
    wait = 0,
    err = 0,
    dz = 0,
    wrong = false,
    f = 0;
  g.won = (side) => {
    const p = g.ball;
    if (side === 1) {
      assert(snap);
      const dx = Math.abs(snap.dx),
        depth = Math.abs(snap.dz),
        reach = snap.reach;
      const q = (v: number) => Math.round(v * 100) / 100;
      const s = [snap.dx, snap.dz, reach, snap.halfDepth, snap.v, p.tx - g.x, Math.abs(p.tz) - g.z].map(q);
      const issue =
        p.split || p.fooled || p.hidden
          ? 'trick'
          : dx > reach && dx >= depth
            ? 'wide'
            : depth > snap.halfDepth
              ? 'depth'
              : 'other';
      const type = p.combo ? (p.united ? 'united' : 'fusion') : p.finisher >= 0 ? 'ultimate' : 'regular';
      miss.push({
        s,
        issue,
        type,
        hint: missHint(g),
        turns: g.turns,
        event: g.eventId,
        ms: Math.round(p.duration * 1000),
        zone: g.court?.zone?.kind,
      });
    }
    every.push(g.turns);
    won.call(g, side);
  };
  while (g.mode === 'play' && f++ < 38000) {
    const p = g.ball;
    if (p !== prev) {
      prev = p;
      wait = (tier || mode === 'reaction' ? 0.285 : 0.38) + 0.1 * (control() - 0.5);
      err = (control() * 2 - 1) * (tier || mode === 'aim' ? 0.78 : 1.24);
      dz = (control() * 2 - 1) * (tier || mode === 'aim' ? 0.64 : 0.94);
      wrong = control() < 0.5;
      snap = null;
    }
    const see = !p.to && !p.hidden && p.age > wait;
    let x = (see ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx)) + err : 0) - g.x;
    let z = (see ? Math.abs(p.tz) + dz : 7.8) - g.z;
    const vel = (tier || mode === 'pace' ? 0.86 : 0.76) / Math.max(0.53, Math.hypot(x, z));
    g.frame(1 / 30, x * vel, z * vel);
  }
  g.won = won;
  g.bounceSound = bounce;
  assert.equal(g.mode, 'end');
  assert.equal(g.score[1], miss.length);
  assert.equal(g.islands.offers.used, 0);
  if (mode === 'trial' || mode === 'loan') assert.equal(g.islands.offers.loan.left, mode === 'trial' ? 3 : 2);
  if (mode === 'trial') assert(g.islands.tried[slot]);
  const win = Number(!g.lastWin);
  assert.equal(g.islands.losses[slot], win ? 0 : loss + 1);
  return {
    stage: slot + 1,
    id,
    tier,
    loss,
    mode,
    win,
    hero: g.hero,
    seconds: Math.round(f / 3) / 10,
    score: [...g.score],
    target,
    miss,
    every,
  };
}
try {
  for (const slot of slots) {
    for (let id = 0; id < N; id++)
      for (const tier of [0, 1]) {
        for (const [mode, loss] of [
          ['base', 0],
          ['starter', 0],
          ['loan', 0],
          ['base', 3],
          ['base', 5],
          ['trial', 5],
        ] as const) {
          games.push(simulate(newGame(slot, id, loss), slot, id, tier, mode));
        }
        const g = newGame(slot, id, 0);
        const first = games[games.length - 6];
        const path = [{ win: first.win, seconds: first.seconds }];
        if (!first.win) {
          const actual = simulate(g, slot, id, tier, 'base');
          assert.deepEqual(actual, first);
          for (let trial = 1; trial <= 6; trial++) {
            g.home();
            const next = simulate(g, slot, id, tier, 'base', trial);
            path.push({ win: next.win, seconds: next.seconds });
            if (next.win) break;
          }
        }
        paths.push({ stage: slot + 1, id, tier, path });
        if (!tier)
          for (const name of ['reaction', 'aim', 'pace']) {
            const { win } = simulate(newGame(slot, id, 0), slot, id, 0, name);
            controls.push({ stage: slot + 1, id, name, win });
          }
      }
    console.log(slot + 1, games.length, paths.length);
    writeFileSync(out + '/' + tag + '.json', JSON.stringify({ games, paths, controls }));
  }
} finally {
  Math.random = before;
}
