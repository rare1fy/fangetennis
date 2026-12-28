import { describe, expect, it } from 'vitest';
import { Match } from '../src/core/match';

describe.each([0, 1])('automatic returns in seat %i', (side) => {
  it.each([
    { dx: -0.58, dz: 0, tactic: '左线' },
    { dx: 0.58, dz: 0, tactic: '右线' },
    { dx: 0, dz: 0, tactic: undefined },
    { dx: 0, dz: -0.8, tactic: '前压' },
    { dx: 0, dz: 0.8, tactic: '挑高' },
  ])('uses local offset ($dx, $dz) at contact', ({ dx, dz, tactic }) => {
    const server = new Match();
    const room = server.roomEngine([3, 3], 1 - side);
    const idle = [
      [0, 0],
      [0, 0],
    ];
    server.eventId = -1;
    for (let i = 0; i < 300 && server.phase === 'ready'; i++) room.step(idle);
    expect(server.phase).toBe('live');
    expect(server.ball.to).toBe(side);

    // Feed the same landing in each local view. World x flips for the far seat.
    const sign = side ? -1 : 1;
    const p = server.ball;
    p.tx = -2.65 * sign;
    p.tz = 8 * sign;
    if (side) {
      server.ai = p.tx - dx;
      server.aiZ = Math.abs(p.tz) + dz;
    } else {
      server.x = p.tx + dx;
      server.z = Math.abs(p.tz) + dz;
    }
    expect(server.contactZone(side).ready).toBe(true);
    for (let i = 0; i < 180 && server.turns === 0; i++) {
      expect(server.aim).toEqual(idle);
      room.step(idle);
    }
    expect(server.turns).toBe(1);
    expect(server.aim).toEqual(idle);
    const shot = room.state(side).ball;
    const other = room.state(1 - side).ball;
    expect(shot.tactic).toBe(tactic);
    if (dx) expect(Math.sign(shot.tx)).toBe(Math.sign(dx));
    if (dz < 0) expect(shot.pass).toBe(true);
    if (dz > 0) expect(shot.lift).toBe(true);
    expect(shot.tx).toBe(-other.tx);
    expect(shot.tz).toBe(-other.tz);
  });
});
