import type { Match } from './match';
import { inWave, vortexWind } from './courtRules';
import { tempo } from './tempo';
import { baseFlight } from './flight';
import { cpuLevel, resolveTactics } from './aim';
import {
  sets,
  legacyCombo,
  kit,
  clamp,
  upgrades,
  ult,
  school,
  pairs,
  palette,
  netArts,
  stats97,
  fusionStyle,
  awakenNames,
  shatterThreshold,
} from './data';
export function fire(game: Match, who: number, quality: number, offset: number, serve = false) {
  const me = who === 0,
    sign = me ? -1 : 1,
    id = me ? game.hero : game.opponent(),
    attributes = me && game.islandGear ? game.islandGear.stats : stats97[id],
    own = game.mods[who],
    speed = game.ball.speed || 0;
  const practiceCast = game.fusionPractice && !me && !serve;
  const opener = me && !serve && game.tourAI ? game.growth[0].opener : undefined;
  const available = game.training < 9 && !serve && game.energy[who] >= 4;
  const mirror =
    opener == null && available && quality === 2 && id === 5 && game.ball.finisher >= 0 && !game.ball.reflected;
  const charged =
    practiceCast ||
    opener != null ||
    (available &&
      (id !== 5 || mirror || (!(game.ball.finisher >= 0) && quality === 2 && game.growth[who].perfect >= 1)));
  const d = game.growth[who],
    incoming = game.ball,
    stage = game.ignition(),
    lit = stage && !serve;
  let wake = false;
  if (lit) {
    d.links = quality === 2 ? d.links + 1 : 0;
    d.trace.push(me ? game.ai : game.x);
    if (d.trace.length > 3) d.trace.shift();
    wake =
      id === 0
        ? !d.spent && d.links >= 3 && game.growth[1 - who].scars >= shatterThreshold(game.target)
        : id === 1
          ? d.links === 2 || game.time === game.dive[who]
          : id === 5
            ? mirror || d.links === 2
            : (id === 2 || id === 3) && d.links === 2;
    if (wake && id === 0) d.spent = true;
  }
  game.tries[1 - who] = false;
  const crushed =
    !(id === 2 && quality === 1 && incoming.finisher < 0) &&
    !mirror &&
    !charged &&
    (incoming.element === 0 || incoming.mix === 0) &&
    !serve &&
    quality !== 2 &&
    Math.abs(game.ball.z) > 5.4;
  const levels = sets(own),
    buffs = legacyCombo(own);
  let finisher = -1,
    fusion = -1,
    tint = '',
    lift = false,
    pass = false,
    skill = -1,
    boost = serve ? [1.28, 1.09, 1, 1, 1, 1.08][id] : 1,
    spin = 0,
    special = '';
  if (!serve) {
    d.push = 0;
    const scarsBefore = d.scars;
    game.takeHeat(d, incoming, quality, charged || mirror);
    if (d.scars > scarsBefore) d.heatAt = game.time;
    game.hits[who]++;
    game.turns++;
    d.burn = 0;
    if (game.turns === 4) {
      game.growth.forEach((e) => (e.hotAt = game.time));
    }
    if (game.hot() && game.turns % 4 === 0) {
      for (const g of game.growth) g.rush = game.time;
      if (game.turns > 4) game.playCue('rush');
    }
    let front = Math.abs(game.ball.z) <= 5.4;
    const prevXP = d.earned;
    game.buildMomentum(who, quality, front, incoming);
    const gained = d.earned - prevXP;

    if (me) game.grade = { time: game.time, quality, gained };
    else game.otherGrade = { time: game.time, quality, gained };
    if (game.training < 0 && !crushed) {
      let slot =
        quality === 2
          ? 2
          : front
            ? 1
            : game.ace || game.hits[who] % 3 === 0 || (game.hot() && d.cd <= 0)
              ? 0
              : -1;
      if (!me && game.tourAI && Math.random() > game.tourAI.skill) slot = -1;
      if (slot >= 0) skill = kit[id][slot];
      if (slot >= 0) d.cd = 3;
      if (id === 4 && skill < 0 && game.hits[who] % 4 === 0 && (me || !game.tourAI || game.tourAI.slot > 3))
        skill = 9;
    }
    if (incoming.finisher === 0) {
      const guarded = charged || mirror;
      d.slow = guarded ? 0.16 : quality === 2 ? 0.1 : quality === 1 ? 0.24 : 0.29;
      d.burn = game.time + (guarded ? 2.4 : quality === 2 ? 1.25 : 3.2);
      d.push = guarded
        ? id === 2
          ? 0.54
          : 0.71
        : id === 2
          ? [1.37, 0.99, 0.22][quality]
          : [1.57, 1.18, 0.37][quality];
      if (!guarded && quality !== 2) game.stagger[who] = game.time + (quality ? 0.19 : 0.28);
      game.callout(who, guarded ? '格挡震退' : '拳压', '移速 −' + Math.round(d.slow * 100) + '%', 0);
    } else if (incoming.emberServe || incoming.element === 0 || incoming.mix === 0 || incoming.heat) {
      const guard = mirror || charged,
        mentor = incoming.mix === 0,
        heavy = mentor || (incoming.combo && incoming.element === 0);
      const resist = id === 2 ? 0.69 : 1,
        lock = guard || quality === 2 ? 0 : (quality === 0 ? 0.29 : 0.17) * resist;
      if (lock) game.stagger[who] = game.time + lock;
      const push = mentor ? (incoming.united ? 1.31 : 1.09) : heavy ? 0.96 : incoming.heat ? 0.48 : 0.73;
      d.push = push * resist * (guard ? 0.47 : [1.16, 1, 0.39][quality]) * (incoming.absorb || 1);
      d.slow = (heavy ? 0.23 : 0.17) * (guard ? 0.48 : quality === 2 ? 0.36 : 1) * resist;
      d.burn = game.time + (heavy ? 1.84 : 1.37) + lock;
      game.callout(who, guard ? '格挡震退' : '震退减速', '移速 −' + Math.round(d.slow * 100) + '%', 0);
    }
    if (incoming.volleyId === 0 && quality !== 2 && !mirror && !charged) d.push += 0.32;
    if (incoming.strength && d.push > 0) d.push *= 1 + (incoming.strength - 78) * 0.006;
    if (!d.push && incoming.strength > 78 && incoming.element !== 0 && !mirror && !charged && quality === 0)
      d.push = (incoming.strength - 78) * 0.013;
    if (incoming.shatter) {
      d.push = Math.max(d.push, 0.38);
      d.push *= 1.25;
      d.sidePush =
        Math.sign((me ? game.x : game.ai) || incoming.tx || 1) *
        clamp((me ? game.z : game.aiZ) + d.push - 11.4, 0, 0.48);
    }
    if (incoming.combo === '50' && !incoming.united)
      d.push *= 1 + clamp((incoming.absorb - 1) * 0.36, 0, 0.16);
    if (d.push > 0) {
      d.push =
        d.push * (1 + (incoming.boostPush || 0)) +
        (incoming.smash10 || (incoming.r10 === 2 && incoming.finisher === 0 && (charged || mirror))
          ? 0.35
          : 0);
      if (me && game.eq10)
        d.push *=
          1 - 0.05 * game.eq10.p[1] - (game.eq10.three === 6 && game.score[1] - game.score[0] >= 3 ? 0.1 : 0);
      if (incoming.t10 === 0 && (me ? game.z : game.aiZ) + d.push >= 10.8) game.growth[1 - who].arm10 = true;
    }
    // Redirect existing impulse only when the receiver is still chasing a decoy.
    const skid =
      incoming.combo === '40' &&
      incoming.united &&
      !charged &&
      !mirror &&
      quality !== 2 &&
      !d.sidePush &&
      incoming.misreadDir
        ? incoming.misreadDir * d.push * 0.25
        : 0;
    if (skid) {
      d.sidePush = skid;
      d.push -= Math.abs(skid);
    }
    if (d.push > 0.01) {
      d.recoil = {
        at: game.time,
        power: d.push,
        skid,
        guard:
          (incoming.finisher === 0 || incoming.mix === 0 || incoming.element === 0) && (charged || mirror),
        depth: me ? game.z : game.aiZ,
      };
    }
    const striker = game.growth[1 - who];
    if (
      !incoming.reflected &&
      ((incoming.combo === '13' && !incoming.hooked) || (incoming.combo === '51' && incoming.united))
    ) {
      striker.returnStart = game.time;
      striker.returnSpan = incoming.united ? 0.25 : 0.2;
    }
    if (
      incoming.combo === '10' &&
      !incoming.united &&
      Math.min(d.push, 11.4 - (me ? game.z : game.aiZ)) >= 0.45
    )
      striker.dashBack = game.time + 0.58;
    if (incoming.combo === '10' && incoming.united) {
      striker.dashBack = 0;
      striker.cutNext = d.push > 0;
    }
    if (incoming.combo === '30' && quality !== 2 && !charged && !mirror) {
      d.sidePush =
        Math.sign((me ? game.x : game.ai) || incoming.tx || 1) *
        clamp(((me ? game.z : game.aiZ) + d.push - 11.4) * 0.5, 0, incoming.united ? 0.5 : 0.35);
    }
    if (incoming.combo === '30' && d.push > 0) {
      const excess = Math.max(0, (me ? game.z : game.aiZ) + d.push - 11.4);
      d.sidePush =
        Math.sign((me ? game.x : game.ai) || incoming.tx || 1) *
        Math.min(
          incoming.united ? 0.65 : 0.43,
          excess * 0.62 + (quality !== 2 && !charged && !mirror ? 0.14 : 0),
        );
    }
    if (crushed) {
      game.fall[who] = game.time;
      game.energy[who] = Math.min(4, game.energy[who] + 0.5);
    }
  }
  if (game.training >= 9 && !me && !game.fusionPractice) {
    skill = game.training;
    special = String(upgrades[skill][0]);
    spin = 0;
  }
  if (skill >= 9) {
    special = String(upgrades[skill][0]);
    spin = { 12: -1.75, 15: 1.45, 28: 1.7, 32: -1.6 }[skill] || 0;
  }
  game.wards[who] = false;
  if (!serve && (game.training < 0 || practiceCast) && !crushed) {
    if (charged) {
      finisher = mirror ? incoming.finisher : id;
      game.energy[who] = 0;
      d.usedUltimate = true;
      skill = [20, 28, 29, 32, 9, 13][finisher];
      special = ult[id][0];
      tint = ult[finisher][2];
      spin = [0, 1.55, 0, -1.68, 0, 0.82][id];
      if (me) game.stat.ult++;
    } else {
      const insight = id === 5 && quality === 2 && speed >= 18 && !d.insight;
      if (game.eventId === 0) d.charge106 = game.time;
      const beforeGain = game.energy[who];
      // V8 recharges normal returns at full value. Keep the event and fusion pacing rules.
      const specialPace = game.eventId === 0 || d.level > 0;
      const trailing = game.score[1 - who] - game.score[who] >= 2;
      const reload = specialPace && d.usedUltimate ? (trailing ? 0.46 : 0.31) : 1;
      const momentum = (game.ace ? 1.5 : 1) * (d.flow > 0 ? 1.5 : 1) * (game.hot() ? 1.95 : 1);
      const multiplier = Math.min(
        3,
        (game.eventId === 0 ? 2 : 1) *
          (specialPace ? Math.min(d.usedUltimate ? 1.17 : 2.35, momentum) : momentum),
      );
      game.energy[who] = Math.min(
        4,
        game.energy[who] +
          ([0.5, 1, 2][quality] + (Math.abs(game.ball.z) <= 5.4 ? 0.5 : 0)) *
            (id === 5 ? 0.9 : 1) *
            reload *
            multiplier,
      );
      if (lit)
        game.energy[who] = Math.min(
          4,
          game.energy[who] + (game.energy[who] - beforeGain) * 0.1 + (quality === 2 ? 0.25 : 0),
        );
      if (insight && game.energy[who] < 4) {
        d.insight = true;
        game.energy[who] = Math.min(4, game.energy[who] + 0.25);
        game.callout(who, '星辰洞察', '额外充能', 5);
      }
    }
  }
  if (lit && d.links === 4) game.energy[who] = Math.min(4, game.energy[who] + 0.5);

  const human = me || game.versus,
    def = me ? game.ai : game.x,
    depth = me ? game.z : game.aiZ,
    open = def === 0 ? (me ? 1 : -1) : def > 0 ? -1 : 1;
  game.aiIntent = '';
  let target = human
    ? (Math.abs(offset) > 0.32 ? Math.sign(offset) : open) * (2.5 + Math.random() * 3.1)
    : (Math.random() < 0.68 ? (game.x > 0 ? -1 : 1) : Math.sign(Math.random() - 0.5)) *
      (1.7 + Math.random() * 3.85);
  if (serve)
    target =
      (game.training >= 9 ? (Math.random() < 0.5 ? 1 : -1) : game.round % 2 ? 1 : -1) * (2.1 + Math.random());
  if (!game.versus && game.training < 0 && game.round === 0 && who === 1 && game.turns === 1) target = 1.15;
  if (skill === 9 || skill === 19) {
    const wide = id === 4 && skill === 19 && game.training < 0 && game.lesson < 0 && !game.drilling;
    target = Math.sign(target) * ((wide ? 2.65 : 2.35) + Math.random() * 0.75);
  }
  let tz = sign * (7 + Math.random() * 1.25),
    start = game.ball.z;
  if (skill === 25) tz = sign * 7.3;
  if (skill === 26) {
    tz = sign * 8;
    target = clamp(game.ball.x * 1.18, -5.1, 5.1);
  }
  if (skill === 27) target = clamp(target, -4.5, 4.5);
  if (skill === 28) {
    tz = sign * 8.22;
    target = clamp(target, -4.1, 4.1);
  }
  if (skill === 29) {
    tz = sign * 5.3;
    target = clamp(target, -3, 3);
  }
  if (skill === 30) {
    target = 0.72 * Math.sign(target);
    tz = sign * 7.5;
  }
  if (skill === 32) target = clamp(target, -4.18, 4.18);
  if (skill === 35) tz = sign * 7.2;
  if (skill === 11) target = clamp(target, -4.6, 4.6);
  if (skill === 17) {
    target = Math.sign(target) * 5.65;
    spin = -1.4;
  }
  if (skill === 22) target = 0.25 * Math.sign(target);
  if (skill === 23) target = clamp(me ? game.ai : game.x, -4.7, 4.7);
  if (skill === 16 || skill === 18) {
    tz = sign * (skill === 16 ? 4.6 : 5.85);
    target = clamp(target, -3.3, 3.3);
  }
  if (skill === 13) tz = sign * 9.12;
  if (skill === 14) tz = sign * 6.36;
  if (skill === 21) target = clamp(target, -4.8, 4.8);
  if (!human && game.training < 9 && skill < 0 && !crushed) {
    const level = cpuLevel(game);
    let side =
      game.x > 0.65
        ? -1
        : game.x < -0.65
          ? 1
          : Math.abs(game.movingX) > 0.25
            ? -Math.sign(game.movingX)
            : Math.random() < 0.5
              ? -1
              : 1;
    if (game.z < 5.4 && !serve && (!game.tourAI || game.tourAI.slot >= 5)) {
      if (Math.random() < (level === 2 || game.netTime > 0.75 ? 0.68 : 0.28)) {
        skill = 13;
        special = '越顶挑球';
        lift = true;
        target = side * (2.65 + Math.random() * 1.6);
        tz = 9.6;
        spin = 0.28;
        boost = 1;
        game.stat.lobs++;
        game.aiIntent = '越顶！后退接球';
      } else {
        skill = 17;
        pass = true;
        target = side * 5.38;
        tz = 7.2;
        special = '穿越边线';
        spin = -0.54;
        game.aiIntent = '向边线补位';
      }
    } else if (
      !serve &&
      (game.tourAI ? Math.random() < game.tourAI.attack : level !== 0) &&
      game.z > 7.35 &&
      Math.random() < (game.z > 9.85 ? 0.47 : 0.19) + (level === 2 ? 0.19 : 0)
    ) {
      target = side * (1.7 + Math.random() * 1.6);
      tz = level === 2 ? 3.75 : 4.85;
      skill = 16;
      special = '网前卸力';
      spin = 0;
      game.aiIntent = '向网前追短球';
    } else if (!serve && skill < 0) {
      target = (Math.random() < 0.78 ? side : -side) * (3.1 + Math.random() * 2.15);
      if (Math.random() < 0.18) target = game.x * 0.65;
    }
  }
  if (human && !serve) {
    if (quality === 2 && skill !== 9 && skill !== 19 && ![16, 18, 22, 23, 26, 29, 30, 32].includes(skill)) {
      target =
        (Math.abs(offset) > 0.31 ? Math.sign(offset) : open) *
        (skill === 11 ? 4.5 : 5.28 + Math.random() * 0.42);
    }

    if (depth < 5.4 && quality === 0 && finisher < 0) {
      target *= 0.68;
      boost *= 0.92;
    }
  }
  if (skill >= 9 && buffs[0]) boost *= levels[0] === 3 ? 1.14 : 1.08;
  if (fusion === 1) target = Math.sign(target) * 5.25;
  if (finisher === 0 || fusion === 0) tz = sign * 8.5;
  if (finisher === 5) {
    tz = sign * 9.5;
    lift = true;
  }
  if (finisher === 2 || fusion === 2) tz = sign * 6.45;
  if (!serve && levels[3] >= 2 && (spin || [11, 19, 32].includes(skill) || levels[3] === 3))
    spin += Math.sign(spin || 1) * (levels[3] === 3 ? 0.6 : 0.35);
  if (!serve && game.iceWall[1 - who]) {
    spin = 0;
    game.iceWall[1 - who] = false;
  }
  if ([22, 29].includes(skill)) game.wards[who] = true;
  game.iceWall[who] = skill === 30;
  let rate = clamp(
    (serve ? 12 : quality === 2 ? 16 : quality === 1 ? 13.7 : 11) *
      (1 + Math.min(0.2, game.turns * 0.013)) *
      boost,
    10,
    levels[0] === 3 ? 23 : 22,
  );
  const flight =
    {
      9: 1.24,
      10: 1.14,
      11: 1.13,
      13: 1.18,
      14: 1.09,
      15: 1.1,
      16: 1.35,
      17: 1.12,
      18: 1.42,
      19: 1.17,
      20: 1.18,
      21: 1.15,
      22: 1.04,
      23: 0.96,
      25: 1.12,
      26: 1.06,
      27: 1.14,
      28: 1.22,
      29: 1.37,
      30: 1.18,
      32: 1.16,
      35: 1.13,
    }[skill] || 1;
  if (human && quality === 2 && !serve) rate = Math.min(levels[0] === 3 ? 23 : 21, rate * 1.09);
  if (lift) rate = 14.7;
  if ([11, 12, 19].includes(skill)) rate = Math.min(rate, 15);
  // Resolve the actual shot after AI decisions and awakening overrides.
  let element =
    (lift || pass || special === '网前卸力') && finisher < 0
      ? -1
      : finisher >= 0
        ? finisher
        : fusion >= 0
          ? fusion
          : skill >= 9
            ? school(skill)
            : special === '烈焰重炮'
              ? 0
              : special === '螺旋弹射'
                ? 3
                : -1;
  let mix = -1,
    combo = '',
    guest = -1;
  const heavyBounce = id === 0 && skill === 25,
    highDrive = id === 0 && skill === 13;
  let shortCounter = id === 5 && skill === 18 && !serve && finisher < 0;
  if (!serve && !crushed && finisher < 0) {
    if (id === 5) {
      target = open * (3.65 + Math.random());
      rate = Math.max(rate, speed * 0.91);
    }
    if (d.level) d.meter = Math.min(3, d.meter + (quality === 2 ? 2 : 1));
    if (element === 5) target = open * 5.52;
    if (d.perks.includes(3)) target = clamp(target * 1.07, -5.78, 5.78);
    if (game.hasGift(who, 0)) rate *= 1.1;
  }
  const united = finisher >= 0 && (opener != null || d.level === 2);
  const debut = united && !d.united;
  if (!serve && !crushed && (united || (finisher < 0 && d.meter === 3))) {
    guest = mix = opener ?? d.perks[0];
    combo = opener == null ? game.duoKey(who) : '' + id + opener;
    d.casts = (d.casts || 0) + 1;
    d.pulse = game.time;
    special = pairs[combo][+united];
    if (united) {
      if (opener != null) d.opener = undefined;
      else d.united = true;
      d.fused++;
    } else {
      d.meter = 0;
      element = id;
      // Perfect normally selects slot 2, masking the front-court reverse bounce (slot 1).
      if (quality === 2 && (combo === '51' || combo === '54') && Math.abs(incoming.z) <= 5.4)
        shortCounter = true;
      skill = shortCounter ? 18 : heavyBounce ? 25 : -1;
      lift = pass = false;
      spin = 0;
      tint = palette[id];
      if (id === 2 || mix === 2) game.wards[who] = true;
      if (id === 3) spin = 1.25;
      if (id === 5 || mix === 5) target = open * 5.12;
      if (id === 2) tz = sign * (combo === '25' ? 4.8 : 3.7);
      if (combo === '05' || combo === '51') rate = Math.max(rate, speed * 0.95);
      if (combo === '15' || combo === '45') target = open * 5.48;
      if (mix === 2) rate = Math.max(rate, 14.5);
      if (combo === '23') spin = 1.55;
      if (combo === '03' || combo === '53') spin = 1.85;
      if (combo === '04' || combo === '34' || combo === '54') target = Math.sign(target || open) * 4.1;
    }
  }
  rate = Math.min(26, rate);

  const pressure = Math.min(
    2.25,
    (lit && finisher < 0
      ? 1 +
        (quality === 2 ? 0.15 : 0.08) * (id === 0 ? 0.46 : id === 2 || id === 5 ? 1.11 : 1) +
        (stage >= 2 ? 0.025 : 0)
      : 1) *
      (1 + Math.min(1.25, game.rallyLoad(game.turns) * 0.09 + Math.max(0, game.turns - 12) * 0.055)),
  );
  // Long rallies should not turn a mentor cast into a slower, central return.
  const paceLoad = clamp((game.turns - 12) / 10, 0, 1);
  const lateAttack = game.training < 0 && game.turns > 12 && !serve && !mirror;
  if (lateAttack && finisher < 0 && skill !== 9 && skill !== 19) {
    if (mix < 0) target = open * 5.55;
    else if (!united && [0, 1, 2, 3, 5].includes(id) && mix !== 5) {
      target =
        open * Math.max(Math.abs(target), mix === 4 ? (id === 3 ? 5.12 : 4.85) : id === 3 ? 5.02 : 5.44);
    }
  }
  if (finisher >= 0) {
    const width = [5.22, 5.08, 2.05, 4.38, 5.02, 5.12][finisher];
    target = Math.sign(target || 1) * (width + 0.34 * Math.random());
    if (finisher === 4) {
      spin = 1.56;
      tz = sign * 8.36;
    }
    if (finisher === 3) spin = 2.17;
  }
  if (finisher === 1) {
    tz = sign * 8.4;
    target = 0;
  }
  if (finisher === 5 || mirror) {
    target = open * 5.69;
    tz = sign * ((me ? game.aiZ : game.z) > 6.5 ? 3.25 : 10.5);
    lift = false;
  }
  if (united && !mirror) {
    if (combo === '05') target = open * 5.52;
    if (combo === '25') {
      target = open * 4.54;
      tz = sign * 5.85;
    }
    if (combo === '45') target = open * 5.2;
  }
  const deep = me ? game.aiZ : game.z,
    camping = !serve && !mirror && deep < 5.4 && (me ? game.nearTime : game.netTime) >= 0.85;
  if (combo && !mirror && (mix === 5 || id === 5)) {
    // Commit to the less reachable side using velocity only when it reinforces the read.
    const drift = clamp(game.growth[1 - who].vx * 0.25, -1.8, 1.8);
    const side = Math.abs(def) > 0.8 ? open : -Math.sign(def + drift) || open;
    if (finisher !== 5) target = side * clamp(Math.abs(target), united ? 5.37 : 5.08, 5.69);
    if (finisher !== 5) {
      // Shorten only against a committed deep receiver. Preserve counter width.
      target = side * Math.max(Math.abs(target), id === 5 ? 5.52 : 5.28);
      tz = sign * (deep > 7.4 ? (id === 5 ? 4.85 : 4.28) : 9.5);
    }
    if (finisher === 1) target = clamp(def + side * 5.11, -5.62, 5.62);
  }
  // Preserve Nova's short reverse bounce and full width when an ordinary mentor cast procs.
  if (combo && heavyBounce && mix !== 4) {
    // A perfect Ember hit retains the fast, high second arc even after the cast.
    if (mix !== 5) target = Math.sign(target || open) * Math.max(Math.abs(target), 5.35);
    if (mix === 5) tz = sign * (deep > 7.4 ? 5.75 : 8.95);
  }
  if (combo && shortCounter) {
    target = open * 5.55;
    tz = sign * 5.85;
  }
  if (combo && mix === 2 && !mirror && id !== 5) {
    target = Math.sign(target || open) * Math.max(Math.abs(target), id === 4 ? 4.12 : 4.49);
  }
  if (camping) {
    lift = true;
    pass = false;
    tz = sign * 10.25;
    if (mix !== 5) target = open * (3.25 + Math.random() * 1.52);
    if (!special) special = '越顶挑球';
    game.callout(1 - who, '退守底线', '越顶球', 3);
  }
  let drop =
    !camping &&
    !mirror &&
    element === 2 &&
    ((finisher === 2 && combo !== '25') ||
      combo === '21' ||
      (!combo && (skill === 29 || Math.random() < 0.3)));
  if (drop) {
    tz = sign * 1.95;
    const edge = combo ? 2.67 : 2.2;
    target = clamp(target, -edge, edge);
    if (combo === '20' || combo === '21') target = open * (mix === 1 ? 2.55 : 2.32);
  }
  let hooked = false;
  if (!serve && !camping && !mirror) {
    if (d.cutNext && quality > 0 && finisher < 0 && !lift && !drop && deep > 6)
      tz = sign * Math.max(2.3, Math.abs(tz) - 1.05);
    if (combo === '24' && united && drop && deep < 5) tz = sign * 4.2;
    if (combo === '25' && !united && Math.abs(game.growth[1 - who].vz) > 2)
      tz += sign * 0.55 * Math.sign(-game.growth[1 - who].vz);
    if (combo === '13' && !united && quality === 2 && game.growth[1 - who].vx * Math.sign(target) > 0) {
      hooked = true;
      target -= Math.sign(target) * Math.min(0.65, Math.abs(target) * 0.5);
    }
  }
  if (wake && id === 5) {
    const side = -Math.sign(d.trace.reduce((a, b) => a + b, 0)) || open;
    if (!mirror && !camping && side === open) target = side * Math.min(5.6, Math.abs(target) + 0.55);
    d.starUntil = game.time + 0.45;
  }
  if (combo === '13' && !united && game.growth[1 - who].vx * Math.sign(target) < -2)
    target = clamp(target + Math.sign(target) * 0.38, -5.6, 5.6);
  d.cutNext = false;
  if (combo === '51' && mirror) d.dashBack = game.time + 0.5;
  if (element >= 0) {
    tint = tint || palette[element];
    if (element === 0) {
      rate = Math.min(23, rate * 1.09);
    }
    if (element === 1) {
      rate = Math.min(16, rate);
    }
    if (element === 2 && !serve)
      game.wards[who] = guest === 2 || !!combo || mix === 2 || finisher === 2 || skill === 30;
    if (element === 3) spin = clamp(spin + (spin < 0 ? -1 : 1) * 1.15, -3, 3);
  }
  if (incoming.loaded && !serve) {
    rate = Math.min(26, rate * 1.13);
  }
  const blade =
    game.netRush &&
    depth < 5.4 &&
    !camping &&
    game.training < 0 &&
    !serve &&
    !crushed &&
    finisher < 0 &&
    fusion < 0 &&
    quality > 0;
  game.netRush = false;
  const volleyId = blade ? id : -1;
  if (blade) {
    const bonus = id === 5 ? clamp(0.08 + (speed - 12) * 0.018, 0.08, 0.25) : [0.2, 0.16, 0, 0.12, 0.1][id];
    rate = Math.min(27, rate * (1 + bonus));
    if (!combo) {
      element = id;
      tint = palette[id];
      pass = lift = false;
      drop = id === 2;
      target = open * [4.95, 5.26, 2.38, 4.85, 4.08, 5.21][id];
      tz = sign * [7.4, 6.3, 2.86, 5.95, 6.3, 7.9][id];
      if (id === 2) rate = Math.min(rate, 12.8);
      if (id === 3) spin = open * 1.65;
      if (id === 5) target = -(Math.sign(def + game.growth[1 - who].vx * 0.32) || -open) * 5.21;
      // The volley replaces the normal front-court trajectory. Mentor routes stay intact.
      special = netArts[id][0];
      skill = -1;
    }
    game.burst(game.ball.x, start, game.ball.h, palette[id], 116);
    if (combo) game.callout(who, netArts[id][0], netArts[id][1], id);
  }
  if ((game.training < 0 || practiceCast) && !serve) {
    const [power, , sense] = attributes;
    rate *= 1 + (power - 78) * (finisher >= 0 ? 0.0007 : 0.0017);
    if (finisher < 0 && !combo && !blade && !drop && !lift && skill !== 9 && quality > 0) {
      const s = (sense - 63) / 35;
      target = clamp(target + (open * 5.48 - target) * s * 0.09, -5.78, 5.78);
      tz += ((me ? game.aiZ : game.z) > 7 ? -1 : 1) * sign * s * 0.63;
    }
  }
  if (crushed && finisher < 0 && fusion < 0) {
    rate *= 0.79;
    target *= 0.62;
  }
  const surgeShot =
    game.hot() && !serve && finisher < 0 && !crushed && (quality === 2 || game.time === game.dive[who]);
  if (surgeShot) {
    rate = Math.min(27, rate * 1.1);
    if (game.time === game.dive[who]) {
      if (game.eventId === 7 && inWave(game.time, me ? game.x : game.ai))
        game.energy[who] = Math.min(4, game.energy[who] + 0.35);
      game.energy[who] = Math.min(4, game.energy[who] + 1);
    }
    game.burst(game.ball.x, game.ball.z, game.ball.h, '#ffb52b', 98);
  }
  game.forms[who] = blade
    ? offset * (me ? 1 : -1) < -0.08
      ? 'Backhand'
      : 'Drive'
    : serve || (!crushed && (element === 0 || game.ball.h > 1.85))
      ? 'Serve'
      : offset * (me ? 1 : -1) < -0.08
        ? 'Backhand'
        : 'Drive';
  game.strokes[who] = game.time;
  game.trail = [];
  const counter = incoming.finisher >= 0;
  const rapid = counter || game.time - game.lastCut < 1.65;
  // A return takes ownership of the court, even before the previous banner expires.
  game.focus = null;
  game.swings[who] = {
    partnerSide: (me ? game.x : game.ai) > 0 ? -1 : 1,
    volleyId,
    guest,
    combo,
    debut,
    low: game.ball.h < 0.85,
    impact: crushed ? 2 : game.time < game.stagger[who] ? 1 : 0,
    t: game.time,
    kind: element,
    ult: finisher >= 0,
    serve,
    high: game.ball.h > 1.85,
    front: Math.abs(start) < 5.4,
    volley: !serve && !incoming.bounced && Math.abs(start) < 5.4,
    localGap: offset * sign,
    diveShift: game.dive[who] === game.time ? (offset - (incoming.x - (me ? game.x : game.ai))) * sign : 0,
    quality,
  };
  if (!serve && element >= 0 && (element === 2 || quality === 2 || finisher >= 0) && game.rescue[who] < 2) {
    game.rescue[who]++;
  }
  if (special)
    game.callout(
      who,
      special,
      blade && !combo
        ? netArts[id][1]
        : united
          ? '合体 · ' + fusionStyle[mix]
          : mix >= 0
            ? fusionStyle[mix]
            : finisher >= 0
              ? '专属大招'
              : serve
                ? '发球'
                : element < 0
                  ? '战术球'
                  : quality === 2
                    ? '完美回击'
                    : Math.abs(start) <= 5.4
                      ? '网前截击'
                      : game.ace
                        ? '赛点强化'
                        : game.hits[who] % 3 === 0
                          ? '连续回击'
                          : '天赋触发',
      element,
      finisher >= 0,
      guest,
    );
  if (serve && id === 0 && !special)
    game.callout(who, '爆发发球', '天赋 · 球速 +28%', 0);
  if (crushed) game.callout(who, '重炮击倒', '失衡', 0);
  if (incoming.timed && !serve) game.callout(who, '精准回位', '预判到位', id);
  else if (incoming.loaded && !serve) game.callout(who, '蓄力回击', '提前到位', id);
  if (!serve) {
    if (me && quality === 2) game.stat.perfect++;
    game.stat.longest = Math.max(game.stat.longest, game.turns);
    game.impact(who, quality, tint || ['#ffdbc3', '#a8faff', '#fff243'][quality]);
    if (finisher >= 0 || fusion >= 0) {
      game.focus = {
        time: game.time,
        elapsed: 0,
        banner: finisher < 0 ? 0 : rapid ? tempo.replyBanner : tempo.banner,
        px: me ? game.x : game.ai,
        pz: me ? game.z : -game.aiZ,
        sx: game.ball.x,
        sz: start,
        sh: game.ball.h,
        col: tint,
        name: special,
        who,
        id,
        ult: finisher >= 0,
      };
    }
  }
  const force = serve
    ? 0
    : finisher >= 0 || mirror
      ? 4
      : quality === 2
        ? 3
        : combo || surgeShot || element === 0 || blade || incoming.finisher >= 0
          ? 2
          : 1;
  // Only hold the contact pose. No time dilation on the flight or the runner.
  game.hitstop =
    force === 4 ? (counter ? 0.08 : debut ? 0.23 : united ? 0.14 : 0.16) : force === 3 ? 0.026 : 0;
  game.swings[who].hold = game.hitstop;
  const cutIn = force === 4;
  if (cutIn) game.lastCut = game.time;
  // A confirmed read or a short-angle combination gives a brief recovery step.
  if (combo && !mirror && mix === 5) d.recoverUntil = game.time + 0.44;
  game.m1LastFused=!!(combo && me && united);
  if (combo && me && united) game.stat.fused++;
  game.burst(
    game.ball.x,
    game.ball.z,
    game.ball.h,
    quality === 2 ? '#ffdd43' : '#fcffff',
    quality === 2 ? 65 : 42,
  );
  game.ball = {
    charge106: game.eventId === 0 && !serve && d.charge106 === game.time,
    heat: id === 0 && !serve && !crushed && element < 0,
    force,
    blade,
    volleyId,
    strength: attributes[0],
    cutSpin: Math.max(0, attributes[4] - 63) * 0.029 * (blade ? 1.38 : 1),
    knock: serve ? 0 : d.push,
    cutIn,
    realAge: 0,
    stop: game.hitstop,
    absorb: combo === '50' ? clamp((incoming.speed || 14) / 17, 0.8, 1.45) : 1,
    debut,
    united,
    surgeShot,
    reflected: mirror,
    hooked,
    combo,
    guest,
    emberServe: serve && id === 0,
    mix,
    travel: 0,
    drop,
    element,
    frozen: game.wards[1 - who],
    reveal: game.mods[1 - who].includes(33)
      ? 0.39
      : finisher === 4
        ? mirror
          ? 0.59
          : 0.78
        : d.perks.includes(4)
          ? 0.58
          : id === 4
            ? 0.49
            : 0.46,
    lift,
    pass,
    tint,
    finisher,
    fusion,
    skill,
    guess: Math.random() < 0.5 ? -1 : 1,
    x: game.ball.x,
    z: start,
    h: Math.max(0.85, game.ball.h),
    sx: game.ball.x,
    sz: start,
    sh: Math.max(0.85, game.ball.h),
    tx: target,
    tz,
    to: 1 - who,
    speed: rate,
    age: 0,
    duration:
      (((serve || (!game.versus && finisher >= 0)
        ? 1
        : [game.eventId === 2 ? 1.266 : 1.206, 1.258, 0.832, 0.65, 1.166, 1.027][id]) *
        (drop
          ? !game.versus && finisher >= 0
            ? me && finisher === 2
              ? 1.14
              : 1.2
            : 0.94
          : Math.max(0.48, (Math.abs(tz - start) / rate) * flight))) /
        pressure) *
      (finisher < 0
        ? 1
        : !game.versus
          ? [0.67, 0.88, 0.98, 1.04, 0.81, 0.758][finisher]
          : [0.755, 0.91, 1, 0.86, 0.87, 0.69][finisher]),
    spin: spin * Math.sign(target),
    special,
  };
  if (blade && !combo) {
    game.ball.duration = Math.max([0.51, 0.68, 0.75, 0.6, 0.69, 0.57][id], game.ball.duration);
    if (id === 4) game.ball.reveal = 0.54;
  }
  game.strikeSound(game.ball, game.turns, game.hitstop);
  if (combo) {
    game.ball.duration *= united ? 0.97 : 0.96;
    if (mix === 2 || mix === 1) game.ball.duration *= 0.98;

    if (mix === 3 && finisher !== 1) game.ball.spin = clamp(game.ball.spin + Math.sign(target) * 1.12, -3, 3);
  }
  // Keep late-rally pressure from compressing a full shot into a few frames.
  const minFlight = finisher === 4 ? 0.56 : finisher >= 0 ? 0.34 : element === 1 ? 0.42 : 0.25;
  game.ball.duration = Math.max(minFlight, game.ball.duration);
  if (finisher === 1) {
    game.ball.duration = 1.12;
    game.ball.hidden = true;
  }
  if (finisher === 3) game.ball.duration = Math.max(0.83, game.ball.duration);
  if (!game.versus && !mirror && [0, 3, 5].includes(finisher))
    game.ball.duration *= finisher === 5 ? 1.185 : finisher === 3 ? 1.05 : 1.065;
  if (finisher === 4) {
    game.ball.lane = mirror ? 0 : Math.floor(Math.random() * 3);
    game.ball.dest = [-Math.abs(target), 0, Math.abs(target)];
    if (combo === '45') game.ball.lane = target > 0 ? 2 : 0;
    else if (mirror && target > 0) game.ball.lane = 2;
    game.ball.tx = game.ball.dest[game.ball.lane];
    game.ball.cutLane = (game.ball.lane + 1 + Math.floor(Math.random() * 2)) % 3;
  }
  if (finisher === 4 && !combo) game.ball.reveal = Math.min(game.ball.reveal, 1 - 0.19 / game.ball.duration);
  if (mirror) game.ball.duration = Math.max(finisher === 4 ? 1.48 : 1.1, game.ball.duration);
  game.ball.camping = camping;
  if (!camping) {
    if (combo === '20' && !united && deep >= 8) game.ball.shortKick = true;
    if (combo === '53' && united && Math.abs(def) > 2.5) game.ball.outCurl = true;
  }
  if (camping) game.ball.duration = Math.max(game.ball.duration, 1.06);
  if (combo) {
    // Budget reaction time per family; do not impose the old blanket 820 ms floor.
    if (!camping && !mirror && finisher !== 1) {
      const low =
        finisher === 5 && (mix === 0 || mix === 2)
          ? 0.475
          : finisher === 4
            ? 0.8
            : mix === 4 || element === 4
              ? 0.735
              : drop
                ? 0.8
                : finisher >= 0
                  ? 0.63
                  : 0.58;
      const cap = drop ? 0.96 : element === 1 ? 1.17 : element === 4 ? 1.04 : 0.96;
      game.ball.duration = clamp(game.ball.duration, low, cap);
    }
    if (mix === 1 && !camping && !mirror)
      game.ball.duration = Math.max(game.ball.duration, united ? 0.82 : 0.715);
    if (finisher === 5 && !mirror && !camping && mix !== 1 && mix !== 4)
      game.ball.duration = Math.max(mix === 0 || mix === 2 ? 0.46 : 0.565, game.ball.duration * 0.947);
    if (mix === 2 && finisher === 4) game.ball.duration = Math.max(0.81, game.ball.duration * 0.95);
    if (mix === 5)
      game.ball.lockAt =
        finisher === 1
          ? game.ball.duration - 0.3
          : Math.min(game.ball.duration * 0.43, game.ball.duration - 0.32);
    if (!united && !camping && !mirror) {
      if (id === 5 && mix !== 4 && !shortCounter) {
        // Keep the high counter and the late kick even when fusion replaces the original skill.
        game.ball.counterArc = quality === 2;
        game.ball.duration = Math.max(
          mix === 1 ? 0.71 : 0.59,
          game.ball.duration * (mix === 1 ? 0.94 : 0.88),
        );
      }
      if (combo === '03' || combo === '10' || combo === '30') game.ball.duration *= 0.905;
      if (combo === '30' && quality === 2) game.ball.tx = open * Math.max(Math.abs(game.ball.tx), 4.86);
      if (id === 0 && [1, 2, 3, 5].includes(mix)) {
        game.ball.duration *= 0.96;
        if (highDrive) {
          game.ball.flameArc = true;
          if (mix !== 5) game.ball.tz = sign * 9.12;
        }
      }
      if (combo === '43' || combo === '40') game.ball.duration = Math.max(0.7, game.ball.duration * 0.93);
    }
    if (combo === '51' && united && !mirror && !camping)
      game.ball.duration = Math.max(0.7, game.ball.duration * 0.925);
    if (combo === '43' && united && !camping) game.ball.duration = Math.max(0.76, game.ball.duration * 0.936);
    if (combo === '23' && !united && !camping) {
      game.ball.duration *= 0.89;
      game.ball.tx = open * Math.max(4.68, Math.abs(game.ball.tx));
    }
    if (combo === '10' && !united && !camping) {
      game.ball.tx = open * Math.max(4.96, Math.abs(game.ball.tx));
      game.ball.duration *= 0.94;
    }
    if (combo === '12' && united && !camping) game.ball.duration *= 0.96;
    if (combo === '53' && united && !camping && !mirror)
      game.ball.duration = Math.max(0.54, game.ball.duration * 0.945);
    if (combo === '25' && united && !camping && !mirror)
      game.ball.duration = Math.min(0.77, game.ball.duration);
    if (!camping && !mirror) {
      if (combo === '13' && !united) {
        if (!hooked && quality === 2 && depth > 5.4)
          game.ball.tx = open * Math.max(4.96, Math.abs(game.ball.tx));
        game.ball.duration *= 0.912;
      }
      if (combo === '20' && !united && !blade) {
        game.ball.tx = open * Math.max(4.35, Math.abs(game.ball.tx));
        game.ball.duration *= 0.978;
      }
      if (combo === '24' && !united && !blade && quality === 2)
        game.ball.tx = open * Math.max(3.68, Math.abs(game.ball.tx));
      if (combo === '24' && united && drop) game.ball.tx = open * 2.67;
      if (combo === '21' && drop && !blade) game.ball.tx = open * (united ? 4.82 : 4.7);
      if (combo === '30' && !united && !blade && !lateAttack) game.ball.duration *= 0.96;
      if (combo === '30' && united) game.ball.tx = open * Math.max(4.85, Math.abs(game.ball.tx));
      if (combo === '32' && united) game.ball.duration += 0.035;
      if (united && combo === '43') game.ball.duration = Math.max(0.75, game.ball.duration * 0.985);
      if (lateAttack && id === 0 && united) {
        game.ball.tx = open * Math.max(Math.abs(game.ball.tx), 5.42);
        game.ball.duration = Math.max(
          mix === 4 ? 0.56 : 0.455,
          game.ball.duration * (1 - paceLoad * (mix === 3 ? 0.225 : mix === 4 ? 0.24 : 0.17)),
        );
      }
      if (lateAttack && id === 0 && !united && !blade)
        game.ball.duration = Math.max(
          0.465,
          game.ball.duration * (1 - (mix === 4 ? 0.19 : 0.105) * paceLoad),
        );
      if (lateAttack && id === 5 && !united && !blade)
        game.ball.duration = Math.max(0.43, game.ball.duration * (1 - 0.115 * paceLoad));
      if (lateAttack && id === 5 && united) {
        const limit = mix === 4 ? (depth < 5.4 ? 0.46 : 0.5) : mix === 1 ? 0.5 : 0.45;
        game.ball.duration = Math.max(
          limit,
          game.ball.duration *
            (1 - paceLoad * (mix === 1 ? 0.25 : mix === 4 ? (depth < 5.4 ? 0.35 : 0.27) : 0.16)),
        );
      }
      if (lateAttack && !united && id === 3 && !blade)
        game.ball.duration = Math.max(
          0.455,
          game.ball.duration *
            (1 -
              paceLoad *
                (mix === 1 ? 0.265 : mix === 0 ? 0.13 : mix === 4 ? 0.275 : mix === 2 ? 0.198 : 0.155)),
        );
      if (lateAttack && !united && id === 2 && !blade)
        game.ball.duration = Math.max(
          0.425,
          game.ball.duration * (1 - paceLoad * (mix === 1 ? 0.405 : mix === 0 ? 0.095 : 0.125)),
        );
    }
    if (finisher === 4 || mix === 4 || element === 4) {
      const tell = game.mods[1 - who].includes(33) ? 0.39 : finisher === 4 ? 0.765 : united ? 0.64 : 0.6;
      const signal =
        combo === '04' && united
          ? 0.53
          : combo === '14' && !united
            ? 0.47
            : combo === '34' && united
              ? 0.55
              : tell;
      game.ball.reveal = Math.min(
        tell,
        signal,
        1 -
          (finisher === 4
            ? 0.202
            : combo === '24' && united
              ? 0.26
              : combo === '54' && united && depth < 5.4 && lateAttack
                ? 0.208
                : 0.235) /
            game.ball.duration,
      );
    }
    if (mix === 2 || element === 2) {
      game.ball.iceCut =
        lit && id === 2 && Math.abs(game.growth[1 - who].vx) > 1
          ? game.growth[1 - who].vx * game.ball.tx > 0
            ? 0.58
            : 0.34
          : Math.random() < 0.5
            ? 0.34
            : 0.58;
      game.ball.iceFast = game.ball.iceCut < 0.5;
    }
  }
  if (game.ball.blade && combo && !camping) {
    if (id === 5)
      game.ball.duration = Math.max(mix === 1 ? 0.94 : mix === 4 ? 0.91 : 0.82, game.ball.duration);
    if (id === 3 && mix !== 5) game.ball.duration = Math.max(0.66, game.ball.duration);
    if (combo === '13') game.ball.duration = Math.max(0.685, game.ball.duration);
  }
  if (lateAttack && !combo && !camping) {
    if (finisher === 0 || finisher === 5) game.ball.duration = Math.max(game.ball.duration, 0.475);
    if (finisher < 0 && !blade && [0, 2, 3, 5].includes(id))
      game.ball.duration = Math.max(game.ball.duration, id === 5 ? 0.44 : 0.395);
  }
  // Consume the read on this return even if a special overrides the corner shot.
  const pressureCorner = id === 4 && d.centerRead && game.training < 0 && game.lesson < 0 && !game.drilling;
  d.centerRead = false;
  if (
    pressureCorner &&
    !serve &&
    !combo &&
    !camping &&
    !mirror &&
    finisher < 0 &&
    !blade &&
    !crushed &&
    !drop &&
    !lift &&
    !pass
  ) {
    const dir = Math.sign(game.ball.tx || open);
    game.ball.tx = dir * 5.55;
    game.ball.tz = sign * 10.1;
    game.ball.sliceX = dir * 2.4;
  }
  resolveTactics(game, who, quality, serve, crushed);
  if (combo === '24' || combo === '42')
    game.ball.fakeDepth =
      game.ball.tz +
      Math.sign(game.ball.tz) *
        (combo === '24' && united && drop && Math.abs(game.ball.tz) > 4
          ? -2.25
          : Math.min(3.8, 11 - Math.abs(game.ball.tz)));
  if (game.ball.frozen && (game.ball.element === 4 || mix === 4) && finisher !== 1)
    game.ball.reveal = Math.min(game.ball.reveal, 0.645);
  if ((game.ball.element === 4 || mix === 4) && !game.ball.dest && finisher !== 1) {
    // Central shots need a real second destination, not a mirror of zero.
    game.ball.fakeTarget =
      -Math.sign(game.ball.tx || game.ball.guess) * Math.max(3.15, Math.abs(game.ball.tx));
  }
  if (combo === '24' && united) game.ball.fakeDepth = sign * (Math.abs(game.ball.tz) < 6 ? 9.7 : 3.1);
  if (combo === '04' && united) game.ball.fakeDepth = sign * 3.3;
  if (combo === '31' && !united) game.ball.apex = true;
  if (lit) {
    game.ball.blaze = d.links >= 5;
    if (d.links === 3) d.primed = true;
    if (d.primed && d.links !== 3 && finisher < 0 && !camping && !game.ball.split) {
      game.ball.tx = clamp(game.ball.tx + Math.sign(game.ball.tx || open) * 0.3, -5.6, 5.6);
      d.primed = false;
    }
    if (d.relay && finisher < 0) {
      game.ball.flashStep = true;
      d.relay = false;
    }
    if (id === 4 && game.ball.dest == null && game.ball.mix !== 2)
      game.ball.fakeDepth = sign * (Math.abs(game.ball.tz) > 6 ? 3.35 : 9.75);
    if (wake) {
      if (id === 0) {
        game.ball.shatter = true;
      }
      if (id === 1) {
        if (finisher === 1) d.relay = true;
        else game.ball.flashStep = true;
        d.dashBack = Math.max(d.dashBack, game.time + 0.35);
      }
      if (id === 2)
        game.ball.sliceX =
          -(Math.sign(game.growth[1 - who].vx) || -open) *
          (0.65 + Math.min(0.4, Math.abs(game.growth[1 - who].vx) * 0.05));
      if (id === 3) {
        game.ball.spin = -1.15 * (game.ball.spin || open);
        game.ball.sliceX = -Math.sign(game.ball.spin) * 0.75;
      }
      game.callout(who, awakenNames[id], '决燃觉醒', id);
    } else if (d.links >= 2 && d.links <= 5)
      game.callout(who, ['印记', '下拍压线', '蓄能 +½', '极焰'][d.links - 2], d.links + ' 连完美', id);
  }
  // Sample the wind at contact, including serves. The visual and physics use this same value.
  if (game.eventId === 6 && game.ball.finisher !== 1) game.ball.wind10 = vortexWind(game.time);
  if (!serve) game.strike10(who, quality, d, game.ball, incoming, charged, mirror);
  if (!me && game.tourAI?.extraTime) {
    const p = game.ball;
    p.duration += game.tourAI.extraTime * clamp(1.11 - p.duration, 0, serve ? 0.08 : 0.3);
  }
  // Preserve the visible wind arc. Allow time to read its final drop.
  if (game.tourAI && me && !serve && !game.ball.reflected) {
    if (finisher === 3 && united) game.ball.duration *= mix === 5 ? 0.942 : mix === 1 ? 1.107 : 1.068;
    if (united && !camping) {
      const b = game.ball;
      if (combo === '05' || combo === '35') {
        // A deep punch or curling serve must not land on a stationary receiver.
        b.tz = sign * (deep > 7.55 ? 4.95 : 10.25);
        b.tx = open * 5.57;
        b.lockAt = Math.min(b.duration - 0.31, b.duration * 0.55);
      }
      if (combo === '45') {
        b.reveal = Math.min(0.6, b.reveal);
        b.duration *= 1.035;
      }
      if (combo === '25') {
        b.duration *= 1.02;
        b.tz = sign * (deep > 7.45 ? 3.52 : 10.25);
      }
      if (combo === '03' || combo === '23' || combo === '53') b.duration *= 1.085;
    }
    if (!united && ['10', '12', '15', '25', '31', '52'].includes(combo) && !camping)
      game.ball.duration = Math.max(0.54, game.ball.duration * 0.922);
    if (finisher === 0 && united) game.ball.duration = Math.max(0.46, game.ball.duration * 0.931);
    if (finisher === 2 && !united) game.ball.duration = Math.max(0.52, game.ball.duration * 0.94);
  }
  if (me && !serve) game.islandGear?.strike(game, quality, incoming);
  // Limit the *opening* stretch of a drive, not just its average speed.
  // A high arc can otherwise launch slower than a rescue even on a perfect hit.
  const drive = game.ball;
  if (game.training < 0 && game.lesson < 0 && !game.drilling && !drive.lift &&
      !drive.drop && !drive.camping && !drive.reflected && !drive.combo && drive.finisher !== 1) {
    const distance = Math.hypot(drive.tx - drive.sx, drive.tz - drive.sz);
    const cpu = !me && !game.versus;
    const ultimate = drive.finisher >= 0;
    if (!ultimate) {
      const learning = !me && game.tourAI?.slot < 2;
      const minPace = learning ? 12.5 : 14.4;
      drive.duration = Math.min(drive.duration, Math.max(learning ? 1.02 : 0.81, distance / minPace));
    } else if (game.tourAI && drive.finisher === 3) {
      // A stretched wind ultimate used to hang for nearly two seconds.
      // Keep the opening lessons and retry assistance more forgiving.
      const grace = me ? 0 : game.tourAI.slot < 2 ? 0.12 : 0.08 * game.tourAI.extraTime;
      drive.duration = Math.min(drive.duration, clamp(distance / 13.4, 1.08, 1.38) + grace);
    }
    if (!serve && !crushed && (game.versus || game.activity === 'solo') && !game.tourAI &&
        !game.arena && game.demo10 < 0 && !(cpu && cpuLevel(game) === 0)) {
      const net = Math.abs(drive.sz) / (Math.abs(drive.sz) + Math.abs(drive.tz));
      const startRate = baseFlight(drive, 0.1, net) * 10;
      const pace = (ultimate ? 15.8 : drive.skill >= 0 ? 14.8 : 14.4) + quality * 0.45;
      // Preserve a short-court response window and a readable final decoy.
      const budget = cpu ? Math.max(0.84, drive.duration * (ultimate ? 0.78 : 0.9)) : 0.81;
      drive.duration = Math.min(drive.duration, Math.max(budget, (distance * startRate) / pace));
      if (drive.finisher === 4) drive.reveal = Math.min(drive.reveal, 1 - 0.19 / drive.duration);
    }
  }
  // Extend open-court shots before either receiver sees the target. Preserve drop shots
  // and scripted skill targets, and allow time to move back under the higher arc.
  if (game.eventId === 12 && finisher < 0 && !combo && !game.ball.drop && !game.ball.fakeTarget && !blade) {
    const p = game.ball;
    // The high arc is identical in every gym. Ease the extra retreat needed
    // against a CPU while learning the event and on consecutive losses.
    const cpu = !me && game.tourAI;
    let extension = 1.35;
    if (cpu) {
      const extra = cpu.gym === 0 ? 0 : cpu.gym < 6 ? 0.3 : 0.55;
      extension = 0.35 + extra * (1 - cpu.relief);
    }
    const added = clamp(10.65 - Math.abs(p.tz), 0, extension);
    p.tz += Math.sign(p.tz) * added;
    // Already-deep drives should not hang in the air for unused extension.
    p.duration += 0.1 * added / extension;
  }
  if (!serve) {
    let word = crushed
      ? '重炮击倒！'
      : special || (me && quality === 2 ? '精准落地！' : ['极限救球', '好球', '完美反击'][quality]);
    game.flash = {
      t: game.time,
      x: game.ball.x,
      z: start,
      text: word,
      perfect: !!special || crushed || (me && quality === 2),
    };
    game.say((me ? '你' : '对手') + ' · ' + (game.aiIntent || special || word) + '　|　回合 ' + game.turns);
  } else game.say(game.training < 9 ? '移动到落点环 · 自动挥拍' : upgrades[game.training][4]);
}
