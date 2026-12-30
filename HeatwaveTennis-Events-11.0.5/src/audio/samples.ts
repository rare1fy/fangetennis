import { mini } from '../platform/mini';
import { loadPack, readPackBytes } from '../platform/stream';
import { decodeLoop } from './ima';
import lobby from '../assets/sounds/lobby.wav';
import battle from '../assets/sounds/battle.wav';
import climax from '../assets/sounds/climax.wav';
import air from '../assets/sounds/air.wav';
import arc from '../assets/sounds/arc.wav';
import body from '../assets/sounds/body.wav';
import breakTile from '../assets/sounds/breakTile.wav';
import gem from '../assets/sounds/gem.wav';
import bounce0 from '../assets/sounds/bounce0.wav';
import bounce1 from '../assets/sounds/bounce1.wav';
import bounce2 from '../assets/sounds/bounce2.wav';
import count from '../assets/sounds/count.wav';
import dash from '../assets/sounds/dash.wav';
import drum from '../assets/sounds/drum.wav';
import ember from '../assets/sounds/ember.wav';
import entry from '../assets/sounds/entry.wav';
import fall from '../assets/sounds/fall.wav';
import glass from '../assets/sounds/glass.wav';
import hit0 from '../assets/sounds/hit0.wav';
import hit1 from '../assets/sounds/hit1.wav';
import hit2 from '../assets/sounds/hit2.wav';
import hit3 from '../assets/sounds/hit3.wav';
import hit4 from '../assets/sounds/hit4.wav';
import hit5 from '../assets/sounds/hit5.wav';
import key from '../assets/sounds/key.wav';
import land from '../assets/sounds/land.wav';
import loss from '../assets/sounds/loss.wav';
import mist from '../assets/sounds/mist.wav';
import net from '../assets/sounds/net.wav';
import perfect from '../assets/sounds/perfect.wav';
import pick from '../assets/sounds/pick.wav';
import point from '../assets/sounds/point.wav';
import ready from '../assets/sounds/ready.wav';
import serve from '../assets/sounds/serve.wav';
import shoe from '../assets/sounds/shoe.wav';
import stands from '../assets/sounds/stands.wav';
import star from '../assets/sounds/star.wav';
import step0 from '../assets/sounds/step0.wav';
import step1 from '../assets/sounds/step1.wav';
import tap from '../assets/sounds/tap.wav';
import whistle from '../assets/sounds/whistle.wav';
import win from '../assets/sounds/win.wav';
import wind from '../assets/sounds/wind.wav';

import sayWin from '../assets/sounds/sayWin.wav';
import sayGame from '../assets/sounds/sayGame.wav';
import sayStar from '../assets/sounds/sayStar.wav';
import sayIsland from '../assets/sounds/sayIsland.wav';
import sayClose from '../assets/sounds/sayClose.wav';
import sayLoss from '../assets/sounds/sayLoss.wav';
const sources = {
  sayWin,
  sayGame,
  sayStar,
  sayIsland,
  sayClose,
  sayLoss,
  air,
  arc,
  body,
  breakTile,
  gem,
  bounce0,
  bounce1,
  bounce2,
  count,
  dash,
  drum,
  ember,
  entry,
  fall,
  glass,
  hit0,
  hit1,
  hit2,
  hit3,
  hit4,
  hit5,
  key,
  land,
  loss,
  mist,
  net,
  perfect,
  pick,
  point,
  ready,
  serve,
  shoe,
  stands,
  star,
  step0,
  step1,
  tap,
  whistle,
  win,
  wind,
};
export type SampleName = keyof typeof sources;
export const sampleNames = Object.keys(sources) as SampleName[];
const musicSources = { lobby, battle, climax };
export type MusicName = keyof typeof musicSources;
export const musicNames = Object.keys(musicSources) as MusicName[];
const musicSet = new Set<string>(musicNames);
const clips: Record<string, Int16Array> = {};

function pcm(file: ArrayBuffer, name: string) {
  if (musicSet.has(name)) {
    clips[name] = decodeLoop(file);
    return;
  }
  const h = new DataView(file);
  if (
    h.getUint16(20, true) !== 1 ||
    h.getUint16(22, true) !== 1 ||
    h.getUint32(24, true) !== 24000 ||
    h.getUint16(34, true) !== 16 ||
    h.getUint32(36, false) !== 0x64617461 ||
    h.getUint32(40, true) + 44 !== file.byteLength
  ) {
    throw new Error('Expected mono 24 kHz PCM16 WAV: ' + name);
  }
  clips[name] = new Int16Array(file, 44);
}

function inlineWav(url: string) {
  const raw = url.slice(url.indexOf(',') + 1);
  if (mini?.base64ToArrayBuffer) return mini.base64ToArrayBuffer(raw);
  if (typeof atob === 'undefined') {
    // Older hosts can lack both the native converter and the browser API.
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const text = raw.replace(/=+$/, '');
    const out = new Uint8Array(Math.floor((text.length * 3) / 4));
    let bits = 0,
      pending = 0,
      index = 0;
    for (let i = 0; i < text.length; i++) {
      pending = (pending << 6) | alphabet.indexOf(text[i]);
      bits += 6;
      if (bits >= 8) out[index++] = (pending >>> (bits -= 8)) & 255;
    }
    return out.buffer;
  }
  const bytes = atob(raw);
  const data = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
  return data.buffer;
}

let loaded: Promise<unknown> | undefined;
export function preloadSamples() {
  if (loaded) return loaded;
  const pending: Promise<void>[] = [];
  const packedMusic: MusicName[] = [];
  for (const [name, url] of Object.entries({ ...sources, ...musicSources })) {
    if (url.startsWith('data:')) {
      pcm(inlineWav(url), name);
    } else if (mini && url.startsWith('music:')) {
      packedMusic.push(name as MusicName);
    } else if (!mini) {
      // Vite's dev server and the online asset pack expose audio files by URL.
      // Single-file web builds inline all clips as data URLs.
      pending.push(
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((bytes) => pcm(bytes, name))
          .catch((err) => console.warn('无法加载音效 ' + name, err)),
      );
    }
  }
  if (packedMusic.length) {
    pending.push(
      loadPack('club')
        .then(async () => {
          const table = (globalThis as typeof globalThis & { __tennisMusic?: Record<string, string> })
            .__tennisMusic;
          await Promise.all(
            packedMusic.map(async (name) => {
              const raw = table?.[name];
              if (raw) pcm(raw.startsWith('data:') ? inlineWav(raw) : await readPackBytes(raw), name);
            }),
          );
        })
        .catch((err) => console.warn('无法加载背景音乐分包', err)),
    );
  }
  loaded = Promise.all(pending);
  return loaded;
}

export function makeBank(ctx: AudioContext) {
  const buffers = new Map<SampleName | MusicName, AudioBuffer>();
  return (name: SampleName | MusicName) => {
    const cached = buffers.get(name);
    if (cached) return cached;
    const samples = clips[name];
    if (!samples) return;
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    buffers.set(name, buffer);
    return buffer;
  };
}
