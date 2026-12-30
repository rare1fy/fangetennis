import { it, expect, vi } from 'vitest';
import { kit } from '../src/core/data';
import { Match } from '../src/core/match';
import { flightRatio } from '../src/core/flight';

const cases = [
  'serve',
  'rescue',
  'normal',
  'base',
  'front',
  'perfect',
  'ult',
  'perfectUlt',
] as const;
function sample(
  id: number,
  who: number,
  mode: (typeof cases)[number],
  versus = false,
) {
  const g = new Match();
  if (versus) g.roomEngine([id, id], 0, 5);
  else {
    g.hero = id;
    g.play();
    g.soloRival = id;
  }
  g.eventId = -1;
  g.phase = 'live';
  g.difficulty = 1;
  g.round = 1;
  const front = mode === 'front',
    perfect = mode === 'perfect' || mode === 'perfectUlt',
    ult = mode === 'ult' || mode === 'perfectUlt';
  if (who) g.aiZ = front ? 4 : 9;
  else g.z = front ? 4 : 9;
  g.hits[who] = mode === 'base' ? 2 : 0;
  if (ult) {
    g.energy[who] = 4;
    g.growth[who].perfect = 1;
  }
  Object.assign(g.ball, {
    x: 0,
    z: (who ? -1 : 1) * (front ? 4 : 9),
    h: 1,
    speed: 14,
    finisher: -1,
  });
  g.fire(
    who,
    perfect || (ult && id === 5) ? 2 : mode === 'rescue' ? 0 : 1,
    0,
    mode === 'serve',
  );
  const p = g.ball;
  const distance = Math.hypot(p.tz - p.sz, p.tx - p.sx);
  const net = Math.abs(p.sz / (p.tz - p.sz));
  const pace = (distance * flightRatio(p, 0.1 / p.duration, net)) / 0.1;
  return {
    skill: p.skill,
    finish: p.finisher,
    drop: p.drop,
    pace,
    duration: p.duration,
    reveal: p.reveal,
  };
}
it('keeps all ordinary kits moving from contact and preserves the short-court and decoy windows', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.56);
  try {
    for (const versus of [false, true]) {
      for (const who of [0, 1]) {
        const cpu = !versus && who === 1;
        for (let id = 0; id < 6; id++) {
          const speeds: string[] = [];
          for (const key of cases) {
            const p = sample(id, who, key, versus);
            speeds.push(
              p.drop ? 'drop' : p.pace.toFixed(1) + '/' + p.duration.toFixed(2),
            );
            const skillIndex = ['base', 'front', 'perfect'].indexOf(key);
            if (skillIndex >= 0) expect(p.skill).toBe(kit[id][skillIndex]);
            const ult = key === 'ult' || key === 'perfectUlt';
            expect(p.finish).toBe(ult ? id : -1);
            if (p.drop) {
              expect(id).toBe(2);
              continue;
            }
            // Project the first 100 ms onto the launch-to-target path. The actual
            // speed along a curling stroke also includes lateral displacement.
            if (key === 'serve' || key === 'rescue')
              expect(p.pace).toBeGreaterThan(14.39);
            if (key === 'normal') expect(p.pace).toBeGreaterThan(14.8);
            if (key === 'base') expect(p.pace).toBeGreaterThan(cpu ? 14 : 15);
            if (key === 'perfect') expect(p.pace).toBeGreaterThan(15.3);
            if (key === 'front') expect(p.duration).toBeGreaterThan(0.59);
            if (ult) {
              if (id === 1) expect(p.duration).toBeCloseTo(1.12);
              else expect(p.pace).toBeGreaterThan(cpu ? 14.2 : 16);
              if (id === 4)
                expect((1 - p.reveal) * p.duration).toBeGreaterThanOrEqual(
                  0.189,
                );
              if (cpu && id === 3 && key === 'ult')
                expect(p.duration).toBeGreaterThan(1.16);
            }
          }
          if (process.env.TENNIS_PACE) console.log({ versus, who, id, speeds });
        }
      }
    }
  } finally {
    random.mockRestore();
  }
});

it('cuts only the slow tail of the solo tour wind ultimate, retaining early and retry assistance', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.56);
  try {
    function wind(slot: number, who: number, losses = 0, depth = 11, quality = 0) {
      const g = new Match();
      g.islands.cleared.fill(10);
      g.islands.cleared[Math.floor(slot / 10)] = slot % 10;
      g.islands.losses[slot] = losses;
      g.hero = 3;
      g.beginActivity('island', slot);
      g.soloRival = 3;
      g.phase = 'live';
      g.energy[who] = 4;
      Object.assign(g.ball, { x: 0, z: who ? -depth : depth, h: 1, speed: 14, finisher: -1 });
      g.fire(who, quality, 0);
      expect(g.ball.finisher).toBe(3);
      expect(g.ball.combo).toBe('');
      return g.ball.duration;
    }
    expect(wind(39, 0)).toBeCloseTo(1.38);
    expect(wind(39, 1)).toBeCloseTo(1.38);
    expect(wind(1, 1)).toBeCloseTo(1.5);
    expect(wind(95, 1, 5)).toBeCloseTo(1.46);
    expect(wind(95, 0, 5)).toBeCloseTo(1.38);
    expect(wind(39, 0, 0, 2, 2)).toBeLessThan(1.08);
  } finally {
    random.mockRestore();
  }
});
