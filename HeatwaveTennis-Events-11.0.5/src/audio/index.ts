import { mini } from '../platform/mini';
import { preloadSamples } from './samples';
import { makeMusic, type MusicTrack } from './music';
import { makeCourtAudio } from './stage';

type Stage = ReturnType<typeof makeCourtAudio>;

export type { MusicTrack };

export function createAudio() {
  let context: AudioContext | undefined;
  let stage: Stage | undefined;
  let music: ReturnType<typeof makeMusic> | undefined;
  let effects = true,
    bgm = true;
  let track: MusicTrack | null = null;
  let muffled = false;
  let active = true,
    enabled = true,
    loaded = false;

  function applyMusic() {
    if (!active || !enabled) return;
    music?.setTrack(bgm ? track : null, muffled);
  }

  preloadSamples().then(() => {
    applyMusic();
  });

  function unlock(home?: boolean) {
    if (home === true) {
      track = 'lobby';
      muffled = false;
    } else if (home === false && track === 'lobby') {
      track = null;
      muffled = false;
    }
    if (!active || !enabled) return;
    try {
      if (!context) {
        if (mini) context = mini.createWebAudioContext?.();
        else {
          const host = window as Window & {
            webkitAudioContext?: typeof AudioContext;
          };
          const Audio = globalThis.AudioContext || host.webkitAudioContext;
          if (Audio) context = new Audio({ latencyHint: 'interactive' });
        }
      }
      if (!context) return;
      stage ??= makeCourtAudio(context);
      music ??= makeMusic(context);
      if (context.state === 'suspended') context.resume?.()?.catch?.(() => {});
      music.setTrack(bgm ? track : null, muffled);
      if (!loaded) {
        loaded = true;
        if (track === 'lobby' && effects) stage.cue('load');
      }
    } catch {
      /* The host can defer audio until a later user gesture. */
    }
  }

  function sync() {
    if (!active || !enabled) {
      stage?.clear();
      music?.stop();
      context?.suspend?.()?.catch?.(() => {});
    } else if (context) {
      context.resume?.()?.catch?.(() => {});
      stage?.enable();
      music?.setTrack(bgm ? track : null, muffled);
    }
  }

  return {
    unlock,
    setMusic(next: MusicTrack | null, paused = false) {
      track = next;
      muffled = paused;
      applyMusic();
    },
    setLobby(value: boolean) {
      track = value ? 'lobby' : null;
      muffled = false;
      applyMusic();
    },
    setChannels(fx: boolean, musicOn: boolean) {
      effects = fx;
      bgm = musicOn;
      if (!effects) stage?.clear();
      enabled = fx || musicOn;
      if (enabled && !context && loaded) unlock();
      sync();
    },
    setEnabled(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      if (enabled) unlock();
      sync();
    },
    setActive(value: boolean) {
      if (active === value) return;
      active = value;
      sync();
    },
    clear() {
      stage?.clear();
    },
    enable() {
      if (active && enabled && effects) stage?.enable();
    },
    cue(...args: Parameters<Stage['cue']>) {
      if (active && enabled && effects) {
        stage?.cue(...args);
        const name = args[0];
        if (bgm && track && track !== 'lobby') {
          if (name === 'point') music?.duck(0.72, 0.14, 0.24);
          else if (name === 'flow' || name === 'ignite') music?.duck(0.74, 0.12, 0.22);
        }
      }
    },
    strike(...args: Parameters<Stage['strike']>) {
      if (active && enabled && effects) {
        stage?.strike(...args);
        const [power, , hold] = args;
        if (bgm && track && track !== 'lobby') {
          if (power >= 4) music?.duck(0.58, Math.max(0.18, (hold || 0) + 0.14), 0.28);
          else if (power === 3) music?.duck(0.78, 0.08, 0.18);
        }
      }
    },
    bounce(...args: Parameters<Stage['bounce']>) {
      if (active && enabled && effects) stage?.bounce(...args);
    },
    dispose() {
      stage?.clear();
      music?.stop();
      music = undefined;
      context?.close?.()?.catch?.(() => {});
      stage = undefined;
      context = undefined;
      active = false;
    },
  };
}

export type GameAudio = ReturnType<typeof createAudio>;
