import * as T from 'three';
import { Quaternion, Vector3 } from 'three';
import { tempo } from '../core/tempo';
import { slipTime } from '../core/courtRules';
import type { Athlete } from './athletes';
import { vinylPose, vinylUpper } from './Vinyl42.mjs';
import { vinylFast } from './VinylFast.mjs';
import { vinylRun } from './VinylRun.mjs';
import { unit } from './vinyl';
import { clamp, createFootwork, easeFlight, readReturn, strokeAge } from './motion';
import type { CourtFrame } from './state';

type Landing = 'jump' | 'dive' | 'fall' | undefined;

function strokeClock(stroke: string, age: number) {
  const serve = stroke === 'Serve',
    high = stroke === 'Smash',
    quick = stroke === 'Volley' || stroke === 'Block';
  const span =
    age < 0
      ? serve
        ? tempo.toss
        : high
          ? 0.24
          : quick
            ? 0.14
            : 0.21
      : serve
        ? 0.35
        : high
          ? 0.36
          : quick
            ? 0.21
            : 0.32;
  return clamp(0.5 + age / (2 * span), 0, 1);
}

// The simulation owns the ball and the players' positions. The pose clock
// is per court seat (not per hero), including in same-character matches.
export function createRallyPose(deferWorld = false) {
  const move = createFootwork();
  const fromQ = new Quaternion(), toQ = new Quaternion(), angles = new T.Euler();
  const axis = new Vector3(), normal = new Vector3(), right = new Vector3(), basis = new T.Matrix4();
  function orient(v: any, q: Quaternion) {
    axis.fromArray(v.axis).normalize();
    right.crossVectors(axis, normal.fromArray(v.normal)).normalize();
    return q.setFromRotationMatrix(basis.makeBasis(right, axis, normal.crossVectors(right, axis)));
  }
  const contacts = new Map<number, {axis: number[]; grip: number[]}>();
  const seats = [0, 1].map(() => ({
    player: undefined as Athlete | undefined,
    phase: '',
    since: 0,
    time: -1,
    airborne: undefined as Landing,
    miss: -1,
    missGap: 0,
    rotation: new Quaternion(),
    position: new Vector3(),
    lastStep: -1,
    previous: null as any,
    start: null as any,
    clip: 0,
    change: 0,
    swing: -1,
    selected: 0,
    lastEta: Infinity,
    smashAt: -Infinity,
    fast: 0,
    lastLean: 0,
    braking: 0,
    brakeAt: -Infinity,
    brakeSide: 0,
    lastBrake: 0,
    divePower: 0,
    concealedX: NaN,
    wrongAt: -Infinity,
    wrongSide: 0,
    braceAt: -Infinity,
  }));
  return (m: Athlete, state: CourtFrame, side: number, id: number) => {
    const { phase, time, ball } = state;
    const seat = seats[side];
    const front = !!side,
      sign = front ? 1 : -1;
    const x = front ? state.ai : state.x,
      z = front ? -state.aiZ : state.z;
    const incoming = side === ball.to;
    const live = phase === 'live',
      ready = phase === 'ready';
    const current = seat.player === m && time >= seat.time && time - seat.time < 0.16;
    if (!current || phase !== seat.phase) {
      seat.since = time;
      seat.miss = -1;
      seat.smashAt = -Infinity;
      seat.fast = seat.lastLean = seat.braking = seat.lastBrake = seat.divePower = 0;
      seat.brakeAt = -Infinity;
      seat.concealedX = NaN;
      seat.wrongAt = seat.braceAt = -Infinity;
      if (!current) seat.position.set(0, 0, 0);
      if (current && phase === 'point') {
        seat.position.copy(m.position);
        seat.rotation.copy(m.quaternion);
      }
      if (!current || !live) seat.airborne = undefined;
      seat.player = m;
      seat.phase = phase;
    }
    const dt = current ? time - seat.time : 0;
    seat.time = time;
    const size = 0.64;
    const cycle = move(side, x, z, time, phase, ball, size);
    const shot = state.swings[side],
      growth = state.growth[side];
    const swingTime = strokeAge(shot, time, incoming ? 0 : state.hitstop);
    const power = live && shot?.ult && swingTime < 0.52;
    const slide = growth.recoil;
    const pushed = time - (slide?.at ?? -10);
    const fallen = time - state.fall[side],
      saved = time - state.dive[side];
    // Decide only after the decoys vanish. Use positions in this viewport,
    // never guess a target or use an unmirrored server-side lane.
    if (!live || !incoming) {
      seat.concealedX = NaN;
      seat.wrongAt = -Infinity;
    } else if (ball.split || ball.hidden) {
      if (!Number.isFinite(seat.concealedX)) seat.concealedX = x;
      seat.wrongAt = -Infinity;
    } else if (Number.isFinite(seat.concealedX)) {
      const moved = x - seat.concealedX;
      if (Math.abs(moved) > 0.62 && moved * (ball.tx - seat.concealedX) < 0) {
        seat.wrongAt = time;
        seat.wrongSide = moved * sign;
      }
      seat.concealedX = NaN;
    }
    const recovery =
      live && fallen < 0.82 && fallen <= saved && !(shot?.t === state.fall[side] && swingTime < 0.08);
    const diving = live && saved < 0.59 && !recovery;
    let plan =
      live && incoming && (!diving || saved > 0.4) && (!recovery || fallen > 0.64)
        ? readReturn(state, side, x, z)
        : undefined;
    // The simulation can reject a late save when the ball goes past.
    // Let an attempted dive finish its landing instead of snapping upright.
    if (!incoming || !live) seat.miss = -1;
    if (plan?.dive && -sign * ball.z >= Math.abs(z) && seat.miss < 0 && !diving) {
      seat.miss = time;
      seat.missGap = plan.gap;
      seat.position.copy(m.position);
      seat.rotation.copy(m.quaternion);
    }
    const missed = seat.miss >= 0 && time - seat.miss < 0.59;
    if (missed) plan = undefined;
    const tossing = ready && !incoming;
    const serving = tossing || (live && !!shot?.serve && swingTime < 0.35 && !plan);
    const charging = live && incoming && cycle.wind > 0.01;
    const localGap = missed
      ? seat.missGap
      : (plan?.gap ?? shot?.localGap ?? (state.forms[side] === 'Backhand' ? 1 : -1));
    const drive = localGap > 0.08 ? 'Backhand' : 'Drive';
    const age = tossing ? -state.delay : plan ? -plan.eta : power ? swingTime - 0.17 : swingTime;
    let stroke = drive;
    if (serving) stroke = 'Serve';
    else if (plan) stroke = plan.stroke;
    else if (live && shot && !shot.serve) {
      // A descending ball can cross the smash threshold between preparation
      // and contact. Finish the leap instead of switching to a grounded block.
      if ((seat.clip === 12 || seat.clip === 17) && swingTime < 0.1) seat.smashAt = shot.t;
      if (seat.smashAt === shot.t) stroke = 'Smash';
      else if (shot.volleyId >= 0) stroke = 'Volley';
      else if (shot.high) stroke = 'Smash';
      else if (shot.volley) stroke = 'Block';
      else if (!incoming && ball.lift) stroke = 'Lob';
      else if (!incoming && ball.drop) stroke = 'Slice';
    }
    let hit = ready && incoming ? 1 : strokeClock(stroke, age);
    if (power && !plan)
      hit = age < 0 ? 0.32 + 0.18 * easeFlight(swingTime / 0.17) : 0.5 + 0.5 * easeFlight(age / 0.35);
    if (plan?.dive) hit *= 0.72;
    const diveAge = missed ? time - seat.miss : plan?.dive ? -plan.eta : saved;
    const divingNow = missed || diving || !!(plan?.dive && diveAge >= -0.12);
    const direction = Math.sign(localGap) || -1;
    const fold = recovery
      ? easeFlight((fallen - 0.61) / 0.21)
      : divingNow
        ? diveAge < 0
          ? easeFlight(-diveAge / 0.12)
          : easeFlight((diveAge - 0.36) / 0.23)
        : 1;
    const run = cycle.run * fold * easeFlight((pushed - 0.16) / 0.11);
    const overhead = stroke === 'Smash' || (!plan && shot?.high && !shot.serve);

    const returning = (!!plan && hit > 0) || (live && !!shot && hit < 1);
    let action = 'Ready';
    if (phase === 'point') action = state.lastWin === side ? 'Victory' : 'Defeat';
    else if (recovery) action = 'Recover';
    else if (divingNow) action = 'Dive';
    else if (tossing && state.delay > tempo.toss) action = 'Hold';
    else if (tossing && age < -0.18) action = 'Toss';
    else if (power) action = 'Power';
    else if (ready && incoming && state.delay < 0.48) action = 'SplitStep';
    else if (serving || returning) action = stroke;
    else if (charging) action = 'Charge';
    else if (cycle.brake > 0.22) action = 'Brake';
    else if (cycle.running)
      action = cycle.back > 0.42 ? 'Retreat' : cycle.shuffle > 0.42 ? 'Shuffle' : 'Sprint';

    m.visible = true;
    m.position.set(x, 0.025, z);
    m.scale.setScalar(size);
    const opponent = front ? state.x : state.ai;
    m.rotation.set(
      0,
      (front ? 0 : Math.PI) + sign * (clamp((opponent - x) * 0.052, -0.4, 0.4) + cycle.bodyLean * 0.31),
      0,
      'YXZ',
    );

    // Latch the loading leg and the speed before the direction changes.
    cycle.gaitYaw = m.rotation.y - (front ? 0 : Math.PI);
    if (cycle.brake > 0.22 && cycle.brake > seat.lastBrake + 0.04 && Math.abs(seat.lastLean) > 0.3) {
      seat.brakeAt = time;
      seat.brakeSide = seat.lastLean * sign;
      seat.braking = seat.fast;
    }
    seat.lastBrake = cycle.brake;
    seat.lastLean = cycle.lean;
    seat.fast = Math.max(cycle.running ? cycle.gaitFast : 0, seat.fast * Math.exp(-dt * 7));
    const brakeAge = time - seat.brakeAt;
    // A reversal already has a moving root. Switch back to distance-driven
    // footfalls immediately, reserving the stationary brace for a real stop.
    const brakeSpan = 0.18;
    if (cycle.running) seat.braking = 0;
    if (divingNow || plan?.dive) {
      seat.divePower = Math.max(
        seat.divePower,
        seat.fast,
        T.MathUtils.smoothstep(Math.abs(localGap), 1.65, 2.45),
        shot && diving ? T.MathUtils.smoothstep(Math.abs(shot.diveShift), 0.55, 1.15) : 0,
      );
    } else seat.divePower = 0;
    const rig = m.userData.vinyl;
    let runningPose = false,
      speedLayer = 0;
    let overlay: any;
    // Start the block as the hitter releases the real ball, preserving contact
    // and the stagger/fall selected by the simulation. No second hit event.
    const brace =
      live &&
      !incoming &&
      slide &&
      pushed >= 0 &&
      pushed < 0.79 &&
      shot?.t === slide.at &&
      (slide.guard || slide.power > 0.3) &&
      !power;
    if (brace && !divingNow && !recovery && !returning && seat.braceAt < slide.at) seat.braceAt = time;
    const blockAge = time - seat.braceAt;
    const wrongAge = time - seat.wrongAt;
    const left = direction > 0,
      back = drive === 'Backhand';
    let k = 1,
      t = time;
    function selectStroke() {
      if (serving) return 14;
      if (overhead) return power || Math.abs(localGap) > 1.05 ? 17 : 12;
      if (stroke === 'Volley' || stroke === 'Block') return 15;
      if (stroke === 'Lob') return back ? 23 : 22;
      if (stroke === 'Slice') return back ? 25 : 24;
      if (Math.abs(localGap) > 1.68) return left ? 37 : 38;
      if (Math.abs(localGap) > 1.22 && run > 0.22) return left ? 31 : 32;
      if (!back && (plan?.y ?? ball.sh ?? 1.2) < 0.91) return 13;
      return run > 0.44 ? (back ? 36 : 35) : back ? 7 : 6;
    }
    if (phase === 'point') {
      if (current && seat.previous && seat.phase === 'point' && seat.position.lengthSq() > 0) {
        const backToCourt = T.MathUtils.smoothstep(time - seat.since, 0, 0.16);
        m.position.lerp(seat.position, 1 - backToCourt);
        m.quaternion.slerp(seat.rotation, 1 - backToCourt);
      }
      k = state.lastWin === side ? 18 : 19;
      t = time - seat.since;
    } else if (recovery) {
      k = 28;
      t = fallen;
    } else if (divingNow || plan?.dive) {
      k = missed ? 41 : left ? 26 : 27;
      t = 0.12 + diveAge;
      if (!missed) speedLayer = seat.divePower;
    } else if (serving || returning || power) {
      k = selectStroke();
      if (!plan && !tossing && shot) {
        if (!current || seat.swing !== shot.t) {
          seat.swing = shot.t;
          const predicted = seat.clip;
          const compatible =
            current &&
            predicted !== 14 &&
            rig.clips[predicted].hit != null &&
            seat.lastEta < 0.085 &&
            !serving &&
            !power &&
            !shot.high &&
            !ball.lift &&
            !ball.drop;
          seat.selected = compatible ? predicted : k;
        }
        k = seat.selected;
      }
      t = rig.clips[k].hit + age;
    } else if (action === 'SplitStep') {
      k = 16;
      t = 0.48 - state.delay;
    } else if (live && growth.slide10 > time) {
      k = 40;
      t = (1 - (growth.slide10 - time) / slipTime) * rig.clips[k].duration;
    } else if (live && !plan && wrongAge < 0.42) {
      k = seat.wrongSide > 0 ? 20 : 21;
      t = wrongAge * 1.5;
      overlay = { defense: 'wrong', age: wrongAge };
    } else if (brace && !plan && blockAge < 0.43 && seat.braceAt >= slide.at) {
      k = slide.guard ? 29 : 39;
      t = blockAge;
      overlay = { defense: 'brace', age: t };
    } else if (live && pushed >= 0 && pushed < 0.43) {
      k = slide.power > 0.3 ? 39 : 29;
      t = pushed;
    } else if (live && time < state.stagger[side]) {
      k = 29;
      t = 0.43 + time - state.stagger[side];
    } else if (live && !plan && seat.braking > 0.22 && brakeAge < brakeSpan) {
      k = seat.brakeSide > 0 ? 20 : 21;
      t = Math.min(0.59, brakeAge * 2.5);
      speedLayer = seat.braking;
    } else if (action === 'Brake' && !cycle.running && Math.abs(cycle.lean) > 0.1) {
      k = cycle.lean * sign > 0 ? 20 : 21;
      t = 0.22 * (1 - cycle.brake);
    } else if (cycle.running) {
      runningPose = true;
      const towardLeft = cycle.lean * sign > 0;
      k =
        cycle.back > 0.42
          ? Math.abs(cycle.lean) > 0.5
            ? towardLeft
              ? 33
              : 34
            : 5
          : cycle.shuffle > 0.42
            ? towardLeft
              ? 2
              : 3
            : 4;
      t = (cycle.step / (Math.PI * (k > 30 ? 4 : 2))) * rig.clips[k].duration;
    } else if (live && state.turns >= 10 && !plan && !charging) {
      k = 42;
    }
    const clip = rig.clips[k];
    t = clip.loop ? Math.max(0, t) % clip.duration : clamp(t, 0, clip.duration);
    if (live && clip.hit != null && k !== 14) {
      // Only anticipate a guaranteed full meter. The actual shot owns the follow-through.
      if (plan && growth.level && growth.meter >= 2 && !plan.dive) {
        overlay = { fusion: id, guest: growth.perks[0], united: false };
      } else if (!incoming && shot?.combo && !plan) {
        overlay = { fusion: id, guest: shot.guest, united: shot.ult };
      }
    }
    const sample = (at: number) => {
      if (runningPose) return vinylRun(T, id, cycle, side, time);
      const base = vinylPose(T, id, k, at);
      const posed = overlay ? vinylUpper(T, base, id, k, at, overlay) : base;
      return speedLayer > 0 ? vinylFast(T, posed, id, k, at, speedLayer) : posed;
    };
    const p = sample(t);
    m.userData.overlay = overlay;
    m.userData.gait = runningPose ? cycle.gaitFast : -1;
    m.userData.fast = speedLayer;
    m.userData.clip = k;
    const strike = clip.hit != null && !missed;
    const relative = strike ? (plan?.dive ? -plan.eta : t - clip.hit) : 1;
    // Transfer weight across the planted shoes only after contact. The hand
    // trails the turn of the hips, with the free arm balancing the finish.
    if (state.motionOK && !overlay && !power && !plan && !incoming && live &&
        (k === 6 || k === 7 || k === 35 || k === 36) && relative > .025 && relative < .32) {
      const turn = k === 6 || k === 35 ? 1 : -1;
      const force = k >= 35 ? .65 : 1;
      const drive = force * T.MathUtils.smoothstep(relative,.025,.107) * (1-T.MathUtils.smoothstep(relative,.128,.304));
      const finish = force * T.MathUtils.smoothstep(relative,.075,.176) * (1-T.MathUtils.smoothstep(relative,.191,.32));
      p.hip[0] += .017 * drive * turn;
      p.hip[1] += .009 * drive;
      p.hip[2] += .011 * drive;
      p.body[1] += .146 * drive * turn;
      p.body[2] -= .05 * drive * turn;
      p.head[1] -= .113 * drive * turn;
      p.grip[1] += .038 * finish;
      p.grip[0] += .019 * finish * turn;
      p.off[0] += .013 * drive;
      p.off[1] -= .014 * finish;
    }
    // Blend the authored targets before solving the arms, never detach the racket from the grip.
    if (!current || k !== seat.clip) {
      seat.start = current ? seat.previous : null;
      seat.change = time;
      seat.clip = k;
    }
    const blendSpan = runningPose || k === 20 || k === 21 ? 0.062 : 0.095;
    if (seat.start && time - seat.change < blendSpan) {
      const a = Math.max(
        T.MathUtils.smoothstep(time - seat.change, 0, blendSpan),
        strike ? 1 - T.MathUtils.smoothstep(Math.abs(relative), 0.001, 0.08) : 0,
      );
      if (p.spine || seat.start.spine) {
        const from = seat.start.spine ?? [0, 0, 0];
        p.spine = (p.spine ?? [0, 0, 0]).map((v: number, i: number) => from[i] + (v - from[i]) * a);
      }
      // Euler components wrap by pi when a chaser opens the hips past
      // 90 degrees. Take the short arc for body, both shoes and racket.
      const mixRotation = (from: number[], to: number[]) => {
        fromQ.setFromEuler(angles.set(from[0],from[1],from[2]));
        toQ.setFromEuler(angles.set(to[0],to[1],to[2]));
        angles.setFromQuaternion(fromQ.slerp(toQ,a));
        return [angles.x, angles.y, angles.z];
      };
      if (a < 1) {
        for (const key of ['body', 'head']) p[key] = mixRotation(seat.start[key], p[key]);
        p.footRot = p.footRot.map((v: number[], i: number) => mixRotation(seat.start.footRot[i], v));
        const rack = orient(seat.start,fromQ).slerp(orient(p,toQ), a);
        p.axis = axis.set(0, 1, 0).applyQuaternion(rack).toArray();
        p.normal = normal.set(0, 0, 1).applyQuaternion(rack).toArray();
        const mix = (v: any, w: any): any =>
          Array.isArray(v) ? v.map((x, i) => mix(x, w[i])) : w + (v - w) * a;
        for (const key of ['hip', 'grip', 'off', 'foot']) p[key] = mix(p[key], seat.start[key]);
      }
    }

    const u = unit * size;
    if (tossing && state.delay > tempo.toss - 0.2) {
      // The game draws the ball in the overlay. Match the palm to that release point.
      const hold = 1 - T.MathUtils.smoothstep(tempo.toss - state.delay, 0, 0.2);
      const palm = new Vector3(0.205, (1.02 - 0.025) / u - 0.0424, 0.092);
      const release = new Vector3(0.66 * sign, 1.02, ball.z);
      release
        .sub(
          palm
            .clone()
            .add(new Vector3(0, 0.0424, 0))
            .multiplyScalar(u)
            .applyQuaternion(m.quaternion),
        )
        .sub(m.position);
      m.position.addScaledVector(release, hold);
      p.off = new Vector3().fromArray(p.off).lerp(palm, hold).toArray();
    }
    if (strike && (tossing || plan || !incoming) && Math.abs(relative) < 0.35) {
      const target = tossing
        ? new Vector3(-sign * 0.9, 2.86, ball.z)
        : plan
          ? new Vector3(plan.x, plan.y, plan.z)
          : new Vector3(ball.sx ?? ball.x, Math.max(0.75, ball.sh ?? ball.h), ball.sz ?? ball.z);
      // Apply a continuous correction based on the keyframe, retaining the swing arc either side.
      // Canonical contact depends only on character and clip. Dynamic layers
      // still sample at full rate (dive speed and mentor combinations).
      const key = id*64 + k;
      const fixed = !overlay && !speedLayer;
      let contact = fixed ? contacts.get(key) : undefined;
      if (!contact) {
        const frame = sample(clip.hit);
        contact = {axis:frame.axis, grip:frame.grip};
        if (fixed) contacts.set(key,contact);
      }
      const axis = new Vector3().fromArray(contact.axis).normalize();
      const grip = new Vector3().fromArray(contact.grip);
      const pitch = clamp(((target.y - 0.025) / u - grip.y) / 0.31, -0.65, 0.985);
      const corrected = axis
        .clone()
        .setY(0)
        .setLength(Math.sqrt(1 - pitch * pitch))
        .setY(pitch);
      const delta = new Quaternion().setFromUnitVectors(axis, corrected);
      const weight =
        1 -
        T.MathUtils.smoothstep(
          Math.abs(relative),
          0,
          relative < 0
            ? plan?.dive
              ? 0.23
              : Math.min(clip.hit, k === 14 ? 0.29 : 0.21)
            : clip.duration - clip.hit,
        );
      const q = new Quaternion().slerp(delta, weight);
      for (const key of ['axis', 'normal'])
        p[key] = new Vector3().fromArray(p[key]).applyQuaternion(q).toArray();
      const offset = target
        .sub(grip.addScaledVector(corrected, 0.31).multiplyScalar(u).applyQuaternion(m.quaternion))
        .sub(m.position);
      offset.y = Math.max(0, offset.y);
      m.position.addScaledVector(offset, weight);
    }
    seat.lastEta = plan?.eta ?? Infinity;
    seat.previous = p;
    // The court submits the whole scene immediately after posing. Shoes and
    // racket query their own ancestor chains, and echoes update before capture.
    rig.root.children[0].userData.apply(p, -1, 0, 0, true);
    if (!deferWorld) m.updateMatrixWorld(true);
    const leap = Math.max(0, m.position.y - 0.025 + u * (Math.min(p.foot[0][1], p.foot[1][1]) - 0.075));
    const airborne: Landing =
      divingNow && diveAge < 0.22
        ? 'dive'
        : recovery && fallen < 0.28
          ? 'fall'
          : !runningPose && leap > 0.055
            ? 'jump'
            : undefined;
    const landing = live && !airborne ? seat.airborne : undefined;
    seat.airborne = airborne;
    const ground = cycle.ground,
      step = Math.floor(cycle.gaitPhase * 2);
    if (current && runningPose && !airborne && seat.lastStep !== step) {
      // At speed, contact can fall entirely between two rendered frames.
      // Sample the actual stance, then back out the distance travelled since.
      const i = step % 2;
      const phase = step * 0.5;
      const stance = vinylRun(T, id, { ...cycle, gaitPhase: phase }, side, time);
      const dir = new Vector3(cycle.lean, 0, cycle.forward * sign).normalize();
      const back = (cycle.gaitPhase - phase) * 2 * cycle.gaitStride * u;
      const pos = new Vector3()
        .fromArray(stance.foot[i])
        .multiplyScalar(u)
        .applyQuaternion(m.quaternion)
        .add(m.position)
        .addScaledVector(dir, -back);
      const rot = stance.footRot[i];
      const facing = new Vector3(0, 0, 1)
        .applyEuler(new T.Euler(rot[0], rot[1], rot[2]))
        .applyQuaternion(m.quaternion);
      Object.assign(ground, {
        index: i,
        x: pos.x,
        z: pos.z,
        yaw: Math.atan2(facing.x, facing.z),
        landed: true,
      });
    }
    seat.lastStep = step;
    return {
      action,
      hit,
      stroke,
      shot,
      swingTime,
      ground,
      push: current && live && !airborne && !divingNow && !recovery &&
        time > growth.slide10 && pushed > 0.4 && !strike && cycle.push.strength
        ? cycle.push : undefined,
      leap: runningPose ? 0 : leap,
      landing,
      diveDir: divingNow && diveAge <= 0.23 ? direction * sign : 0,
    };
  };
}
