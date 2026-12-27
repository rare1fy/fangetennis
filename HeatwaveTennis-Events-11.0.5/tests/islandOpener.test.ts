import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';

afterEach(() => vi.restoreAllMocks());

it.each([0, 1, 2, 3, 4, 5])('uses the opening guest only on the first return for hero %i', (hero) => {
  vi.spyOn(Math, 'random').mockReturnValue(0.54);
  const g = new Match();
  g.hero = hero;
  g.beginActivity('island', 0);
  const partner = g.islandOpenerPartner;
  const cpu = g.energy[1];
  const event = g.eventId;
  expect([hero, g.opponent()]).not.toContain(partner);
  expect(g.grantIslandOpener()).toBe(true);
  expect(g.grantIslandOpener()).toBe(false);
  expect(g.energy).toEqual([4, cpu]);
  for (let i = 0; i < 550 && g.ball.to !== 0; i++) g.frame(0.02, 0, 0);
  // An ordinary serve and the CPU's reply did not spend the guest.
  expect(g.ball.to).toBe(0);
  expect(g.ball.united).toBe(false);
  expect(g.growth[0].opener).toBe(partner);
  expect(g.stat.fused).toBe(0);
  for (let i = 0; i < 160 && !g.stat.fused; i++) g.frame(0.02, 0, 0);
  const combo = '' + hero + partner;
  expect(g.ball).toMatchObject({
    combo,
    united: true,
    guest: partner,
    finisher: hero,
    force: 4,
    cutIn: true,
  });
  expect(g.flash.text).toBe(g.pairs[combo][1]);
  expect(g.stat).toMatchObject({ ult: 1, fused: 1 });
  expect(g.energy[0]).toBe(0);
  expect(g.growth[0]).toMatchObject({ level: 0, perks: [], joined: [] });
  expect(g.growth[0].opener).toBeUndefined();
  expect(g.eventId).toBe(event);
  expect(g.grantIslandOpener()).toBe(false);
  // Another ordinary exchange cannot use the guest or its energy again.
  g.fire(1, 1, 0, true);
  g.fire(0, 1, 0);
  expect(g.ball.united).toBe(false);
  expect(g.stat.fused).toBe(1);
});

it('retains the guest across a missed return, then restores natural mentor progression', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.54);
  const g = new Match();
  g.hero = 5;
  g.beginActivity('island', 0);
  expect(g.grantIslandOpener()).toBe(true);
  for (let i = 0; i < 600 && g.round === 0; i++) g.frame(0.02, 1, 0);
  expect(g.score).toEqual([0, 1]);
  expect(g.growth[0].opener).toBe(0);
  expect(g.energy[0]).toBe(4);
  for (let i = 0; i < 500 && !g.stat.fused; i++) g.frame(0.02, 0, 0);
  expect(g.ball).toMatchObject({ combo: '50', united: true, guest: 0 });
  expect(g.growth[0].opener).toBeUndefined();
  expect(g.growth[0].level).toBe(0);
  g.won(0);
  expect(g.growth[0].level).toBe(1);
});

it('never awards a guest automatically and discards an unused guest on exit', () => {
  const g = new Match();
  expect(g.grantIslandOpener()).toBe(false);
  g.beginActivity('island', 0);
  expect(g.growth[0].opener).toBeUndefined();
  expect(g.grantIslandOpener()).toBe(true);
  g.home();
  expect(g.growth[0].opener).toBeUndefined();
  g.beginActivity('island', 0);
  expect(g.growth[0].opener).toBeUndefined();
  expect(g.energy[0]).toBeLessThan(4);
  g.home();
  g.startSolo();
  expect(g.grantIslandOpener()).toBe(false);
  g.home();
  g.startFusionPractice(1);
  expect(g.grantIslandOpener()).toBe(false);
});
