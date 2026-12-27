import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { sponsor } from '../src/platform/rewarded';
import { drawIslandResult } from '../src/ui/m1Result';
import { inside, Paint } from '../src/ui/paint';

afterEach(() => vi.restoreAllMocks());
function setup(losses: number, edge: number) {
  vi.spyOn(sponsor, 'label').mockReturnValue('免费助阵');
  const game = new Match();
  game.beginActivity('island', 0);
  game.islands.losses[0] = losses - 1;
  game.score = [0, game.target - 1];
  game.won(1);
  game.showResult(1);
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy(
    {
      createLinearGradient: gradient,
      createRadialGradient: gradient,
      measureText: () => ({ width: 100 }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  const view = { left: 0, top: -edge, width: 900, height: 1600 + 2 * edge, edge };
  function tap(ms: number, x = 708, y = 1273 + edge * 0.48, details = false) {
    const p = new Paint(ctx, {}, null, ms, true, ms, view);
    const calls: string[] = [];
    drawIslandResult(p, game, (cmd) => calls.push(cmd), ms, details);
    p.targets
      .reverse()
      .find((b) => inside(b, x, y))
      ?.tap();
    return calls;
  }
  return { game, tap };
}

for (const edge of [0, 135]) {
  for (const [losses, cmd] of [
    [1, 'assist'],
    [5, 'trial'],
  ] as const) {
    it('keeps the ' + cmd + ' action untappable during the result reveal at edge ' + edge, () => {
      const { game, tap } = setup(losses, edge);
      for (const ms of [0, 210, 575, 701, 840]) expect(tap(ms)).toEqual(['skipResult']);
      expect(tap(885)).toEqual([cmd]);
      expect(tap(1700)).toEqual([cmd]);
      expect(tap(1700, 633, 1490 + edge * 0.76)).toEqual(['rematch']);
      expect(game.islands.tried[0]).toBe(false);
    });
  }
  it('keeps detail controls isolated from retry and trial at edge ' + edge, () => {
    const { tap } = setup(5, edge);
    expect(tap(1800, 445, 218, true)).toEqual([]);
    expect(tap(1800, 705, 1270, true)).toEqual([]);
    expect(tap(1800, 450, 1300, true)).toEqual(['resultDetails']);
    expect(tap(1800, 622, 1495 + edge * 0.76, true)).toEqual(['resultDetails']);
  });
}
