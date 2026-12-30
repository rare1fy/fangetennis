import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { missHint } from '../src/core/coach';

function arriving(slot = 95, tx = -4.2, tz = 8) {
  const g = new Match();
  const gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = slot % 10;
  g.beginActivity('island', slot);
  g.phase = 'live';
  g.fire(1, 1, 0, true);
  g.x = 0;
  g.z = 8;
  Object.assign(g.ball, {
    to: 0,
    age: 0.995,
    duration: 1,
    tx,
    tz,
    forecast: tx,
    bounced: false,
    finisher: -1,
    element: -1,
    mix: -1,
    hidden: false,
    split: false,
    fooled: false,
    lift: false,
  });
  return g;
}

it.each([
  [-4.2, 8, 'left', '提前往左'],
  [4.2, 8, 'right', '提前往右'],
  [0, 4, 'short', '提前往前'],
  [0, 11, 'deep', '提前往后'],
] as const)(
  'records the gap at first bounce %s, %s even if the runner later passes the ring',
  (x, z, dir, tip) => {
    const g = arriving(95, x, z);
    const ball = g.ball;
    g.advance(1 / 60, 0, 0);
    expect(ball.firstGap).toBe(dir);
    expect(g.ball).toBe(ball);
    g.x = x + Math.sign(x) * 1.1;
    g.z = z;
    g.won(1);
    expect(g.coachHint).toContain(tip);
    g.ready();
    expect(g.coachHint).toBe('');
    expect(g.ball.firstGap).toBeUndefined();
  },
);

it('retains decoy priority, late arrivals and near-miss wording without giving contradictory directions', () => {
  const g = arriving();
  g.ball.age = 0.905;
  for (let i = 0; i < 6; i++) g.advance(1 / 60, 1, 0);
  expect(g.growth[0].vx).toBeGreaterThan(1);
  expect(g.x).toBeGreaterThan(0);
  expect(g.ball.firstGap).toBe('left');
  expect(missHint(g)).toContain('往左');
  g.x = g.ball.tx;
  expect(missHint(g)).toContain('落地前');
  g.ball.fooled = true;
  expect(missHint(g)).toContain('真球');
  g.ball.fooled = false;
  g.ball.firstGap = 'near';
  g.x = 3;
  expect(missHint(g)).toContain('站稳');
});

it.each([59, 60, 99])('keeps first-bounce coaching across the elite boundary at slot %d', (slot) => {
  const g = arriving(slot);
  g.advance(1 / 60, 0, 0);
  expect(g.ball.firstGap).toBe('left');
});

it.each(['net', 'versus', 'arena'] as const)('excludes %s even with an elite slot', (mode) => {
  const g = arriving();
  if (mode === 'arena') g.activity = 'arena';
  else g[mode] = true;
  g.advance(1 / 60, 0, 0);
  expect(g.ball.firstGap).toBeUndefined();
});

it.each([false, true])(
  'preserves the stored loan and free five-loss trial without ads with full tray %s',
  (full) => {
    const g = new Match(),
      slot = 99;
    g.islands.cleared.fill(10, 0, 9);
    g.islands.cleared[9] = 9;
    if (full) g.islands.boxes = [1, 2, 3, 4].map((seq) => ({ seq, items: [0] }));
    g.islands.losses[slot] = 4;
    g.islands.offers.loan = { id: 79, hero: g.hero, left: 3 };
    g.beginActivity('island', slot, true, full);
    expect(g.islandTrial).toBe(false);
    g.phase = 'live';
    g.score = [0, g.target - 1];
    g.won(1);
    g.showResult(1);
    expect(g.islands.losses[slot]).toBe(5);
    expect(g.islands.offers.loan.left).toBe(2);
    g.beginActivity('island', slot, true, full);
    expect(g.islandTrial).toBe(true);
    expect(g.islandGear.three).toBe(6);
    g.phase = 'live';
    g.score = [0, g.target - 1];
    g.won(1);
    g.showResult(1);
    expect(g.islands.offers.loan.left).toBe(2);
    expect(g.islands.offers.used).toBe(0);
    g.beginActivity('island', slot, true, full);
    expect(g.islandTrial).toBe(false);
    expect(g.islands.boxes).toHaveLength(full ? 4 : 0);
  },
);
