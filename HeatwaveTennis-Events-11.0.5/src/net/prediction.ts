import { clamp } from '../core/data';
import { bounceRatio, tapeHeight } from '../core/flight';
import { roomSpeed } from '../core/movement';
import type { Match } from '../core/match';
import type { Ball } from '../core/types';

interface Snapshot {
  frame: number;
  at: number;
  time: number;
  delay: number;
  x: number;
  z: number;
  phase: string;
  round: number;
  turns: number;
  ai: number;
  aiZ: number;
  ball: Ball;
}

interface Input {
  start: number;
  end: number;
  vx: number;
  vz: number;
}

const predictionLimit = 0.88;

// A runner keeps its last drawn pose independently of the ball buffer. This
// allows a reveal, bounce or new shot to cut the ball history immediately.
class Runner {
  x = 0;
  z = 0;
  constructor(private readonly maxError: number) {}

  follow(x: number, z: number, serverX: number, serverZ: number, dt: number) {
    // Allow ordinary strides and boosts through untouched. Spread larger
    // corrections over a few frames, leaving at most 0.72 units to catch up.
    const dx = x - this.x, dz = z - this.z;
    const squared = dx * dx + dz * dz, stride = 16 * dt;
    if (squared > stride * stride) {
      const distance = Math.sqrt(squared);
      const gain = Math.max(stride, distance - 0.72) / distance;
      x = this.x + dx * gain;
      z = this.z + dz * gain;
    }
    // Under packet loss, keeping the player near the actual contact takes priority.
    const ex = x - serverX, ez = z - serverZ;
    const error = ex * ex + ez * ez;
    if (error > this.maxError * this.maxError) {
      const scale = this.maxError / Math.sqrt(error);
      x = serverX + ex * scale;
      z = serverZ + ez * scale;
    }
    this.x = x;
    this.z = z;
  }
}

// The room ticks at 60 Hz and sends snapshots roughly every other tick.
// Both entry points take the same monotonic clock in milliseconds.
export function createPrediction() {
  const packets: Snapshot[] = [];
  const inputs: Input[] = [];
  let owner: Match,
    last: Snapshot,
    renderTime = 0,
    jitter = 0,
    previous = -1;
  let x = 0,
    z = 0;
  const local = new Runner(predictionLimit);
  const remote = new Runner(1.5);

  function align(game: Match) {
    local.x = x = game.x;
    local.z = z = game.z;
    remote.x = game.ai;
    remote.z = game.aiZ;
  }

  function present(game: Match, view: Match, dt: number) {
    if (game.phase !== 'live') return view;
    local.follow(view.x, view.z, game.x, game.z, dt);
    remote.follow(view.ai, view.aiZ, game.ai, game.aiZ, dt);
    view.x = local.x;
    view.z = local.z;
    view.ai = remote.x;
    view.aiZ = remote.z;
    return view;
  }

  function reset() {
    packets.length = inputs.length = 0;
    owner = last = undefined;
    previous = -1;
    jitter = 0;
  }

  function receive(game: Match, frame: number, now: number) {
    if (game !== owner || !game.net || game.mode !== 'play') reset();
    if (!game.net || game.mode !== 'play') return;
    if (last && frame <= last.frame && now - last.at < 250) return;
    const b = game.ball;
    const fresh =
      !last ||
      now < last.at ||
      now - last.at > 220 ||
      game.time < last.time ||
      game.time - last.time > 0.2 ||
      game.round !== last.round ||
      game.phase !== last.phase;
    if (fresh) {
      // If only the socket stalled, a runner was still on screen last frame.
      // Drop old intent and ball history but bridge that pose to the new one.
      // A suspended display, new rally or reconnect must align immediately.
      const bridge = last && previous >= 0 && now >= previous && now - previous <= 80 &&
        now > last.at && now - last.at <= 500 && frame > last.frame && frame - last.frame <= 30 &&
        game.time >= last.time && game.phase === 'live' && last.phase === 'live' &&
        game.round === last.round && game.turns === last.turns;
      reset();
      owner = game;
      if (bridge) {
        x = game.x;
        z = game.z;
      } else align(game);
    }
    if (last) {
      const deviation = Math.abs(now - last.at - (frame - last.frame) * 1000 / 60);
      jitter += (Math.min(deviation, 60) - jitter) * 0.12;
    }
    // Never blend two different shots, a bounce or a decoy reveal. Doing
    // that would expose the destination before it becomes visible.
    if (
      fresh ||
      game.turns !== last.turns ||
      b.to !== last.ball.to ||
      !!b.hidden !== !!last.ball.hidden ||
      !!b.split !== !!last.ball.split ||
      !!b.bounced !== !!last.ball.bounced ||
      !!b.trimmed !== !!last.ball.trimmed ||
      game.hitstop > 0 ||
      frame - last.frame > 8
    ) {
      packets.length = 0;
      renderTime = game.time;
    }
    last = {
      frame,
      at: now,
      time: game.time,
      delay: game.delay,
      x: game.x,
      z: game.z,
      phase: game.phase,
      round: game.round,
      turns: game.turns,
      ai: game.ai,
      aiZ: game.aiZ,
      ball: b,
    };
    packets.push(last);
    if (packets.length > 5) packets.shift();
  }

  function sample(game: Match, dx: number, dz: number, now: number): Match {
    if (!game.net || game.mode !== 'play') {
      if (owner) reset();
      return game;
    }
    if (game !== owner || !last || game.ball !== last.ball || game.time !== last.time) {
      receive(game, (last?.frame ?? 0) + 1, now);
    }
    const dt = previous < 0 ? 0 : clamp((now - previous) / 1000, 0, 0.05);
    previous = now;
    const age = Math.max(0, now - last.at);
    if (age >= 250 || game.hitstop > 0) {
      align(game);
      inputs.length = 0;
      renderTime = game.time;
      return game;
    }
    // A projection inherits Match's getters without ever writing to its
    // authoritative position, score, ball, strike timing or hit tests.
    const view: Match = Object.create(game);
    view.contactZone = game.contactZone.bind(game);
    if (packets.length > 1) {
      // Play buffered samples forward. Do not extrapolate the opponent or
      // ball beyond the most recent server position on a stalled socket.
      // Estimate simulation rate from ticks, including slow-motion specials.
      // Keep a little more headroom during bursts without delaying local input.
      const first = packets[0];
      const rate = clamp((last.time - first.time) * 60 / (last.frame - first.frame), 0, 1);
      const buffer = 0.059 + Math.min(0.036, jitter * 0.0024);
      const ahead = game.time - renderTime + age * 0.001 * rate;
      const catchUp = clamp((ahead - buffer * rate) * 7, -0.18, 0.45);
      renderTime = Math.min(game.time, Math.max(first.time, renderTime + dt * rate * (1 + catchUp)));
      while (packets.length > 2 && packets[1].time <= renderTime) packets.shift();
      const [a, b] = packets;
      const t = b.time > a.time ? clamp((renderTime - a.time) / (b.time - a.time), 0, 1) : 1;
      view.time = renderTime;
      view.delay = a.delay + (b.delay - a.delay) * t;
      view.x = a.x + (b.x - a.x) * t;
      view.z = a.z + (b.z - a.z) * t;
      // Give the feet a third of a simulation tick of headroom to reconcile, still
      // interpolating strictly between known poses (never extrapolate).
      const feet = game.phase === 'live' ? Math.min(game.time, renderTime + rate / 180) : renderTime;
      let left = 0;
      while (left + 2 < packets.length && packets[left + 1].time <= feet) left++;
      const start = packets[left], end = packets[left + 1];
      const progress = end.time > start.time ? clamp((feet - start.time) / (end.time - start.time), 0, 1) : 1;
      view.ai = start.ai + (end.ai - start.ai) * progress;
      view.aiZ = start.aiZ + (end.aiZ - start.aiZ) * progress;
      const ball = (view.ball = { ...game.ball });
      for (const field of ['x', 'z', 'h', 'age', 'realAge', 'ghost', 'third', 'ghostZ']) {
        const from = a.ball[field],
          to = b.ball[field];
        if (Number.isFinite(from) && Number.isFinite(to)) ball[field] = from + (to - from) * t;
      }
      // A straight chord across the tape skips the dip entirely at low packet
      // rates. Evaluate the same arc at the displayed depth, on either seat.
      if (ball.drop && !ball.combo && !ball.bounced && !ball.camping &&
          ball.duration > 0 && ball.sh != null && ball.sx != null && ball.sz * ball.tz < 0) {
        const depth = ball.tz - ball.sz;
        ball.h = tapeHeight(ball, (ball.z - ball.sz) / depth, -ball.sz / depth);
      } else if (ball.bounced && ball.carry > 0 && ball.bounceSpan > 0 && ball.airTime > 0) {
        // Both snapshots already belong to the rebound. Preserve its initial
        // forward impulse without predicting past the latest received age.
        const q = clamp((ball.age - ball.touchAge) / ball.airTime, 0, 1);
        ball.z = ball.tz + Math.sign(ball.tz) * ball.bounceSpan * bounceRatio(q, ball.carry);
      }
      let i = 0;
      while (i < game.trail.length && game.trail[i][4] > renderTime) i++;
      if (i) view.trail = game.trail.slice(i);
    }
    if (
      game.phase !== 'live' ||
      game.time < game.stagger[0] ||
      game.time - game.fall[0] < 0.65 ||
      game.time - game.dive[0] < 0.32 ||
      game.time - game.strokes[0] < 0.09 ||
      game.growth[0].push > 0.06 ||
      Math.abs(game.growth[0].sidePush || 0) > 0.06 ||
      game.time < game.growth[0].slide10
    ) {
      inputs.length = 0;
      x = game.x;
      z = game.z;
      return present(game, view, dt);
    }
    // Replay only the inputs that are likely to be in flight. The predicted
    // displacement is bounded even if the server rejects all movement.
    const length = Math.max(1, Math.hypot(dx, dz));
    const idle = dx === 0 && dz === 0;
    const speed = idle ? 0 : roomSpeed(game, dx) / length;
    const vx = dx * speed,
      vz = dz * speed;
    const from = now - clamp((game.lan.ping ?? 52) + age, 16, 145);
    const prior = inputs[inputs.length - 1];
    const turning = prior && prior.vx * vx + prior.vz * vz < 0;
    if (dt) inputs.push({ start: now - dt * 1000, end: now, vx, vz });
    while (inputs.length && (inputs[0].end <= from || inputs.length > 32)) inputs.shift();
    let targetX = game.x,
      targetZ = game.z;
    const weight = clamp((220 - age) / 110, 0, 1);
    let inFlight = false;
    for (const input of inputs) {
      if (input.vx || input.vz) inFlight = true;
      const duration = ((input.end - Math.max(input.start, from)) * weight) / 1000;
      targetX += input.vx * duration;
      targetZ += input.vz * duration;
    }
    // Old packets can still describe the sprint for one round trip. Plant
    // on release and let the first reversed stride win over stale corrections.
    // A late/stalled socket must still converge to the authoritative position.
    const hold = weight === 1 && (turning || (idle && inFlight));
    // On a brake or reversal, begin from the visible foot position. A pending
    // correction in the old direction must not overpower the new intent.
    if (hold) {
      x = local.x;
      z = local.z;
    }
    x += vx * dt * weight;
    z += vz * dt * weight;
    const correction = hold ? 0 : 1 - Math.exp(-dt * (idle ? 46 : 20));
    x += (targetX - x) * correction;
    z += (targetZ - z) * correction;
    const displacement = Math.hypot(x - game.x, z - game.z);
    const gain = displacement ? Math.min(1, (predictionLimit * weight) / displacement) : 1;
    view.x = x = clamp(game.x + (x - game.x) * gain, -7.45, 7.45);
    view.z = z = clamp(game.z + (z - game.z) * gain, 1.65, 11.4);
    return present(game, view, dt);
  }
  return { receive, sample, reset };
}
