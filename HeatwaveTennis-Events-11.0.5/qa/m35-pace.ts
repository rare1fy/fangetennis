import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Match } from '../src/core/match';
import { nextArena, arenaSlot, choices, retire, pickCard, weekEnds } from '../src/core/m3Arena';
import { canField } from '../src/core/m3Career';
const folder = 'qa-output/m3/night3/pace';
mkdirSync(folder, { recursive: true });
const seed = (n: number) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
const originalNow = Date.now,
  originalRand = Math.random;
const plans = [
  ['new', 0, 0],
  ['middle', 18, 0],
  ['elite', 67, 0],
  ['ice', 87, 0],
  ['final', 97, 0],
  ['trial', 30, 3],
  ['champion', 60, 6],
] as const;

function measure(g: Match, hz: number, slow: boolean, rand: () => number) {
  let prev = g.ball,
    delay = 0.31,
    err = 0,
    dz = 0,
    wrong = false;
  let movementSign = 0,
    hold = 0,
    longestHold = 0;
  let seconds = 0,
    live = 0,
    ready = 0,
    post = 0,
    run = 0,
    swaps = 0,
    touches = 0,
    inputs = 0,
    wallInLive = 0,
    drive = 0;
  const step = 1 / hz,
    rallies: {
      point: number;
      seconds: number;
      wall: number;
      drive: number;
      swaps: number;
      score: number[];
      turns: number;
    }[] = [];
  const target = g.target;
  while (g.mode === 'play' && seconds < 1800) {
    const p = g.ball;
    const phase = g.phase,
      turns = g.turns;
    if (p !== prev) {
      prev = p;
      delay = (slow ? 0.38 : 0.285) + 0.1 * (rand() - 0.5);
      err = (2 * rand() - 1) * (slow ? 1.24 : 0.78);
      dz = (2 * rand() - 1) * (slow ? 0.94 : 0.64);
      wrong = rand() < 0.5;
      if (phase === 'live' && !p.to) touches++;
    }
    let x = 0,
      z = 0;
    if (phase === 'live') {
      const visible = !p.to && !p.hidden && p.age > delay;
      x = (visible ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx)) + err : 0) - g.x;
      z = (visible ? Math.abs(p.tz) + dz : 7.8) - g.z;
      const k = (slow ? 0.76 : 0.86) / Math.max(0.53, Math.hypot(x, z));
      x *= k;
      z *= k;
      run += step;
      live += step;
      // Count a substantial reversal, not every jitter-sized change of direction.
      if (Math.abs(x) > 0.48) {
        const sign = Math.sign(x);
        if (movementSign !== 0 && sign !== movementSign) swaps++;
        movementSign = sign;
      }
      if (Math.hypot(x, z) >= 0.55) {
        if (!hold) inputs++;
        hold += step;
        longestHold = Math.max(longestHold, hold);
        drive += step;
      } else hold = 0;
    } else {
      movementSign = 0;
      hold = 0;
      if (phase === 'ready') ready += step;
      else post += step;
    }
    g.frame(step, x, z);
    seconds += step;
    if (g.phase === 'point' && phase !== 'point') {
      rallies.push({
        point: rallies.length + 1,
        seconds: run,
        wall: seconds,
        drive,
        swaps,
        score: [...g.score],
        turns,
      });
      wallInLive += run;
      run = 0;
    }
  }
  assert.equal(g.mode, 'end');
  assert(Math.abs(wallInLive - live) < 0.001);
  const score = [...g.score];
  const deuce = target > 5 && rallies.some((x) => x.score[0] >= target - 1 && x.score[0] === x.score[1]);
  return {
    done: g.mode === 'end',
    score,
    side: g.lastWin,
    target,
    seconds,
    live,
    ready,
    post,
    drive,
    longestHold,
    touches,
    inputs,
    swaps,
    deuce,
    rallies,
  };
}

function play(name: string, from: number, arena: number, id: number, hz: number, slow: boolean) {
  let slot = from,
    wall = 0,
    live = 0,
    wins = 0,
    champions = 0,
    completed = false;
  const epoch = weekEnds(2970 + (id % 6)) - 86400000;
  Date.now = () => epoch + Math.round(wall * 1000);
  Math.random = seed(113873 + id * 1709 + from * 113);
  const controller = seed(71813 + id * 163 + from * 997);
  const cards = seed(45573 + id * 997);
  const g = new Match();
  for (let i = 0; i < g.islands.cleared.length; i++)
    g.islands.cleared[i] = Math.min(10, Math.max(0, from - 10 * i));
  g.islands.m1.stars.fill(1, 0, from);
  if (canField(g, id % 6)) g.hero = id % 6;
  const games = [];
  while (live < 600) {
    if (arena) slot = arenaSlot(nextArena(g));
    const stage = arena ? nextArena(g).stage : slot;
    const loss = arena ? 0 : g.islands.losses[slot];
    const skip = g.islands.boxes.length === 4 && !arena;
    if (arena) g.beginActivity('arena', slot);
    else g.beginActivity('island', slot, false, skip);
    assert.equal(g.mode, 'play');
    const game = measure(g, hz, slow, controller);
    games.push({ stage, loss, skip, completed, event: g.eventId, hero: g.hero, ...game });
    live += game.live;
    wall += game.seconds;
    if (!game.side) wins++;
    g.home();
    if (arena) {
      const a = g.islands.arena;
      if (a.phase === 'loss') assert(retire(g, a));
      else if (a.phase === 'pick') assert(pickCard(g, a, choices(a)[Math.floor(cards() * 3)]));
      else {
        assert.equal(a.phase, 'won');
        champions++;
      }
    } else if (!game.side) {
      if (slot < 99) slot++;
      else completed = true;
    }
    assert(g.islands.offers.used === 0);
    assert(games.length < 200);
  }
  return { name, hz, slow, id, wall, live, wins, champions, games };
}
const sessions: ReturnType<typeof play>[] = [];
const count = Number(process.argv[2] ?? 6);
try {
  for (const [name, from, arena] of plans)
    for (const hz of [30, 20, 60])
      for (const slow of [false, true])
        for (let id = 0; id < count; id++) sessions.push(play(name, from, arena, id, hz, slow));
} finally {
  Math.random = originalRand;
  Date.now = originalNow;
}
writeFileSync(
  folder + '/result.json',
  JSON.stringify({ count, sessions }, (_k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)),
);
