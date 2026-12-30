import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { createUI } from '../src/ui';
import { courtSweep, settle, sweepDirection, sweepStep, tapPulse } from '../src/ui/navigationMotion';
import { Paint } from '../src/ui/paint';

function canvas() {
  const moves: number[][] = [];
  let depth = 0;
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const g = new Proxy({
    save() { depth++; },
    restore() { depth--; },
    translate(x: number, y: number) { moves.push([x, y]); },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  }, { get: (o, key) => Reflect.get(o, key) ?? noop }) as unknown as CanvasRenderingContext2D;
  return { g, moves, depth: () => depth };
}

it('sweeps into the map and back in opposite directions, without overriding the player handoff', () => {
  expect(sweepDirection('base', 'islands', false)).toBe(1);
  expect(sweepDirection('islands', 'base', true)).toBe(-1);
  expect(sweepDirection('pick', 'base', true)).toBe(0);
  expect(sweepDirection('base', 'pick', false)).toBe(0);
  expect(settle(0)).toBe(1);
  expect(settle(185)).toBeLessThan(0);
  expect(settle(245)).toBe(0);
  for (const d of [-1, 1]) {
    const { g, moves, depth } = canvas();
    const p = new Paint(g, {}, null, 50, true, 50, { left: -30, top: -180, width: 960, height: 1960 });
    courtSweep(p, d);
    expect(moves[0]).toEqual([d > 0 ? -30 : 930, -180]);
    expect(moves.flat().every(Number.isFinite)).toBe(true);
    expect(depth()).toBe(0);
  }
});

it('ends motion deterministically and draws neither presses nor sweeps in reduced mode', () => {
  const { g, moves } = canvas();
  const still = new Paint(g, {}, null, 10, false, 10);
  const done = new Paint(g, {}, null, 480, true, 480);
  for (const p of [still, done]) {
    courtSweep(p, 1);
    tapPulse(p, 200, 300, p.elapsed, true);
    tapPulse(p, 200, 300, p.elapsed, false);
    expect(p.entry(60)).toBe(0);
  }
  expect(moves).toHaveLength(0);
});

it('keeps the first three draws on screen even when the next page stalls for 330 ms', () => {
  for (const direction of [-1, 1]) {
    let age = 0;
    const xs: number[] = [];
    for (const elapsed of [0, 330, 660]) {
      const { g, moves, depth } = canvas();
      courtSweep(new Paint(g, {}, null, elapsed, true, elapsed), direction, age);
      const x = moves[0][0] + direction * moves[1][0];
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(900);
      if (xs.length) expect(direction * (x - xs.at(-1)!)).toBeGreaterThan(0);
      xs.push(x);
      expect(depth()).toBe(0);
      age = sweepStep(age, 330);
    }
  }
  expect(sweepStep(40, 2000)).toBe(Infinity);
});

it('starts each web transition once and uses the opposite direction on return', () => {
  const game = new Match();
  game.home();
  game.islands.m1.introSeen = true;
  const calls: number[] = [];
  const ui = createUI({}, () => {}, undefined, undefined, (d, motion) => {
    if (motion && d) calls.push(d);
    return true;
  });
  const { g } = canvas();
  let t = 400;
  function draw() {
    ui.draw(g, game, t += 350);
    ui.draw(g, game, t += 350);
  }
  draw();
  for (const [x, y] of [[90, 682], [570, 1480], [800, 380], [818, 75]]) {
    ui.pointer('down', x, y, 1);
    ui.pointer('up', x, y, 1);
    draw();
    ui.key('Escape');
    draw();
  }
  expect(calls).toEqual([1, -1, 1, -1, 1, -1, 1, -1]);
});

it('keeps moving panel targets aligned with their nested drawing offsets', () => {
  const { g, depth } = canvas();
  const p = new Paint(g, {}, [265, 465]);
  p.shift(200, -35, () => p.shiftY(40, () => {
    expect(p.hit(60, 450, 55, 44, () => {})).toBe(true);
    expect(p.targets[0]).toMatchObject({ x: 260, y: 455 });
  }));
  expect(p.hit(60, 450, 55, 44, () => {})).toBe(false);
  expect(p.targets[1]).toMatchObject({ x: 60, y: 450 });
  expect(depth()).toBe(0);
});

it('accepts a visible back button before the roster settles and ignores the departing lobby', () => {
  const s = new Match();
  s.home();
  const ui = createUI({}, () => {}, () => {});
  const { g, depth } = canvas();
  function tap(x: number, y: number) {
    ui.pointer('down', x, y, 1);
    ui.pointer('up', x, y, 1);
  }
  ui.draw(g, s, 500);
  tap(285, 1190);
  ui.draw(g, s, 522);
  tap(87, 503);
  expect(ui.page).toBe('pick');
  ui.draw(g, s, 817);
  tap(83, 68);
  expect(ui.page).toBe('base');
  ui.draw(g, s, 1300);
  expect(depth()).toBe(0);
});
