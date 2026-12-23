import { it, expect, afterEach } from 'vitest';
import { Match } from '../src/core/match';

// TENNIS_LEAGUE=full enables 720 mirrored matches and nine 60-game solo runs.
// These deterministic controllers measure relative balance, not human win rates.
const full = process.env.TENNIS_LEAGUE === 'full';
const original = Math.random;
afterEach(() => {
  Math.random = original;
});
function seed(n: number) {
  Math.random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}

function input(
  g: Match,
  k: number,
  reaction: number,
  error: number,
  trial: number,
  aim: boolean,
  lateral = false,
) {
  const p = g.ball,
    s = k ? -1 : 1;
  const read = g.phase === 'live' && p.to === k && !p.hidden && !p.split && p.age > reaction;
  const t = trial + 13 * g.turns + 59 * g.round;
  const tx = read ? s * (p.forecast ?? p.tx) + Math.sin(t) * error : 0;
  const tz = read && !lateral ? Math.abs(p.tz) + 0.26 + (error ? Math.cos(t * 9) * 0.88 : 0) : 8;
  const dx = tx - s * (k ? g.ai : g.x),
    dz = tz - (k ? g.aiZ : g.z);
  const length = Math.max(0.55, Math.hypot(dx, dz));
  if (read && aim)
    g.queueAim(s * (k ? g.x : g.ai) > 0 ? -0.75 : 0.75, (k ? g.z : g.aiZ) < 5 ? 0.68 : -0.68, k);
  return [dx / length, dz / length] as const;
}

it('plays every pairing on both seats under the same events and reactions', () => {
  for (const aim of [false, true]) {
    const points = Array.from({ length: 6 }, () => [0, 0]);
    for (let a = 0; a < 6; a++)
      for (let b = a + 1; b < 6; b++)
        for (let n = 0; n < (full ? 24 : 2); n++) {
          const pair = n >> 1;
          seed(6971 + pair * 257 + a * 139 + b * 12524);
          const g = new Match(),
            heroes = n % 2 ? [a, b] : [b, a];
          const room = g.roomEngine(heroes, pair % 2, 5);
          g.eventId = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12][pair % 12];
          for (let f = 0; f < 36000 && g.mode === 'play'; f++) {
            const controls = [0, 1].map((k) => [
              ...input(g, k, [0.18, 0.24, 0.32, 0.37][pair % 4], [0.66, 0.91, 1.12][pair % 3], pair, aim),
            ]);
            room.step(controls);
          }
          expect(g.mode).toBe('end');
          for (let i = 0; i < 2; i++) {
            points[heroes[i]][0] += g.score[i];
            points[heroes[i]][1] += g.score[1 - i];
          }
        }
    const rates = points.map(([ours, theirs]) => Math.round((100 * ours) / (ours + theirs)));
    if (full) {
      console.log({ aim, rates });
      for (const rate of rates) expect(Math.abs(rate - 50)).toBeLessThanOrEqual(12);
    }
  }
}, 300000);

it('measures difficulty and the benefit of attacking space with matched seeds', () => {
  const run = (level: number, style: string) => {
    let ours = 0,
      total = 0,
      live = 0,
      banners = 0;
    const exact = style.startsWith('exact'),
      rookie = style === 'lateral';
    for (let m = 0; m < (full ? 60 : 6); m++) {
      seed(199232 + m * 257);
      const g = new Match();
      g.hero = m % 6;
      g.target = 5;
      g.difficulty = level;
      g.play();
      g.soloRival = ((m % 6) + 1 + (Math.floor(m / 6) % 5)) % 6;
      g.eventId = m % 11;
      for (let f = 0; f < 18000 && g.mode === 'play'; f++) {
        if (g.phase === 'live') {
          live++;
          if (g.focus?.ult && g.focus.elapsed < g.focus.banner) banners++;
        }
        g.frame(
          1 / 30,
          ...input(
            g,
            0,
            exact ? 0.21 : rookie ? 0.38 : 0.32,
            exact ? 0 : rookie ? 1.2 : 0.88,
            m,
            style.endsWith('aim'),
            rookie,
          ),
        );
      }
      expect(g.mode).toBe('end');
      ours += g.score[0];
      total += g.score[0] + g.score[1];
    }
    const points = Math.round((100 * ours) / total),
      bannerShare = Math.round((100 * banners) / live);
    if (full) console.log({ level, style, points, bannerShare });
    expect(bannerShare).toBeLessThan(22);
    return points;
  };
  const lateral = [0, 1, 2].map((level) => run(level, 'lateral'));
  if (full) {
    expect(lateral[0]).toBeGreaterThan(lateral[1]);
    expect(lateral[1]).toBeGreaterThan(lateral[2]);
    for (const level of [1, 2]) expect(run(level, 'aim')).toBeGreaterThanOrEqual(run(level, 'auto'));
    expect(run(2, 'exactaim')).toBeGreaterThanOrEqual(run(2, 'exactauto'));
  }
}, 300000);
