export { gearFlight } from '../core/flight';
import { assistSets } from '../core/tourAI';
import { borrowedGear } from '../core/m4Offers';
import { inWave } from '../core/courtRules';
import { activeGear, attackingShoes, gearStats, gearSets, guardPercent, itemCharge, racketStyle } from './gear';
import type { Match } from '../core/match';
import { clamp, stats97 } from '../core/data';
import type { Ball } from '../core/types';

// One snapshot per island match. Room, practice and ordinary tournament sessions
// get no snapshot and consume no extra random numbers.
export function islandKit(g: Match) {
  return g.activity === 'island' && !g.net && !g.versus && g.training < 0 && g.lesson < 0
    ? new GearPlay(
        g.hero,
        g.islandTrial
          ? [0, 1, 2].map((j) => 60 + 3 * assistSets[Math.floor(g.activitySlot / 10)] + j)
          : borrowedGear(g),
      )
    : null;
}
const colors = [
  '#ffe624',
  '#ba6aff',
  '#ff6939',
  '#5ddfff',
  '#ffeb3b',
  '#90fbff',
  '#ff80bd',
  '#a576ff',
  '#ff9843',
  '#ffe77e',
];
const schools = [3, 4, 0, 1, 1, 2, 3, 4, 0, 5];
type Trigger = { id: number; at: number; action: string; benefit: string };
export class GearPlay {
  readonly racket: number;
  readonly band: number;
  readonly shoes: number;
  readonly triggers: Trigger[] = [];
  private used = 0;
  private returning = false;
  readonly two: number;
  readonly three: number;
  readonly stats: number[];
  readonly pace: number;
  readonly window: number;
  readonly rescueDelta: number;
  readonly fatigue: number;
  private dry = 0;
  private lastRandom = -1;
  private safeIceUntil = -1;
  private copyReady = 0;
  private normal = 0;
  private streak = 0;
  private totalPerfect = 0;
  private returned = 0;
  private pending = false;
  private element = -1;
  private magnet = false;
  private magnetRound = -1;
  private dash = false;
  private dashReady = -1;
  private luckUntil = -1;
  private comeback = false;
  private phoenix = false;
  private round = -1;
  private ice: { x: number; z: number; until: number; spark: number } | null = null;

  constructor(hero: number, slots: number[]) {
    const { two, three } = activeGear(slots);
    this.racket = slots[0];
    this.band = slots[1];
    this.shoes = slots[2];
    this.two = two;
    this.three = three;
    this.stats = gearStats(hero, slots);
    const delta = this.stats.map((v, i) => v - stats97[hero][i]);
    this.pace = 1 + delta[1] * 0.004;
    this.rescueDelta = delta[1] * 0.2;
    // Timing rewards technique, while reading the bounce depends on intelligence.
    this.window = 1 + delta[4] * 0.0033 + delta[2] * 0.0024;
    this.fatigue = -delta[3] * 0.0017;
  }
  move(g: Match) {
    return (
      this.pace *
      (1 - this.fatigue * clamp((g.turns - 9) / 19, 0, 1)) *
      (this.two === 8 &&
      g.score[1] - g.score[0] >= Math.min(2, g.finishLine) &&
      !(g.eventId === 7 && inWave(g.time, g.x))
        ? 1.04
        : 1)
    );
  }
  private cue(g: Match, detail: string) {
    g.callout(0, gearSets[this.two], detail, schools[this.two]);
  }
  private updatePoint(g: Match) {
    if (this.round === g.round) return;
    this.round = g.round;
    this.used = 0;
    this.returning = false;
    this.triggers.length = 0;
    this.streak = 0;
    this.ice = null;
    if (this.three === 6 && !this.comeback && g.score[1] - g.score[0] >= g.finishLine) {
      this.comeback = true;
      this.luckUntil = g.time + 5;
      this.cue(g, '随机球路');
    }
  }
  private show(g: Match, id: number, action: string, benefit: string) {
    this.used |= 1 << (id % 3);
    this.triggers.push({ id, at: g.time, action, benefit });
  }
  private charge(g: Match, id: number, action: string) {
    if (g.energy[0] >= 4) return;
    g.energy[0] = Math.min(4, g.energy[0] + itemCharge(id));
    this.show(g, id, action, g.energy[0] >= 4 ? '能量满' : '能量 +' + itemCharge(id));
  }
  private pieceStrike(g: Match, quality: number) {
    const depth = g.z, wide = Math.abs(g.x) >= 2;
    this.returning = this.shoes >= 0 && !(this.used & 4) && (attackingShoes(this.shoes) ? depth >= 6.4 : wide);
    if (this.racket < 0 || (this.used & 1)) return;
    const style = racketStyle(this.racket);
    if (style === '底线' ? depth >= 7 : style === '网前' ? depth < 5.4 : style === '边路' ? wide : quality === 2)
      this.charge(g, this.racket, style + '回击');
  }
  private pieceStep(g: Match) {
    if (this.returning) {
      const attack = attackingShoes(this.shoes);
      if (!g.ball.to) this.returning = false;
      else if (attack ? g.z < 5.4 : Math.abs(g.x) <= 1.6) {
        this.returning = false;
        this.charge(g, this.shoes, attack ? '上网' : '回中');
      }
    }
    if (this.band < 0 || (this.used & 2)) return;
    const c = g.court, d = g.growth[0];
    const reduce = guardPercent(this.band);
    // The hazard still counts as stepped on. Only shorten the remaining penalty.
    if ((c?.effect === 'lava' || c?.effect === 'ice') && c.effectUntil > g.time)
      c.effectUntil -= (c.effectUntil - g.time) * reduce / 100;
    else if (d.burn > g.time && d.slow > 0)
      d.burn -= (d.burn - g.time) * reduce / 100;
    else return;
    const action = c?.effect === 'lava' ? '熔岩减速' : c?.effect === 'ice' ? '冰面滑行' : '火球减速';
    this.show(g, this.band, action, '时长 −' + reduce + '%');
  }
  // Trigger once on an ordinary return. Never replace a finisher or fusion.
  strike(g: Match, quality: number, incoming: Ball) {
    this.updatePoint(g);
    const p = g.ball;
    if (g.phase === 'live' && p.finisher < 0 && !p.combo) this.pieceStrike(g, quality);
    if (this.two < 0) return;
    this.returned++;
    if (this.two === 3 && !this.magnet && this.returned % 4 === 0) {
      this.magnet = true;
      this.cue(g, '磁力就绪');
    }
    if (this.two === 4 && g.dive[0] === g.time && !this.dash) {
      this.dash = true;
      this.cue(g, '闪步就绪');
    }
    if (
      this.two === 9 &&
      this.returned >= this.copyReady &&
      quality === 2 &&
      incoming.finisher >= 0 &&
      !incoming.reflected
    ) {
      this.element = incoming.finisher;
      this.copyReady = this.returned + 3;
      g.energy[0] = Math.min(4, g.energy[0] + 0.25);
      this.cue(g, '记录元素 · 蓄能');
      return;
    }
    // Normal character shots, including perfect ones, carry the hero’s element. Only
    // ultimates, fusion, counters and dedicated volleys block an equipment proc.
    const ordinary = p.finisher < 0 && !p.combo && p.fusion < 0 && !p.reflected && !p.split && !p.blade;
    const full = this.three >= 0;
    let kind = -1;
    if (ordinary) {
      this.normal++;
      if (this.pending) {
        kind = this.two;
        this.pending = false;
      }
      if (this.two === 1 && this.normal % 5 === 0) kind = 1;
      if (this.two === 2 && (++this.dry >= 10 || Math.random() < 0.15)) {
        this.dry = 0;
        kind = 2;
      }
      if (this.two === 6 && (this.normal % 6 === 0 || g.time < this.luckUntil)) {
        const pool = [0, 1, 2, 7, 10].filter((x) => x !== this.lastRandom);
        kind = this.lastRandom = pool[Math.floor(Math.random() * pool.length)];
      }
    }
    if (this.three === 9 && this.element >= 0 && quality === 2 && ordinary) {
      kind = [2, 11, 5, 0, 1, 12][this.element];
      this.element = -1;
    }
    this.streak = quality === 2 ? this.streak + 1 : 0;
    if (quality === 2) this.totalPerfect++;
    if (
      (this.two === 0 && (this.streak >= 2 || this.returned % 7 === 0)) ||
      (this.two === 7 && this.streak >= 3)
    ) {
      this.pending = true;
      this.streak = 0;
    }
    if (this.two === 5 && quality === 2 && this.totalPerfect % 4 === 0) this.pending = true;
    if (kind < 0) return;
    const color = colors[kind] || colors[this.two];
    p.tint = color;
    p.gearKind = kind;
    if (kind === 0) {
      p.gearArc =
        -Math.sign(p.tx || 1) *
        (this.two === 9 || g.eventId === 3 || g.eventId === 6 || p.element === 3 ? 1 : 2.04);
      if (full && this.two === 0) p.gearBend = Math.sign(p.gearArc) * 1.58;
    } else if (kind === 1) {
      p.gearPhantom = true;
      const strong = full && this.two === 1;
      p.reveal = p.element === 4 ? Math.min(0.67, p.reveal + (strong ? 0.12 : 0.04)) : strong ? 0.405 : 0.315;
      p.fakeTarget = -Math.sign(p.tx || 1) * Math.max(2.2, Math.abs(p.tx));
    } else if (kind === 2) {
      p.gearKick = true;
      if (this.three === 2) p.gearLow = true;
    } else if (kind === 5) {
      p.gearLow = true;
      p.gearIce = this.three === 5;
    } else if (kind === 7) {
      p.gearJet = full && this.two === 7 ? 0.38 : 0.22;
    } else if (kind === 11) {
      p.jet10 = Math.max(p.jet10 || 0, 0.18);
    } else if (kind === 12) {
      p.tx = clamp(-Math.sign(g.ai || 1) * 4.7, -5.4, 5.4);
    }
    g.burst(p.x, p.z, p.h, color, 56);
    this.cue(
      g,
      {
        0: '弧线',
        1: '幻影',
        2: '弹地加速',
        5: '冰霜',
        7: '引力加速',
        10: '高弹',
        11: '过网加速',
        12: '反向落点',
      }[kind],
    );
  }
  bounce(g: Match, p: Ball) {
    if (p.gearKick) p.airTime = Math.max(0.32, p.airTime * (g.eventId === 1 ? 0.97 : 0.9));
    if (p.gearIce && g.time >= this.safeIceUntil)
      this.ice = { x: p.tx, z: Math.abs(p.tz), until: g.time + 2, spark: g.time + 0.4 };
    if (p.gearKind != null) g.burst(p.tx, p.tz, 0.02, p.tint, 78);
  }
  step(g: Match, dx: number, v: number) {
    this.updatePoint(g);
    if (g.phase === 'live') this.pieceStep(g);
    if (this.two < 0) return;
    const p = g.ball;
    if (this.ice && g.time >= this.ice.until) this.ice = null;
    if (this.ice && g.time >= this.ice.spark) {
      this.ice.spark = g.time + 0.4;
      g.burst(this.ice.x, -this.ice.z, 0.04, colors[5], 32);
    }
    if (this.ice && Math.hypot(g.ai - this.ice.x, g.aiZ - this.ice.z) < 1.3) {
      const d = g.growth[1];
      d.sidePush = clamp((d.sidePush || 0) + Math.sign(d.vx || g.ai || 1) * 0.7, -1.4, 1.4);
      g.burst(g.ai, -g.aiZ, 0.1, colors[5], 95);
      this.cue(g, '冰面滑行');
      this.safeIceUntil = g.time + 2.65;
      this.ice = null;
    }
    const gap = p.tx - g.x;
    if (
      this.dash &&
      p.to === 0 &&
      g.time >= this.dashReady &&
      v > 0 &&
      !p.split &&
      !p.hidden &&
      Math.abs(gap) > 3.4 &&
      dx * Math.sign(gap) > 0.45
    ) {
      this.dash = false;
      this.dashReady = g.time + 8;
      g.burst(g.x, g.z, 0.6, colors[4], 72);
      g.x = clamp(g.x + Math.sign(gap) * (this.three === 4 ? 0.65 : 0.32), -7.25, 7.25);
      this.cue(g, '闪步');
    }
  }
  trySave(g: Match, extra: number) {
    if (
      this.two === 3 &&
      this.magnet &&
      this.magnetRound !== g.round &&
      extra <= (this.three === 3 ? 0.4 : 0.2)
    ) {
      this.magnet = false;
      this.magnetRound = g.round;
      return '磁力吸附';
    }
    if (this.three === 8 && !this.phoenix && g.matchPoint() && g.score[1] > g.score[0]) {
      this.phoenix = true;
      return '凤凰扑救';
    }
    return '';
  }
}
