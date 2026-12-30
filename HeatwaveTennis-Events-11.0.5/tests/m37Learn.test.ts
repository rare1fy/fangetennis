import { it, expect, vi, afterEach } from 'vitest';
import { Match } from '../src/core/match';
import { Paint, inside } from '../src/ui/paint';
import { drawIslandResult } from '../src/ui/m1Result';
import { sponsor } from '../src/platform/rewarded';

afterEach(() => vi.restoreAllMocks());
function lastBall(slot: number, tx: number, tz: number, losses = 0, visit = false) {
  const g = new Match(),
    gym = Math.floor(slot / 10);
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = visit ? 3 : slot % 10;
  if (visit) g.hero = 1;
  g.islands.losses[slot] = losses;
  g.beginActivity('island', slot);
  g.phase = 'live';
  g.score = [Math.min(2, g.target - 1), g.target - 1];
  g.stat.perfect = 12;
  g.stat.longest = 5;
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
  g.advance(1 / 60, 0, 0);
  g.x = tx;
  g.z = tz;
  g.won(1);
  g.showResult(1);
  return g;
}

function read(g: Match, edge: number) {
  const labels: string[] = [];
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(
    {
      globalAlpha: 1,
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      measureText: () => ({ width: 100 }),
      fillText: (text: string) => labels.push(String(text)),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  const p = new Paint(ctx, {}, null, 1800, false, 1800, {
    left: 0,
    top: -edge,
    width: 900,
    height: 1600 + 2 * edge,
    edge,
  });
  const calls: string[] = [];
  drawIslandResult(p, g, (cmd) => calls.push(cmd), 1800, false);
  p.targets
    .slice()
    .reverse()
    .find((b) => inside(b, 704, 1273 + edge * 0.48))
    ?.tap();
  return { labels: labels.join('|'), calls };
}
it.each([
  [1, -4, 8, '往左拖进落点圈'],
  [1, 4, 8, '往右拖进落点圈'],
  [3, 0, 4, '短球，往上拖进圈'],
  [19, 0, 11, '深球，往下拖进圈'],
  [20, -4, 8, '提前往左，赶在落地前'],
  [29, 0, 4, '短球要提前往前跑'],
  [34, 0, 11, '深球要提前往后撤'],
  [59, 4, 8, '提前往右，赶在落地前'],
] as const)('shows first-bounce guidance for stage index %d landing at %d,%d', (slot, x, z, tip) => {
  vi.spyOn(sponsor, 'label').mockReturnValue('免费助阵');
  const g = lastBall(slot, x, z);
  expect(g.coachHint).toBe(tip);
  for (const edge of [0, 135]) {
    const { labels, calls } = read(g, edge);
    expect(labels).toContain('最后一球 · ' + tip);
    expect(labels).toContain('技巧星已保留');
    expect(labels).toContain('再来一次');
    expect(calls).toEqual(slot < 14 ? [] : ['assist']);
  }
  expect(g.islands.offers.used).toBe(0);
});

it('keeps trial, stamp requirements and save errors ahead of a duplicate last-ball line', () => {
  vi.spyOn(sponsor, 'label').mockReturnValue('免费助阵');
  const g = lastBall(1, 4, 8, 4);
  expect(read(g, 0).calls).toEqual(['trial']);
  expect(read(g, 135).labels).toContain('试用一局');
  g.islandDirty = true;
  const pending = read(g, 0);
  expect(pending.labels).toContain('保存中');
  expect(pending.labels).not.toContain('最后一球');
  const visit = lastBall(1, 4, 8, 4, true);
  expect(visit.m1Result.missedStamp).toBe('印章还差一场胜利');
  expect(read(visit, 0).labels).toContain('印章还差一场胜利');
  expect(read(visit, 0).calls).toEqual(['trial']);
});
