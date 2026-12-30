import { it, expect } from 'vitest';
import { Match } from '../src/core/match';
import { Paint } from '../src/ui/paint';
import { stageCard } from '../src/ui/m1Isles';
import { matchBar } from '../src/ui/match';

function canvas() {
  const labels: string[] = [];
  const ctx = new Proxy(
    {
      globalAlpha: 1,
      fillText: (text: string) => labels.push(text),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  return { p: new Paint(ctx, {}, null, 5000, false), labels };
}

it.each([1, 7, 10, 20, 89, 100])('shows the correct finish condition before stage %i', (n) => {
  const g = new Match();
  const gym = Math.floor((n - 1) / 10),
    node = (n - 1) % 10;
  g.islands.cleared.fill(10, 0, gym);
  g.islands.cleared[gym] = node;
  g.islands.offers.loan = { id: 60, hero: g.hero, left: 2 };
  const { p, labels } = canvas();
  stageCard(
    p,
    g,
    gym,
    node,
    () => {},
    () => {},
    0,
  );
  const spectator = canvas();
  g.islands.offers.loan.hero = (g.hero + 1) % 6;
  stageCard(
    spectator.p,
    g,
    gym,
    node,
    () => {},
    () => {},
    0,
  );
  g.beginActivity('island', n - 1);
  const caption = labels.find((t) => t.includes('分制'));
  expect(caption).toContain(g.target + ' 分制');
  const base = spectator.labels.find((t) => t.includes('分制'));
  expect(base).not.toContain('试用');
  expect(caption).toBe(base + ' · 球拍试用余2场');
  expect(caption?.includes('领先 2 分胜')).toBe(!g.quick);
});

it.each([3, 5, 7, 11])(
  'distinguishes a tied %i-point match from advantage without extra controls',
  (target) => {
    const g = new Match();
    g.beginActivity('island', 0);
    g.activity = target === 3 ? 'arena' : 'island';
    g.target = target;
    g.phase = 'live';
    const draw = (a: number, b: number) => {
      g.score = [a, b];
      const { p, labels } = canvas();
      matchBar(
        p,
        g,
        () => {},
        () => {},
      );
      expect(p.targets).toHaveLength(g.net ? 1 : 2);
      return labels.join('|');
    };
    expect(draw(target - 2, target - 2)).not.toMatch(/决胜|平分|赛点/);
    expect(draw(target - 1, target - 1)).toContain(g.quick ? '一球决胜' : '平分 · 领先 2 分胜');
    if (!g.quick) {
      expect(draw(target, target)).toContain('平分 · 领先 2 分胜');
      expect(draw(target, target - 1)).toContain('我方赛点');
      expect(draw(target - 1, target)).toContain('对手赛点');
    }
    g.finalPoint = true;
    expect(draw(target + 1, target + 1)).not.toMatch(/决胜|平分|赛点/);
    g.finalPoint = false;
    g.net = true;
    expect(draw(target - 1, target - 1)).not.toMatch(/决胜|平分/);
    g.net = false;
    g.activity = 'solo';
    expect(draw(target - 1, target - 1)).not.toMatch(/决胜|平分/);
  },
);
