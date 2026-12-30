import { describe, expect, it } from 'vitest';
import { gearFrom, grantGear } from '../src/equipment/gear';

describe('retired workshop upgrades', () => {
  it('credits each paid frame once and keeps the equipped gear', () => {
    const owned = Array.from({ length: 90 }, (_, i) => i);
    const bag = gearFrom({ owned, slots: [[60, 61, 62]], shards: 5, gilded: (1 << 30) - 1 });
    expect(bag.shards).toBe(545);
    expect(bag.slots[0]).toEqual([60, 61, 62]);
    expect(bag).not.toHaveProperty('gilded');
    expect(gearFrom(JSON.parse(JSON.stringify(bag)))).toEqual(bag);
    grantGear({ gear: bag }, 60);
    expect(bag.shards).toBeGreaterThan(545);
  });
  it('ignores invalid masks and unowned designs', () => {
    const owned = [0, 30, 60, 1, 31, 62];
    expect(gearFrom({ owned, gilded: 7 }).shards).toBe(18);
    for (const gilded of [NaN, 1.5, -1, 1 << 30, undefined])
      expect(gearFrom({ owned, gilded, shards: 7 }).shards).toBe(7);
  });
});
