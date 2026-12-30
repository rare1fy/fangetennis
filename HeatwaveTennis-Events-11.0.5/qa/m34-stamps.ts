// Build and run in Node. Seeded movement-only games and controlled receipts
// use separate in-memory sessions. No browser or external save is required.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { Match } from "../src/core/match";
import { goalsFor, prizeFor, starCount, unlockedPrize } from "../src/core/m1";
import { stageInfo } from "../src/core/islandTour";
import {
  reunions,
  joins,
  canField,
  stampCount,
  souvenirs,
  stampRewards,
  routeAfterWin,
} from "../src/core/m3Career";
const oldRandom = Math.random;
const label = process.argv[2] || "after";
const dir = "qa-output/m3/returns";
function checkMiss(r: { missedStamp?: string }, need: boolean) {
  assert.equal(
    !!r.missedStamp?.trim(),
    label !== "baseline" && need,
    JSON.stringify(r),
  );
}
const rng = (seed: number) => () =>
  ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function play(
  n: number,
  seed: number,
  tier: number,
  revisit = false,
  collect = false,
) {
  const slot = n - 1,
    gym = Math.floor(slot / 10);
  Math.random = rng(seed);
  const ctl = rng(seed + 8972);
  const g = new Match();
  g.hero = revisit ? reunions.findIndex((c) => c.slot === slot) + 1 : 0;
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = revisit ? (n === 2 ? 3 : 10) : slot % 10;
  if (revisit) {
    g.islands.m1.stars[slot] = 1;
    g.islands.m1.stamps = (1 << (g.hero - 1)) - 1;
  }
  g.beginActivity("island", slot);
  let f = 0,
    prev = null,
    delay = 0,
    err = 0,
    dz = 0,
    wrong = false,
    ownMax = 0,
    own = 0;
  const fire = g.fire.bind(g);
  g.fire = (who, q, o, serve = false) => {
    if (serve) own = 0;
    else if (!who) ownMax = Math.max(ownMax, ++own);
    fire(who, q, o, serve);
  };
  while (g.mode === "play" && f++ < 26000) {
    const p = g.ball,
      zone = g.court?.zone;
    if (p !== prev) {
      prev = p;
      delay = [0.285, 0.38, 0.49][tier] + (ctl() - 0.5) * 0.1;
      err = [0.78, 1.24, 1.54][tier] * (ctl() * 2 - 1);
      dz = [0.64, 0.94, 1.18][tier] * (ctl() * 2 - 1);
      wrong = ctl() < 0.5;
    }
    const see = !p.to && !p.hidden && p.age > delay;
    let x = see ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx)) + err : 0;
    let z = see ? Math.abs(p.tz) + dz : 7.8;
    if (!see && collect && zone?.kind === "boost") {
      x = zone.x;
      z = zone.z;
    }
    x -= g.x;
    z -= g.z;
    const speed = [0.86, 0.76, 0.64][tier] / Math.max(0.53, Math.hypot(x, z));
    g.frame(1 / 30, x * speed, z * speed);
  }
  const r = g.m1Result;
  if (!r) throw Error("failed" + seed + " at " + n);
  const granted = revisit && g.lastWin === 0 && reunions[g.hero - 1].test(g);
  assert.equal(!!r.stamped, granted);
  checkMiss(r, revisit && !granted);
  return {
    n,
    seed,
    tier,
    miss: r.missedStamp || "",
    win: g.lastWin === 0,
    score: g.score.join("-"),
    stars: r.earned,
    after: r.after,
    perf: g.stat.perfect,
    long: g.stat.longest,
    own: ownMax,
    hit: g.court?.successes,
    ops: g.court?.opportunities,
    stamp: !!r.stamped,
    bits: g.islands.m1.stamps,
    boat: g.islands.m1.owned.includes("boat-tide"),
  };
}

// A second suite tests exact boundaries. Each match and each reward claim
// is checked after constructing a new Match from an isolated in-memory save.
function makeStore() {
  const map = new Map<string, string>();
  const store = {
    readStore: (k: string) => map.get(k) ?? null,
    writeStore: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  return () => new Match(store);
}
function story() {
  const load = makeStore();
  let game = load();
  game.islands.boxes = [1, 2, 3, 4].map((seq) => ({ seq, items: [seq] }));
  const log = [],
    actions = [];
  const playPoint = (
    slot: number,
    hero: number,
    win: boolean,
    skills: boolean,
    tag: string,
    miss = false,
    stamp = false,
    shutout = false,
    noWind = false,
  ) => {
    game.hero = hero;
    const before = game.islands.m1.stamps;
    const box = JSON.stringify(game.islands.boxes);
    game.beginActivity("island", slot, false, true);
    assert.equal(game.mode, "play");
    const k = game.target;
    const other = shutout ? 0 : 1;
    game.score = win ? [k - 1, other] : [Math.min(3, k - 2), k - 1];
    game.stat.perfect = skills ? 8 : 0;
    game.stat.longest = skills ? 7 : 2;
    if (game.court) {
      game.court.opportunities = noWind ? 0 : 3;
      game.court.successes = skills ? 3 : 0;
    }
    game.won(win ? 0 : 1);
    const r = game.m1Result;
    assert.ok(r, tag + " failed at " + slot);
    checkMiss(r, miss);
    assert.equal(!!r.stamped, stamp);
    const bits = game.islands.m1.stamps;
    assert.equal(stampCount(bits) - stampCount(before), +stamp);
    assert.equal(JSON.stringify(game.islands.boxes), box);
    assert.equal(game.islands.offers.used, 0);
    if (tag !== "main") {
      const route = routeAfterWin(game);
      if (stamp)
        assert.deepEqual(route, {
          label: "回到主线",
          slot: joins[hero],
          confirm: false,
        });
      else if (win && r.missedStamp)
        assert.deepEqual(route, { label: "再试回访", slot, confirm: true });
      else assert.equal(route, undefined);
    }
    const act = {
      tag,
      n: slot + 1,
      hero,
      win,
      score: game.score.join("-"),
      before: r.before,
      earned: r.earned,
      after: r.after,
      master: r.master,
      joined: r.recruit,
      miss: r.missedStamp || "",
      stamped: !!r.stamped,
      bits,
    };
    actions.push(act);
    game = load();
    assert.equal(game.islands.m1.stamps, bits);
    assert.equal(game.islands.m1.stars[slot], r.after);
    assert.deepEqual(
      souvenirs.filter((x) => game.islands.m1.owned.includes(x)),
      stampRewards(bits),
    );
    for (const id of souvenirs)
      assert(game.islands.m1.owned.filter((x) => x === id).length <= 1);
    return act;
  };
  for (let n = 1; n <= 40; n++) {
    const hero = joins.findIndex((j) => j === n);
    if (hero > 0) assert(!canField(game, hero));
    const main = playPoint(
      n - 1,
      0,
      true,
      !reunions.some((c) => c.slot === n - 1),
      "main",
    );
    if (hero < 1) continue;
    const card = reunions[hero - 1],
      slot = card.slot,
      gym = Math.floor(slot / 10);
    assert.equal(main.joined, hero);
    assert(canField(game, hero));
    const lost = playPoint(slot, hero, false, true, "lost-reunion", true);
    assert.equal(lost.after, 7);
    assert.equal(lost.master, hero > 1);
    const claims = [];
    if (hero > 1) {
      assert.equal(starCount(game.islands.m1, gym), 30);
      assert(unlockedPrize(game.islands.m1, gym).includes(30));
      for (const level of [30, 15, 5]) {
        const m = game.islands.m1;
        const prevBalls = m.balls,
          prevTickets = m.tickets;
        const prize = prizeFor(gym, level);
        assert(game.claimPrize(gym, level));
        game = load();
        assert(!game.claimPrize(gym, level));
        assert.equal(
          game.islands.m1.balls,
          prevBalls + (level === 15 ? 30 : 0),
        );
        assert.equal(
          game.islands.m1.tickets,
          prevTickets + Number(level === 5),
        );
        if (level === 30) assert(game.islands.m1.owned.includes(prize.id));
        claims.push(prize.label);
      }
    }
    playPoint(slot, 0, true, true, "wrong-player");
    playPoint(0, hero, false, false, "wrong-court");
    if (hero > 1) playPoint(slot, hero, true, false, "won-but-missed", true);
    const won = playPoint(slot, hero, true, true, "won-reunion", false, true);
    assert.equal(won.bits, (1 << hero) - 1);
    playPoint(slot, hero, true, true, "repeat-win");
    playPoint(slot, hero, false, false, "repeat-loss");
    log.push({
      name: game.names[hero],
      level: n,
      court: slot + 1,
      rule: card.tip,
      lost,
      claims,
      won,
      cosmetics: stampRewards(won.bits),
    });
  }
  assert.equal(game.islands.m1.stamps, 31);
  const ledger = game.islands.m1;
  const old = [...ledger.owned];
  ledger.owned = old.filter((x) => !souvenirs.includes(x));
  assert(game.saveIsland());
  game = load();
  assert.deepEqual(
    souvenirs.filter((x) => game.islands.m1.owned.includes(x)),
    souvenirs,
  );
  return {
    log,
    actions,
    claimed: game.islands.m1.claimed,
    progress: game.islands.cleared,
    wallet: game.islands.m1.balls,
    tickets: game.islands.m1.tickets,
  };
}
function exceptions() {
  const log = [];
  for (const [slot, hero, clear, shutout, stamp] of [
    [15, 3, 20, true, true],
    [38, 5, 40, false, true],
    [15, 3, 15, false, false],
  ] as const) {
    const g = new Match(),
      gym = Math.floor(slot / 10);
    g.hero = hero;
    g.islands.cleared.fill(10, 0, gym);
    g.islands.cleared[gym] = clear - gym * 10;
    g.circuit.xp[hero] = 1;
    g.beginActivity("island", slot);
    g.score = [g.target - 1, shutout ? 0 : 1];
    g.stat.longest = 2;
    g.won(0);
    const r = g.m1Result;
    assert.equal(!!r.stamped, stamp);
    checkMiss(r, false);
    log.push({
      n: slot + 1,
      hero,
      clear,
      shutout,
      long: g.stat.longest,
      wind: g.court?.opportunities,
      stamp: r.stamped || false,
      miss: r.missedStamp || "",
    });
  }
  return log;
}

function run() {
  const path = story(),
    edge = exceptions();
  const route = [],
    reviews = [],
    summary = [];
  for (let n = 7; n <= 29; n++) {
    for (let tier = 0; tier < 3; tier++)
      for (let i = 0; i < 6; i++) {
        const seed = 400001 + n * 109 + i * 65537;
        route.push(play(n, seed, tier));
      }
  }
  const boost = route
    .filter((g) => g.n === 19)
    .map((g) => play(19, g.seed, g.tier, false, true));
  for (const c of reunions) {
    for (let tier = 0; tier < 3; tier++)
      for (let i = 0; i < 48; i++)
        reviews.push(play(c.slot + 1, 201001 + i * 8527, tier, true));
  }
  for (const [group, batch] of [
    ["first", route],
    ["revisit", reviews],
    ["collect", boost],
  ] as const)
    for (const n of [...new Set(batch.map((g) => g.n))]) {
      const goals = goalsFor(n - 1).map((g) => g.label);
      const byTier = [0, 1, 2].map((t) => {
        const games = batch.filter((g) => g.n === n && g.tier === t);
        return {
          runs: games.length,
          win: games.filter((g) => g.win).length,
          stars: games.filter((g) => g.after === 7).length,
          stamp: games.filter((g) => g.stamp).length,
          lossFull: games.filter((g) => !g.win && g.after === 7).length,
          warning: games.filter((g) => g.miss).length,
        };
      });
      summary.push({
        group,
        n,
        target: stageInfo(n - 1).length,
        goals,
        byTier,
      });
    }
  const csv = [
    "模式,关卡,分制,胜利星,技巧星一,技巧星二,档位,场数,胜场,满星场,印章场,负局满星,未盖章提醒",
  ];
  for (const row of summary)
    for (const [i, v] of row.byTier.entries())
      csv.push(
        [
          row.group,
          row.n,
          row.target,
          ...row.goals,
          ["正常", "慢", "困难"][i],
          ...Object.values(v),
        ].join(","),
      );
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + "/" + label + ".csv", "\ufeff" + csv.join("\n"));
  writeFileSync(
    dir + "/" + label + ".json",
    JSON.stringify({ path, edge, summary, route, reviews, boost }),
  );
  console.log(label, route.length, reviews.length, boost.length);
  console.log(
    summary
      .filter((s) => s.group !== "first")
      .map((s) => [
        s.n,
        ...s.byTier.map((v) => [v.win, v.stars, v.stamp, v.warning].join("/")),
      ]),
  );
  console.log(
    path.log.map((v) => [
      v.name,
      v.court,
      v.lost.miss,
      v.won.bits,
      v.claims.join(" "),
    ]),
  );
}
try {
  run();
} finally {
  Math.random = oldRandom;
}
