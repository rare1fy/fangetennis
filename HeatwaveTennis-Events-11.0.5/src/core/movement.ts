import type { Match } from './match';
import { clamp, palette, footwork, wear, sets, coverage, role } from './data';
import { flightRatio, easeFlight, tapeHeight, bounceRatio } from './flight';
import { tempo } from './tempo';
import { cpuLevel } from './aim';
import { slipTime, windPosition } from './courtRules';
import { lavaPenalty, stepCourt, touchCourt } from './m2Court';

// Shared across solo play, both server seats and the CPU. Scale voluntary
// travel only, keeping stick response, shot clocks and knockback unchanged.
const runScale = 1;
const playerSpeed = 9.1;

// Applied only to voluntary inward travel. Never add a second recovery buff.
export function returnPace(game: Match, seat: number, id: number) {
  const d = game.growth[seat];
  if (game.time < d.dashBack) return id === 5 ? 1.12 : 1.1;
  const age = game.time - (d.returnStart ?? -1);
  if (game.time < d.recoverUntil || age < 0 || age >= (d.returnSpan ?? 0)) return 1;
  return d.returnSpan === 0.25 ? 1.06 : 1.05;
}

// Keep prediction and authoritative movement on the same speed curve. This
// calculation must not mark a dash or emit a callout on the client.
function paceScale(game: Match, who: number, id: number, dist: number) {
  const p = game.ball,
    k = p.to,
    age = p.age;
  const fatigue = clamp((game.turns - 60) / 20, 0, 1);
  const t = age / p.duration,
    chillAt = p.element === 1 ? 0.32 : 0.4;
  const behind = game.score[1 - who] - game.score[who];
  const d = game.growth[who],
    elapsed = game.time - game.dive[who];
  const effect = who ? null : game.court?.effect;
  // A sprint shares the temporary pace budget with flow, phantom and gear.
  // Do not compound it with a recovery dash, defensive slide or star return.
  const sprint = (effect === 'boost' || effect === 'star') && !p.frozen &&
    game.time >= d.dashBack && game.time >= d.recoverUntil && game.time >= d.precisionUntil &&
    game.time >= d.starUntil && returnPace(game, who, id) === 1;
  // In a short match the second star can land on match point. Match point
  // already raises the baseline, so the pickup still needs to beat that pace.
  const clutch = game.ace ? 1.2 : 1;
  const sprintFloor = sprint ? (clutch * 1.12) / Math.max(1, game.islandGear?.move(game) ?? 1) : 1;
  const arenaPace = !who && !k && p.arenaSprint ? 1.15 : !who && game.arena?.has(3) ? 1.06 : 1;
  return (
    (game.time < game.stagger[who] ? 0 : 1) *
    runScale *
    game.pace10(who, d) *
    // In the tour use the level's pace as the CPU baseline. Keep a third
    // of the rival's footwork spread so roster swaps don't skip a difficulty tier.
    (game.tourAI && who ? 1.067 + 0.33 * (footwork(id) - 1.067) : footwork(id)) *
    (game.tourAI && !who ? [1.065, 1.029, 1.004, 0.887, 1, 1.038][id] : 1) *
    (1 - wear(id, game.turns) * (!who && game.eq10?.two === 6 ? 0.95 : 1)) *
    Math.min(
      1.35,
      Math.max(sprintFloor, arenaPace, (game.time < d.phantomUntil ? (game.ignition() ? 1.15 : 1) : 1) *
        (d.flow > 0 ? 1.15 : 1) *
        (game.hasGift(who, 2) ? 1.1 : 1) *
        (behind > 3 ? 1.1 : 1) *
        clutch *
        (game.hot() ? 1.12 : 1) *
        (id === 1 && dist > 3 && age < 0.32 ? 1.35 : 1) *
        (elapsed < 1.1 ? 1.18 : 1)),
    ) *
    (game.time < d.precisionUntil && who !== k ? 1 + d.precisionGain : 1) *
    (p.frozen && who === k
      ? 1 + ((p.element === 1 ? 0.51 : 0.39) - 0.1 * fatigue) * easeFlight((t - chillAt + 0.13) / 0.26)
      : 1) *
    (game.ignition() ? 1.06 : 1) *
    (who !== k && game.time < d.starUntil ? 1.12 : 1) *
    (1 - 0.14 * fatigue) *
    (1 - Math.max(game.time < d.burn ? d.slow : 0, d.scars || 0, effect === 'lava' ? lavaPenalty : 0)) *
    (who !== k && game.time < d.recoverUntil
      ? 1 + 0.15 * easeFlight((d.recoverUntil - game.time) / 0.15)
      : 1) *
    (game.time - game.fall[who] < 0.65 ? 0 : elapsed < 0.36 ? 0.32 : 1)
  );
}

export function roomSpeed(game: Match, dx: number) {
  const p = game.ball;
  const dist = p.split ? Math.abs(game.x) : Math.abs(p.tx - game.x);
  const recovery = dx * game.x < 0 ? returnPace(game, 0, game.hero) : 1;
  return playerSpeed * paceScale(game, 0, game.hero, dist) * recovery;
}

function receiverReach(game: Match, side: number) {
  const p = game.ball;
  const id = side ? game.opponent() : game.hero;
  const mods = game.mods[side],
    counts = sets(mods);
  const cpu = side && !game.versus;
  const base =
    (cpu && game.tourAI ? 1.39 + 0.18 * game.tourAI.power : cpu && cpuLevel(game) < 2 ? 1.24 : 1.57) +
    (id === 2 ? 0.38 : id === 5 ? 0.15 : 0) +
    (mods.includes(4) ? 0.25 : 0) +
    (game.wards[side] ? 0.42 : 0);
  let width = base;
  if (counts[1] === 3 && Math.abs(p.tx - p.sx) > 4) width += 0.2;
  if (mods.includes(34) && p.skill >= 9) width += 0.2;
  if (id === 2 && p.element === 1) width += 0.2;
  const adjusted = !cpu || p.finisher < 0;
  if (!side && game.arena?.has(2)) width *= 1.08;
  if (adjusted) width += [-0.02, -0.055, 0.155, 0.107, -0.055, 0.18][id];
  const bonus = adjusted ? coverage[id][p.element] || 0 : 0;
  const scale =
    (1 - Math.min(0.4, Math.max(0, game.turns - 14) * 0.03)) *
    (p.finisher >= 0 ? (p.finisher === 2 ? 0.95 : 0.81) : 1);
  const volley = !p.bounced && Math.abs(p.z) < 5.4;
  const standing = (width + bonus) * scale;
  const volleyReach = (width * 0.89 + bonus) * scale;
  const reach = volley ? volleyReach : standing;
  return { base, reach, standing, volleyReach, counts, id, volley };
}

// The court, HUD and both human receivers share the same first-bounce window.
export function contactZone(game: Match, side: number, standing?: number) {
  const p = game.ball;
  const x = p?.forecast ?? p?.tx ?? 0;
  const z = p?.tz ?? 0;
  const demand = game.rallyLoad(game.turns || 0);
  const range = standing == null && game.phase === 'live' ? receiverReach(game, side) : undefined;
  const reach = standing ?? range?.standing ?? Infinity;
  const halfWidth = Math.min(
    reach,
    ((game.growth[side] && game.hasGift(side, 6) ? 1.24 : 0.92) - 0.2 * demand) *
      (game.ignition() ? 0.92 : 1) *
      (side ? 1 : game.zone10()),
  );
  const halfDepth = 1.36 - 0.18 * demand;
  const planted =
    game.phase === 'live' &&
    p.to === side &&
    (!side || game.versus) &&
    game.time - game.fall[side] > 0.65 &&
    !p.hidden &&
    !p.split &&
    (p.age > 0 || (p.element !== 4 && p.mix !== 4 && p.finisher !== 3)) &&
    (p.mix !== 5 || p.locked != null) &&
    x === p.tx &&
    Math.abs((side ? game.ai : game.x) - x) < halfWidth &&
    Math.abs((side ? game.aiZ : game.z) - Math.abs(z)) < halfDepth;
  // Anticipation holds the swing until the bounce. Contact still requires the racket depth window.
  const depth = Math.abs(z) - (side ? game.aiZ : game.z);
  const ready = planted && depth < 0.88 && (!p.bounced || (p.touchAge != null && p.age === p.touchAge));
  return { x, z, halfWidth, halfDepth, planted, ready, reach, volleyReach: range?.volleyReach ?? reach };
}

// Evaluate the same path at the net and at the current flight progress.
// This keeps edge rulings independent of the simulation step size.
function airX(game: Match, r: number) {
  const p = game.ball, k = p.to;
  let x = p.sx + (p.tx - p.sx) * r;
  // Give straight drives a single, shallow bow that unwinds into the real
  // bounce. Cross-court drives bend more. Never stack on a scripted curve.
  if (p.element < 0 && p.finisher < 0 && !p.combo && !p.drop && !p.lift &&
      !p.blade && !p.gearArc && !p.s10 && !p.pass && game.eventId !== 3 && game.eventId !== 6) {
    const width = p.tx - p.sx;
    const bow = Math.sign(p.spin || width) * Math.min(0.95, Math.abs(width) * 0.164 + Math.abs(p.spin || 0) * 0.3);
    x -= bow * 4 * r * (1 - r) * (1.24 - 0.48 * r);
  }
  if (p.element === 3 && !p.combo) {
    // Distinguish a single bow from a hook without multiplying the number
    // of turns as the rally gets longer. A changing frequency made the
    // final third of the finisher swing back and forth at full speed.
    const a = Math.PI * r;
    const hook = p.finisher === 3 || p.skill === 32;
    const depth = p.finisher === 3 ? 3.25 : hook ? 2.62 : p.skill === 15 ? 2.12 : 1.54;
    const bend = hook ? 0.4 + 1.04 * Math.cos(a) : 1 + 0.24 * Math.cos(a);
    const rally = p.finisher === 3 ? 0 : Math.min(0.4, 0.1 * Math.floor(game.turns / 4));
    x -= Math.sign(p.tx || p.guess || 1) * (depth + rally) * Math.sin(a) * bend;
  }
  if (p.combo && (p.element === 3 || p.mix === 3)) {
    // A single sweeping bow stays readable even in the crosswind event.
    const arc = Math.sin(Math.PI * r),
      dir = Math.sign(p.tx || p.guess);
    const depth = p.united ? (game.tourAI && k && p.combo === '31' ? 2.67 : 3.32) : 2.79;
    x -= dir * depth * arc * (0.92 + 0.32 * Math.cos(Math.PI * r));
  }
  if (p.finisher === 5 && p.mix !== 3) x -= Math.sign(p.tx) * 2.07 * Math.sin(Math.PI * r);
  if (p.skill === 35) x += 0.58 * Math.sin(3 * r * Math.PI);
  if (p.skill === 19) x += Math.sin(2 * Math.PI * r) * 1.08;
  if (p.finisher !== 1) {
    if (p.s10) x += 0.84 * Math.sin(2 * Math.PI * r);
    if (game.eventId === 3 || game.eventId === 6) {
      // The steady gust bows once. The vortex pulls back first, then whips across the net.
      const vortex = game.eventId === 6;
      const wind = vortex ? (p.wind10 || 0) : (game.round % 2 ? 2.2 : -2.2);
      const weight = p.element === 3 || p.mix === 3 ? 0.44 : 1;
      x = windPosition(x, r, weight * wind, vortex);
    }
  }
  if (p.gearArc) x = clamp(x + p.gearArc * Math.sin(Math.PI * r), -7.65, 7.65);
  return x;
}

export function advance(game: Match, dt: number, dx: number, dz: number) {
  if (game.phase === 'point') {
    if ((game.delay -= dt) <= 1e-10) {
      game.delay = 0;
      if (game.finalPoint) game.showResult(game.lastWin);
      else game.ready();
    }
    return;
  }
  if (game.phase === 'ready') {
    game.delay -= dt;
    if (game.delay < 1e-10) game.delay = 0;
    const toss = clamp(1 - game.delay / tempo.toss, 0, 1);
    game.ball.h = 1.02 + 1.84 * toss + 0.82 * Math.sin(toss * Math.PI);
    // Keep the toss on the free-hand side until it has cleared the face.
    game.ball.x = (game.ball.to === 0 ? -1 : 1) * (-0.66 + 1.56 * toss * toss);
    if (game.delay === 0) {
      game.phase = 'live';
      // The coach starts each feed with an actual fused stroke. A serve would
      // bypass the strike, partner animation and finisher flight rules.
      if (game.fusionPractice) game.fire(1, 2, 0);
      else game.fire(1 - game.ball.to, 1, 0, true);
    }
    return;
  }
  if (game.training >= 9 && game.ball.to === 1 && game.ball.age > 0.4) {
    game.won(0);
    return;
  }
  const beforeSkidX = game.ball.to ? game.ai : game.x;
  game.eventStep10(dt);
  if (game.court) stepCourt(game, dt, dx, dz);
  let p = game.ball,
    k = p.to,
    oldX = k ? game.ai : game.x,
    oldZ = k ? game.aiZ : game.z;
  for (let j = 0; j < 2; j++) {
    const d = game.growth[j];
    d.cd -= dt / (game.hot() ? 0.6 : 1);
    if (d.flow > 0) {
      d.flow = Math.max(0, d.flow - dt);
      d.timer -= dt;
      if (!j && d.timer <= 0) {
        const beat = Math.floor((6 - d.flow) * 4);
        d.timer = 0.25;
        game.playCue('flowBeat', beat);
      }
    }
  }
  // Keep very long exchanges from looping on repeated ice saves.
  const fatigue = clamp((game.turns - 60) / 20, 0, 1);
  const chillAt = p.element === 1 ? 0.32 : 0.4,
    skate = p.frozen && p.age >= p.duration * chillAt;
  if (skate && !p.chill) {
    game.callout(k, '冰步救援', '防守', 2);
    p.chill = true;
    game.wards[k] = false;
    game.burst(p.x, p.z, p.h, palette[2], 93);
    game.playCue('skate');
    game.flash = { t: game.time, text: '冰步救援', perfect: true };
  }
  // The defensive ice effect moves the receiver, never the ball clock.
  const prevZ = p.z;
  // Slow drills use a single clock through the reveal and both bounces.
  // The runner still moves at real speed.
  const flightStep = game.slowPractice && !k && p.united ? dt * 0.5 : dt;
  let age = (p.age += flightStep),
    t = age / p.duration;
  let net = Math.abs(p.sz) / (Math.abs(p.sz) + Math.abs(p.tz));
  let r = flightRatio(p, t, net);
  if ((p.mix === 1 || p.element === 1) && p.finisher !== 1) {
    const cut = p.iceCut || clamp(net, 0.29, 0.67);
    if (t >= cut && !p.zap) {
      p.zap = true;
      p.dash = 1;
      p.flashAt = game.time;
      game.callout(1 - k, p.iceCut ? '破冰突进' : p.mix === 1 ? '超加速' : '过网加速', '雷霆', 1);
      game.playCue('boost');
      game.burst(p.x, p.z, p.h, palette[1], 110);
    }
  }
  // Test the real crossing, including any curve. Drive server physics and scene from the same hit.
  if (
    game.eventId === 8 &&
    p.finisher < 0 &&
    !p.bounced &&
    !p.netChecked &&
    prevZ * p.sz >= 0 &&
    r >= net
  ) {
    p.netChecked = true;
    const x = airX(game, net);
    if (Math.abs(x) <= 3.5) {
      // Blend simultaneous perks at activation. Never cap the incoming pace.
      const gain = p.element === 1 || p.mix === 1 ? .15 : p.iceCut ? .2 : .36;
      const overlap = (p.gearJet || 0) + (p.jet10 || 0) + (p.flashStep ? .18 : 0);
      p.netJet = gain / (1 + 2 * overlap);
      // Include the fraction of this tick already beyond the net, so the
      // subsequent frame never has to make up missed acceleration.
      r = flightRatio(p, t, net);
      p.netX = x;
      p.netAt = game.time;
      if (!p.zap) game.playCue('boost');
    }
  }
  if (p.mix === 5) {
    if (age < p.lockAt) p.forecast = clamp(p.sx * 0.42 - p.tx * 0.25, -2.5, 2.5);
    else if (p.locked == null) {
      p.locked = game.time;
      p.forecast = p.tx;
      game.playCue('lock');
      game.burst(p.x, p.z, p.h, '#ffe699', 66);
    }
  }

  if (p.mix === 4 && p.finisher === 1 && !p.decoy && age >= p.duration - 0.42) {
    p.decoy = game.time;
    game.burst(-4.5, p.tz, 0.2, '#b583ff', 96);
    game.playCue('decoy');
  }
  if (p.finisher === 1) {
    p.hidden = age < p.duration - (p.mix === 2 ? (p.iceFast ? 0.24 : 0.32) : p.mix === 0 ? 0.285 : 0.3);
    r = t;
    if (!p.hidden && !p.strike && !p.reflected) {
      const px = k ? game.ai : game.x,
        pz = k ? game.aiZ : game.z;
      const dir = Math.abs(px) < 0.55 ? p.guess : -Math.sign(px);
      if (p.mix !== 5) p.tx = clamp(px + dir * (3.98 + Math.random() * 0.92), -5.72, 5.72);
      if (p.mix === 5 && !p.camping) {
        p.tx = clamp(px + dir * (4.48 + Math.random() * 0.66), -5.72, 5.72);
        p.forecast = p.tx;
        p.tz = (k ? -1 : 1) * clamp(pz + (pz > 8.25 ? -1 : 1) * (1.95 + Math.random() * 0.5), 3, 10.35);
      }
      if (!p.camping && p.mix !== 5)
        p.tz = (k ? -1 : 1) * clamp(pz + (pz > 8 ? -1 : 1) * (1.55 + Math.random() * 0.82), 3, 10.35);
    }
    p.warn =
      p.hidden &&
      p.duration - age < 0.46 &&
      (p.combo === '13' || p.combo === '14' || p.combo === '15' || p.combo === '54');
    if (p.warn)
      p.fakeX =
        p.combo === '15' ? clamp(p.tx * 0.45, -2, 2) : p.combo === '13' ? 4.2 * Math.sin(age * 16) : 4.5;
  }
  if (p.finisher === 3 && p.mix !== 5) {
    // A boosted dragon can bounce well before the nominal duration. End its decoy
    // at the bounce at the latest so that a visible ball and its ring agree.
    const revealLead = game.tourAI && p.united && p.combo === '31' ? 0.576 : p.combo === '32' ? 0.545 : 0.3;
    const left = r >= 1 || p.bounced ? 0 : clamp((p.duration - age - revealLead) / 0.48, 0, 1);
    p.forecast = clamp(p.tx * (1 - left) + left * Math.sin(t * 14) * 5, -5.8, 5.8);
  }

  // The second bounce has its own clock, independent of pre-bounce acceleration.
  if (p.bounced || r >= 1) {
    if (!p.bounced) {
      p.touchAge = age;
      const window = p.drop
        ? 0.4
        : p.finisher === 1
          ? 0.41
          : p.element === 0
            ? 0.36
            : p.element === 1
              ? 0.38
              : p.element === 3
                ? 0.49
                : 0.52;
      p.airTime = Math.max(
        0.32,
        window * (game.eventId === 1 ? 0.94 : game.eventId === 2 ? 1.115 : 1) * (game.hot() ? 0.96 : 1),
      );
    }
    r = 1;
  }
  let q = p.bounced ? clamp((age - p.touchAge) / p.airTime, 0, 1) : 0;

  if (r >= 1 && !p.bounced) {
    p.bounced = true;
    game.lastDrop = game.time;
    if (game.eventId === 10) {
      const err = Math.hypot(p.tx - game.growth[k].target10, Math.abs(p.tz) - 8);
      if (err < 1.9) {
        const gain = Math.min(4 - game.energy[1 - k], err < 0.55 ? 0.75 : err < 1.15 ? 0.5 : 0.25);
        if (gain > 0) {
          game.energy[1 - k] += gain;
          game.callout(1 - k, '命中靶心', '蓄能', 5);
          game.playCue('target');
        }
      }
    }
    game.lastMark = { pair: p.combo, kind: p.finisher, x: p.tx, z: p.tz, color: p.tint || '#ffcc55' };
    if (p.element === 0 || p.mix === 0) game.burst(p.tx, p.tz, 0, palette[0], 118);
    game.islandGear?.bounce(game, p);
    game.bounceSound(p);
    game.burst(p.tx, p.tz, 0, p.skill === 12 ? '#81fcff' : '#fff9bd', 38);
  }
  // Reward actual commitment to a false lane, never a recovery toward the real one.
  if (
    !p.gearPhantom &&
    p.split &&
    !p.fooled &&
    game.training < 0 &&
    (k ? game.hero : game.opponent()) === 4
  ) {
    const receiver = k ? game.ai : game.x,
      delta = receiver - p.splitStart;
    if (Math.abs(delta) > 1.2 && Math.abs(receiver - p.tx) > Math.abs(p.splitStart - p.tx)) {
      const fakes = p.dest
        ? p.dest.filter((_, i) => i !== p.lane && (!p.trimmed || i !== p.cutLane))
        : [p.fakeTarget ?? -p.tx];
      if (fakes.some((tx) => Math.abs(receiver - tx) < Math.abs(p.splitStart - tx))) {
        p.fooled = true;
        game.growth[1 - k].phantomUntil =
          game.time + (game.ignition() ? 1 : 0.8) + (p.r10 === 18 || p.t10 === 4 ? 0.42 : 0);
        if (game.ignition()) {
          game.energy[1 - k] = Math.min(4, game.energy[1 - k] + 0.5);
        }
        if (p.combo === '40' && p.united) p.baitHeat = true;
        game.callout(1 - k, '幻步', game.ignition() ? '移速 +15%' : '移速 +12%', 4);
      }
    }
  }
  const wasSplit = p.split;
  p.split =
    p.finisher === 1
      ? p.mix === 4 && !p.hidden && age < p.duration - 0.14
      : (p.gearPhantom || p.element === 4 || p.mix === 4) && r < p.reveal;
  if (p.split && !wasSplit) p.splitStart = k ? game.ai : game.x;
  if (wasSplit && !p.split) {
    // A wrong first read takes another beat to correct after a decoy disappears.
    if (k && game.tourAI && p.read && p.read.left !== (p.x < p.ghost))
      p.read.at = Math.max(p.read.at, game.time + game.tourAI.correction * 1.25);
    // Remember the receiver's actual position at reveal, never their next input.
    if ((k ? game.hero : game.opponent()) === 4 && game.training < 0 && game.lesson < 0 && !game.drilling)
      game.growth[1 - k].centerRead = Math.abs(k ? game.ai : game.x) < 1.22;
    if (p.combo === '40' && p.united) {
      const chase = (k ? game.ai : game.x) - p.splitStart;
      // Record the wrong read at reveal, before a rescue reverses the velocity.
      if (Math.abs(chase) > 0.62 && chase * (p.tx - p.splitStart) < 0) p.misreadDir = Math.sign(chase);
    }
    game.burst(p.ghost, p.ghostZ ?? p.z, p.h, p.gearPhantom ? p.tint : palette[p.element], 80);
    game.playCue('reveal', p.gearPhantom ? 4 : p.element);
  }
  p.z = p.sz + (p.tz - p.sz) * r;
  p.x = r < 1 ? airX(game, r) : p.tx;
  if (p.bounced) {
    const kick =
      p.gearKick || p.mix === 1 || p.mix === 0 || p.element === 1 || p.element === 0 || game.eventId === 1;
    const span =
      game.tourAI && p.combo === '25' && p.united && !p.camping
        ? 1.5
        : p.skill === 18
          ? -Math.abs(p.tz) * (p.blade ? 0.18 : 0.37)
          : p.combo === '32' && p.united
            ? -Math.abs(p.tz) * 0.105
            : p.drop
              ? p.combo === '20'
                ? 1.29
                : 0.8
              : p.combo === '20'
                ? p.shortKick
                  ? 2.3
                  : 2.85
                : kick
                  ? 4.85
                  : 3.55;
    const distance = Math.min(12.3 - Math.abs(p.tz), span);
    // Carry part of the approach speed through the first bounce, then
    // settle without moving either bounce or shortening the return window.
    if (q === 0) p.bounceSpan = distance;
    if (q === 0 && distance > 0 && !p.drop && p.finisher !== 1) {
      const speed = Math.abs(p.tz - p.sz) / p.duration;
      p.carry = clamp(0.62 * speed * p.airTime / distance - 1, 0, kick ? 0.75 : 0.62);
    }
    const travel = bounceRatio(q, p.carry);
    p.z = p.tz + Math.sign(p.tz) * distance * travel;
    const bend =
      p.combo === '20' || p.mix === 3
        ? Math.sign(p.tx || 1) * 1.95 * q
        : p.element === 3
          ? Math.sign(p.spin || p.tx || 1) * (game.tourAI && k ? 1.95 : 2.6) * q * q
          : p.finisher === 1
            ? 0
            : clamp(p.spin * 0.49 + (p.tx - p.sx) * 0.07, -1.38, 1.38) * q;
    const slice = (p.cutSpin || 0) * Math.sign(p.spin || p.tx || 1) * q * (2 - q);
    const driftBack = p.combo === '23' && !p.united && !p.iceFast && !p.camping;
    const curl = driftBack
      ? Math.sign(p.tx || 1) *
        (0.25 * Math.sin(Math.PI * Math.min(1, q * 2)) - 0.75 * easeFlight((q - 0.25) / 0.75))
      : p.outCurl
        ? Math.sign(p.tx || 1) * 2.35 * q
        : p.volleyId === 3 && !p.combo
          ? -Math.sign(p.tx) * 2.55 * q * (1.7 - 0.7 * q)
          : bend + slice;
    p.x = clamp(p.tx + curl + (p.sliceX || 0) * easeFlight(q * 1.8), -7.65, 7.65);
  }

  if (p.gearBend && p.bounced) p.x = clamp(p.x + p.gearBend * q * (2 - q), -7.65, 7.65);
  if (p.split && p.finisher !== 1) {
    // Offset every fake from the already curved real path. It never changes at reveal.
    const earlySplit = p.combo === '54' || p.combo === '42' || p.combo === '24';
    const spread = easeFlight(age / (earlySplit ? 0.066 : 0.116));
    const sep = (target, extra) =>
      Math.sign(target - p.tx || p.guess) *
      Math.max((p.r10 === 16 ? 1.52 : 1.08) * spread, Math.abs(target - p.tx) * r + extra);
    if (p.dest) {
      if (p.r10 === 17) p.ghostZ = p.z + (p.fakeDepth - p.tz) * r;
      else if (game.ignition() && (k ? game.hero : game.opponent()) === 4)
        p.ghostZ = p.z - Math.sign(p.tz) * 2.1 * r;
      const d = 3 - p.lane - p.cutLane,
        fan = 0.68 * Math.sin(Math.PI * r);
      p.ghost = p.x + sep(p.dest[d], fan);
      p.third = p.x + sep(p.dest[p.cutLane], fan);
      if (Math.abs(p.third - p.ghost) < 1.05 * spread) {
        const outer = Math.abs(d - p.lane) > Math.abs(p.cutLane - p.lane) ? 'ghost' : 'third';
        p[outer] =
          p.x +
          Math.sign(p[outer] - p.x || 1) *
            (Math.abs(p[outer === 'ghost' ? 'third' : 'ghost'] - p.x) + 1.05 * spread);
      }
      if (!p.trimmed && r >= p.reveal * 0.55) {
        p.trimmed = true;
        game.burst(p.third, p.z, p.h, '#bf8dff', 55);
        game.playCue('trim');
        if (p.read) p.read.at = 0;
      }
    } else {
      const sway = (p.combo === '34' || p.combo === '43' ? 1.16 : 0.47) * Math.sin(Math.PI * r);
      p.ghost =
        p.x +
        sep(p.fakeTarget, sway) +
        (p.combo === '34' && !p.united ? Math.sign(p.fakeTarget) * 0.8 * Math.sin(Math.PI * r) : 0);
      if (p.fakeDepth != null) p.ghostZ = p.z + (p.fakeDepth - p.tz) * r;
      if (p.combo === '41' || p.combo === '45')
        p.ghostZ = p.z + (p.tz - p.sz) * 0.115 * Math.sin(Math.PI * r);
    }
  }

  p.h =
    r < 1
      ? p.sh * (1 - r) +
        (p.lift
          ? 18
          : p.pass
            ? 4.7
            : p.counterArc
              ? 10.65
              : p.flameArc
                ? 13
                : p.finisher === 0 || p.fusion === 0
                  ? 14
                  : { 13: 13, 17: 5, 20: 11, 21: 5.6, 25: 9, 26: 5, 28: 12.5, 29: 6, 30: 9 }[p.skill] || 7) *
          r *
          (1 - r)
      : ({ 14: 1.15, 15: 8, 16: 2, 18: 1.9, 21: 8.6, 25: 8.8, 29: 2.4, 30: 8.4, 35: 1.7 }[p.skill] || 4.6) *
        q *
        (1 - q);
  if (p.drop && !p.combo) {
    p.h = tapeHeight(p, r, net);
    if (!p.clip && prevZ * p.sz >= 0 && p.z * p.sz <= 0 && prevZ !== p.z) {
      p.clip = true;
      p.clipX = airX(game, net);
      p.clipAt = game.time - dt * clamp(p.z / (p.z - prevZ), 0, 1);
      game.burst(p.clipX, 0, 1.08, palette[2], 72);
      game.playCue('net');
    }
  }
  if (p.finisher === 1 && t < 1) {
    p.x = p.hidden ? p.sx : p.tx;
    if (!p.hidden && p.mix === 3)
      p.x += Math.sign(p.tx || 1) * 1.87 * Math.sin((Math.PI * (p.duration - age)) / 0.3);
    if (p.split) {
      p.fakeTarget = -Math.sign(p.tx || 1) * Math.max(3.65, Math.abs(p.tx));
      p.ghost = p.fakeTarget;
    }
    p.z = p.hidden ? p.sz : p.tz;
    p.h = p.hidden ? p.sh + age * 41 : (p.duration - age) * (p.mix === 2 ? (p.iceFast ? 109 : 69) : 86);
  }
  if (p.hidden || (p.finisher === 1 && t < 1 && p.h > 9)) game.trail.length = 0;
  if (p.finisher === 1 && !p.hidden && !p.strike) {
    p.strike = game.time;
    game.playCue('lightning');
  }
  if (p.iceCut && !p.hidden && t >= p.iceCut && !p.frostBeat) {
    p.frostBeat = game.time;
    game.burst(p.x, p.z, p.h, '#c4faff', 67);
    game.playCue('frost', Number(p.iceFast));
  }
  if (p.bounced && p.drop) p.h = 2.35 * q * (1 - q);
  if (p.bounced && p.gearLow) p.h *= 0.69;
  if (p.bounced && p.gearKind === 10 && game.eventId !== 2) p.h *= 1.4;
  if (game.eventId === 12 && r < 1 && p.finisher !== 1 && !p.drop) {
    // Anchor the updraft to the physical net, also for asymmetric baseline/volley paths.
    const arc = Math.max(0, Math.min(r / Math.max(net, 0.01), (1 - r) / Math.max(1 - net, 0.01)));
    // A short volley has less runway for the same vertical impulse.
    const height = Math.min(p.lift || p.finisher >= 0 ? 1.35 : 2.45, .8 * Math.min(Math.abs(p.sz), Math.abs(p.tz)));
    p.h += height * easeFlight(arc);
  }
  if (game.eventId === 2 && q > 0) p.h *= 1.41;
  if (p.blade && p.bounced) p.h *= p.volleyId === 2 ? 0.46 : 0.64;
  if (p.bounced && p.skill !== 25 && (p.mix === 2 || (p.combo && p.element === 2))) p.h *= 0.56;
  if (p.bounced && p.combo === '12' && p.united)
    p.x = clamp(p.x + Math.sign(p.tx || 1) * 0.62 * q, -7.65, 7.65);
  if (p.bounced && p.combo === '20') p.h *= 1.3;
  if (p.combo === '25' && !p.bounced) p.h += 0.58 * Math.sin(Math.PI * r);
  if (p.combo === '02' && !p.crack && t >= p.iceCut) {
    p.crack = true;
    game.burst(p.x, p.z, p.h, '#bffaff', 105);
    game.playCue('crack');
  }
  if (p.combo === '12' && p.united && p.bounced && !p.shatter) {
    p.shatter = true;
    game.playCue('shatter');
    game.burst(p.x, p.z, 0, '#92edff', 126);
  }
  if (p.camping && !p.bounced && p.finisher !== 1) p.h = Math.max(p.h, 4.25 * Math.sin(Math.PI * r));
  game.trail.unshift([p.x, p.z, p.h, p.ghost, game.time, p.third, p.ghostZ]);
  game.trail.length = Math.min(game.trail.length, 96);
  function pace(who, id, dist) {
    if (who === k && id === 1 && dist > 3 && age < 0.32 && !p.dashed) {
      p.dashed = true;
      game.callout(who, '闪步', '远距追击', 1);
    }
    return paceScale(game, who, id, dist);
  }
  const beforeX = game.x,
    beforeAI = game.ai,
    preZ = game.z,
    preAiZ = game.aiZ;
  game.nearTime = game.aiZ < 5.4 ? game.nearTime + dt : 0;
  game.netTime = game.z < 5.4 ? game.netTime + dt : 0;
  let v = playerSpeed * pace(0, game.hero, p.split ? Math.abs(game.x) : Math.abs(p.tx - game.x));
  if (game.islandGear) {
    v *= game.islandGear.move(game);
    game.islandGear.step(game, dx, v);
  }
  if (dx * game.x < 0) v *= returnPace(game, 0, game.hero);
  const limitX = game.versus || game.follow ? 7.45 : 7.25;
  game.x = clamp(
    game.x +
      dx *
        dt *
        v *
        (game.eq10?.r === 14
          ? 1 +
            0.05 / (1 + (game.eq10.two === 7 && game.turns >= 10 ? 0.03 : 0)) -
            (game.eq10.two === 7 && game.turns >= 10 ? 0.03 : 0)
          : 1),
    -limitX,
    limitX,
  );
  game.z = clamp(game.z + dz * dt * v, 1.65, 11.4);
  if (game.court?.zone) touchCourt(game);
  let runTo = 8.5;
  if (game.versus) {
    let v2 = playerSpeed * pace(1, game.rival, p.split ? Math.abs(game.ai) : Math.abs(p.tx - game.ai));
    if (game.secondInput[0] * game.ai > 0) v2 *= returnPace(game, 1, game.rival);
    game.ai = clamp(game.ai - game.secondInput[0] * dt * v2, -7.45, 7.45);
    game.aiZ = clamp(game.aiZ + game.secondInput[1] * dt * v2, 1.65, 11.4);
    game.aiSpeed = Math.hypot(...game.secondInput);
  } else {
    // A little more recovery early in the exchange. Long rallies still wear the CPU down.
    const a = game.tourAI;
    const level = cpuLevel(game),
      novice = level === 0,
      expert = level === 2,
      memory = game.growth[1];
    const opening = game.training < 0 && p.finisher < 0 ? clamp((8 - game.turns) / 5, 0, 1) : 0;
    const paceAI = a
      ? Math.max(4.65, a.pace + opening * 0.54 - Math.max(0, game.turns - 4) * (0.17 - 0.07 * a.power))
      : Math.max(4.55, 7.12 - Math.max(0, game.turns - 3) * (expert ? 0.12 : 0.275)) +
        (game.score[0] - game.score[1] >= 3 ? 0.43 : 0) +
        opening * 0.61 +
        (novice ? -0.62 : expert ? 1.54 : 0);
    // Read the visible stroke, commit to one branch and correct after the reveal.
    let aim = novice ? 0 : clamp(-game.x * 0.13, -0.84, 0.84);
    // Shade towards a recurring lane. A change of direction punishes this read.
    if (a) {
      aim = clamp(-game.x * 0.11, -0.7, 0.7) * a.power + (memory.laneBias || 0) * a.adapt;
      if (Math.abs(game.x) > 3.6 && game.z > 7.5) runTo -= 2 * a.power;
    } else if (expert) {
      aim += (memory.laneBias || 0) * (expert ? 1.12 : 0.65);
      if (expert && Math.abs(game.x) > 3.6 && game.z > 7.5) runTo = 6.15;
    }
    if (k) {
      if (!p.read)
        p.read = {
          aim: game.ai,
          depth: game.aiZ,
          at: 0,
          left: p.guess < 0,
          deviation: a ? (Math.random() * 2 - 1) * a.miss : 0,
          pick: Math.floor(Math.random() * 3),
          // Sample once per incoming shot. Repeated frames must not roll a better read.
          delay: a ? a.reaction + (Math.random() * 2 - 1) * a.jitter : 0,
          depthError: a ? (Math.random() * 2 - 1) * a.miss * 0.42 : 0,
        };
      const read = p.read;
      const reacted =
        !p.hidden &&
        (!a ||
          p.finisher !== 1 ||
          !p.strike ||
          game.time - p.strike >= (p.united ? 0.197 : 0.095) * (1 - 0.47 * a.power)) &&
        age >
          (a ? read.delay : p.element === 4 ? 0.21 : novice ? 0.23 : expert ? 0.09 : 0.135 - opening * 0.026);
      if (reacted && game.time >= read.at) {
        let visible = p.split ? (read.left ? Math.min(p.x, p.ghost) : Math.max(p.x, p.ghost)) : p.x;
        if (p.dest && p.split && !p.trimmed)
          visible = [p.x, p.ghost, p.third].sort((a, b) => a - b)[read.pick];
        const travel = Math.max(0.8, p.sz - p.z);
        let depth =
          p.finisher === 1
            ? Math.abs(p.tz) + 0.55
            : p.finisher === 5 && !p.split && p.z < 0
              ? Math.abs(p.tz) + 0.45
              : p.drop && p.z < 1.02
                ? 2.35
                : p.skill === 18
                  ? 5.5
                  : p.lift
                    ? 9.95
                    : 8.44;
        // Approach the rise, not a fixed baseline. Only commit to a readable landing.
        const readable =
          game.training < 0 &&
          (p.finisher < 0 ||
            (a &&
              (p.finisher === 3 ||
                (p.finisher === 5 && r > 0.58) ||
                (p.united &&
                  (p.mix === 3 || p.mix === 5) &&
                  r >
                    (p.combo === '25'
                      ? 0.945 - 0.15 * a.power
                      : p.combo === '45'
                        ? 0.87 - 0.14 * a.power
                        : p.drop
                          ? 0.47
                          : 0.52))))) &&
          !p.split &&
          !p.hidden &&
          (p.forecast == null || p.forecast === p.tx) &&
          (!a || p.finisher !== 3 || p.united || r > 0.93);
        const rising = game.eventId === 2 && [15, 21, 25, 30].includes(p.skill) && !p.drop && !p.blade;
        const commit =
          readable &&
          (r >
            (a
              ? 0.45 - a.power * 0.16 - (p.element === 3 ? 0.11 : 0)
              : novice
                ? 0.64
                : expert
                  ? 0.29
                  : 0.45) ||
            p.bounced);
        if (commit) {
          if (!novice && !read.scouted) {
            memory.laneBias = (memory.laneBias || 0) * 0.56 + Math.sign(p.tx) * 0.44;
            read.scouted = true;
          }
          const targetDepth = clamp(Math.abs(p.tz) + (rising ? 0.24 : p.drop ? 0.3 : 0.54), 1.8, 11.15);
          const weight = a
            ? p.united && p.combo === '25'
              ? 0.28 + 0.47 * a.power
              : 0.86 + 0.14 * a.power
            : rising || expert
              ? 1
              : novice
                ? 0.45
                : Math.max(game.eventId === 2 ? 0.74 : 0.41, opening * 0.86);
          depth += (targetDepth - depth) * weight;
        }
        const slope = (visible - p.sx) / travel;
        const trust = clamp(travel / 6, 0.18, 1);
        let prediction = visible + slope * Math.max(0, p.z + depth) * trust;
        if (commit) {
          const focus = a
            ? p.element === 3
              ? 0.97
              : 0.81 + a.power * 0.14
            : expert
              ? 0.93
              : clamp((r - 0.45) * 2.5, 0, 1) * (rising ? 0.94 : 0.65 * opening);
          prediction += ((p.bounced ? p.x : p.tx) - prediction) * focus;
        }
        read.aim = clamp(
          (a
            ? prediction + read.deviation * (p.bounced ? 0.62 : 0.92)
            : p.finisher === 1
              ? p.tx
              : prediction) + (p.bounced ? p.spin * 0.13 : 0),
          -6.35,
          6.35,
        );
        read.depth = a ? clamp(depth + read.depthError * (p.bounced ? 0.5 : 1), 1.8, 11.15) : depth;
        read.at =
          game.time +
          (p.split
            ? p.finisher === 4
              ? 0.21
              : 0.154
            : p.finisher === 3
              ? a && p.united
                ? 0.086
                : 0.145
              : a
                ? a.correction
                : game.ace
                  ? 0.055
                  : 0.083 - opening * 0.023);
      }
      aim = read.aim;
      runTo = read.depth;
    }
    // A CPU holding its target used to cancel the skid on the very same step.
    // Allow the ordinary read correction before it can steer against the slip.
    if (
      game.eventId === 5 &&
      memory.slide10 - game.time > slipTime - (a?.correction ?? 0.145) &&
      (aim - game.ai) * memory.dir10 < 0
    ) aim = game.ai;
    let ax = aim - game.ai,
      az = runTo - game.aiZ,
      distAI = Math.hypot(ax, az),
      stride = Math.min(
        distAI,
        dt *
          (ax * game.ai < 0 ? returnPace(game, 1, game.opponent()) : 1) *
          (k ? paceAI : a ? a.recovery : 4.6 + 0.76 * opening + (expert ? 2.69 : 0)) *
          pace(1, game.opponent(), Math.abs(ax)),
      );
    if (distAI > 0.001) {
      game.ai += (ax * stride) / distAI;
      game.aiZ += (az * stride) / distAI;
    }
    game.aiSpeed = clamp(stride / Math.max(0.0001, dt * 4), 0, 1);
  }
  for (let j = 0; j < 2; j++) {
    const d = game.growth[j],
      step = (d.push || 0) * (1 - Math.exp(-dt * 14));
    d.push = Math.max(0, d.push - step);
    if (d.push < 0.001) d.push = 0;
    if (d.sidePush) {
      const slide = d.sidePush * (1 - Math.exp(-dt * 14));
      if (j) game.ai = clamp(game.ai + slide, -7.45, 7.45);
      else game.x = clamp(game.x + slide, -7.45, 7.45);
      d.sidePush -= slide;
      if (Math.abs(d.sidePush) < 0.001) d.sidePush = 0;
    }
    d.vz = ((j ? game.aiZ - preAiZ : game.z - preZ) / Math.max(0.001, dt)) * 0.4 + d.vz * 0.6;
    d.vx = ((j ? game.ai - beforeAI : game.x - beforeX) / Math.max(0.001, dt)) * 0.4 + d.vx * 0.6;
    // A blocking ultimate still leaves a short, tangible backward slide.
    if (d.recoil && game.time - d.recoil.at < (d.recoil.guard ? 0.095 : 0.075)) {
      if (j) game.aiZ = Math.max(game.aiZ, preAiZ);
      else game.z = Math.max(game.z, preZ);
    }
    if (j) game.aiZ = Math.min(11.4, game.aiZ + step);
    else game.z = Math.min(11.4, game.z + step);
  }
  p.travel += Math.hypot((k ? game.ai : game.x) - oldX, (k ? game.aiZ : game.z) - oldZ);
  if (p.hidden) return;
  if (q >= 1) {
    p.h = 0;
    game.won(1 - k);
    return;
  }
  // The coach never rallies against a successful practice return.
  if (k && game.fusionPractice) return;

  const gap = p.x - (k ? game.ai : game.x),
    dist = k ? -p.z - game.aiZ : p.z - game.z;
  const { base, reach, standing, counts, id, volley } = receiverReach(game, k);
  const { planted, halfDepth } = contactZone(game, k, standing);
  // Island coaching needs the gap at the first bounce. By the second bounce
  // the runner may have reached the old landing spot or even crossed it.
  if (!k && p.touchAge === age && game.activity === 'island' && !game.net && !game.versus) {
    const x = p.tx - beforeX, z = Math.abs(p.tz) - preZ;
    if (Math.abs(x) > standing && Math.abs(x) >= Math.abs(z)) p.firstGap = x < 0 ? 'left' : 'right';
    else if (Math.abs(z) > halfDepth) p.firstGap = z < 0 ? 'short' : 'deep';
    else p.firstGap = 'near';
  }
  if (
    p.frozen &&
    p.bounced &&
    q < 0.48 &&
    Math.abs(gap) < 2.8 - fatigue &&
    Math.abs(dist) < 2.2 - 0.85 * fatigue &&
    p.h < 2.42 &&
    (Math.abs(gap) > base || dist < -0.49 || dist >= 0.88)
  ) {
    game.burst(p.x, p.z, p.h, palette[2], 108);
    game.playCue('save');
    game.fire(k, 1, gap);
    game.callout(k, '冰镜救球', '防守', 2);
    game.flash = { t: game.time, text: '冰镜救球！', perfect: true };
    return;
  }
  const demand = game.rallyLoad(game.turns);
  const inZone =
    p.bounced &&
    Math.abs((k ? game.aiZ : game.z) - Math.abs(p.tz)) < 1.36 &&
    game.time - game.lastDrop < 0.31 - 0.075 * demand;
  if (!p.bounced) p.plant = planted ? (p.plant || 0) + dt : 0;
  // A successful counter-steer can reach the circle one frame after the racket
  // first grazes the falling ball. Keep checking the actual reach on the bounce.
  const runner = k ? game.ai : game.x;
  const braking =
    game.eventId === 5 &&
    (!k || game.versus) &&
    game.growth[k].slide10 > game.time &&
    !volley && p.h < 0.86 &&
    Math.abs(Math.abs(p.tz) - (k ? game.aiZ : game.z)) < 0.45 &&
    Math.abs(p.tx - runner) <= reach &&
    (p.tx - runner) * game.growth[k].dir10 < 0 &&
    (p.tx - runner) * (runner - beforeSkidX) > 0;
  const waitForBounce =
    !p.bounced &&
    (planted || braking || (k && !game.versus && Math.abs(game.aiZ - runTo) < 0.45 && p.h < 0.86 && !volley));
  // A receding ice shot can be scooped just in front of the player on first bounce.
  const scoop = p.combo === '32' && p.united && p.bounced && q < 0.37;
  if (
    !p.split &&
    game.time - game.fall[k] > 0.65 &&
    !waitForBounce &&
    dist >= (scoop ? -1.12 : -0.49) &&
    dist < 0.88 &&
    Math.abs(gap) <= reach &&
    p.h < (volley ? 2.64 : 2.42) &&
    q < 1
  ) {
    let quality =
      inZone &&
      (planted ||
        Math.abs(gap) <
          ((game.hasGift(k, 6) ? 1.23 : 0.91) - 0.2 * demand) *
            (game.ignition() ? 0.92 : 1) *
            (k ? 1 : game.zone10()) +
            (counts[5] === 3 ? 0.24 : counts[5] === 2 ? 0.14 : 0))
        ? 2
        : Math.abs(gap) < reach * 0.81
          ? 1
          : 0;
    if (k && game.tourAI && quality === 2 && Math.random() > Math.min(1, game.tourAI.perfect * 1.38))
      quality = 1;
    game.netRush = !!(
      volley &&
      (k ? game.nearTime : game.netTime) < 1.2 &&
      Math.abs(gap) < (id === 1 ? 1.02 : 0.84) &&
      !p.lift
    );
    if (volley && (!k || game.versus)) {
      game.stat.net++;
      if (!game.netRush && !game.mods[k].includes(6) && Math.abs(gap) > 0.58) quality = 0;
    }
    if ((!k || game.versus) && quality === 2 && p.plant >= 0.19) p.loaded = true;
    // An early, centered read buys time to recover in a long rally.
    if (
      demand > 0 &&
      quality === 2 &&
      p.plant >= 0.12 &&
      Math.abs((k ? game.ai : game.x) - p.tx) <= 0.48 &&
      Math.abs((k ? game.aiZ : game.z) - Math.abs(p.tz)) <= 0.85
    ) {
      game.growth[k].precisionUntil = game.time + 0.48;
      game.growth[k].precisionGain = 0.18 * demand;
      p.timed = true;
    }
    game.fire(k, quality, gap);
  } else if (
    !planted &&
    !p.split &&
    !game.tries[k] &&
    game.time - game.fall[k] > 0.65 &&
    dist >= 0 &&
    dist < 1.25 &&
    p.h < 2.15 &&
    Math.abs(gap) > reach &&
    Math.abs(gap) < reach + 1.37 &&
    q < 1
  ) {
    game.tries[k] = true;
    const chance = game.rescueChance(k, id) * (k && game.tourAI ? game.tourAI.rescue : 1);
    const success = Math.random() < chance;
    const rescue = !success && !k && (game.arena?.rescue() || game.islandGear?.trySave(game, Math.abs(gap) - reach));
    if (success || rescue) {
      game.rescue[k] = 0;
      game.dive[k] = game.time;
      if (k) game.ai = clamp(game.ai + gap * 0.57, -7.35, 7.35);
      else game.x = clamp(game.x + gap * 0.57, -7.35, 7.35);
      game.fire(k, 0, gap);
      if (rescue === '凤凰扑救' && game.ball.finisher < 0 && !game.ball.combo) {
        game.ball.lift = true;
        game.ball.duration = Math.max(game.ball.duration, 1.15);
        game.ball.tint = '#ffab2c';
      }
      if (rescue) game.callout(k, rescue, '套装', rescue === '凤凰扑救' ? 0 : 1);
      else game.callout(k, '极限扑救', Math.round(chance * 100) + '% · ' + role[id], id);
      game.flash = { text: rescue || '极限扑救', t: game.time, perfect: true };
    }
  }
}
