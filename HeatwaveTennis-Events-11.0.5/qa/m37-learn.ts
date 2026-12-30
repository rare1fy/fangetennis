import assert from 'node:assert/strict';
import { setPriority, constants } from 'node:os';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Match } from '../src/core/match';
import { canField, joins, reunions } from '../src/core/m3Career';
import { goalsFor } from '../src/core/m1';
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
const out = 'qa-output/m3/night5/learn';
mkdirSync(out, { recursive: true });
const profiles = ['normal', 'slow', 'drift', 'horizontal', 'flight', 'idle'];
const N = Number(process.argv[2] || 18),
  tag = process.argv[3] || 'after';
const rand = (n: number) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
const before = Math.random;
function frontier(slot: number, hero: number, loss = 0) {
  const g = new Match(),
    gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = slot % 10;
  g.islands.m1.stars.fill(1, 0, slot);
  g.islands.losses[slot] = loss;
  assert(canField(g, hero));
  g.hero = hero;
  return g;
}
function measure(g: Match, slot: number, id: number, profile: string, attempt = 0) {
  const seed = id * 8599 + slot * 71237 + 957493 + attempt * 7121;
  Math.random = rand(seed);
  const ctrl = rand(seed + 25123);
  const slow = ['slow', 'drift'].includes(profile);
  const angle = ((profile === 'drift' ? (id % 2 ? 1 : -1) * 15 : 0) * Math.PI) / 180;
  const size = slow ? 78 : 84;
  const hz = 30;
  const loss = g.islands.losses[slot];
  const skip = g.islands.boxes.length === 4;
  g.beginActivity('island', slot, false, skip);
  assert.equal(g.mode, 'play');
  let old = null,
    wait = 0,
    ex = 0,
    ez = 0,
    f = 0,
    drag = 0,
    readings = 0,
    observed = null,
    dirX = 0,
    dirZ = 0;
  let snap = null;
  const misses = [],
    points = [];
  const win = g.won,
    bounce = g.bounceSound;
  g.bounceSound = (p) => {
    if (!p.to && p === g.ball && !p.secondBounce) {
      const z = g.contactZone(),
        dx = p.tx - g.x,
        dz = Math.abs(p.tz) - g.z;
      snap = { dx, dz, reach: z.reach, depth: z.halfDepth, missed: !observed };
    }
    bounce.call(g, p);
  };
  g.won = (side) => {
    if (side) {
      assert(snap);
      const p = g.ball;
      const { dx, dz, reach, depth, missed } = snap;
      const type =
        p.fooled || p.hidden || p.split
          ? 'fake'
          : Math.abs(dx) > reach && Math.abs(dx) >= Math.abs(dz)
            ? dx < 0
              ? 'left'
              : 'right'
            : Math.abs(dz) > depth
              ? dz < 0
                ? 'short'
                : 'deep'
              : 'near';
      misses.push({
        point: points.length + 1,
        turns: g.turns,
        type,
        missed,
        side: Math.sign(dx),
        event: g.eventId,
        tx: p.tx,
        tz: p.tz,
      });
    }
    win.call(g, side);
    if (side) misses.at(-1).tip = g.coachHint;
    points.push(side);
  };
  while (g.mode === 'play' && f++ < 35000) {
    const b = g.ball;
    if (b !== old) {
      old = b;
      observed = null;
      snap = null;
      wait = (slow ? 0.425 : 0.285) + 0.1 * (ctrl() - 0.5);
      ex = (2 * ctrl() - 1) * (slow ? 1.12 : 0.72);
      ez = (2 * ctrl() - 1) * (slow ? 0.9 : 0.61);
    }
    if (g.phase !== 'live' || profile === 'idle') {
      g.joy = null;
      g.frame(1 / hz, 0, 0);
      continue;
    }
    if (!g.joy) g.joy = [450, 1240, 0, 0];
    if (f % 3 === 0) {
      // Only distinguishable targets shown by court.showTargets are supplied
      // to the ring policy. The alternate policy sees only the ball itself.
      if (!b.to && !b.hidden && b.age >= wait) {
        if (profile === 'flight') {
          observed = [b.x + ex, (b.z >= 3 ? Math.min(10, b.z) : 7.8) + ez];
          readings++;
        } else if (!b.warn && !b.split && (!b.bounced || g.time - g.lastDrop < 0.29)) {
          const zone = g.contactZone();
          observed = [zone.x + ex, Math.abs(zone.z) + ez];
          readings++;
        }
      }
      const x = (observed?.[0] ?? 0) - g.x;
      const z = profile === 'horizontal' ? 0 : (observed?.[1] ?? 7.8) - g.z;
      const r = Math.hypot(x, z);
      const gain = r < 0.39 ? 0 : Math.min(size / r, 89);
      const xx = Math.round((x * Math.cos(angle) - z * Math.sin(angle)) * gain);
      const zz = Math.round((x * Math.sin(angle) + z * Math.cos(angle)) * gain);
      if (Math.hypot(xx - dirX, zz - dirZ) > 4) drag++;
      dirX = xx;
      dirZ = zz;
      g.steer(450 + xx, 1240 + zz);
    }
    g.frame(1 / hz, g.joy[2], g.joy[3]);
  }
  g.won = win;
  g.bounceSound = bounce;
  assert.equal(g.mode, 'end');
  assert.equal(misses.length, g.score[1]);
  assert.equal(g.islands.offers.used, 0);
  const { earned, after, stamped, recruit } = g.m1Result;
  return {
    stage: slot + 1,
    hero: g.hero,
    profile,
    id,
    loss,
    won: !g.lastWin,
    score: [...g.score],
    target: g.target,
    seconds: Math.round((f / hz) * 10) / 10,
    points,
    misses,
    stamped,
    recruit,
    earned,
    after,
    perfect: g.stat.perfect,
    longest: g.stat.longest,
    drag,
    readings,
    skip,
  };
}
const games = [],
  paths = [],
  returns = [],
  mid = [];
try {
  for (let slot = 0; slot < 20; slot++) {
    const latest = joins.filter((n) => n <= slot).length - 1;
    for (let id = 0; id < N; id++) {
      for (const profile of profiles) {
        const main = measure(frontier(slot, latest), slot, id, profile);
        games.push(main);
        if (latest && ['normal', 'slow', 'drift'].includes(profile))
          games.push(measure(frontier(slot, 0), slot, id, profile));
        if ((profile === 'drift' || profile === 'flight' || profile === 'horizontal') && id < 12)
          games.push(measure(frontier(slot, latest, 5), slot, id, profile));
      }
    }
    console.log('stage', slot + 1, games.length);
  }
  for (const profile of ['normal', 'slow', 'drift']) {
    for (let id = 0; id < Math.min(N, 12); id++) {
      const g = new Match();
      const path = [];
      for (let slot = 0; slot < 20; slot++) {
        let attempt = 0,
          won = false;
        while (attempt < 7 && !won) {
          const game = measure(g, slot, id, profile, attempt++);
          path.push(game);
          won = game.won;
          g.home();
          if (game.recruit) {
            assert(canField(g, game.recruit));
            g.hero = game.recruit;
            const visit = measure(g, reunions[g.hero - 1].slot, id, profile);
            returns.push(visit);
            g.home();
          }
        }
        if (!won) break;
      }
      paths.push({
        profile,
        id,
        cleared: g.islands.cleared.slice(0, 2),
        stars: g.islands.m1.stars.slice(0, 20),
        stamps: g.islands.m1.stamps,
        boxes: g.islands.boxes.length,
        path,
      });
    }
  }
  if (tag !== 'base')
    for (let slot = 20; slot < 60; slot++) {
      for (let id = 0; id < 6; id++) {
        const hero = joins.filter((n) => n <= slot).length - 1;
        mid.push(measure(frontier(slot, hero), slot, id, id % 2 ? 'drift' : 'flight'));
      }
    }
} finally {
  Math.random = before;
}
const stages = Array.from({ length: 20 }, (_, i) => goalsFor(i));
writeFileSync(
  out + '/' + tag + '.json',
  JSON.stringify({ games, paths, returns, stages, mid }, (_, value) =>
    typeof value === 'number' ? +value.toFixed(3) : value,
  ),
);
console.log('done', games.length, paths.length, returns.length);
