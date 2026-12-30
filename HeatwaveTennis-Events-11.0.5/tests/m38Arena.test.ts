import { it, expect, vi, afterEach } from 'vitest';
import { Match } from '../src/core/match';
import { arenaWeek, cards, choices } from '../src/core/m3Arena';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Paint, inside } from '../src/ui/paint';
import { sponsor } from '../src/platform/rewarded';
afterEach(() => vi.restoreAllMocks());
function fixture(phase: 'pick' | 'ready' | 'loss' = 'ready', length = 6, stage = 1) {
  const s = new Match(),
    screen = new ArenaScreen();
  screen.open();
  s.islands.cleared.fill(10, 0, length);
  const a = s.islands.arena;
  Object.assign(a, { week: arenaWeek(), serial: 1, stage: 1, length, hero: 1, phase: 'pick', skills: [] });
  for (let i = 0; i < stage - Number(phase === 'pick'); i++) {
    a.skills.push(choices(a)[0]);
    a.stage++;
  }
  a.phase = phase;
  a.stage = stage;
  s.gear.slots[1] = [3, 4, 5];
  const calls: string[] = [];
  function draw(ms: number, x = 450, y = 1480) {
    const words: string[] = [];
    const ctx = new Proxy(
      {
        globalAlpha: 1,
        fillText: (v: string) => words.push(String(v)),
        measureText: () => ({ width: 100 }),
        createLinearGradient: () => ({ addColorStop() {} }),
      },
      { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D;
    const p = new Paint(ctx, {}, null, ms, false);
    screen.draw(
      p,
      s,
      (cmd, arg) => {
        calls.push(cmd);
        if (cmd === 'hero') s.selectHero(Number(arg));
      },
      () => calls.push('back'),
    );
    return {
      words: words.join('|'),
      tap: () =>
        p.targets
          .slice()
          .reverse()
          .find((t) => inside(t, x, y))
          ?.tap(),
    };
  }
  return { s, a, screen, calls, draw };
}
it('switches explicitly back to the original player and blocks a second tap from launching a match', () => {
  const { s, a, calls, draw } = fixture();
  const gear = JSON.stringify(s.gear);
  const first = draw(900);
  expect(first.words).toContain('换回雷影');
  expect(s.hero).toBe(0);
  first.tap();
  expect(s.hero).toBe(1);
  draw(1010).tap();
  expect(calls).toEqual(['hero']);
  expect(s.islands.arena).toBe(a);
  expect(JSON.stringify(s.gear)).toBe(gear);
  draw(1400).tap();
  expect(calls).toEqual(['hero', 'arena']);
});
it.each(['locked', 'dirty', 'changed', 'week'])('disallows invalid restoration when %s', (kind) => {
  const { s, a, draw, calls } = fixture();
  const action = draw(1000);
  if (kind === 'locked') ((a.hero = 5), s.islands.cleared.fill(0, 3));
  if (kind === 'dirty') s.islandDirty = true;
  if (kind === 'changed') s.islands.arena = { ...a, serial: 2 };
  if (kind === 'week') a.week--;
  action.tap();
  expect(calls).toEqual([]);
  expect(s.hero).toBe(0);
  if (kind === 'locked') expect(draw(1500).words).not.toContain('换回' + s.names[a.hero]);
});
it.each([3, 6])('keeps choosing a last card separate from starting the %d-bout final', (n) => {
  const { s, draw, calls } = fixture('pick', n, n - 1);
  s.selectHero(1);
  const choice = draw(800, 300, 854);
  expect(choice.words).toContain('再赢 1 场' + (n === 3 ? '通关' : '夺冠'));
  choice.tap();
  draw(1200).tap();
  expect(s.islands.arena.phase).toBe('ready');
  draw(1330).tap();
  expect(calls).toEqual([]);
  draw(1640).tap();
  expect(calls).toEqual(['arena']);
});
it('does not trigger a revival with the tap used to switch back', () => {
  vi.spyOn(sponsor, 'label').mockReturnValue('免费复活');
  const ad = vi.spyOn(sponsor, 'run').mockResolvedValue(false);
  const { s, draw, calls } = fixture('loss');
  const first = draw(1000, 630);
  expect(first.words).toContain('免费重开');
  first.tap();
  draw(1130, 630).tap();
  expect(calls).toEqual(['hero']);
  expect(s.islands.offers.used).toBe(0);
  expect(ad).not.toHaveBeenCalled();
});
it('preserves a free restart without changing player even when revival is unavailable', () => {
  vi.spyOn(sponsor, 'label').mockReturnValue('');
  const { s, a, draw, screen, calls } = fixture('loss');
  draw(1000, 200).tap();
  expect(screen.dismissConfirm()).toBe(true);
  expect(screen.dismissConfirm()).toBe(false);
  draw(1600, 200).tap();
  const duplicate = draw(1750, 200);
  expect(duplicate.words).toContain('用赤焰从第一场重开');
  duplicate.tap();
  expect(s.islands.arena).toBe(a);
  draw(2170, 200).tap();
  expect(s.islands.arena.phase).toBe('out');
  expect(calls).toEqual(['arena']);
  expect(s.hero).toBe(0);
});
it('uses distinct atlas cells for twelve abilities', () => {
  expect(new Set(cards.map((c) => c[2])).size).toBe(12);
  expect(cards[2][2]).toBe(32);
  expect(cards[5][2]).toBe(33);
  expect(cards[9][2]).toBe(36);
});
