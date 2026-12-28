import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { createEffects } from '../src/effects';
import { approach, contactWake, energyCue } from '../src/effects/rallyFeedback';
import { pointCard } from '../src/effects/presentation';
import { designFrame } from '../src/ui/backdrop';

function paint(draw: (g: CanvasRenderingContext2D) => void) {
  let depth = 0;
  const fills: string[] = [],
    strokes: string[] = [],
    positions: number[][] = [],
    vertices: number[][] = [];
  const numeric = (...xy: number[]) => {
    if (!xy.every(Number.isFinite)) throw Error('Invalid canvas coordinates');
  };
  const record = (...xy: number[]) => {
    numeric(...xy);
    vertices.push(xy);
  };
  const g = new Proxy(
    {
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      save() {
        depth++;
      },
      restore() {
        depth--;
      },
      fill() {
        fills.push(this.fillStyle);
      },
      stroke() {
        strokes.push(this.strokeStyle);
      },
      moveTo: record,
      lineTo: record,
      quadraticCurveTo: record,
      translate(x: number, y: number) {
        numeric(x, y);
        positions.push([x, y]);
      },
      fillText() {},
      strokeText() {},
      measureText: (s: string) => ({ width: s.length * 24 }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (obj, key) => Reflect.get(obj, key) ?? numeric },
  );
  draw(g as unknown as CanvasRenderingContext2D);
  expect(depth).toBe(0);
  return { fills, strokes, positions, vertices };
}

it('uses the release clock rather than replaying the contact during hitstop', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  s.time = 5;
  s.ball = { x: 0, z: 8, tx: 0, tz: 8, h: 1, to: 0, speed: 16, finisher: -1, element: -1 };
  s.fire(0, 2, 0);
  const wake = () => paint((g) => contactWake(s, g, -1.1, 57)).fills;
  expect(wake()).toHaveLength(0);
  s.ball.realAge = s.ball.stop + 0.11;
  expect(wake()).toContain('#ffca18');
  s.ball.force = 1;
  expect(wake()).toContain('#58edff');
  s.dive[0] = s.swings[0].t;
  const full = wake();
  expect(full).toContain('#28eaff');
  s.qualityMode = '流畅';
  expect(wake().length).toBeLessThan(full.length);
  s.ball.realAge = s.ball.stop + 0.53;
  expect(wake()).toHaveLength(0);
});

it('keeps a plain return legible past the initial flash in both production passes', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  s.time = 5;
  s.ball = { x: 0, z: 8, tx: 0, tz: 8, h: 1, to: 0, speed: 16, finisher: -1, element: -1 };
  s.fire(0, 1, 0);
  const draw = () =>
    paint((g) => createEffects(s, g, {}, (x, z, h = 0) => [450 + x * 52, 800 + z * 53 - h * 51, 51])(0, 0));
  s.ball.age = s.ball.realAge = 0.29;
  expect(draw().fills).toContain('#58edff');
  s.motionOK = false;
  s.qualityMode = '流畅';
  expect(draw().fills).toContain('#58edff');
  expect(draw().strokes).not.toContain('#fffece');
  s.ball.force = 0;
  s.swings[0].serve = true;
  expect(draw().fills).toContain('#58edff');
  s.ball.age = s.ball.realAge = 0.42;
  expect(draw().fills).not.toContain('#58edff');
});

it('keeps reduced cues still and hides both the wake and the approach until a real lane is known', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  s.ball = { x: 0, z: 3, h: 1, tx: 0, tz: 9, to: 0, duration: 0.64, force: 2, age: 0.11 };
  const draw = () =>
    paint((g) => {
      contactWake(s, g, 1.1, 57);
      approach(s, g, 450, 1100, 60, false);
    });
  const first = draw();
  s.ball.age = 0.31;
  expect(draw().vertices).not.toEqual(first.vertices);
  s.motionOK = false;
  const still = draw();
  expect(still.vertices.length).toBeGreaterThan(0);
  s.ball.age = 0.11;
  expect(draw()).toEqual(still);
  const plain = s.ball;
  for (const mode of [true, false]) {
    s.motionOK = mode;
    for (const hidden of [
      { split: true },
      { warn: true },
      { hidden: true },
      { bounced: true },
      { mix: 5 },
      { forecast: -1 },
      { element: 4, age: 0 },
      { finisher: 3, age: 0 },
      { gearPhantom: true, age: 0 },
    ]) {
      s.ball = { ...plain, ...hidden };
      expect(draw().vertices).toHaveLength(0);
    }
    s.ball = { ...plain, mix: 5, locked: 2, forecast: plain.tx };
    expect(draw().strokes).toContain('#ffdc3d');
  }
});

it('keeps the approach cue off decoys and only confirms a real standing return', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  s.ball = { x: 0, z: 3, h: 1, tx: 0, tz: 9, to: 0, duration: 0.8, age: 0.56, plant: 0.2 };
  const cue = () => paint((g) => approach(s, g, 450, 1100, 60, s.contactZone().ready));
  expect(cue().fills.length).toBeGreaterThan(0);
  s.x = 4;
  expect(cue().fills).toHaveLength(0);
  expect(cue().strokes).toContain('#ffdc3d');
  for (const flag of ['split', 'warn', 'hidden', 'bounced']) {
    s.ball[flag] = true;
    expect(cue().strokes).toHaveLength(0);
    s.ball[flag] = false;
  }
  s.motionOK = false;
  expect(cue().strokes).toContain('#ffdc3d');
  s.x = 0;
  s.ball.age = 0.1;
  for (const mode of [true, false]) {
    s.motionOK = mode;
    expect(cue().strokes).toContain('#c1ff49');
  }
});

it('pulses the correct meter once on reaching full, including mirrored room snapshots', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  const draw = energyCue();
  const cue = (t: number) => {
    s.time = t;
    return paint((g) => draw(s, g, { ...designFrame, edge: 185 })).positions;
  };
  s.energy = [3, 4];
  expect(cue(1)).toHaveLength(0);
  s.energy = [4, 4];
  expect(cue(1.1)).toEqual([[360, -19]]);
  for (let i = 1; i <= 7; i++) cue(1.1 + i / 10);
  expect(cue(1.9)).toHaveLength(0);
  s.energy[1] = 3;
  cue(2);
  s.energy[1] = 4;
  s.motionOK = false;
  expect(cue(2.48)).toEqual([[540, -19]]);
  expect(cue(2.8)).toEqual([[540, -19]]);
  expect(cue(3.27)).toHaveLength(0);
  s.energy[0] = 3;
  cue(3.4);
  s.energy[0] = 4;
  s.round++;
  expect(cue(3.8)).toHaveLength(0);
  expect(cue(0)).toHaveLength(0);
});

it('distinguishes rising and falling point bursts and respects reduced motion', () => {
  const s = new Match();
  s.play();
  s.phase = 'point';
  s.delay = 0.95;
  const burst = () => paint((g) => pointCard(s, g, designFrame));
  s.lastWin = 0;
  const win = burst();
  s.lastWin = 1;
  const loss = burst();
  expect(win.positions[1][1]).toBeLessThan(0);
  expect(loss.positions[1][1]).toBeGreaterThan(0);
  s.motionOK = false;
  expect(burst().fills.length).toBeLessThan(loss.fills.length);
  expect(burst().fills).toContain('#ffc6a8');
  s.lastWin = 0;
  const staticWin = burst();
  expect(staticWin.fills).toContain('#fff07a');
  s.delay = 0.52;
  expect(burst().vertices).toEqual(staticWin.vertices);
});
