import { afterEach, describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { goalsFor } from '../src/core/m1';
import { courtKinds, courtShot, insideCourtZone, stepCourt, type CourtKind } from '../src/core/m2Court';
import { roomSpeed } from '../src/core/movement';
import { gearFrom, grantGear, wearGear } from '../src/equipment/gear';

const stages = { lava: 2, boost: 12, ice: 24, wind: 31, phantom: 42, star: 52 };
const kinds = Object.keys(stages) as CourtKind[];
const dt = 1 / 60;

function stage(slot: number, hero = 0) {
  const g = new Match();
  g.hero = hero;
  g.islands.cleared.fill(10);
  g.beginActivity('island', slot);
  return g;
}

// Feed an ordinary, readable shot through the same hook used after Match.fire().
function feed(g: Match, who: number, serve = false) {
  g.phase = 'live';
  g.ball = {
    x: 0, z: who ? -9 : 9, h: 1, to: 1 - who, tx: -2, tz: who ? 8 : -8,
    finisher: -1, element: -1, duration: 1, age: 0, wind10: -1.8, speed: 20,
  };
  courtShot(g, who, serve);
}
function touch(g: Match) {
  const z = g.court.zone;
  g.x = z.x;
  g.z = z.z;
  g.time = z.at;
  stepCourt(g, dt, 0);
}

afterEach(() => vi.restoreAllMocks());

describe('M2 scope and star migration', () => {
  it('changes only forty specialty goals, keeps all stable IDs and avoids permanent ground conflicts', () => {
    const slots = Array.from({ length: 100 }, (_, i) => i);
    expect(slots.filter(s => courtKinds(s).length)).toHaveLength(40);
    for (const slot of slots) {
      const g = stage(slot), goals = goalsFor(slot);
      expect(goals.map(v => v.id)).toEqual([0, 1, 2].map(n => 'm1-' + slot + '-' + n));
      expect(g.court != null).toBe(goals[2].key === 'court');
      if (!g.court) continue;
      expect(goals[2]).toMatchObject({ version: 2, alternative: 'score', fallbackMin: 2 });
      expect(courtKinds(slot)).toEqual(g.court.kinds);
      if (!g.court.kinds.includes('phantom')) expect([5, 7, 10]).not.toContain(g.eventId);
    }
    for (const n of [-1, 15, 22, 32, 100, 2.5]) expect(courtKinds(n)).toEqual([]);
    for (let i = 0; i < 10; i++) expect(slots.slice(i * 10, i * 10 + 10).filter(s => courtKinds(s).length)).toHaveLength(4);
  });

  it.each([[0, 0, 1, false], [0, 0, 2, true], [1, 0, 2, true], [2, 1, 2, false], [2, 2, 0, true]] as const)(
    'uses score fallback only with insufficient opportunities (%i offered, %i successful, %i points)',
    (opportunities, successes, points, met) => {
      const g = stage(9);
      g.islands.m1.stars[9] = 5;
      Object.assign(g.court, { opportunities, successes });
      g.score = [points, g.target - 1];
      g.won(1);
      expect(!!(g.m1Result.earned & 4)).toBe(met);
      expect(g.islands.m1.stars[9] & 5).toBe(5);
    },
  );

  it('consumes no random draws and clears the match state on exit', () => {
    const g = stage(stages.star);
    const spy = vi.spyOn(Math, 'random');
    feed(g, 0, true);
    touch(g);
    expect(spy).not.toHaveBeenCalled();
    g.pauseGame();
    g.play(false);
    expect(g.court.stars).toBe(1);
    g.home();
    expect(g.court).toBeNull();
    g.startSolo();
    expect(g.court).toBeNull();
  });
});

describe('M2 court interaction', () => {
  it('reaches the real shot and movement hooks in every featured stage with all six heroes', () => {
    let seed = 127;
    vi.spyOn(Math, 'random').mockImplementation(() => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const missing: string[] = [];
    for (let slot = 0; slot < 100; slot++) {
      if (!courtKinds(slot).length) continue;
      for (let hero = 0; hero < 6; hero++) {
        const g = stage(slot, hero);
        for (let tick = 0; tick < 1800 && g.mode === 'play' && !g.court.opportunities; tick++) {
          const z = g.court.zone;
          const target = z && (z.kind === 'star' || z.kind === 'boost') ? z :
            g.ball.to ? { x: 0, z: 8.2 } : { x: g.ball.tx, z: g.ball.tz };
          const x = target.x - g.x, depth = target.z - g.z;
          const scale = Math.max(0.45, Math.hypot(x, depth));
          g.frame(1 / 30, x / scale, depth / scale);
        }
        if (!g.court.opportunities) missing.push((slot + 1) + '/' + hero);
      }
    }
    expect(missing).toEqual([]);
  }, 30000);

  it.each(kinds)('supports success and a miss with each hero on %s', kind => {
    for (let hero = 0; hero < 6; hero++) {
      for (const success of [true, false]) {
        const g = stage(stages[kind], hero), c = g.court;
        const air = kind === 'wind' || kind === 'phantom';
        feed(g, +air, true);
        const z = c.zone;
        expect(z.kind).toBe(kind);
        expect(z.z - z.rz).toBeGreaterThan(0);
        if (air) {
          if (kind === 'phantom') expect(g.ball.fakeTarget).toBeGreaterThan(0);
          else expect(z.dir).toBe(Math.sign(g.ball.wind10));
          if (success) feed(g, 0);
        } else if (kind === 'lava' || kind === 'ice') {
          g.x = z.x;
          g.z = z.z;
          g.time = z.at - 0.01;
          stepCourt(g, dt, 0);
          expect(c.effect).toBeNull();
          if (success) {
            g.x = 0;
            g.time = z.at;
            feed(g, 1);
            stepCourt(g, dt, 0);
            feed(g, 0);
          } else touch(g);
        } else if (success) touch(g);
        g.time += 1;
        if (success) {
          feed(g, 1);
          feed(g, 0);
          expect(c.zone).toBeNull();
        }
        g.won(success ? 0 : 1);
        expect(c).toMatchObject({ successes: +success, opportunities: 1, effect: null, zone: null, feedbackKind: kind });
      }
    }
  });

  it('matches the displayed ellipse, expires the sprint and stops an ice slide on counter-steer', () => {
    const g = stage(stages.boost);
    feed(g, 0, true);
    const z = g.court.zone;
    expect(insideCourtZone(z, z.x + z.rx * 0.9, z.z)).toBe(true);
    expect(insideCourtZone(z, z.x + z.rx * 0.9, z.z + z.rz * 0.9)).toBe(false);
    const pace = roomSpeed(g, 1);
    touch(g);
    expect(roomSpeed(g, 1)).toBeCloseTo(pace * 1.12);
    g.time += 2;
    stepCourt(g, dt, 1);
    expect(roomSpeed(g, 1)).toBeCloseTo(pace);
    const ice = stage(stages.ice);
    feed(ice, 0, true);
    ice.growth[0].vx = 8;
    touch(ice);
    const x = ice.x;
    ice.time += dt;
    stepCourt(ice, dt, 0);
    expect(ice.x).toBeGreaterThan(x);
    stepCourt(ice, dt, -1);
    expect(ice.court.effect).toBeNull();
  });

  it('rewards two different points once, leaving no boost in the next point', () => {
    const g = stage(stages.star);
    for (let i = 1; i <= 2; i++) {
      feed(g, 0, true);
      touch(g);
      expect(g.court.stars).toBe(i % 2);
      expect(g.court.effect).toBe(i === 2 ? 'star' : null);
      g.won(0);
      g.ready();
      expect(g.court.effect).toBeNull();
    }
    expect(g.court.successes).toBe(2);
  });

  it('shares the sprint ceiling with equipment, flow and recovery for every hero and complete set', () => {
    for (let hero = 0; hero < 6; hero++) for (let set = 0; set < 10; set++) {
      const g = new Match();
      g.hero = hero;
      g.islands.cleared.fill(10);
      g.gear = gearFrom({ owned: [] });
      for (let i = 0; i < 3; i++) {
        const id = 60 + set * 3 + i;
        grantGear(g, id);
        wearGear(g, hero, id);
      }
      g.beginActivity('island', stages.boost);
      expect(g.islandGear.three).toBe(set);
      feed(g, 0, true);
      g.score = [0, 2];
      g.ball.age = 0.5;
      const base = roomSpeed(g, 1);
      touch(g);
      const sprint = roomSpeed(g, 1);
      expect(sprint).toBeGreaterThanOrEqual(base);
      expect(sprint * g.islandGear.move(g)).toBeLessThanOrEqual(base * 1.12 + 1e-6);
      g.growth[0].flow = 1;
      const withFlow = roomSpeed(g, 1);
      g.court.effect = null;
      expect(roomSpeed(g, 1)).toBeCloseTo(withFlow);
      g.growth[0].flow = 0;
      g.growth[0].dashBack = g.time + 1;
      const withDash = roomSpeed(g, -1);
      g.court.effect = 'boost';
      expect(roomSpeed(g, -1)).toBeCloseTo(withDash);
    }
  });

  it('allows short-tour deciding points and defers to stronger hazards', () => {
    for (const kind of ['lava', 'ice', 'phantom', 'wind']) {
      const g = stage(stages[kind]);
      g.score = [g.target - 1, g.target - 2];
      for (const tie of g.quick ? [false, true] : [false]) {
        if (tie) g.score[1]++;
        g.ready();
        feed(g, 0, true);
        feed(g, 1);
        expect(g.court.zone?.kind).toBe(kind);
      }
    }
    const g = stage(stages.lava);
    feed(g, 0, true);
    const v = roomSpeed(g, 1);
    touch(g);
    expect(roomSpeed(g, 1)).toBeCloseTo(v * 0.65);
    g.growth[0].burn = g.time + 0.6;
    g.growth[0].slow = 0.2;
    stepCourt(g, dt, 0);
    expect(g.court.effect).toBeNull();
    expect(roomSpeed(g, 1)).toBeCloseTo(v * 0.8);
    g.ready();
    feed(g, 0, true);
    g.ball.finisher = 1;
    stepCourt(g, dt, 0);
    expect(g.court.zone).toBeNull();
  });

  it.each([stages.boost, stages.star, 65, 69])('restores tour pickups after persistent heat at slot %i', slot => {
    const g = stage(slot);
    g.score = [1, 0];
    g.ready();
    const d = g.growth[0];
    Object.assign(d, { scars: .02, heatAt: g.time });
    g.time += .99;
    feed(g, 0, true);
    expect(g.court.zone).toBeNull();
    g.time += .02;
    d.burn = g.time + .3;
    feed(g, 0, true);
    expect(g.court.zone).toBeNull();
    g.time += .4;
    d.push = .1;
    feed(g, 0, true);
    expect(g.court.zone).toBeNull();
    d.push = 0;
    g.fall[0] = g.time;
    feed(g, 0, true);
    expect(g.court.zone).toBeNull();
    g.time += 1.1;
    feed(g, 0, true);
    expect(g.court.zone?.kind).toBe(slot === stages.star ? 'star' : 'boost');
    touch(g);
    expect(g.court.successes).toBe(1);
    expect(d.scars).toBe(.02);
  });

  it('keeps hazards and non-tour pickup rules unchanged after persistent heat', () => {
    for (const slot of [stages.lava, stages.ice, 69, stages.boost, stages.star]) {
      const g = stage(slot);
      if (slot === stages.boost || slot === stages.star) g.tourAI = null;
      Object.assign(g.growth[0], { scars: .02, heatAt: g.time - 10 });
      feed(g, 0, true);
      expect(g.court.zone).toBeNull();
    }
  });

  it('rotates elite themes once per point in sync with the championship', () => {
    for (const [i, expected] of [['lava', 'boost'], ['boost', 'phantom'], ['ice', 'wind'], kinds].entries()) {
      const g = stage(69 + 10 * i);
      for (let n = 0; n < 5; n++) {
        g.score = [Math.ceil(n/2), Math.floor(n/2)];
        g.ready();
        feed(g, 0, true);
        feed(g, 1);
        expect(g.court.zone.kind).toBe(expected[n % expected.length]);
        if (i === 3) expect(g.eventId).toBe([0, 8, 2, 3, 9, 12][n]);
      }
    }
  });
});


it('keeps star pickups useful even if the second star lands on match point', () => {
  const g = stage(95);
  expect(g.target).toBe(3);
  for (let n = 0; n < 3; ++n) {
    g.score = [n, 0];
    g.ready();
    feed(g, 0, true);
    if (n === 1) continue;
    expect(g.court.zone.kind).toBe('star');
    const before = roomSpeed(g, 1);
    touch(g);
    if (n === 2) {
      expect(g.ace).toBe(true);
      expect(g.court.effect).toBe('star');
      expect(roomSpeed(g, 1)).toBeGreaterThan(before);
    }
  }
});

it('shows the lava penalty for exactly 1.2 seconds without slowing the ball', () => {
  const g = stage(stages.lava);
  expect(g.target).toBe(2);
  feed(g, 0, true);
  const speed = roomSpeed(g, 1);
  const launch = g.ball.duration;
  touch(g);
  g.time += 1.19;
  stepCourt(g, dt, 1);
  expect(roomSpeed(g, 1)).toBeCloseTo(speed * .65);
  expect(g.ball.duration).toBe(launch);
  g.time += .011;
  stepCourt(g, dt, 1);
  expect(roomSpeed(g, 1)).toBeCloseTo(speed);
});

it('applies ice drift and braking on a straight push towards the net', () => {
  const g = stage(stages.ice);
  feed(g, 0, true);
  g.growth[0].vz = -9;
  touch(g);
  const z = g.z;
  g.time += dt;
  stepCourt(g, dt, 0);
  expect(g.z).toBeLessThan(z);
  stepCourt(g, dt, 0, 1);
  expect(g.court.effect).toBeNull();
  expect(g.court.feedback).toBe('刹车成功');
});
