import assert from 'node:assert/strict';
import { setPriority, constants } from 'node:os';
import { writeFileSync, mkdirSync } from 'node:fs';
import { Match } from '../src/core/match';
import { canField } from '../src/core/m3Career';
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
const out = 'qa-output/m3/treasure';
mkdirSync(out, { recursive: true });
const N = Number(process.argv[2] || 18),
  tag = process.argv[3] || 'after';
const rand = (n: number) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;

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
function measure(g: Match, slot: number, id: number, profile: string, attempt = 0, pursue = false) {
  const seed = id * 8599 + slot * 71237 + 957493 + attempt * 7121;
  Math.random = rand(seed);
  const ctrl = rand(seed + 25123);
  const slow = profile === 'slow';
  const size = slow ? 78 : 84;
  const hz = 30;
  const skip = g.islands.boxes.length === 4;
  g.beginActivity('island', slot, false, skip);
  assert.equal(g.mode, 'play');
  let old = null,
    wait = 0,
    ex = 0,
    ez = 0,
    f = 0,
    observed: [number, number] | null = null;
  while (g.mode === 'play' && f++ < 35000) {
    const b = g.ball;
    if (b !== old) {
      old = b;
      observed = null;
      wait = (slow ? 0.425 : 0.285) + 0.1 * (ctrl() - 0.5);
      ex = (2 * ctrl() - 1) * (slow ? 1.12 : 0.72);
      ez = (2 * ctrl() - 1) * (slow ? 0.9 : 0.61);
    }
    if (g.phase !== 'live') {
      g.joy = null;
      g.frame(1 / hz, 0, 0);
      continue;
    }
    if (!g.joy) g.joy = [450, 1240, 0, 0];
    if (f % 3 === 0) {
      if (
        !b.to &&
        !b.hidden &&
        b.age >= wait &&
        !b.warn &&
        !b.split &&
        (!b.bounced || g.time - g.lastDrop < 0.29)
      ) {
        const zone = g.contactZone();
        observed = [zone.x + ex, Math.abs(zone.z) + ez];
      }
      const hunt = pursue && b.to && g.treasure?.gem && !g.treasure.collected;
      const x = (hunt ? g.treasure.gem : (observed?.[0] ?? 0)) - g.x;
      const z = (hunt ? 4.2 : (observed?.[1] ?? 7.8)) - g.z;
      const r = Math.hypot(x, z);
      const gain = r < 0.39 ? 0 : Math.min(size / r, 89);
      g.steer(450 + Math.round(x * gain), 1240 + Math.round(z * gain));
    }
    g.frame(1 / hz, g.joy[2], g.joy[3]);
  }
  assert.equal(g.mode, 'end');
  assert.equal(g.islands.offers.used, 0);
  return {
    slot,
    id,
    profile,
    pursue,
    route: g.treasure?.route,
    won: g.lastWin === 0,
    hits: g.treasure?.hits,
    amount: g.m1Result?.treasure ?? 0,
    score: g.score,
  };
}
const games = [];
for (let id = 0; id < N; id++) {
  const profile = id % 2 ? 'normal' : 'slow';
  const fresh = new Match();
  for (let slot = 0; slot < 2; slot++) {
    for (let i = 0; i < 6; i++) {
      const game = measure(fresh, slot, id, profile, i);
      games.push(game);
      if (game.won) break;
    }
  }
  for (const slot of [6, 11, 16, 26, 33, 61, 91]) {
    const g = frontier(slot, 0, 0);
    games.push(measure(g, slot, id, profile));
    if (slot >= 30)
      for (const pursue of [false, true]) {
        const m = frontier(slot, 0);
        m.chooseTreasure(slot, true);
        games.push(measure(m, slot, id, profile, 0, pursue));
      }
  }
}
for (const slot of [0, 1, 6, 11, 16, 26, 33, 61, 91]) {
  const played = games.filter((g) => g.slot === slot);
  const won = played.filter((g) => g.won);
  console.log(
    slot,
    played.length,
    won.length,
    won.filter((g) => g.amount > 0).length,
    won.filter((g) => g.amount >= 6).length,
  );
}
for (const pursue of [false, true]) {
  const group = games.filter((g) => g.route === 'double' && g.pursue === pursue);
  console.log(pursue, group.length, group.filter((g) => g.won).length, group.filter((g) => g.amount).length);
}
writeFileSync(out + '/auto-' + tag + '.json', JSON.stringify(games));
