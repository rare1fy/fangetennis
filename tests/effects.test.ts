import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { isShot, rows, events } from '../src/core/data';
import { createEffects } from '../src/effects';

// Validate every projected draw, including the frames before a shot has a flight age.
function painter(game: Match) {
  let depth = 0,
    portraits = 0,
    strokes = 0;
  const text = new Set<string>();
  const numeric = (...args: unknown[]) => {
    for (const v of args)
      if (typeof v === 'number' && !Number.isFinite(v))
        throw Error('Non-finite effect coordinate: ' + args.join(','));
  };
  const gradient = (...coords: number[]) => {
    numeric(...coords);
    return { addColorStop: numeric };
  };
  const drawing = new Proxy(
    {
      save() {
        depth++;
      },
      restore() {
        if (--depth < 0) throw Error('Unbalanced effect canvas');
      },
      drawImage(...args: unknown[]) {
        numeric(...args);
        portraits++;
      },
      stroke() {
        strokes++;
      },
      measureText(s: string) {
        return { width: s.length * 24 };
      },
      fillText(s: string, ...coords: number[]) {
        numeric(...coords);
        text.add(s);
      },
      createLinearGradient: gradient,
      createRadialGradient: gradient,
    },
    {
      get(obj, key) {
        return Reflect.get(obj, key) ?? numeric;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  const draw = createEffects(game, drawing, { players: {} as CanvasImageSource }, (x, z, h = 0) => [
    450 + x * 52,
    800 + z * 53 - h * 51,
    51,
  ]);
  return {
    frame() {
      text.clear();
      portraits = strokes = 0;
      draw(0, 0);
      if (depth) throw Error('Leaked effect transform');
      return { text, portraits, strokes };
    },
  };
}
it('projects each practice shot, bounce and point through the production effect pass', () => {
  const game = new Match(),
    p = painter(game);
  const ids = rows.flat().filter((n) => n >= 9 && isShot(n));
  expect(ids).toHaveLength(23);
  for (const id of ids) {
    game.training = id;
    game.play();
    p.frame();
    for (let i = 0; i < 320 && game.phase !== 'point'; i++) {
      game.frame(1 / 60, 0, 0);
      if (!(i % 4)) p.frame();
    }
    expect(game.phase).toBe('point');
    expect(p.frame().text.has(game.lastWin ? '漏接!' : '救回!')).toBe(true);
  }
});
it('draws event introductions, countdown, serve, late-game and shot feedback', () => {
  const game = new Match(),
    p = painter(game);
  for (let i = 0; i < events.length; i++) {
    game.demo10 = i;
    game.play();
    game.delay = 2.6;
    expect(p.frame().text.has('3')).toBe(true);
    game.delay = 0.7;
    expect(p.frame().text.has('我方发球')).toBe(true);
    for (let n = 0; n < 115; n++) {
      game.frame(1 / 60, 0, 0);
      if (!(n % 4)) p.frame();
    }
  }
  game.score = [10, 10];
  game.ready();
  game.delay = 0.75;
  expect(p.frame().text.has('极限对决')).toBe(true);
});
it('keeps a cut-in visible after control resumes, then clears it and respects reduced motion', () => {
  for (let id = 0; id < 6; id++) {
    const a = new Match(),
      p = painter(a);
    a.hero = id;
    a.play();
    a.phase = 'live';
    a.time = 4;
    a.energy[0] = 4;
    Object.assign(a.growth[0], { level: 2, perks: [(id + 1) % 6], meter: 2, perfect: 1, united: true });
    a.ball = { tx: 0, tz: 0, x: 0, z: 8, h: 1.2, speed: 17, finisher: -1, element: -1, to: 0 };
    a.fire(0, 2, 0.1);
    expect(a.ball.cutIn).toBe(true);
    for (let n = 0; n < 9; n++) a.frame(1 / 60, 0, 0);
    expect(a.hitstop).toBe(0);
    const flash = p.frame();
    expect(flash.portraits).toBeGreaterThan(0);
    expect(flash.strokes).toBeGreaterThan(0);
    a.motionOK = false;
    expect(p.frame().portraits).toBe(0);
    a.motionOK = true;
    a.focus.elapsed = 0.75;
    expect(p.frame().portraits).toBeGreaterThan(0);
    a.focus.elapsed = a.focus.banner;
    expect(p.frame().portraits).toBe(0);
  }
});
