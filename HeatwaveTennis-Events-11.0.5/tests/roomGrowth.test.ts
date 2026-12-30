import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { packGrowth, unpackGrowth } from '../src/net/roomGrowth';

it('keeps independent native snapshots lossless through a rally and skipped sends', () => {
  const game = new Match();
  const room = game.roomEngine([2, 4], 0, 11);
  let raw = 0, packed = 0;
  for (let tick = 0; tick < 680; tick++) {
    room.step([[Math.sin(tick * 0.05), 0], [-0.08, 0.12]]);
    if (tick % 7) continue;
    const { growth } = room.state(tick % 2);
    const before = JSON.stringify(growth);
    const wire = JSON.stringify(packGrowth(growth));
    raw += before.length;
    packed += wire.length;
    expect(unpackGrowth(JSON.parse(wire))).toEqual(JSON.parse(before));
    expect(JSON.stringify(growth)).toBe(before);
  }
  expect(packed).toBeLessThan(raw * 0.5);
});

it('preserves extra properties and falls back when a required property is missing', () => {
  const { growth } = new Match().roomEngine([0, 1], 0).state(0);
  Object.assign(growth[1], { extra: [1, 2], push: -0.5, timer: 1.2, primed: true });
  expect(unpackGrowth(JSON.parse(JSON.stringify(packGrowth(growth))))).toEqual(JSON.parse(JSON.stringify(growth)));
  delete growth[0].slide10;
  expect(packGrowth(growth)).toBeUndefined();
});
