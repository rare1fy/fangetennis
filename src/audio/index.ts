import { mini } from '../platform/mini';
import { preloadSamples } from './samples';
import { makeMusic } from './music';
import { makeCourtAudio } from './stage';

type Stage = ReturnType<typeof makeCourtAudio>;

export function createAudio() {
  let context: AudioContext | undefined;
  let stage: Stage | undefined;
  let music: ReturnType<typeof makeMusic> | undefined;
  let effects = true,
    bgm = true;
  let lobby = false;
  let active = true,
    enabled = true,
    loaded = false;
  preloadSamples().then(() => {
    if (active && enabled) music?.setLobby(lobby && bgm);
  });

  function unlock(home = lobby) {
    lobby = home;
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
      music.setLobby(lobby && bgm);
      if (!loaded) {
        loaded = true;
        if (home && effects) stage.cue('load');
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
      music?.setLobby(lobby && bgm);
    }
  }

  return {
    unlock,
    setLobby(value: boolean) {
      lobby = value;
      if (active && enabled) music?.setLobby(value && bgm);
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
      if (active && enabled && effects) stage?.cue(...args);
    },
    strike(...args: Parameters<Stage['strike']>) {
      if (active && enabled && effects) stage?.strike(...args);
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
