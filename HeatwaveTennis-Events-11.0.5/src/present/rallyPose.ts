import { createJointGuard, supportShoulders } from './limbIK';
import { Quaternion, Vector3 } from 'three';
import { tempo } from '../core/tempo';
import { slipTime } from '../core/courtRules';
import {
  stridePose,
  prepare,
  groundFeet,
  courtStride,
  expression,
  netStroke,
  finishStroke,
  emotion,
  splitStep,
  jumpPose,
  rescuePose,
  type Athlete,
} from './athletes';
import { createContactPose } from './contact';
import { clamp, createFootwork, courtScales, easeFlight, readReturn, strokeAge } from './motion';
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
export function createRallyPose() {
  const move = createFootwork(),
    meet = createContactPose();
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
    joints: [] as Quaternion[],
    guard: createJointGuard(),
    smashAt: -Infinity,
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
      seat.joints.length = 0;
      if (current && phase === 'point') {
        seat.position.copy(m.position);
        seat.rotation.copy(m.quaternion);
        seat.joints = m.skin.skeleton.bones.map((b) => b.quaternion.clone());
      }
      if (!current || !live) seat.airborne = undefined;
      seat.player = m;
      seat.phase = phase;
    }
    const frameTime = current && live && seat.time >= 0 ? time - seat.time : -1;
    seat.time = time;
    const size = courtScales[id];
    const cycle = move(side, x, z, time, phase, ball, size);
    const shot = state.swings[side],
      growth = state.growth[side];
    const swingTime = strokeAge(shot, time, incoming ? 0 : state.hitstop);
    const power = live && shot?.ult && swingTime < 0.52;
    const slide = growth.recoil;
    const pushed = time - (slide?.at ?? -10);
    const fallen = time - state.fall[side],
      saved = time - state.dive[side];
    const recovery = live && fallen < 0.82 && fallen <= saved;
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
      seat.joints = current ? m.skin.skeleton.bones.map((b) => b.quaternion.clone()) : [];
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
      if (seat.airborne === 'jump' && swingTime < 0.1) seat.smashAt = shot.t;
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
    const jump = !power && !divingNow && !recovery && (serving || overhead) && Math.abs(age) < 0.35;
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
    stridePose(m, time, cycle, front, run, hit, stroke);
    let landing: Landing;
    const result = () => {
      const contact = live && !incoming && shot ? 1 - easeFlight((Math.abs(age) - 0.013) / 0.04) : 0;
      seat.guard.arms(m, serving ? -1 : frameTime, contact);
      supportShoulders(m);
      return {
        landing,
        action,
        hit,
        stroke,
        shot,
        swingTime,
        ground: cycle.ground,
        leap: divingNow ? easeFlight((diveAge + 0.12) / 0.12) * (1 - easeFlight((diveAge - 0.1) / 0.18)) : 0,
      };
    };
    const transition = (elapsed: number) => {
      if (seat.joints.length && elapsed < 0.15) {
        const from = 1 - easeFlight(elapsed / 0.15);
        m.position.lerp(seat.position, from);
        m.quaternion.slerp(seat.rotation, from);
        m.skin.skeleton.bones.forEach((b, i) => b.quaternion.slerp(seat.joints[i], from));
      }
    };
    if (phase === 'point') {
      const elapsed = time - seat.since;
      emotion(m, state.lastWin === side, elapsed);
      if (growth.level === 1 && time - growth.promoted < 0.85) {
        const wave = Math.sin((time - growth.promoted) * 3.7);
        m.rotation.y += wave * 1.31;
        // The victory hand is already raised. Preserve the shoulder arc.
        m.parts.ArmL.rotation.z += wave * 0.25;
      }
      transition(elapsed);
      return result();
    }
    prepare(m, front, run, hit);
    const p = m.parts;
    // Start reading the path early, fading out the ready stance while
    // the stroke takes over. Keep the knees free for planted running feet.
    if (live && incoming && !divingNow && !recovery) {
      const attention = plan ? easeFlight(plan.eta / 0.2) : hit;
      const track = clamp(1 - Math.abs(ball.z - z) / 8, 0, 1) * attention;
      p.Head.rotation.y += clamp((ball.x - x) * sign * 0.12, -0.54, 0.54) * attention;
      p.Head.rotation.x -= 0.075 * clamp(ball.h - 1, 0, 3) * attention;
      p.Spine.rotation.y += track * clamp((ball.x - x) * sign * 0.2, -0.35, 0.35);
      p.ArmR.rotation.x -= track * 0.46;
      if (charging) {
        const wind = cycle.wind * attention;
        p.Spine.rotation.y += wind * 0.37;
        p.ArmR.rotation.z -= wind * 0.52;
        p.KneeL.rotation.x += wind * 0.18;
        p.KneeR.rotation.x += wind * 0.18;
      }
    }
    if (live) {
      const back = (time - (growth.returnStart ?? -1)) / (growth.returnSpan || 1);
      if (growth.returnSpan && back > 0 && back < 1 && state.motionOK &&
          !divingNow && !recovery && !jump && !returning && !plan && growth.vx * x < 0) {
        const lean = Math.sin(Math.PI * back);
        p.Spine.rotation.z += sign * Math.sign(growth.vx) * lean * 0.17;
        p.KneeL.rotation.x += lean * 0.16;
        p.KneeR.rotation.x += lean * 0.16;
      }
      if (growth.slide10 > time) {
        const slip = Math.sin(Math.PI * clamp((growth.slide10 - time) / slipTime, 0, 1));
        m.rotation.z -= slip * sign * growth.dir10 * 0.38;
        p.KneeL.rotation.x += slip * 0.88;
        p.ArmL.rotation.z += slip * 1.4;
        p.Spine.rotation.x -= slip * 0.44;
      }
      if (fold > 0.05 && pushed > 0.16 && !jump) courtStride(m, cycle, front, run, hit);
      else cycle.ground.index = -1;
      if (!plan && !divingNow && !recovery && shot) {
        if (shot.volleyId >= 0) {
          const base = m.position.y;
          netStroke(m, shot, swingTime);
          if (jump) m.position.y = base;
        } else if (!jump) finishStroke(m, shot, swingTime, 0, 0);
      }
      if (recovery || divingNow) {
        rescuePose(m, recovery ? 'Recover' : 'Dive', recovery ? fallen : diveAge, direction);
        // The simulation awards a save and moves the player in one tick.
        // Reach into the gap in advance, then finish that step in the air.
        if (plan?.dive) m.position.x += sign * localGap * 0.34 * easeFlight((0.12 - plan.eta) / 0.12);
        else if (missed) m.position.x += sign * localGap * 0.34 * (1 - easeFlight(diveAge / 0.34));
        else if (diving) m.position.x -= sign * (shot?.diveShift || 0) * 0.4 * (1 - easeFlight(saved / 0.16));
      }
      if (!divingNow && !recovery && !jump && returning && !power) {
        const amount =
          clamp((Math.abs(localGap) - 0.62) / 1.45, 0, 1) * (1 - easeFlight(Math.abs(age) / 0.18));
        const lead = direction > 0 ? 'L' : 'R',
          trail = direction > 0 ? 'R' : 'L';
        p['Hip' + lead].rotation.z += direction * amount * 0.29;
        p['Hip' + trail].rotation.z -= direction * amount * 0.48;
        p['Knee' + trail].rotation.x += amount * 0.34;
      }
      if (state.stagger[side] > time || pushed < 0.43) {
        const recoil = clamp((state.stagger[side] - time) / 0.3, 0, 1);
        const kick =
          pushed < 0.43
            ? Math.sin(Math.PI * Math.sqrt(clamp(pushed / 0.43, 0, 1))) * Math.min(1, 0.28 + slide.power)
            : 0;
        if (slide?.skid && state.motionOK && !divingNow && !recovery && !jump) {
          const bank = sign * Math.sign(slide.skid) * kick;
          p.Spine.rotation.z += bank * 0.23;
          p.HipL.rotation.z -= bank * 0.15;
          p.HipR.rotation.z -= bank * 0.15;
        }
        p.Spine.rotation.x -= 0.47 * recoil + 0.35 * kick;
        p.KneeL.rotation.x += 0.32 * recoil;
        p.KneeR.rotation.x += 0.32 * recoil + 0.42 * kick;
        p.HipR.rotation.x -= kick * 0.25;
        p.HipL.rotation.x += kick * 0.25;
        if (!recovery && !divingNow && !returning) action = 'Stagger';
      }
    }
    if (action === 'SplitStep') splitStep(m, clamp(1 - state.delay / 0.48, 0, 1));
    const lift = jump ? jumpPose(m, stroke === 'Serve' ? 'Serve' : 'Smash', age) : 0;
    const airborne: Landing =
      lift > 0
        ? 'jump'
        : divingNow && diveAge >= -0.081 && diveAge < 0.222
          ? 'dive'
          : recovery && fallen < 0.278
            ? 'fall'
            : undefined;
    if (seat.airborne && !airborne && live) {
      landing = seat.airborne;
      if (landing === 'jump' && !cycle.ground.landed) state.playCue(front ? 'farStep' : 'step', x);
    }
    seat.airborne = airborne;
    seat.guard.legs(m, serving ? -1 : frameTime);
    groundFeet(m);
    expression(
      m,
      recovery ? 'hurt' : power ? 'power' : 'focus',
      time,
      clamp((ball.x - x) * 0.24, -1, 1) * sign,
    );
    meet(m, state, side, swingTime, plan?.eta ?? Infinity, plan?.planted ?? false, plan, lift);
    if (missed) transition(diveAge);
    return result();
  };
}
