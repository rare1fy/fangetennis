import { makeBank } from './samples';

interface Voice {
  source: AudioBufferSourceNode;
  level: GainNode;
  timer?: ReturnType<typeof setInterval>;
}

function fade(voice: Voice, t: number, target: number, seconds: number) {
  const gain = voice.level.gain;
  const from = gain.value;
  if (gain.linearRampToValueAtTime && gain.setValueAtTime) {
    gain.cancelScheduledValues?.(t);
    gain.setValueAtTime(from, t);
    gain.linearRampToValueAtTime(target, t + seconds);
  } else if (gain.setTargetAtTime) {
    gain.setTargetAtTime(target, t, seconds / 4);
  } else {
    // Some mini-game hosts expose a writable volume but no automation.
    if (voice.timer !== undefined) clearInterval(voice.timer);
    const start = Date.now();
    voice.timer = setInterval(() => {
      const progress = Math.min(1, Math.max(0, (Date.now() - start) / (seconds * 1000)));
      gain.value = from + (target - from) * progress;
      if (progress >= 1) {
        clearInterval(voice.timer);
        voice.timer = undefined;
      }
    }, 20);
  }
}

// Match clears its effects bus on entering the court. Keep a separate
// gain so this loop can finish fading under the entry sound.
export function makeMusic(ctx: AudioContext) {
  const bank = makeBank(ctx);
  let current: Voice | undefined;
  let pendingStop: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    if (pendingStop !== undefined) clearTimeout(pendingStop);
    pendingStop = undefined;
    if (!current) return;
    const voice = current;
    current = undefined;
    if (voice.timer !== undefined) clearInterval(voice.timer);
    voice.source.stop(ctx.currentTime);
  }

  function setLobby(home: boolean) {
    if (!home) {
      if (!current || pendingStop !== undefined) return;
      fade(current, ctx.currentTime, 0, 0.42);
      // A scheduled AudioBufferSource.stop cannot be cancelled. Keep the
      // loop phase if the player returns before the transition is complete.
      pendingStop = setTimeout(stop, 450);
      return;
    }
    if (current) {
      if (pendingStop !== undefined) {
        clearTimeout(pendingStop);
        pendingStop = undefined;
        fade(current, ctx.currentTime, 0.23, 0.28);
      }
      return;
    }
    const buffer = bank('lobby');
    if (!buffer) return;
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    const voice: Voice = { source, level };
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = 0;
    source.connect(level);
    level.connect(ctx.destination);
    source.onended = () => {
      if (current === voice) {
        current = undefined;
        if (pendingStop !== undefined) clearTimeout(pendingStop);
        pendingStop = undefined;
      }
      if (voice.timer !== undefined) clearInterval(voice.timer);
      source.disconnect?.();
      level.disconnect?.();
    };
    source.start(ctx.currentTime);
    current = voice;
    fade(voice, ctx.currentTime, 0.23, 0.28);
  }

  return { setLobby, stop };
}
