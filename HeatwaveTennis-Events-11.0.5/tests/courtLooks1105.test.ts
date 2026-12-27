import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { circuitKey, settleCircuit } from '../src/core/circuit';
import {
  buyLook,
  cosmeticSlot,
  exclusiveGoods,
  hasLook,
  shopGoods,
  surfTrail,
  usable,
  wearLook,
} from '../src/core/m1Cosmetics';
import { cosmeticTrail, shotTrail } from '../src/effects/m1Skins';

function career(xp = 0) {
  const store = new Map<string, string>([
    [circuitKey, JSON.stringify({ xp: [0, 0, 0, 0, 0, xp], colors: [0, 0, 0, 0, 0, 3] })],
  ]);
  const load = () =>
    new Match({
      readStore: (key) => store.get(key) ?? null,
      writeStore: (key, value) => store.set(key, value),
    });
  return { load, g: load() };
}

it('migrates a secondary player’s mastery without granting paid looks or applying old tints', () => {
  const { g, load } = career(120);
  expect(g.circuit.colors[5]).toBe(3);
  expect(hasLook(g, surfTrail)).toBe(true);
  expect(buyLook(g, surfTrail.id)).toBeUndefined();
  expect(g.islands.m1.owned).not.toContain('trail-star');
  expect(g.islands.m1.wear).toEqual({});
  const before = JSON.stringify(g.gear);
  for (let i = 0; i < 3; i++) {
    expect(wearLook(g, surfTrail.id)).toBe(true);
    expect(wearLook(g, surfTrail.id, false)).toBe(true);
  }
  expect(load().islands.m1.wear).toEqual({});
  expect(wearLook(g, surfTrail.id)).toBe(true);
  const loaded = load();
  expect(loaded.islands.m1.owned).toEqual([surfTrail.id]);
  expect(loaded.islands.m1.wear.trail).toBe(surfTrail.id);
  expect(JSON.stringify(loaded.gear)).toBe(before);
  loaded.hero = 5;
  loaded.guided = true;
  loaded.startSolo();
  for (let i = 0; i < 210 && loaded.phase === 'ready'; i++) loaded.frame(1 / 30, 0, 0);
  expect(loaded.ball.tint).not.toBe('#ffcb31');
});

it('keeps the entitlement shared, distinct from the shop, and transactional on save failure', () => {
  const { g, load } = career(19);
  expect(wearLook(g, surfTrail.id)).toBe(false);
  expect(buyLook(g, surfTrail.id)).toBeUndefined();
  g.hero = 5;
  settleCircuit(g, true, 1);
  expect(g.milestone).toContain('浪花拖尾解锁');
  g.hero = 0;
  settleCircuit(g, true, 22);
  expect(g.milestone).not.toContain('拖尾解锁');
  const next = load();
  expect(usable(next, surfTrail)).toBe('owned');
  next.islands.m1.owned.push('trail-star');
  next.islands.m1.wear.trail = 'trail-star';
  next.saveIsland = () => false;
  expect(wearLook(next, surfTrail.id)).toBe(false);
  expect(next.islands.m1.owned).toEqual(['trail-star']);
  expect(next.islands.m1.wear.trail).toBe('trail-star');
});

it('paints all 16 looks on real shot history and restores the equipped look after a celebration', () => {
  const { g, load } = career(21);
  const looks = [...shopGoods, ...exclusiveGoods, surfTrail].filter((look) => look.slot === 'trail');
  expect(looks).toHaveLength(16);
  g.islands.m1.owned = looks.filter((look) => look !== surfTrail).map((look) => look.id);
  const signatures = new Set<string>();
  const commands: string[] = [];
  let depth = 0;
  const ctx = new Proxy(
    {
      save() {
        depth++;
      },
      restore() {
        depth--;
      },
      createLinearGradient() {
        return { addColorStop() {} };
      },
      globalAlpha: 1,
    },
    {
      get(target, key) {
        return key in target
          ? Reflect.get(target, key)
          : (...args: number[]) => {
              expect(args.filter((v) => typeof v === 'number').every(Number.isFinite)).toBe(true);
              commands.push(String(key));
            };
      },
      set(target, key, value) {
        if (key === 'fillStyle' || key === 'strokeStyle') commands.push(String(value));
        return Reflect.set(target, key, value);
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  for (const look of looks) {
    expect(cosmeticSlot(look.id)).toBe('trail');
    expect(wearLook(g, look.id)).toBe(true);
    const match = load();
    expect(match.islands.m1.wear.trail).toBe(look.id);
    match.beginActivity('island', 0);
    match.phase = 'live';
    match.trail = [
      [1, 2, 1],
      [1, 3, 1],
      [2, 4, 1.4],
      [3, 5, 1.9],
    ];
    Object.assign(match.ball, {
      x: 0,
      z: 0,
      h: 1,
      to: 1,
      hidden: false,
      split: false,
      bounced: false,
      finisher: -1,
      mix: -1,
      element: -1,
    });
    expect(cosmeticTrail(match)).toBe(look.id);
    commands.length = 0;
    shotTrail(ctx, match, (x, z) => [x * 70, z * 70, 52]);
    expect(commands).toContain('fill');
    expect(depth).toBe(0);
    signatures.add(commands.join());
    match.islands.m1.party = 1;
    expect(cosmeticTrail(match)).toBe('party');
    match.islands.m1.party = 0;
    expect(cosmeticTrail(match)).toBe(look.id);
    match.ball.split = true;
    expect(cosmeticTrail(match)).toBeUndefined();
  }
  expect(signatures.size).toBe(16);
});

it('announces the shared wave trail only on the first island unlock', () => {
  const g = new Match();
  g.hero = 0;
  for (const stage of [0, 1]) {
    g.beginActivity('island', stage);
    g.phase = 'live';
    g.score = [g.target - 1, 1];
    g.won(0);
    g.showResult(0);
    expect(!!g.m1Result?.surfUnlocked).toBe(stage === 0);
    expect(usable(g, surfTrail)).toBe('owned');
    g.home();
  }
});
