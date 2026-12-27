import { expect, it } from 'vitest';
import { Match } from '../src/core/match';

// Half-second sprints measured in TennisV8/source.html at 60 Hz, without gear.
// The second player's late dash activates after crossing x=3, before 320 ms.
const measured = [8.072064, 11.124215, 9.158386, 11.502691, 9.392947, 9.50859];

function start(id: number) {
  const g = new Match();
  g.hero = id;
  g.play();
  g.phase = 'live';
  g.eventId = -1;
  g.time = 3;
  g.ball.z = -9;
  g.fire(1, 1, 0, true);
  Object.assign(g.ball, { tx: 0, tz: 9, duration: 1.5, spin: 0 });
  return g;
}

it.each([8, 10, 12, 15, 20, 30, 60, 120])('preserves V8 active seconds at %i fps', (hz) => {
  for (const [id, pace] of measured.entries()) {
    const g = start(id);
    for (let i = 0; i < Math.ceil(hz / 2); i++) g.frame(1 / hz, 1, 0);
    const seconds = Math.ceil(hz / 2) / hz;
    expect(g.time - 3).toBeCloseTo(seconds, 7);
    // At 8/12 Hz the frame splits into equal fractional steps. Dash edges can differ by one substep.
    const tolerance = id === 1 ? 0.35 * 10.871 / 60 + 0.000001 : 0.000001;
    expect(Math.abs(g.x - pace * seconds)).toBeLessThan(tolerance);
  }
});

it('ends the speed bonus at 320 ms and caps background stalls', () => {
  const g = start(1);
  g.ball.tx = 5;
  g.ball.age = 0.31;
  g.frame(0.02, 1, 0);
  expect(g.x).toBeCloseTo(9.1 * 1.102 * 1.084 * 0.02, 7);
  const red = start(0);
  red.frame(1, 1, 0);
  expect(red.x).toBeCloseTo(measured[0] * 0.125, 7);
});
