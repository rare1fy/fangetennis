import { it, expect, afterEach, vi } from "vitest";
import { Match } from "../src/core/match";
import { assistSets } from "../src/core/tourAI";
import { stats97 } from "../src/core/data";
import {
  gearFrom,
  gearOwner,
  grantGear,
  wearGear,
  activeGear,
  gearStats,
  craftGear,
  gearPrice,
} from "../src/equipment/gear";
import { GearPlay, gearFlight, islandKit } from "../src/equipment/effects";

afterEach(() => vi.restoreAllMocks());
const kit = (set: number, tier = 2) =>
  [0, 1, 2].map((i) => tier * 30 + set * 3 + i);
const campaign = (set: number, hero = 0, full = true) => {
  const g = new Match();
  g.home();
  g.hero = hero;
  g.gear = gearFrom({ owned: [] });
  kit(set)
    .slice(0, full ? 3 : 2)
    .forEach((id) => {
      grantGear(g, id);
      wearGear(g, hero, id);
    });
  g.beginActivity("island", 0);
  return g;
};

it("all 90 pieces have one owner at a time, protect against corrupt saves, and recycle at a loss", () => {
  const g = { gear: gearFrom({ owned: [] }) };
  for (let id = 0; id < 90; id++) {
    expect(grantGear(g, id)).toBe(true);
    const before = g.gear.shards;
    expect(grantGear(g, id)).toBe(false);
    expect(g.gear.shards - before).toBe(gearPrice[Math.floor(id / 30)] / 4);
    for (let hero = 0; hero < 6; hero++) {
      expect(wearGear(g, hero, id)).toBe(true);
      expect(gearOwner(g, id)).toBe(hero);
      expect(g.gear.slots.flat().filter((n) => n === id).length).toBe(1);
    }
    expect(wearGear(g, 5, id)).toBe(true);
    expect(gearOwner(g, id)).toBe(-1);
  }
  expect(
    gearFrom({
      owned: [92, 3, 4, 3, -2],
      slots: [
        [3, 4, 4],
        [3, 4, 2],
      ],
    }).slots.slice(0, 2),
  ).toEqual([
    [3, 4, -1],
    [-1, -1, -1],
  ]);
  const fresh = { gear: gearFrom() };
  expect(craftGear(fresh, 89)).toBe(false);
  fresh.gear.shards = 36;
  expect(craftGear(fresh, 89)).toBe(true);
  expect(fresh.gear.shards).toBe(0);
  expect(craftGear(fresh, 89)).toBe(false);
});

it("quality budget, full loadout stat ceiling and speed floor apply to all six heroes", () => {
  expect(activeGear([9, 40, 71])).toEqual({ two: 3, three: 3 });
  expect(activeGear([9, 40, 68])).toEqual({ two: 3, three: -1 });
  expect(activeGear([-1, -1, -1])).toEqual({ two: -1, three: -1 });
  for (let h = 0; h < 6; h++) {
    for (let tier = -1; tier < 3; tier++) {
      const slots = tier < 0 ? [-1, -1, -1] : kit(0, tier);
      const stats = gearStats(h, slots);
      expect(stats.reduce((a, b) => a + b, 0)).toBe(
        [355, 378, 383, 390][tier + 1],
      );
      expect(stats.every((x, i) => x <= stats97[h][i])).toBe(true);
      if (tier === 2) expect(stats).toEqual(stats97[h]);
      const g = campaign(0, h),
        p = new GearPlay(h, slots);
      g.turns = 0;
      expect(p.move(g)).toBeGreaterThanOrEqual(0.98);
      g.turns = 30;
      expect(p.move(g)).toBeGreaterThanOrEqual(0.966);
    }
  }
});

it("ordinary, training and network play never pick up the island kit", () => {
  const g = campaign(0);
  expect(g.islandGear?.three).toBe(0);
  g.training = 9;
  expect(islandKit(g)).toBeNull();
  g.training = -1;
  g.versus = true;
  expect(islandKit(g)).toBeNull();
  g.versus = false;
  g.home();
  g.play();
  expect(g.islandGear).toBeNull();
});

function rally(set: number, full = true) {
  const g = campaign(set, 0, full);
  g.time = 5;
  g.eventId = -1;
  const k = g.islandGear!;
  function hit(quality = 1, incoming = -1, finisher = -1) {
    g.ball = {
      x: 0,
      z: 7,
      h: 1,
      to: 1,
      tx: 4,
      tz: -7,
      duration: 1,
      element: -1,
      finisher,
      fusion: -1,
      airTime: 0.5,
    };
    k.strike(g, quality, { ...g.ball, finisher: incoming });
    return g.ball;
  }
  return { g, k, hit };
}

it("arc, decoy and lava trigger only on eligible returns", () => {
  const a = rally(0);
  a.hit(2);
  a.hit(2);
  expect(a.hit(1, -1, 2).gearArc).toBeUndefined();
  const banana = a.hit();
  expect(banana.gearArc).toBeLessThan(0);
  expect(banana.gearBend).toBeLessThan(0);
  expect(a.hit().gearArc).toBeUndefined();
  const b = rally(1);
  for (let i = 0; i < 4; i++) expect(b.hit().gearPhantom).toBeUndefined();
  const fake = b.hit();
  expect(fake.gearPhantom).toBe(true);
  expect(fake.fakeTarget * fake.tx).toBeLessThan(0);
  const c = rally(2);
  vi.spyOn(Math, "random").mockReturnValue(0.149);
  const fire = c.hit();
  expect(fire.gearKick && fire.gearLow).toBe(true);
  c.k.bounce(c.g, fire);
  expect(fire.airTime).toBeCloseTo(0.45);
  vi.spyOn(Math, "random").mockReturnValue(0.15);
  expect(c.hit().gearKick).toBeUndefined();
});

it("magnet and dash honor contact, direction, distance and cooldown", () => {
  const a = rally(3);
  for (let i = 0; i < 4; i++) a.hit();
  expect(a.k.trySave(a.g, 0.41)).toBe("");
  expect(a.k.trySave(a.g, 0.4)).toBe("磁力吸附");
  for (let i = 0; i < 4; i++) a.hit();
  expect(a.k.trySave(a.g, 0.4)).toBe("");
  a.g.round++;
  expect(a.k.trySave(a.g, 0.4)).toBe("磁力吸附");
  const { g, k, hit } = rally(4);
  g.dive[0] = g.time;
  hit();
  g.ball.to = 0;
  g.x = 0;
  k.step(g, -1, 1);
  expect(g.x).toBe(0);
  k.step(g, 1, 1);
  expect(g.x).toBe(0.65);
  g.time++;
  g.dive[0] = g.time;
  hit();
  g.ball.to = 0;
  g.ball.tx = 5;
  k.step(g, 1, 1);
  expect(g.x).toBe(0.65);
  g.time += 7;
  k.step(g, 1, 1);
  expect(g.x).toBe(1.3);
});

it("ice expires, lucky alternate shots do not stack, gravity is monotone through impact", () => {
  const a = rally(5);
  for (let i = 0; i < 4; i++) a.hit(2);
  const ice = a.hit();
  expect(ice.gearLow && ice.gearIce).toBe(true);
  a.k.bounce(a.g, ice);
  a.g.ai = ice.tx;
  a.g.aiZ = 7;
  a.k.step(a.g, 0, 1);
  expect(Math.abs(a.g.growth[1].sidePush)).toBe(0.7);
  a.g.growth[1].sidePush = 0;
  a.k.bounce(a.g, ice);
  a.g.time += 2.1;
  a.k.step(a.g, 0, 1);
  expect(a.g.growth[1].sidePush).toBe(0);
  const b = rally(6);
  for (let i = 0; i < 5; i++) expect(b.hit().gearKind).toBeUndefined();
  expect([0, 1, 2, 7, 10]).toContain(b.hit().gearKind);
  b.g.round++;
  b.g.score = [0, b.g.finishLine];
  expect(b.hit().gearKind).toBeDefined();
  b.g.time += 5;
  expect(b.hit().gearKind).toBeUndefined();
  const c = rally(7);
  for (let i = 0; i < 3; i++) c.hit(2);
  const jet = c.hit();
  for (const net of [0.25, 0.5, 0.7]) {
    let prev = 0, speed = 1;
    for (let i = 1; i <= 100; i++) {
      const ratio = gearFlight(jet, i / 100, net);
      const delta = (ratio - prev) * 100;
      expect(delta).toBeGreaterThanOrEqual(speed - 1e-8);
      prev = ratio;
      speed = delta;
      if (i / 100 <= net) expect(ratio).toBe(i / 100);
      if (ratio >= 1) break;
    }
    expect(prev).toBeGreaterThanOrEqual(1);
    expect(speed).toBeGreaterThan(1);
  }
});

it("phoenix rescue is once per match, star copies the next eligible perfect return only", () => {
  const a = rally(8);
  a.g.score = [0, a.g.finishLine];
  expect(a.k.move(a.g)).toBe(1.04);
  a.g.score = [0, a.g.finishLine];
  expect(a.k.trySave(a.g, 0.8)).toBe("凤凰扑救");
  expect(a.k.trySave(a.g, 0.8)).toBe("");
  for (let id = 0; id < 6; id++) {
    const b = rally(9);
    b.g.energy[0] = 0;
    b.hit(2, id);
    expect(b.g.energy[0]).toBe(0.25);
    expect(b.hit(2, -1, 4).gearKind).toBeUndefined();
    expect(b.hit(2).gearKind).toBe([2, 11, 5, 0, 1, 12][id]);
    expect(b.hit(2).gearKind).toBeUndefined();
  }
});

it("guarantees a banana charge every seventh return and a lava kick by the tenth eligible shot", () => {
  const banana = rally(0, false);
  for (let i = 0; i < 7; i++) expect(banana.hit().gearArc).toBeUndefined();
  const arc = banana.hit();
  expect(arc.gearArc).toBe(-2.04);
  expect(arc.gearBend).toBeUndefined();
  const lava = rally(2, false);
  vi.spyOn(Math, "random").mockReturnValue(0.95);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 9; i++) expect(lava.hit().gearKick).toBeUndefined();
    expect(lava.hit(2, -1, 3).gearKick).toBeUndefined();
    const kick = lava.hit();
    expect(kick.gearKick).toBe(true);
    expect(kick.gearLow).toBeUndefined();
    lava.g.eventId = 1;
    lava.k.bounce(lava.g, kick);
    expect(kick.airTime).toBeCloseTo(0.485);
  }
});

it("limits ice slips, avoids consecutive identical lucky shots, and bounds gravity hold time", () => {
  const { g, k, hit } = rally(5);
  for (let i = 0; i < 4; i++) hit(2);
  const ice = hit();
  g.ai = 4;
  g.aiZ = 7;
  const slip = () => {
    g.growth[1].sidePush = 0;
    k.bounce(g, ice);
    k.step(g, 0, 1);
    return Math.abs(g.growth[1].sidePush);
  };
  expect(slip()).toBeCloseTo(0.7);
  g.time += 2.64;
  expect(slip()).toBe(0);
  g.time += 0.02;
  expect(slip()).toBeCloseTo(0.7);
  const lucky = rally(6);
  vi.spyOn(Math, "random").mockReturnValue(0.01);
  let previous = -1;
  for (let i = 0; i < 120; i++) {
    const kind = lucky.hit().gearKind;
    if ((i + 1) % 6 === 0) {
      expect([0, 1, 2, 7, 10]).toContain(kind);
      expect(kind).not.toBe(previous);
      previous = kind;
    } else expect(kind).toBeUndefined();
  }
  for (const full of [false, true]) {
    const gravity = rally(7, full);
    for (let i = 0; i < 3; i++) gravity.hit(2);
    const jet = gravity.hit();
    expect(jet.gearJet).toBe(full ? 0.38 : 0.22);
    expect(gearFlight(jet, 0.5, 0.5)).toBe(0.5);
    expect(gearFlight(jet, 0.7, 0.5)).toBeCloseTo(0.7 + jet.gearJet * 0.135);

  }
});

it("checks movement and rescue limits when only the first two parts are active", () => {
  const magnet = rally(3, false);
  for (let j = 0; j < 4; j++) magnet.hit();
  expect(magnet.k.trySave(magnet.g, 0.201)).toBe("");
  expect(magnet.k.trySave(magnet.g, 0.2)).toBe("磁力吸附");
  const { g, k, hit } = rally(4, false);
  g.dive[0] = g.time;
  hit();
  g.ball.to = 0;
  g.x = 0;
  k.step(g, 1, 1);
  expect(g.x).toBe(0.32);
  const fire = rally(8, false);
  fire.g.score = [0, 0];
  expect(fire.k.move(fire.g)).toBe(fire.k.pace);
  fire.g.score = [0, 1];
  expect(fire.k.move(fire.g)).toBeCloseTo(fire.k.pace * 1.04);
  fire.g.target = 3;
  expect(fire.k.move(fire.g)).toBe(fire.k.pace);
  fire.g.score = [0, 2];
  expect(fire.k.move(fire.g)).toBeCloseTo(fire.k.pace * 1.04);
  fire.g.eventId = 7;
  fire.g.time = 1;
  fire.g.x = 4.1;
  expect(fire.k.move(fire.g)).toBe(fire.k.pace);
  fire.g.score = [0, fire.g.finishLine];
  expect(fire.k.trySave(fire.g, 0.2)).toBe("");
});

it("copies at most once per three returns and never grants a copied element on a two-piece kit", () => {
  for (const full of [false, true]) {
    const { hit, g } = rally(9, full);
    g.energy[0] = 0;
    hit(2, 1);
    hit(2, 2, 4);
    expect(g.energy[0]).toBe(0.25);
    expect(hit(2).gearKind).toBe(full ? 11 : undefined);
    hit(2, 2);
    expect(g.energy[0]).toBe(0.5);
    expect(hit(2).gearKind).toBe(full ? 5 : undefined);
    g.energy[0] = 3.9;
    hit();
    hit(2, 2);
    expect(g.energy[0]).toBe(4);
  }
});

it("loans each gym recommendation without transferring ownership or the next match", () => {
  for (const [gym, set] of assistSets.entries()) {
    const g = new Match();
    g.home();
    g.islands.cleared.fill(10);
    const stage = gym * 10 + 1;
    g.islands.losses[stage] = 5;
    g.hero = 2;
    const gear = JSON.stringify(g.gear);
    g.beginActivity("island", stage, true);
    expect(g.islandGear?.three).toBe(set);
    expect(g.islandGear?.stats).toEqual(stats97[g.hero]);
    expect(JSON.stringify(g.gear)).toBe(gear);
    g.home();
    g.beginActivity("island", stage, true);
    expect(g.islandTrial).toBe(false);
    expect(g.islandGear?.three).toBe(-1);
    expect(JSON.stringify(g.gear)).toBe(gear);
  }
});

it("sixty playable hero and set combinations reach settlement with finite flight and movement", () => {
  let seed = 112705;
  vi.spyOn(Math, "random").mockImplementation(
    () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  );
  for (let h = 0; h < 6; h++)
    for (let set = 0; set < 10; set++) {
      const g = campaign(set, h);
      expect(g.islandGear?.three).toBe(set);
      for (let i = 0; i < 24000 && g.mode !== "end"; i++) {
        const p = g.ball,
          dx = p.to === 0 ? p.tx - g.x : -g.x;
        g.frame(0.032, Math.abs(dx) < 0.4 ? 0 : Math.sign(dx), 0);
        if (
          g.phase === "live" &&
          !Number.isFinite(
            g.ball.x +
              g.ball.z +
              g.ball.h +
              g.x +
              g.ai +
              (g.ball.split ? g.ball.ghost : 0),
          )
        )
          throw Error("nonfinite " + h + "/" + set);
      }
      expect(g.mode).toBe("end");
    }
}, 30000);
