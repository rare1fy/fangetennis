import { mini } from '../platform/mini';
import { preloadSamples } from './samples';
import { makeMusic } from './music';
import { makeCourtAudio } from './stage';

type Stage = ReturnType<typeof makeCourtAudio>;

export function createAudio() {
  let context: AudioContext | undefined;
  let stage: Stage | undefined;
  let music: ReturnType<typeof makeMusic> | undefined;
  let lobby = false;
  let active = true,
    enabled = true,
    loaded = false;
  preloadSamples().then(() => {
    if (active && enabled) music?.setLobby(lobby);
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
      music.setLobby(lobby);
      if (!loaded) {
        loaded = true;
        if (home) stage.cue('load');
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
      music?.setLobby(lobby);
    }
  }

  return {
    unlock,
    setLobby(value: boolean) {
      lobby = value;
      if (active && enabled) music?.setLobby(value);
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
      if (active && enabled) stage?.enable();
    },
    cue(...args: Parameters<Stage['cue']>) {
      if (active && enabled) stage?.cue(...args);
    },
    strike(...args: Parameters<Stage['strike']>) {
      if (active && enabled) stage?.strike(...args);
    },
    bounce(...args: Parameters<Stage['bounce']>) {
      if (active && enabled) stage?.bounce(...args);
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
