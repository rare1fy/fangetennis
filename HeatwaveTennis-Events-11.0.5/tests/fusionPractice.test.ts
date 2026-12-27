import { afterEach, describe, expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';

afterEach(() => vi.restoreAllMocks());

function stableRandom() {
  let seed = 1105;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  });
}

function followFeed(g: Match) {
  const b = g.ball;
  const moving = g.phase === 'live' && b.to === 0 && !b.hidden && b.age > 0.17;
  const dx = moving ? b.tx - g.x : 0;
  const dz = moving ? b.tz - g.z : 0;
  const n = Math.max(0.28, Math.hypot(dx, dz));
  g.frame(0.02, dx / n, dz / n);
}

describe('Receiving fusion finishers', () => {
  it('uses the exact singles shot for all thirty ordered combinations at the same contact', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.54);
    for (let lead = 0; lead < 6; lead++) {
      for (let partner = 0; partner < 6; partner++) {
        if (lead === partner) continue;
        const practice = new Match();
        practice.startFusionPractice(lead * 10 + partner);
        const singles = new Match();
        singles.guided = true;
        singles.startSolo();
        singles.eventId = -1;
        singles.soloRival = lead;
        Object.assign(singles.growth[1], { level: 2, perks: [partner], joined: [0], meter: 3, perfect: 1 });
        singles.energy = [0, 4];
        for (const g of [practice, singles]) {
          // Point three avoids the opening singles tutorial return.
          g.round = 2;
          g.phase = 'live';
          g.ball = { x: -0.9, z: -9, h: 2.86, to: 0, tx: 0, tz: 0 };
          g.fire(1, 2, 0);
        }
        expect(practice.ball).toStrictEqual(singles.ball);
      }
    }
  });

  it('keeps the selected receiver and handles every ordered opposing pair for three feeds', () => {
    stableRandom();
    const g = new Match();
    g.soloRival = 5;
    const progress = () =>
      JSON.stringify([g.records, g.playerBook, g.circuit, g.tour, g.islands, g.gear, g.stickerSlots]);
    const before = progress();
    for (let lead = 0; lead < 6; lead++) {
      for (let partner = 0; partner < 6; partner++) {
        if (lead === partner) continue;
        const combo = '' + lead + partner;
        for (let receiver = 0; receiver < 6; receiver++) {
          g.hero = receiver;
          expect(g.startFusionPractice(Number(combo), true)).toBe(true);
          expect(g.hero).toBe(receiver);
          expect(g.opponent()).toBe(lead);
          expect(g.growth[1]).toMatchObject({ level: 2, perks: [partner], joined: [0] });
          expect(g.growth[0].perks).toEqual([]);
          expect(g.energy).toEqual([0, 4]);
          expect(g.eventId).toBe(-1);
          let feeds = 0,
            returns = 0;
          for (let i = 0; i < 1000 && g.score[0] + g.score[1] < 3; i++) {
            followFeed(g);
            const b = g.ball;
            if (!Number.isFinite(b.x + b.h + b.z + g.x + g.z)) throw new Error('Invalid flight for ' + combo);
            if (g.phase !== 'live') continue;
            if (b.to === 0 && feeds === g.round) {
              if (!feeds) expect((i + 1) * 0.02).toBeLessThan(1);
              feeds++;
              expect(b).toMatchObject({
                to: 0,
                combo,
                finisher: lead,
                guest: partner,
                mix: partner,
                force: 4,
                cutIn: true,
                united: true,
              });
              expect(g.focus?.who).toBe(1);
              expect(g.swings[1]).toMatchObject({ serve: false, guest: partner, combo, ult: true });
              expect(g.flash.text).toBe(g.pairs[combo][1]);
              expect(g.energy).toEqual([0, 0]);
            } else if (b.to === 1 && returns === g.round) {
              returns++;
              expect(g.grade).not.toBeNull();
              expect(b.united).toBe(false);
              expect(g.turns).toBe(2);
            }
          }
          expect([feeds, returns], combo).toEqual([3, 3]);
          expect(g.growth[1].fused).toBe(3);
          expect(g.stat).toMatchObject({ ult: 0, fused: 0 });
          expect(g.score).toEqual([3, 0]);
          expect(g.mode).toBe('play');
          g.home();
          expect(g.fusionPractice).toBe(false);
          expect(g.slowPractice).toBe(false);
          expect([g.hero, g.soloRival, g.training]).toEqual([receiver, 5, -1]);
          expect(progress()).toBe(before);
        }
      }
    }
  });

  it('slows the incoming flight without changing the move or granting an automatic return', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.54);
    const create = (slow: boolean) => {
      const g = new Match();
      g.startFusionPractice(2, slow);
      for (let i = 0; i < 70 && g.phase === 'ready'; i++) g.frame(0.02, 0, 0);
      return g;
    };
    const normal = create(false),
      slow = create(true);
    expect(normal.ball).toEqual(slow.ball);
    expect(normal.ball.combo).toBe('02');
    for (let i = 0; i < 47; i++) {
      normal.frame(0.02, 0, 0);
      slow.frame(0.02, 0, 0);
    }
    expect(normal.ball.age).toBeGreaterThan(slow.ball.age);
    for (const g of [normal, slow]) {
      for (let i = 0; i < 230 && g.phase !== 'point'; i++) g.frame(0.02, -1, 0);
      expect(g.score).toEqual([0, 1]);
      expect(g.stat.fused).toBe(0);
      for (let i = 0; i < 60 && g.phase === 'point'; i++) g.frame(0.02, 0, 0);
      expect(g.energy).toEqual([0, 4]);
      expect(g.growth[1].fused).toBe(1);
    }
  });

  it('keeps feeding beyond match point and restores normal singles on exit', () => {
    stableRandom();
    const g = new Match();
    g.startFusionPractice(41, true);
    for (let i = 0; i < 4000 && g.score[0] < 12; i++) followFeed(g);
    expect(g.score).toEqual([12, 0]);
    expect(g.growth[1].fused).toBe(12);
    expect(g.finalPoint).toBe(false);
    expect(g.mode).toBe('play');
    g.home();
    g.guided = true;
    g.startSolo();
    expect(g.fusionPractice).toBe(false);
    expect(g.growth[1].perks).toEqual([]);
    expect(g.energy).toEqual([0, 0]);
  });

  it('rejects invalid pairs, network play and repeated starts mid-flight', () => {
    const g = new Match();
    for (const pair of [0, 11, 55, -1, 7, 60, 100, 12.1, NaN, Infinity]) {
      expect(g.startFusionPractice(pair)).toBe(false);
    }
    g.net = true;
    expect(g.startFusionPractice(14)).toBe(false);
    g.net = false;
    expect(g.mode).toBe('home');
    expect(g.startFusionPractice(14)).toBe(true);
    expect(g.startFusionPractice(41)).toBe(false);
    expect(g.hero).toBe(0);
    expect(g.opponent()).toBe(1);
    expect(g.growth[1].perks).toEqual([4]);
    g.home();
    expect(g.hero).toBe(0);
  });
});
