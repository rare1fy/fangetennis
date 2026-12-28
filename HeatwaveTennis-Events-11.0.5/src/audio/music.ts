import { makeBank, type MusicName } from './samples';

export type MusicTrack = MusicName;

interface Voice {
  track: MusicTrack;
  source: AudioBufferSourceNode;
  level: GainNode;
  targetLevel: number;
  timer?: ReturnType<typeof setInterval>;
  stopTimer?: ReturnType<typeof setTimeout>;
  stopping: boolean;
}

// Calibrated against the mastered RMS (-14.2 / -13.6 / -13.2 dBFS) so BGM
// stays energetic while leaving clean headroom for racket strikes & voices.
const TRACK_GAIN: Record<MusicTrack, number> = {
  lobby: 0.19,
  battle: 0.175,
  climax: 0.195,
};
const PAUSE_SCALE = 0.42;
const FULL_CUTOFF = 11500;
const PAUSE_CUTOFF = 920;

function rampGain(
  gain: AudioParam,
  t: number,
  target: number,
  seconds: number,
  host: { timer?: ReturnType<typeof setInterval> },
) {
  const from = gain.value;
  if (gain.linearRampToValueAtTime && gain.setValueAtTime) {
    gain.cancelScheduledValues?.(t);
    gain.setValueAtTime(from, t);
    gain.linearRampToValueAtTime(target, t + seconds);
  } else if (gain.setTargetAtTime) {
    gain.setTargetAtTime(target, t, seconds / 4);
  } else {
    // Some mini-game hosts expose a writable volume but no automation.
    if (host.timer !== undefined) clearInterval(host.timer);
    if (seconds <= 0) {
      gain.value = target;
      return;
    }
    const start = Date.now();
    host.timer = setInterval(() => {
      const progress = Math.min(1, Math.max(0, (Date.now() - start) / (seconds * 1000)));
      gain.value = from + (target - from) * progress;
      if (progress >= 1) {
        clearInterval(host.timer);
        host.timer = undefined;
      }
    }, 20);
  }
}

// Match clears its effects bus on entering the court. Keep a separate music bus
// (connected via GainNode directly to destination) so crossfades, pause muffle,
// and brief hit ducking never interfere with the court effects compressor.
export function makeMusic(ctx: AudioContext) {
  const bank = makeBank(ctx);
  const voices = new Set<Voice>();
  let active: Voice | undefined;
  let muffled = false;

  const bus = ctx.createGain();
  bus.gain.value = 1;
  const filter = ctx.createBiquadFilter?.();
  if (filter) {
    filter.type = 'lowpass';
    filter.frequency.value = FULL_CUTOFF;
    filter.Q.value = 0.7;
    filter.connect(bus);
  }
  bus.connect(ctx.destination);
  const input: AudioNode = filter ?? bus;

  function killVoice(voice: Voice) {
    if (voice.stopTimer !== undefined) {
      clearTimeout(voice.stopTimer);
      voice.stopTimer = undefined;
    }
    if (voice.timer !== undefined) {
      clearInterval(voice.timer);
      voice.timer = undefined;
    }
    voices.delete(voice);
    if (active === voice) active = undefined;
    try {
      voice.source.stop(ctx.currentTime);
    } catch {
      /* already stopped */
    }
  }

  function fadeOutVoice(voice: Voice, seconds: number) {
    if (voice.stopping) return;
    voice.stopping = true;
    voice.targetLevel = 0;
    rampGain(voice.level.gain, ctx.currentTime, 0, seconds, voice);
    // A scheduled AudioBufferSource.stop cannot be cancelled. Keep the
    // loop phase if the player returns before the transition is complete.
    voice.stopTimer = setTimeout(() => killVoice(voice), Math.round(seconds * 1000) + 30);
  }

  function applyFilter(paused: boolean) {
    if (!filter) return;
    const freq = filter.frequency;
    const t = ctx.currentTime;
    const target = paused ? PAUSE_CUTOFF : FULL_CUTOFF;
    if (freq.setTargetAtTime) {
      freq.cancelScheduledValues?.(t);
      freq.setTargetAtTime(target, t, paused ? 0.05 : 0.06);
    } else {
      freq.value = target;
    }
  }

  function targetGain(track: MusicTrack, paused: boolean) {
    return TRACK_GAIN[track] * (paused ? PAUSE_SCALE : 1);
  }

  function stop() {
    for (const voice of [...voices]) killVoice(voice);
    active = undefined;
    muffled = false;
    if (filter) {
      filter.frequency.cancelScheduledValues?.(ctx.currentTime);
      filter.frequency.value = FULL_CUTOFF;
    }
    bus.gain.cancelScheduledValues?.(ctx.currentTime);
    bus.gain.value = 1;
  }

  function setTrack(track: MusicTrack | null, paused = false) {
    if (!track) {
      if (muffled) {
        muffled = false;
        applyFilter(false);
      }
      if (active && !active.stopping) fadeOutVoice(active, 0.42);
      return;
    }

    if (muffled !== paused) {
      muffled = paused;
      applyFilter(paused);
    }

    if (active && active.track === track) {
      if (active.stopTimer !== undefined) {
        clearTimeout(active.stopTimer);
        active.stopTimer = undefined;
      }
      const resuming = active.stopping;
      active.stopping = false;
      const desired = targetGain(track, paused);
      if (resuming || active.targetLevel !== desired) {
        active.targetLevel = desired;
        rampGain(active.level.gain, ctx.currentTime, desired, resuming ? 0.28 : 0.18, active);
      }
      return;
    }

    const buffer = bank(track);
    if (!buffer) return;

    const switching = !!active;
    const outTime = switching && active?.track !== 'lobby' && track !== 'lobby' ? 0.62 : 0.36;
    const inTime = switching && active?.track !== 'lobby' && track !== 'lobby' ? 0.55 : 0.28;
    if (active) fadeOutVoice(active, outTime);

    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    const desired = targetGain(track, paused);
    const voice: Voice = { track, source, level, targetLevel: desired, stopping: false };
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level);
    level.connect(input);
    source.onended = () => {
      voices.delete(voice);
      if (active === voice) active = undefined;
      if (voice.stopTimer !== undefined) {
        clearTimeout(voice.stopTimer);
        voice.stopTimer = undefined;
      }
      if (voice.timer !== undefined) {
        clearInterval(voice.timer);
        voice.timer = undefined;
      }
      source.disconnect?.();
      level.disconnect?.();
    };
    source.start(ctx.currentTime);
    voices.add(voice);
    active = voice;
    rampGain(level.gain, ctx.currentTime, desired, inTime, voice);
  }

  function duck(scale = 0.72, hold = 0.12, release = 0.22) {
    if (!active || active.stopping || muffled) return;
    const gain = bus.gain;
    if (!gain.setValueAtTime || !gain.linearRampToValueAtTime) return;
    const t = ctx.currentTime;
    const dip = Math.max(0.35, Math.min(1, scale));
    gain.cancelScheduledValues?.(t);
    gain.setValueAtTime(Math.min(gain.value, 1), t);
    gain.linearRampToValueAtTime(dip, t + 0.018);
    gain.setValueAtTime(dip, t + 0.018 + hold);
    gain.linearRampToValueAtTime(1, t + 0.018 + hold + release);
  }

  function setLobby(home: boolean) {
    setTrack(home ? 'lobby' : null, false);
  }

  return { setTrack, setLobby, duck, stop };
}
