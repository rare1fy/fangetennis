import { clamp } from '../core/data';
import { roomSpeed } from '../core/movement';
import type { Match } from '../core/match';
import type { Ball } from '../core/types';

interface Snapshot {
  frame: number;
  at: number;
  time: number;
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

// The room ticks at 60 Hz and sends snapshots roughly every other tick.
// Both entry points take the same monotonic clock in milliseconds.
export function createPrediction() {
  const packets: Snapshot[] = [];
  const inputs: Input[] = [];
  let owner: Match,
    last: Snapshot,
    renderTime = 0,
    previous = -1;
  let x = 0,
    z = 0;

  function reset() {
    packets.length = inputs.length = 0;
    owner = last = undefined;
    previous = -1;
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
      reset();
      owner = game;
      x = game.x;
      z = game.z;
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
    if (game.phase !== 'live' || age >= 250 || game.hitstop > 0) {
      x = game.x;
      z = game.z;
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
      const catchUp = clamp((game.time - renderTime - 0.05) * 8, -0.14, 0.65);
      renderTime = Math.min(game.time, Math.max(packets[0].time, renderTime + dt * (1 + catchUp)));
      while (packets.length > 2 && packets[1].time <= renderTime) packets.shift();
      const [a, b] = packets;
      const t = b.time > a.time ? clamp((renderTime - a.time) / (b.time - a.time), 0, 1) : 1;
      view.time = renderTime;
      view.ai = a.ai + (b.ai - a.ai) * t;
      view.aiZ = a.aiZ + (b.aiZ - a.aiZ) * t;
      const ball = (view.ball = { ...game.ball });
      for (const field of ['x', 'z', 'h', 'age', 'realAge', 'ghost', 'third', 'ghostZ']) {
        const from = a.ball[field],
          to = b.ball[field];
        if (Number.isFinite(from) && Number.isFinite(to)) ball[field] = from + (to - from) * t;
      }
      let i = 0;
      while (i < game.trail.length && game.trail[i][4] > renderTime) i++;
      if (i) view.trail = game.trail.slice(i);
    }
    if (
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
      return view;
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
    x += vx * dt * weight;
    z += vz * dt * weight;
    // Old packets can still describe the sprint for one round trip. Plant
    // on release and let the first reversed stride win over stale corrections.
    // A late/stalled socket must still converge to the authoritative position.
    const hold = weight === 1 && (turning || (idle && inFlight));
    const correction = hold ? 0 : 1 - Math.exp(-dt * (idle ? 46 : 20));
    x += (targetX - x) * correction;
    z += (targetZ - z) * correction;
    const displacement = Math.hypot(x - game.x, z - game.z);
    const gain = displacement ? Math.min(1, (0.88 * weight) / displacement) : 1;
    view.x = x = clamp(game.x + (x - game.x) * gain, -7.45, 7.45);
    view.z = z = clamp(game.z + (z - game.z) * gain, 1.65, 11.4);
    return view;
  }
  return { receive, sample, reset };
}
