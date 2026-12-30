import { it, expect } from 'vitest';
import * as T from 'three';
import { Match } from '../src/core/match';
import { createRibbons } from '../src/present/ribbons';
import { cosmeticTrail, shotTrail } from '../src/effects/m1Skins';
import { createUI } from '../src/ui';
import { pointCard } from '../src/effects/presentation';
import { designFrame, screenFrame } from '../src/ui/backdrop';

function canvas() {
  const words: string[] = [];
  let balance = 0;
  const g = new Proxy(
    {
      save() {
        balance++;
      },
      restore() {
        balance--;
      },
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: () => ({ width: 80 }),
      fillText: (value: string) => words.push(value),
    },
    { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
  ) as unknown as CanvasRenderingContext2D;
  return { g, words, depth: () => balance };
}
it('draws just the scoring side, also on deuce and ace', () => {
  const s = new Match();
  s.play();
  s.phase = 'point';
  s.delay = 0.7;
  for (const side of [0, 1])
    for (const turns of [0, 6]) {
      s.lastWin = side;
      s.turns = turns;
      s.score = [10, 10];
      const { g, words, depth } = canvas();
      pointCard(s, g, designFrame);
      expect([...new Set(words)]).toEqual([side ? '对方得分!' : '我方得分!']);
      expect(depth()).toBe(0);
    }
});
it.each([false,true])('keeps a single animated portrait through both transitions and results, champion = %s', champion => {
  const s = new Match();
  s.home();
  s.hero = 4;
  // Imported careers can have all players without the island progress ribbon.
  s.circuit.xp.fill(1);
  if (champion) {
    s.islands.cleared.fill(10);
    s.islands.m1.stars.fill(7);
  }
  const { g, depth } = canvas();
  const img = {} as CanvasImageSource;
  const winArt = {} as CanvasImageSource;
  const lossArt = {} as CanvasImageSource;
  let calls: any[][] = [];
  const ui = createUI(
    { teamSea: img, m1CelebrationSea: winArt, m1RestSea: lossArt },
    () => {},
    (...a) => calls.push(a),
  );
  const draw = (t: number) => {
    calls = [];
    ui.draw(g, s, t);
    expect(depth()).toBe(0);
    expect(calls.length).toBe(1);
    expect(calls[0][1]).toBe('Portrait');
    expect(calls[0][5]).toBe(s.mode==='end' ? s.lastWin ? lossArt : winArt : img);
    return calls[0];
  };
  const home = draw(1200);
  expect(home[6]).toBe(champion ? 700 : 738);
  expect(home[4]).toBe(1098 + home[6] * .028 - 1142);
  ui.pointer('down', 270, 1190, 1);
  ui.pointer('up', 270, 1190, 1);
  const mid = draw(1435);
  expect(mid[2]).toBe(1435);
  const picked = draw(1700);
  // Both routes start on the ball plane and move the player back into the picker.
  for (const index of [3, 4, 6]) {
    expect(mid[index]).toBeLessThan(home[index]);
    expect(picked[index]).toBeLessThan(mid[index]);
  }
  expect(picked[4]).toBeCloseTo(1028 + 560 * .028 - 1142);
  expect(mid[4]).toBeGreaterThan(Math.min(home[4],picked[4]));
  expect(mid[4]).toBeLessThan(Math.max(home[4],picked[4]));
  expect(picked[6]).toBeCloseTo(560);
  ui.key('Escape');
  const reversing = draw(1935);
  const returned = draw(2200);
  for (const index of [3, 4, 6]) {
    expect(reversing[index]).toBeCloseTo(mid[index]);
    expect(returned[index]).toBeCloseTo(home[index]);
  }
  s.play();
  s.score = [5, 2];
  s.mode = 'end';
  s.lastWin = 0;
  s.milestone = '青焰尾迹解锁';
  const win = draw(2300);
  expect(win[6]*699/724).toBeCloseTo(691); expect(win[7]).toBe(false);
  expect(draw(3200)[2]).toBeGreaterThan(win[2]);
  s.lastWin = 1;
  s.milestone = '';
  const loss=draw(3800); expect(loss[6]*680/724).toBeCloseTo(800); expect(loss[7]).toBe(true);
});
it('keeps the player controls aligned with touch on tall and short screens after a resize', () => {
  const s = new Match();
  s.home();
  s.islands.cleared[0] = 10;
  const { g, depth } = canvas();
  const ui = createUI({}, (command, value) => {
    if (command === 'hero') s.hero = Number(value);
  });
  let now = 0;
  for (const view of [screenFrame(360, 820, 0, 0), screenFrame(375, 667, 32, 20)]) {
    const edge = view.edge ?? 0;
    const draw = () => {
      ui.draw(g, s, (now += 550), view);
      expect(depth()).toBe(0);
    };
    const tap = (x: number, y: number, page: string) => {
      ui.pointer('down', x, y, 1);
      ui.pointer('up', x, y, 1);
      draw();
      expect(ui.page).toBe(page);
    };
    draw();
    tap(450, 730, 'pick');
    tap(666, 1010 + edge / 4, 'gear1');
    tap(75, 73 - edge, 'pick');
    tap(392, 1244 + edge * 0.62, 'pick');
    expect(s.hero).toBe(2);
    tap(150, 1512 + edge, 'skills');
    tap(75, 73 - edge, 'pick');
    tap(710, 1512 + edge, 'base');
  }
});
it('keeps ordinary shots clean without a look and reserves 3D ribbons for powers and decoys', () => {
  const s = new Match();
  s.play();
  s.phase = 'live';
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 9 / 16, 0.1, 100);
  camera.position.set(0, 20, 31);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const { ribbons } = createRibbons(scene, camera, new T.Object3D(), new T.SphereGeometry(), () => s);
  Object.assign(s.ball, {
    x: 0,
    z: -2,
    h: 2,
    sx: 0,
    tx: 0,
    to: 1,
    hidden: false,
    element: -1,
    finisher: -1,
    mix: -1,
    split: false,
    bounced: false,
  });
  s.trail = Array.from({ length: 25 }, (_, i) => [0, -2 + i * 0.4, 2, 0, 10 - i / 60]);
  const visible = () => {
    ribbons.forEach((draw) => draw());
    return scene.children.filter((o) => o.visible && (o as any).material?.uniforms?.style).length;
  };
  const { g } = canvas();
  let fills = 0;
  g.fill = () => { fills++; };
  const drawLook = () => {
    fills = 0;
    shotTrail(g, s, (x, z) => [450 + 80 * x, 800 + 50 * z, 51]);
    return fills;
  };
  expect(visible()).toBe(0);
  expect(drawLook()).toBe(0);
  s.islands.m1.owned.push('trail-star');
  s.islands.m1.wear.trail = 'trail-star';
  expect(visible()).toBe(0);
  expect(cosmeticTrail(s)).toBe('trail-star');
  expect(drawLook()).toBeGreaterThan(0);
  s.ball.to = 0;
  expect(visible()).toBe(0);
  expect(drawLook()).toBe(0);
  s.ball.to = 1;
  s.ball.element = 1;
  expect(visible()).toBeGreaterThan(0);
  expect(drawLook()).toBe(0);
  s.ball.element = -1;
  s.ball.split = true;
  expect(visible()).toBeGreaterThan(1);
  expect(drawLook()).toBe(0);
  s.ball.split = false;
  s.ball.bounced = true;
  s.lastDrop = 10;
  expect(visible()).toBe(0);
  expect(drawLook()).toBe(0);
  s.ball.hidden = true;
  expect(visible()).toBe(0);
  expect(drawLook()).toBe(0);
});
