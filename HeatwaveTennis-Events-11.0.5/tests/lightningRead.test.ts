import { afterEach, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { readReturn } from '../src/present/motion';

afterEach(() => vi.restoreAllMocks());

it.each([30, 60, 120])('aims at the return point through the descending lightning hook at %i Hz', hz => {
  vi.spyOn(Math, 'random').mockReturnValue(0.4);
  for (const hitter of [0, 1]) {
    const receiver = 1 - hitter;
    const game = new Match();
    game.versus = true;
    game.hero = hitter ? 4 : 1;
    game.rival = hitter ? 1 : 4;
    game.play();
    game.phase = 'live';
    game.time = 6;
    game.secondInput = [0, 0];
    game.eventId = -1;
    game.z = game.aiZ = 8;
    Object.assign(game.growth[hitter], { level: 2, perks: [3], meter: 2, perfect: 1 });
    game.energy[hitter] = 4;
    game.ball = { x: 0, z: hitter ? -8 : 8, tx: 0, tz: 0, h: 1.2, speed: 17, finisher: -1, element: -1, to: hitter };
    game.fire(hitter, 2, 0);
    const p = game.ball;
    expect(p).toMatchObject({ combo: '13', united: true, finisher: 1 });
    let predictions = 0;
    for (let i = 0; i < hz * 3 && p === game.ball; i++) {
      game.frame(1 / hz, 0, 0);
      if (!p.strike || p.bounced || p.duration! - p.age! > 0.24) continue;
      // Sample both a runner who can intercept before impact and a player
      // already planted on the mark. The ball itself is still curling.
      const dir = Math.sign(p.tx);
      const aim = (offset: number) => {
        const x = p.tx + dir * offset;
        if (receiver) {
          game.ai = x;
          game.aiZ = Math.abs(p.tz);
        } else {
          game.x = x;
          game.z = Math.abs(p.tz);
        }
        return readReturn(game, receiver, x, p.tz);
      };
      if (!predictions) {
        const moving = aim(1.05);
        expect(moving?.planted).toBe(false);
        expect((moving!.x - p.tx) * dir).toBeCloseTo(0.465, 2);
      }
      const planted = aim(0);
      expect(planted?.planted).toBe(true);
      expect(planted?.x).toBeCloseTo(p.tx, 6);
      expect(planted?.eta).toBeCloseTo(p.duration! - p.age!, 6);
      predictions++;
    }
    expect(predictions).toBeGreaterThan(3);
    expect(p.bounced).toBe(true);
    expect(game.ball.to).toBe(hitter);
  }
});
