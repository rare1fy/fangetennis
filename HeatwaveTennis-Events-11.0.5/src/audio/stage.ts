import { makeBank, type SampleName } from './samples';

export interface Shot {
  x?: number;
  tx?: number;
  tz?: number;
  to?: number;
  blade?: boolean;
  lift?: boolean;
  pass?: boolean;
  speed?: number;
  volleyId?: number;
  finisher?: number;
  element?: number;
  mix?: number;
  combo?: string | boolean;
  reflected?: boolean;
  united?: boolean;
  knock?: number;
  drop?: boolean;
  secondBounce?: boolean;
}

export function makeCourtAudio(ctx: AudioContext) {
  const sample = makeBank(ctx);
  const active = new Set<AudioScheduledSourceNode>();
  const mix = ctx.createGain();
  const limit = ctx.createDynamicsCompressor?.();
  if (limit) {
    limit.threshold.value = -5;
    limit.knee.value = 5;
    limit.ratio.value = 9;
    limit.attack.value = 0.002;
    limit.release.value = 0.09;
    mix.connect(limit);
    limit.connect(ctx.destination);
  } else {
    mix.connect(ctx.destination);
  }
  // Two short reflections off opposite sides of the stands. The return
  // is low-passed and never fed back into the send. No synthetic pitch layer.
  function reflection(time: number, level: number, side: number) {
    if (!ctx.createDelay || !ctx.createBiquadFilter) return;
    const delay = ctx.createDelay(0.2),
      low = ctx.createBiquadFilter(),
      send = ctx.createGain();
    delay.delayTime.value = time;
    low.type = 'lowpass';
    low.frequency.value = 3150;
    low.Q.value = 0.38;
    send.gain.value = level;
    delay.connect(low);
    low.connect(send);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      send.connect(pan);
      pan.connect(mix);
    } else send.connect(mix);
    return delay;
  }
  const walls = [reflection(0.042, 0.108, -0.65), reflection(0.076, 0.079, 0.71)];
  let serial = 0,
    bounceIndex = 0,
    lastCue = -5,
    lastHit = -5;
  function track(src: AudioScheduledSourceNode, start: number, nodes: AudioNode[]) {
    src.onended = () => {
      active.delete(src);
      src.disconnect?.();
      for (const node of nodes) node.disconnect?.();
    };
    src.start(start);
    active.add(src);
  }
  function volume(target: number, duration: number) {
    const t = ctx.currentTime;
    mix.gain.cancelScheduledValues?.(t);
    if (mix.gain.setTargetAtTime) mix.gain.setTargetAtTime(target, t, duration);
    else mix.gain.value = target;
  }
  function clear() {
    volume(0, 0.003);
    for (const src of active) {
      try {
        src.stop(ctx.currentTime + 0.013);
      } catch {
        /* already ended */
      }
    }
    active.clear();
  }
  function enable() {
    volume(1, 0.004);
  }

  function play(name: SampleName, level: number, speed = 1, delay = 0, pan = 0) {
    const buffer = sample(name);
    if (!buffer) return;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = speed;
    gain.gain.value = level;
    src.connect(gain);
    if (
      name.startsWith('hit') ||
      name.startsWith('bounce') ||
      name === 'serve' ||
      name === 'body' ||
      name === 'whistle'
    ) {
      for (const wall of walls) if (wall) gain.connect(wall);
    }
    const nodes: AudioNode[] = [gain];
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.45, Math.min(0.45, pan));
      gain.connect(panner);
      panner.connect(mix);
      nodes.push(panner);
    } else gain.connect(mix);
    track(src, ctx.currentTime + delay, nodes);
  }

  // Small differences between consecutive performances without consuming
  // any randomness from the match or mapping rally length to a musical scale.
  function variation(depth = 0.018) {
    return 1 + Math.sin(++serial * 2.4) * depth;
  }

  const elements = ['ember', 'arc', 'glass', 'wind', 'mist', 'star'] as const;
  function element(id: number | undefined, delay: number, gain: number, pan: number) {
    if (id == null || !elements[id]) return;
    play(elements[id], gain, variation(), delay, pan);
  }

  // The string attack and Sound contact are pre-mixed so the two perspectives
  // each need just one source and never drift apart during a rally.
  const hits = [
    ['hit0', 'hit2', 'hit4'],
    ['hit1', 'hit3', 'hit5'],
  ] as const;
  const take = [0, 0];
  const bounces = ['bounce0', 'bounce1', 'bounce2'] as const;
  function strike(power: number, rally: number, hold: number, p: Shot) {
    const pan = (p.x ?? 0) * 0.06;
    const far = Number(p.to === 0);
    const amp = (far ? 0.73 : 1) * (1 + 0.004 * Math.min(rally, 8));
    const contact = power === 0 ? 'serve' : power === 4 ? 'body' : hits[far][take[far]++ % 3];
    // The ultimate draws back during hitstop. A perfect return freezes
    // directly on contact instead. Online hold is the remaining wind-up.
    const release = power === 4 ? Math.max(0, hold) : 0;
    lastHit = ctx.currentTime + release;
    if (release > 0.035) play('air', 0.13 * amp, 0.84, 0, pan);
    const pitch = p.lift ? 0.946 : p.pass ? 1.048 : power === 3 ? 1.026 : 1;
    play(contact, [0.93, 0.71, 0.79, 0.91, 1][power] * amp, variation(0.027) * pitch, release, pan);
    if (power === 2 || power === 3) play('air', 0.075 * amp, variation(0.046), 0.012, pan);
    if (p.blade && power !== 4) {
      play('dash', 0.1 * amp, variation(), 0.025, -pan);
      element(p.volleyId, 0.046, 0.12, pan);
    }
    if (power === 3) {
      play('perfect', 0.122 * amp, variation(), 0.053, pan);
      play('body', 0.115 * amp, variation(0.032) * 1.17, 0, pan);
    }
    if (power === 4) {
      const delay = release + 0.024;
      element((p.finisher ?? -1) >= 0 ? p.finisher : p.element, delay, 0.225, pan);
      if (p.reflected) element(5, delay + 0.072, 0.11, -pan);
      if (p.united && (p.mix ?? -1) >= 0) element(p.mix, delay + 0.08, 0.12, -pan);
    } else if (p.combo) element(p.mix, 0.058, 0.1, pan);
    else if (power === 2 && p.element === 0) play('ember', 0.07, variation(), 0.036, pan);
    if (p.knock) play('shoe', p.knock > 0.48 ? 0.1 : 0.064, variation(0.045), release + 0.061, pan);
  }

  function bounce(p: Shot) {
    const gain = ((p.tz ?? 0) < 0 ? 0.25 : 0.36) * (p.drop ? 0.72 : 1) * (p.secondBounce ? 0.55 : 1);
    const i = bounceIndex++ % bounces.length;
    play(bounces[i], gain * [1, 0.76, 1.08][i], variation(), 0, (p.tx ?? 0) * 0.06);
    if (!p.secondBounce && (p.finisher ?? -1) >= 0) element(p.element, 0.026, 0.09, (p.tx ?? 0) * 0.045);
  }

  let lastPlant = -5;
  const lastStep = [-5, -5],
    foot = [0, 1];
  function cue(name: string, n = 0) {
    const now = ctx.currentTime;
    const duck = now - lastHit < 0.13 ? 0.34 : 1;
    switch (name) {
      case 'load':
        play('pick', 0.125);
        break;
      case 'tap':
        if (now - lastCue < 0.07) return;
        lastCue = now;
        play('tap', 0.245, variation(0.03));
        break;
      case 'pick':
        play('key', 0.205, variation());
        play('pick', 0.152, variation(0.04), 0.009);
        break;
      case 'entry':
        play('entry', 0.26);
        play('stands', 0.11, 1.13, 0.06);
        break;
      case 'count':
        play('count', 0.26, variation());
        break;
      case 'serve':
        play('whistle', 0.067);
        break;
      case 'serveSwing':
        play('air', n ? 0.134 : 0.096, variation(0.045));
        break;
      case 'pause':
        play('pick', 0.145);
        break;
      case 'resume':
        play('key', 0.21);
        break;
      case 'heat':
        play('stands', 0.155, variation());
        break;
      case 'rush':
        play('dash', 0.1, variation());
        break;
      case 'point':
        play('point', n ? 0.125 : 0.27, variation(), 0, n ? 0.25 : -0.15);
        if (!n) play('stands', 0.108, variation(0.068), 0.064);
        break;
      case 'win':
        play('win', n ? 0.265 : 0.35);
        play('stands', n ? .146 : 0.225, 1, 0.21);
        // One short call per match, after the impact and before the star flourish.
        if(n) play(n===4?'sayIsland':n===3?'sayStar':n===2?'sayGame':'sayWin',.65,1,.255);
        break;
      case 'loss':
        play('loss', n ? .24:.31);
        if(n)play(n===2?'sayClose':'sayLoss',.56,1,.34);
        break;
      case 'plant':
        if (now - lastPlant < 0.24) return;
        lastPlant = now;
        play('shoe', 0.115 * duck, 1.14 * variation(0.036), 0, n * 0.06);
        break;
      case 'step':
      case 'farStep': {
        const side = Number(name === 'farStep');
        if (now - lastStep[side] < 0.1) return;
        lastStep[side] = now;
        play(
          foot[side]++ % 2 ? 'step0' : 'step1',
          (side ? 0.068 : 0.121) * duck,
          variation(0.043),
          0,
          n * 0.06,
        );
        break;
      }
      case 'dive':
        play('dash', 0.12, 0.96, 0, n * 0.051);
        break;
      case 'land':
        play('land', 0.19, 1, 0, n * 0.051);
        break;
      case 'down':
        play('land', 0.28, 0.95, 0, n * 0.051);
        break;
      case 'ready':
        play('ready', 0.14, variation());
        break;
      case 'upgrade':
        play('point', 0.235);
        break;
      case 'peel':
        play('tap', 0.12, variation());
        break;
      case 'slip':
        play('shoe', 0.135);
        play('fall', 0.24, 1, 0.17);
        break;
      case 'mentor':
        play('point', 0.15);
        break;
      case 'flow':
        play('perfect', 0.135);
        play('stands', 0.086, 1, 0.06);
        break;
      case 'flowBeat':
        play(n % 2 ? 'perfect' : 'drum', 0.048 * duck, variation());
        break;
      case 'beat':
        play(n % 4 ? 'drum' : 'count', 0.046 * duck, variation());
        break;
      case 'accent':
        play('count', 0.061 * duck, variation(), 0.035);
        break;
      case 'ignite':
        play('drum', 0.145);
        play('entry', 0.12, 1, 0.028);
        break;
      case 'skate':
        play('shoe', 0.136, variation());
        play('glass', 0.091, 1, 0.036);
        break;
      case 'boost':
        play('arc', 0.115, variation());
        break;
      case 'lock':
        play('key', 0.185);
        break;
      case 'decoy':
        play('mist', 0.1, variation());
        break;
      case 'target':
        play('perfect', 0.124);
        break;
      case 'reveal':
        play(n === 0 ? 'ember' : 'mist', 0.105, variation());
        break;
      case 'trim':
        play('pick', 0.105, variation());
        break;
      case 'breakTile':
        // Allow the underlying bounce to lead, and leave space for a volley.
        play('breakTile', 0.19 * duck, variation(0.032), 0.014, n * 0.057);
        break;
      case 'gem':
        play('gem', 0.25 * duck, variation(), 0, n * 0.057);
        break;
      case 'net':
        play('net', 0.32, variation());
        break;
      case 'lightning':
        play('arc', 0.205, 0.95);
        break;
      case 'frost':
        play('glass', 0.118, n ? 1.07 : 0.99);
        break;
      case 'crack':
        play('glass', 0.156, 0.91);
        break;
      case 'shatter':
        play('glass', 0.155, 1.04);
        play('glass', 0.075, 0.87, 0.07);
        break;
      case 'save':
        play('star', 0.118, 1, 0.058);
        break;
    }
  }

  return { strike, bounce, cue, clear, enable };
}
