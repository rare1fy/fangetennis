// Reuse legal fifth-pick bundles across controls. Play the actual deciding bout from 0-0.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Match } from '../src/core/match';
import { arenaFrom, arenaSlot, choices, weekEnds } from '../src/core/m3Arena';
const rng = (seed: number) => () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const controls = {
  slow: [425, 1.12, .9, 78, 0, 1],
  earlier: [285, 1.12, .9, 78, 0, 1],
  accuracy: [425, .72, .61, 78, 0, 1],
  farther: [425, 1.12, .9, 94, 0, 1],
  yaw: [425, 1.12, .9, 78, 15, 1],
  noReturn: [425, 1.12, .9, 78, 0, 0],
  normal: [285, .72, .61, 84, 0, 1],
};
type Trial = keyof typeof controls;
function play(week: number, hero: number, serial: number, seed: number, trial: Trial, fixed?: number[]) {
  Date.now = () => weekEnds(week) - 86400000;
  const [reaction, errorX, errorZ, speed, yaw, recover] = controls[trial];
  const a = arenaFrom();
  Object.assign(a, { week, hero, serial, stage: 1, length: 6, wins: 3, best: 5, phase: 'pick' });
  const draw = rng(seed + 1122);
  for (let i = 1; i <= 5; i++) {
    a.stage = i;
    a.skills.push(fixed?.[i - 1] ?? choices(a)[Math.floor(draw() * 3)]);
  }
  a.phase = 'ready';
  const angle = ((seed % 2 ? 1 : -1) * yaw * Math.PI) / 180,
    cos = Math.cos(angle), sin = Math.sin(angle);
  Math.random = rng(seed);
  const g = new Match();
  g.hero = hero;
  g.islands.cleared.fill(10, 0, 6);
  g.islands.arena = arenaFrom(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(g.islands.arena, a);
  g.beginActivity('arena', arenaSlot(a));
  assert.equal(g.mode, 'play');
  assert.deepEqual(g.score, [0, 0]);
  assert.deepEqual(g.arena.skills, a.skills);
  const rand = rng(seed + 722);
  const tally = { wide: 0, split: 0, depth: 0, other: 0, ordinary: 0, super: 0, fusion: 0 };
  let prev = null, frames = 0, delay = 0, dx = 0, dz = 0, aim = null, onLanding = null;
  const win = g.won.bind(g);
  g.won = (side) => {
    if (side && g.phase === 'live') {
      const b = g.ball;
      const pose = onLanding ?? { x: g.x, z: g.z, reach: g.contactZone().reach };
      const x = Math.abs(pose.x - b.tx), z = Math.abs(pose.z - Math.abs(b.tz));
      if (b.fakeTarget != null || b.dest) tally.split++;
      else if (x > pose.reach && x >= z) tally.wide++;
      else if (z > 1) tally.depth++;
      else tally.other++;
      if (b.combo) tally.fusion++;
      else if (b.finisher >= 0) tally.super++;
      else tally.ordinary++;
    }
    win(side);
  };
  while (g.mode === 'play' && frames++ < 16000) {
    const p = g.ball;
    if (p !== prev) {
      prev = p;
      onLanding = aim = null;
      delay = reaction / 1000 + .1 * (rand() - .5);
      dx = (2 * rand() - 1) * errorX;
      dz = (2 * rand() - 1) * errorZ;
    }
    if (!p.to && p.bounced && !onLanding) onLanding = { x: g.x, z: g.z, reach: g.contactZone().reach };
    if (g.phase !== 'live') {
      g.joy = null;
      g.frame(1 / 30, 0, 0);
      continue;
    }
    if (!g.joy) g.joy = [450, 1240, 0, 0];
    if (frames % 3 === 0) {
      if (!p.to && !p.hidden && !p.warn && !p.split && p.age > delay &&
          (!p.bounced || g.time - g.lastDrop < .29)) {
        const target = g.contactZone();
        aim = [target.x + dx, Math.abs(target.z) + dz];
      }
      const x = (aim?.[0] ?? (recover ? 0 : g.x)) - g.x;
      const z = (aim?.[1] ?? (recover ? 7.8 : g.z)) - g.z;
      const d = Math.hypot(x, z);
      const gain = d < .39 ? 0 : Math.min(speed / d, 89);
      g.steer(450 + Math.round((x * cos - z * sin) * gain), 1240 + Math.round((x * sin + z * cos) * gain));
    }
    g.frame(1 / 30, g.joy[2], g.joy[3]);
  }
  assert.equal(g.mode, 'end');
  assert.equal(g.islands.offers.used, 0);
  assert.equal(g.score[1], tally.wide + tally.split + tally.depth + tally.other);
  assert.equal(g.islands.m1.balls, g.lastWin ? 0 : 12);
  return { trial, seed, week, hero, serial, cards: a.skills, rival: g.opponent(), event: g.eventId,
    frames, ...tally, won: Number(!g.lastWin), scored: g.score[0], conceded: g.score[1] };
}
const root = 'qa-output/m3/night7/arena/';
mkdirSync(root, { recursive: true });
const results = [], originalDate = Date.now, random = Math.random;
const groups = Number(process.argv[3]);
const paired = process.argv[4] === 'paired';
const roster = [0, 1, 2, 3, 4, 5];
function sharedCards(week: number, serial: number, seed: number, skills: number[] = []): number[] | null {
  if (skills.length === 5) return skills;
  const byHero = roster.map((hero) => choices({
    ...arenaFrom(), week, hero, serial, phase: 'pick', skills, stage: skills.length + 1,
  }));
  const shared = byHero[0].filter((id) => byHero.every((cards) => cards.includes(id)));
  while (shared.length) {
    const next = shared.splice(seed % shared.length, 1)[0];
    const result = sharedCards(week, serial, Math.floor(seed / 3), [...skills, next]);
    if (result) return result;
  }
  return null;
}
try {
  for (const mode of (paired ? ['normal', 'slow', 'earlier'] : Object.keys(controls)) as Trial[]) {
    let wins = 0;
    for (let week = 2976; week <= 2981; week++) {
      for (let hero = 0; hero < 6; hero++) {
        for (let serial = 1; serial <= 6 * groups; serial++) {
          const seed = paired ? week * 25321 + serial * 6701 : week * 11807 + hero * 109 + serial * 9379;
          const fixed = paired ? sharedCards(week, serial, seed) : undefined;
          if (fixed === null) continue;
          const row = play(week, hero, serial, seed, mode, fixed);
          results.push(row);
          wins += row.won;
        }
      }
    }
    console.log(mode, wins, '/', results.filter(r => r.trial === mode).length);
  }
} finally {
  Date.now = originalDate;
  Math.random = random;
}
writeFileSync(root + process.argv[2] + '.json', JSON.stringify({ controls, results }));
