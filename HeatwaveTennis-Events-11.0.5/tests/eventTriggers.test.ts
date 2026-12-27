import { drawEventCue, eventCue } from "../src/effects/eventCue";
import { expect, it, vi } from "vitest";
import { Mesh, Scene } from "three";
import { Match } from "../src/core/match";
import { tourProfile } from "../src/core/tourAI";
import { stageInfo } from "../src/core/islandTour";
import { courtEvents } from "../src/present/courtEvents";

function shot(id: number, serve = true, x = 0, turns = 0) {
  const g = new Match();
  g.versus = true;
  g.hero = 0;
  g.rival = 1;
  g.play();
  g.phase = "live";
  g.eventId = id;
  g.time = 1;
  g.x = x;
  g.z = 8;
  g.ai = -6;
  g.aiZ = 10;
  g.turns = turns;
  g.ball = {
    x,
    z: 8,
    tx: 0,
    tz: 8,
    to: 0,
    h: 1.2,
    speed: 16,
    element: -1,
    finisher: -1,
    mix: -1,
  };
  g.fire(0, 1, 0, serve);
  Object.assign(g.ball, {
    sx: x,
    tx: x,
    sz: 8,
    tz: -8,
    element: -1,
    finisher: -1,
    mix: -1,
    spin: 0,
    duration: 0.8,
    skill: -1,
  });
  return g;
}
function tick(g: Match, frames: number) {
  for (let n = 0; n < frames; n++) {
    g.time += 1 / 120;
    g.advance(1 / 120, 0, 0);
  }
  return g.ball;
}
it("plays all 12 selectable events and registers every event including deuce", () => {
  const seen = new Set<number>();
  for (let id = 0; id <= 12; id++) {
    if (id === 4) continue;
    const g = new Match();
    g.demo10 = id;
    g.play();
    expect(g.eventId).toBe(id);
    seen.add(g.eventId);
    g.score = [10, 10];
    g.ready();
    expect(g.eventId).toBe(4);
    expect(g.energy).toEqual([1, 1]);
    seen.add(g.eventId);
  }
  expect(seen.size).toBe(13);
});
it("preserves scheduled events in 100 gyms including secondary rounds and deuce, and initializes all designated extreme rounds", () => {
  const seen = new Set<number>();
  for (let slot = 0; slot < 100; slot++) {
    const g = new Match();
    g.islands.cleared.fill(10);
    g.beginActivity("island", slot);
    expect(g.tourAI?.slot).toBe(slot);
    for (const round of [0, 1, ...g.stages.slice(-1)]) {
      g.score = [Math.floor(round / 2), Math.ceil(round / 2)];
      g.ready();
      const expected =
        slot === 99
          ? [0, 8, 2, 3, 9, 12][round % 6]
          : round % 2 && g.tourAI.secondary >= 0
            ? g.tourAI.secondary
            : stageInfo(slot).event;
      expect(g.eventId, "slot " + slot + " round " + round).toBe(expected);
      if (expected === 4 || g.ignition() === 3) expect(g.energy).toEqual([1, 1]);
      if (expected >= 0) seen.add(expected);
    }
  }
  expect(seen.size).toBe(13);
});
it("00 doubles base energy on returns only", () => {
  const g = shot(0, false);
  expect(g.energy[0]).toBe(2 * shot(-1, false).energy[0]);
  expect(g.energy[0]).toBe(2);
  expect(g.ball.charge106).toBe(true);
  expect(shot(0, true).energy[0]).toBe(0);
});
it.each([-6, -8, -10])("01 advances faster immediately after landing at %i", (tz) => {
  const a = shot(1),
    b = shot(-1);
  a.ball.tz = b.ball.tz = tz;
  tick(a, 106);
  tick(b, 106);
  expect(a.ball.bounced).toBe(true);
  expect(b.ball.bounced).toBe(true);
  expect(a.ball.z).toBeLessThan(b.ball.z);
  expect(a.ball.airTime).toBeCloseTo(b.ball.airTime * 0.94);
});
it("02 increases apex at the same rebound phase", () => {
  const a = shot(2),
    b = shot(-1);
  for (const g of [a, b]) {
    tick(g, 97);
    g.ball.age = g.ball.touchAge + g.ball.airTime * 0.5 - 1 / 120;
    tick(g, 1);
  }
  expect(a.ball.h).toBeCloseTo(b.ball.h * 1.41);
});
it("03 reverses crosswind each point without moving the landing", () => {
  for (const r of [0, 1]) {
    const g = shot(3);
    g.round = r;
    expect(tick(g, 48).x).toBeCloseTo(r ? 2.2 : -2.2);
    expect(tick(g, 48).x).toBeCloseTo(0);
  }
});
it("05 drops a peel, requires contact after landing, then allows a perfect sliding counter", () => {
  const g = shot(5),
    d = g.growth[0];
  d.wait10 = g.time;
  g.eventStep10(1 / 60);
  expect(d.peel).toBeTruthy();
  g.x = d.peel.x;
  g.z = d.peel.z;
  g.eventStep10(1 / 60);
  expect(d.slide10).toBe(0);
  g.time = d.peel.at + 0.01;
  g.eventStep10(1 / 60);
  expect(d.peel).toBeNull();
  expect(d.slide10).toBeCloseTo(g.time + 0.48);
  const p = { finisher: -1, jet10: 0 };
  g.strike10(0, 2, d, p, g.ball, false, false);
  expect(p.jet10).toBe(0.16);
  g.ball.jet10 = 0.16;
  expect(eventCue(g)[0]).toContain("刹车");
  Object.assign(g.ball, p);
  expect(eventCue(g)[0]).toContain("滑步反击");
  expect(g.energy[0]).toBe(0.25);
});
it.each([true, false])(
  "06 bends both serves and returns, ignores lightning ultimate (serve %s)",
  (serve) => {
    const g = shot(6, serve);
    expect(tick(g, 48).x).toBeCloseTo(0.82 * (1.72 + 0.48 * Math.sin(1.5)));
    const a = shot(6, serve);
    a.ball.finisher = 1;
    expect(tick(a, 48).x).toBeCloseTo(0);
  },
);
it("07 alternates sidelines and center, leaving a real warning before each lane opens", () => {
  const g = shot(7);
  g.x = 4;
  g.ai = -4.1;
  expect(g.pace10(0, g.growth[0])).toBe(1);
  expect(g.pace10(1, g.growth[1])).toBeCloseTo(1.18);
  g.time = 4;
  expect(g.pace10(1, g.growth[1])).toBe(1);
  g.x = 0;
  expect(g.pace10(0, g.growth[0])).toBe(1);
  g.time = 5;
  expect(g.pace10(0, g.growth[0])).toBeCloseTo(1.18);
  expect(g.pace10(1, g.growth[1])).toBe(1);
  g.time = 8.5;
  expect(g.pace10(0, g.growth[0])).toBe(1);
  expect(eventCue(g)).toEqual(["边路涨潮 2秒", false]);
});
it("08 requires a real middle crossing", () => {
  expect(tick(shot(8, true, 3.49), 54).netJet).toBe(0.36);
  expect(tick(shot(8, true, 3.51), 54).netJet).toBeUndefined();
});
it("09 shows a visual decoy only in the launch window and never changes the playable ball", () => {
  const g = shot(9),
    b = shot(-1),
    scene = new Scene(),
    render = courtEvents(scene),
    mesh = scene.getObjectByName("Court event") as Mesh;
  tick(g, 22);
  tick(b, 22);
  render(g);
  expect(mesh.visible).toBe(true);
  expect(g.ball.x).toBeCloseTo(b.ball.x);
  expect(g.ball.z).toBeCloseTo(b.ball.z);
  g.ball.split = true;
  render(g);
  expect(mesh.visible).toBe(false);
  g.ball.split = false;
  tick(g, 39);
  render(g);
  expect(mesh.visible).toBe(false);
});
it.each([
  [0, 0.75],
  [0.6, 0.5],
  [1.2, 0.25],
  [1.91, 0],
])("10 scores once on landing at a distance of %s", (err, gain) => {
  const g = shot(10);
  g.growth[1].target10 = err;
  tick(g, 105);
  expect(g.energy).toEqual([gain, 0]);
});
it("11 builds through three returns then speeds up the fourth", () => {
  const g = shot(11, false, 0, 3),
    b = shot(11, false, 0, 2);
  expect(g.ball.jet10).toBe(0.12);
  expect(b.ball.jet10 || 0).toBe(0);
  expect(tick(g, 83).z).toBeLessThan(tick(b, 83).z);
});
it("12 adds heat lift at the net and returns to the announced bounce point", () => {
  const g = shot(12),
    b = shot(-1);
  expect(tick(g, 48).h - tick(b, 48).h).toBeCloseTo(2.45);
  expect(tick(g, 48).h).toBeCloseTo(tick(b, 48).h);
});
it("indicates real activations only, including the mirrored wind direction, tide and fourth return", () => {
  const g = shot(3);
  expect(eventCue(g)[0]).toContain("左");
  g.ball.viewer106 = -1;
  expect(eventCue(g)[0]).toContain("右");
  g.eventId = 7;
  g.x = 5;
  expect(eventCue(g)).toEqual(["移速 +18%", true]);
  g.time = 4.2;
  expect(eventCue(g)).toEqual(["中路涨潮 1秒", false]);
  g.eventId = 8;
  expect(eventCue(g)[1]).toBe(false);
  g.ball.netJet = 0.36;
  expect(eventCue(g)[1]).toBe(true);
  g.eventId = 11;
  g.turns = 3;
  expect(eventCue(g)[1]).toBe(false);
  g.turns = 4;
  expect(eventCue(g)[1]).toBe(true);
});
it("yields the event badge for high lobs and split lanes crossing its safe area", () => {
  const g = shot(7);
  const project = () => [175, 195, 1];
  expect(() => drawEventCue(g, null, null, project, "sans-serif")).not.toThrow();
  g.ball.split = true;
  expect(() =>
    drawEventCue(g, null, null, () => [475, 195, 1], "sans-serif"),
  ).not.toThrow();
});

it.each([30, 60, 120])(
  "05 keeps skid distance stable and lets the player brake at %i Hz",
  (hz) => {
    function skid(input: number) {
      const g = shot(5),
        d = g.growth[0];
      d.peel = { x: 0, z: 8, at: g.time };
      d.vx = 4;
      let peak = 0;
      for (let i = 0; i < hz * 0.5; i++) {
        g.time += 1 / hz;
        g.advance(1 / hz, i / hz < 0.15 ? 0 : input, 0);
        peak = Math.max(peak, g.x);
      }
      expect(d.peel).toBeNull();
      return { x: g.x, peak };
    }
    const still = skid(0),
      reverse = skid(-0.55),
      forward = skid(0.55);
    expect(still.x).toBeCloseTo(2.1, 4);
    expect(reverse.peak).toBeGreaterThan(1);
    expect(reverse.x).toBeLessThan(0.75);
    expect(forward.x).toBeGreaterThan(still.x + 1);
  },
);

it.each([-1, 0, 49, 99])(
  "05 prevents an AI holding its target from braking in the contact tick (profile %i)",
  (slot) => {
    const g = shot(5);
    g.versus = false;
    if (slot >= 0) g.tourAI = tourProfile(slot);
    g.ai = 2;
    g.aiZ = 8;
    g.growth[1].vx = 0;
    g.growth[1].peel = { x: 2, z: 8, at: g.time };
    g.ball.read = { aim: 2, depth: 8, at: g.time + 1 };
    tick(g, 10);
    expect(g.growth[1].peel).toBeNull();
    expect(2 - g.ai).toBeGreaterThan(0.6);
    tick(g, 49);
    expect(g.ai).toBeCloseTo(2, 3);
  },
);

it.each([30, 60, 120])(
  "05 mirrors a one-finger brake and requires real contact to counter at %i Hz",
  (hz) => {
    function receive(seat: number, lead: number, steer: boolean) {
      const g = shot(5),
        p = g.ball,
        dir = seat ? -1 : 1;
      g.hero = g.rival = 0;
      g.x = 1.8;
      g.ai = -1.8;
      g.z = g.aiZ = 8;
      g.tries = [true, true]; // No random rescue in a test of ordinary reach.
      Object.assign(p, {
        x: 1.8 * dir,
        sx: 1.8 * dir,
        tx: 1.8 * dir,
        z: (8 - (16 * lead) / 0.9) * dir,
        sz: -8 * dir,
        tz: 8 * dir,
        to: seat,
        duration: 0.9,
        age: 0.9 - lead,
        cutSpin: 0,
        emberServe: false,
      });
      g.growth[seat].peel = { x: 1.8 * dir, z: 8, at: g.time };
      g.growth[seat].vx = 4 * dir;
      for (let i = 0; i < hz && g.ball === p && g.phase === "live"; i++) {
        const dx = steer && i / hz >= 0.15 ? -1 : 0;
        g.secondInput = [seat ? dx : 0, 0];
        g.time += 1 / hz;
        g.advance(1 / hz, seat ? 0 : dx, 0);
      }
      return {
        bounced: p.bounced,
        returned: g.ball !== p,
        counter: !!g.ball.slipCounter,
        boost: g.ball.jet10 || 0,
      };
    }
    for (const seat of [0, 1]) {
      expect(receive(seat, 0.05, false).counter).toBe(true);
      expect(receive(seat, 0.24, true)).toEqual({
        bounced: true,
        returned: true,
        counter: true,
        boost: 0.16,
      });
      expect(receive(seat, 0.24, false).counter).toBe(false);
      expect(receive(seat, 0.34, false).returned).toBe(false);
    }
  },
);

it("06 reverses the lateral pull through the net, preserves the target and samples only at contact", () => {
  const g = shot(6);
  const launch = g.ball.wind10;
  expect(tick(g, 12).x).toBeLessThan(-0.2);
  g.time += 2;
  expect(tick(g, 52).x).toBeGreaterThan(2.5);
  expect(g.ball.wind10).toBe(launch);
  expect(tick(g, 32).x).toBeCloseTo(0);
});

it("07 marks the next lane on the ground before either player gets a boost, including reduced motion", () => {
  const scene = new Scene(),
    render = courtEvents(scene),
    g = shot(7);
  const mesh = scene.getObjectByName("Court event") as Mesh;
  g.motionOK = false;
  g.ai = 0;
  for (const [at, center] of [
    [3.51, true],
    [8.51, false],
  ] as const) {
    g.time = at;
    render(g);
    expect(g.pace10(0, g.growth[0])).toBe(1);
    expect(g.pace10(1, g.growth[1])).toBe(1);
    const pos = mesh.geometry.getAttribute("position");
    const count = mesh.geometry.drawRange.count;
    expect(count).toBeGreaterThan(0);
    for (let n = 0; n < count; n++) {
      expect(Math.abs(pos.getX(n)) < 2).toBe(center);
      expect(pos.getY(n)).toBeLessThan(0.04);
    }
    g.time = at + 1.5;
    render(g);
    expect(mesh.geometry.drawRange.count).toBeLessThanOrEqual(pos.count);
    expect(eventCue(g)[1]).toBe(center);
  }
});

it("07 uses the same boost and warning window for humans and the CPU on both sides", () => {
  const g = shot(7);
  g.versus = false;
  for (const x of [-4.01, -4, -1.65, -1.64, 0, 1.64, 1.65, 4, 4.01]) {
    g.x = x;
    g.ai = -x;
    for (const time of [3.49, 3.5, 4.99, 5, 8.49, 8.5, 9.99, 10]) {
      g.time = time;
      const active =
        time === 10 || time < 3.5
          ? Math.abs(x) > 4
          : time >= 5 && time < 8.5 && Math.abs(x) < 1.65;
      for (const seat of [0, 1])
        expect(g.pace10(seat, g.growth[seat])).toBeCloseTo(active ? 1.18 : 1);
      expect(eventCue(g)[1]).toBe(active);
    }
  }
});

it("09 separates from the shot then clears the last 300ms and never overlaps hidden or split skills", () => {
  const g = shot(9),
    scene = new Scene(),
    render = courtEvents(scene);
  const mesh = scene.getObjectByName("Court event") as Mesh;
  function lane(frames: number) {
    tick(g, frames);
    render(g);
    expect(mesh.visible).toBe(true);
    return Math.abs(mesh.geometry.getAttribute("position").getX(6) - g.ball.x);
  }
  const start = lane(4),
    late = lane(44);
  expect(late).toBeGreaterThan(start + 1.7);
  g.ball.hidden = true;
  render(g);
  expect(mesh.visible).toBe(false);
  g.ball.hidden = false;
  tick(g, 13);
  render(g);
  expect(mesh.visible).toBe(false);
  expect(g.ball.bounced).toBeFalsy();
});

it("12 moves the actual first bounce deeper, advertises it from launch and allows extra travel time", () => {
  const random = vi.spyOn(Math, "random").mockReturnValue(0.44);
  try {
    const normal = shot(-1),
      volcanic = shot(12);
    for (const g of [normal, volcanic]) g.fire(0, 1, 0, true);
    const bz = volcanic.ball.tz;
    expect(Math.abs(bz)).toBeGreaterThan(Math.abs(normal.ball.tz) + 0.5);
    expect(Math.abs(bz)).toBeLessThanOrEqual(10.65);
    expect(volcanic.ball.duration - normal.ball.duration).toBeCloseTo(0.1);
    for (let i = 0; i < 240 && !volcanic.ball.bounced; i++) tick(volcanic, 1);
    expect(volcanic.ball.bounced).toBe(true);
    expect(volcanic.lastMark.z).toBeCloseTo(bz);
    expect(volcanic.ball.tz).toBe(bz);
  } finally {
    random.mockRestore();
  }
});

it("volcano limits the CPU push into the backcourt while retaining the player's deeper shot", () => {
  const random = vi.spyOn(Math, "random").mockReturnValue(0.44);
  try {
    for (const [slot, losses, extension] of [[3,0,0.35],[36,0,0.65],[53,5,0.35],[61,0,0.9],[68,2,0.68]]) {
      for (const who of [0,1]) {
        const normal = shot(-1), volcanic = shot(12);
        for (const g of [normal,volcanic]) {
          g.tourAI = tourProfile(slot, losses);
          g.fire(who, 1, 0, true);
        }
        expect(Math.abs(volcanic.ball.tz) - Math.abs(normal.ball.tz)).toBeCloseTo(who===0?1.35:extension);
        expect(volcanic.ball.duration-normal.ball.duration).toBeCloseTo(0.1);
      }
    }
  } finally {
    random.mockRestore();
  }
});
