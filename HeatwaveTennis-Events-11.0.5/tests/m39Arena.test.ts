import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { arenaFrom, arenaSlot, ArenaPlay, arenaWeek, cards, choices, pickCard } from '../src/core/m3Arena';
import { roomSpeed } from '../src/core/movement';
import { ArenaScreen } from '../src/ui/m3Arena';
import { Paint, inside } from '../src/ui/paint';
import { sponsor } from '../src/platform/rewarded';

const monday = Date.parse('2027-01-04T00:00:00+08:00');
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
function fixture(phase: 'pick' | 'ready' | 'loss' = 'ready', left = 9000) {
  vi.useFakeTimers();
  vi.setSystemTime(monday - left);
  const g = new Match(), screen = new ArenaScreen();
  g.islands.cleared.fill(10, 0, 6);
  const a = g.islands.arena;
  Object.assign(a, { week: arenaWeek(), wins: 3, best: 6, champions: 4, serial: 11, stage: 1, length: 6, hero: 0, phase: 'pick' });
  for (let i = 1; i <= (phase === 'pick' ? 4 : 5); i++) {
    a.stage = i;
    a.skills.push(choices(a)[1]);
  }
  a.stage = 5;
  a.phase = phase;
  const commands: string[] = [];
  screen.open();
  const draw = (ms = 1000) => {
    const lines: string[] = [];
    const ctx = new Proxy({
      globalAlpha: 1,
      fillText: (v: string) => lines.push(String(v)),
      measureText: () => ({ width: 100 }),
      createLinearGradient: () => ({ addColorStop() {} }),
    }, { get: (o, k) => Reflect.get(o, k) ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
    const p = new Paint(ctx, {}, null, ms, false);
    screen.draw(p, g, (c) => commands.push(c), () => commands.push('back'));
    return {
      text: lines.join('|'),
      hold(x = 450, y = 1480) {
        const target = p.targets.slice().reverse().find((t) => inside(t, x, y));
        if (!target) throw Error('Button missing');
        return () => target.tap();
      },
    };
  };
  return { g, a, screen, commands, draw };
}

it.each(['pick', 'ready', 'loss'] as const)('shows the last seconds, rejects held buttons and guards the next week in %s', (phase) => {
  const { g, a, commands, draw } = fixture(phase);
  const old = draw();
  expect(old.text).toContain('剩余 9 秒');
  const end = old.hold(770, 80);
  const previous = arenaFrom(JSON.parse(JSON.stringify(a)));
  expect(previous).toEqual(a);
  vi.setSystemTime(monday);
  const fresh = draw(1150);
  end();
  expect(draw(1200).text).not.toContain('结束本轮？');
  expect(g.islands.arena).toMatchObject({ phase: 'expired', wins: 0, best: 6, champions: 4, skills: [] });
  fresh.hold()();
  expect(commands).toEqual([]);
  draw(1690).hold()();
  expect(commands).toEqual(['arena']);
  expect(pickCard(g, previous, 0)).toBe(false);
});
it('never opens an ad for an expired final, even when the page has not yet redrawn', () => {
  vi.spyOn(sponsor, 'label').mockReturnValue('看广告复活');
  const run = vi.spyOn(sponsor, 'run').mockResolvedValue(false);
  const { g, draw } = fixture('loss');
  draw(1000);
  const revive = draw(1600).hold(600, 1480);
  vi.setSystemTime(monday);
  revive();
  expect(run).not.toHaveBeenCalled();
  expect(g.islands.offers.used).toBe(0);
});
it('prevents a stale card from selecting the new week and keeps boundary settlement single-use', () => {
  const { g, a, draw } = fixture('pick');
  draw(900).hold(300, 550)();
  const confirm = draw(1500).hold();
  vi.setSystemTime(monday);
  confirm();
  expect(g.islands.arena).toBe(a);
  expect(a.phase).toBe('pick');
  draw(1600);
  expect(g.islands.arena.phase).toBe('expired');
  g.beginActivity('arena', arenaSlot(a));
  expect(g.mode).toBe('home');
  expect(g.islands.m1.balls).toBe(0);
});
it('shows the weekly limit even when leaving an earlier choice', () => {
  const { draw } = fixture('pick', 12 * 3600000);
  expect(draw().text).toContain('本周可续选');
});
it.each([[60000, '剩余 1 分钟'], [61000, '剩余 1 分 1 秒'], [299001, '剩余 5 分钟'],
  [86400000, '剩余 1天'], [604800000, '剩余 7天']] as const)('uses the proper unit for %i ms', (left, text) => {
  const { draw } = fixture('ready', left);
  const shown = draw().text;
  expect(shown).toContain(text);
  expect(shown).not.toContain('天0小时');
  expect(shown.includes('跨周不计胜场')).toBe(left <= 300000);
  expect(shown).toContain('赛间可离开');
  expect(shown).toContain('回击先回中');
  expect(shown).toContain('开赛后退出算负');
});
it('does not execute an old card, restart or start command after leaving the overlay', () => {
  for (const phase of ['pick','loss','ready'] as const) {
    const { g, a, screen, draw, commands } = fixture(phase);
    if (phase === 'pick') draw().hold(300, 550)();
    if (phase === 'loss') draw().hold(200, 1480)();
    const hold = draw(1600).hold(phase === 'loss' ? 200 : 450);
    screen.visible = false;
    hold();
    expect(commands).toEqual([]);
    expect(g.islands.arena).toBe(a);
  }
});
it('keeps copy for the next ordinary return and limits the speed boost when storm is equipped', () => {
  const { g, a } = fixture();
  g.beginActivity('arena', arenaSlot(a));
  const power = new ArenaPlay([9,10]);
  const old = { ...g.ball, finisher: 1 };
  Object.assign(g.ball, { duration: 1, finisher: 0, combo: '', drop: false, blade: false, reflected: false });
  power.shot(g, 0, false, old);
  expect(g.ball.duration).toBe(1);
  g.ball.finisher = -1;
  old.finisher = -1;
  power.shot(g, 0, false, old);
  expect(g.ball.duration).toBeCloseTo(.94 * .98);
  g.ball.duration = 1;
  power.shot(g, 0, false, old);
  expect(g.ball.duration).toBeCloseTo(.94);
});
it('running shoes raise the floor but do not stack on flow', () => {
  const { g, a } = fixture();
  g.beginActivity('arena', arenaSlot(a));
  g.arena = new ArenaPlay([]);
  const normal = roomSpeed(g, 0);
  g.arena = new ArenaPlay([3]);
  expect(roomSpeed(g, 0) / normal).toBeCloseTo(1.06);
  g.growth[0].flow = 1;
  const flow = roomSpeed(g, 0);
  g.arena = new ArenaPlay([]);
  expect(roomSpeed(g, 0)).toBeCloseTo(flow);
  expect(cards[3][1]).toContain('取高');
});
