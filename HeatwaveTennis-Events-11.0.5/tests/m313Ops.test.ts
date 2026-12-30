import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { tourFrom } from '../src/core/islandTour';
import { seasonDay, voyageBoard, type VoyageKind } from '../src/core/m2Voyage';
import { Paint } from '../src/ui/paint';
import { SeaChallenges } from '../src/ui/m2Voyage';

afterEach(() => vi.restoreAllMocks());

function read(g: Match, kind: VoyageKind) {
  const words: string[] = [];
  const ctx = new Proxy({
    globalAlpha: 1,
    fillText: (value: string) => words.push(value),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (obj, key) => Reflect.get(obj, key) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
  const screen = new SeaChallenges();
  screen.show(kind);
  screen.draw(new Paint(ctx, {}, null, 1500, true, 1500, {
    left: 0, top: 0, width: 900, height: 1600, edge: 0,
  }), g, vi.fn(), vi.fn());
  return words.join(' ');
}

it('counts only the first two or five islands even with an imported elite clear', () => {
  const g = new Match();
  g.islands = tourFrom({ cleared: [10, 9, 0, 0, 0, 0, 10] });
  expect(read(g, 'special')).toContain('再过 1 关 · 通关雷霆岛后开启');
  expect(read(g, 'revenge')).toContain('再过 31 关 · 通关幻影岛后开启');
  g.islands = tourFrom({ cleared: [10, 10, 10, 3, 0, 0, 10] });
  expect(read(g, 'revenge')).toContain('再过 17 关');
  g.islands.cleared.splice(3, 2, 10, 9);
  expect(read(g, 'revenge')).toContain('再过 1 关');
  g.islands.cleared[4] = 10;
  expect(read(g, 'revenge')).toContain('今日首胜');
});

it('reports the last replay before replacement and preserves the current reward', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 28, 4));
  const g = new Match();
  g.islands = tourFrom({ cleared: [10, 10, 10, 3],
    voyage: { day: seasonDay(), count: 1, remaining: 1, open: true, paid: 0 } });
  const old = voyageBoard(g.islands).encounter.slot;
  expect(read(g, 'encounter')).toContain('今日 1/3 · 再打 1 场主线就错过这次');
  g.beginActivity('island', 0);
  g.score[1] = g.target - 1;
  g.ready(); g.won(1); g.showResult(1); g.home();
  const b = voyageBoard(g.islands);
  expect(b.encounter.slot).toBe(old + 1);
  expect(read(g, 'encounter')).toContain('今日 2/3 · 再打 ' + b.remaining + ' 场主线');
  expect(g.islands.m1.balls).toBe(0);
  expect(g.islands.offers.used).toBe(0);
});

it('does not promise midnight expiry or an immediate reset while the clock lags', () => {
  const now = Date.UTC(2026, 11, 28, 4);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  const g = new Match();
  g.islands = tourFrom({ cleared: [10, 10, 10],
    voyage: { day: seasonDay(), count: 3, remaining: 0, open: true, paid: 0 } });
  expect(read(g, 'encounter')).toContain('今日 3/3 · 午夜');
  clock.mockReturnValue(now - 86400000);
  expect(read(g, 'encounter')).toContain('本期 3/3');
  expect(read(g, 'encounter')).not.toContain('午夜');
  g.islands.voyage.open = false;
  expect(read(g, 'encounter')).toContain('时间回拨 · 本期奇遇已结束');
  clock.mockReturnValue(now + 86400000);
  expect(read(g, 'encounter')).toContain('主线胜负、重赛都算');
});
