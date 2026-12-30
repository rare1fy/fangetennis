import { expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { createCourt } from '../src/core/m2Court';
import { m1From } from '../src/core/m1';
import { StoryRules } from '../src/ui/storyRules';
import { matchBar } from '../src/ui/match';
import { Paint } from '../src/ui/paint';

function setup() {
  const g = new Match(),
    view = new StoryRules();
  g.beginActivity('island', 0);
  g.delay = 1.5;
  const save = vi.spyOn(g, 'saveIsland').mockReturnValue(true);
  const ctx = new Proxy(
    {
      globalAlpha: 1,
      measureText: () => ({ width: 100 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  const p = new Paint(ctx, {}, null, 600, false, 600, { left: 0, top: 0, width: 900, height: 1600, edge: 0 });
  const ink = vi.spyOn(p, 'ink');
  const draw = () => {
    ink.mockClear();
    view.draw(p, g);
    return ink.mock.calls.map((call) => call[0]);
  };
  return { g, p, draw, save, view };
}
it('introduces each story event once, keeps it during countdown, and skips it after reload', () => {
  const { g, p, draw, save, view } = setup();
  g.court = null;
  g.events.forEach(([name], id) => {
    g.ball = { ...g.ball };
    g.eventId = id;
    expect(draw()).toContain(name);
    expect(draw()).toContain(name);
    expect(view.active).toBe(true);
    expect(save).toHaveBeenCalledTimes(id);
    expect(p.targets).toHaveLength(1);
    p.targets[0].tap();
    expect(view.active).toBe(false);
    expect(save).toHaveBeenCalledTimes(id + 1);
    g.islands.m1 = m1From(JSON.parse(JSON.stringify(g.islands.m1)));
    g.ball = { ...g.ball };
    expect(draw()).toEqual([]);
  });
  expect(g.islands.m1.seenRules).toBe(8191);
});
it('presents rotating surfaces with events, defers disabled zones, and saves once per point', () => {
  const { g, draw, save, view } = setup();
  g.court = createCourt(['lava', 'boost', 'ice', 'wind', 'phantom', 'star']);
  g.eventId = 5;
  expect(draw()).toContain(g.events[5][0]);
  view.confirm(g);
  expect(g.islands.m1.seenRules).toBe(32);
  g.eventId = 0;
  for (let i = 0; i < 6; i++) {
    g.round = i;
    g.ball = { ...g.ball };
    draw();
    expect(view.active).toBe(true);
    view.confirm(g);
    expect(g.islands.m1.seenRules & (1 << (13 + i))).toBe(1 << (13 + i));
  }
  expect(save).toHaveBeenCalledTimes(7);
  expect(m1From({ seenRules: (1 << 19) - 1 }).seenRules).toBe(0);
  expect(m1From({ storyVersion: 2, seenRules: (1 << 19) - 1 }).seenRules).toBe((1 << 19) - 1);
  for (const seenRules of [undefined, 1 << 19, -1, 2.5])
    expect(m1From({ storyVersion: 2, seenRules }).seenRules).toBe(0);
});
it('never consumes tips during the opening, pause or solo practice', () => {
  const { g, draw, save, view } = setup();
  g.eventId = 12;
  g.delay = 3;
  expect(draw()).toEqual([]);
  g.delay = 1;
  g.mode = 'pause';
  expect(draw()).toEqual([]);
  g.mode = 'play';
  g.activity = 'solo';
  expect(draw()).toEqual([]);
  expect(save).not.toHaveBeenCalled();
});
it('fills both energy meters from the avatars towards the middle including half segments', () => {
  const { g, p } = setup();
  const panels = vi.spyOn(p, 'panel');
  g.energy = [2.5, 2.5];
  matchBar(
    p,
    g,
    () => {},
    () => {},
  );
  const cells = panels.mock.calls.filter((v) => v[1] === 127 && v[3] === 19);
  expect(cells.map((v) => [v[0], v[2]])).toEqual([
    [287, 33],
    [325, 33],
    [363, 16.5],
    [581, 33],
    [543, 33],
    [521.5, 16.5],
  ]);
});

it('keeps matches short, with no mentors on the first island and staged unlocks on the second', () => {
  for (let slot = 0; slot < 100; slot++) {
    const g = new Match();
    g.islands.cleared.fill(10);
    g.beginActivity('island', slot);
    expect(g.target).toBe(slot < 4 ? 2 : 3);
    expect(g.mentorStage).toBe(slot < 10 ? 0 : slot < 14 ? 1 : 2);
    if (slot < 14) expect(g.grantIslandOpener()).toBe(false);
    for (let n = 1; n < 2 * g.target; n++) {
      g.won(n % 2);
      for (const d of g.growth) expect(d.level).toBe(Math.min(n, g.mentorStage));
      if (g.finalPoint) break;
      g.ready();
    }
    expect(g.finalPoint).toBe(true);
    expect(g.score).toEqual([g.target - 1, g.target]);
  }
});
it('teaches the actual mentor at entry and keeps unread lessons when the game is interrupted', () => {
  const { g, view, p } = setup();
  g.home();
  g.islands.cleared[0] = 10;
  g.beginActivity('island', 10);
  g.delay = 2;
  view.draw(p, g);
  expect(view.active).toBe(true);
  expect(g.islands.m1.lessonsRead).toBe(0);
  g.pauseGame();
  view.confirm(g);
  expect(g.islands.m1.lessonsRead).toBe(0);
  view.reset();
  g.mode = 'play';
  view.draw(p, g);
  view.confirm(g);
  expect(g.islands.m1.lessonsRead).toBe(8);
  g.won(1);
  g.ready();
  view.draw(p, g);
  expect(view.active).toBe(true);
  view.confirm(g);
  expect(g.islands.m1.lessonsRead).toBe(136);
});
