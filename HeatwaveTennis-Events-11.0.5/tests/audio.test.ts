import { makeMusic } from '../src/audio/music';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import { makeBank, musicNames, preloadSamples, sampleNames, type MusicName } from '../src/audio/samples';
import { createAudio } from '../src/audio';
import { decodeLoop } from '../src/audio/ima';
import { makeCourtAudio } from '../src/audio/stage';
import { Match } from '../src/core/match';
import type { AudioBus } from '../src/core/types';

const folder = resolve('src/assets/sounds');

function mockSamples() {
  vi.stubGlobal('fetch', async (url: string) => {
    const data = readFileSync(resolve(folder, basename(url.split('?')[0])));
    return { arrayBuffer: async () => Uint8Array.from(data).buffer };
  });
}

it('ships distinct mono PCM takes with immediate court and menu attacks', () => {
  const musicFiles = new Set(musicNames.map((s) => s + '.wav'));
  const files = readdirSync(folder)
    .filter((s) => s.endsWith('.wav') && !musicFiles.has(s))
    .sort();
  expect(files).toEqual(sampleNames.map((s) => s + '.wav').sort());
  const samples = new Set<string>();
  for (const file of files) {
    const raw = readFileSync(resolve(folder, file));
    expect(raw.toString('ascii', 0, 4)).toBe('RIFF');
    expect(raw.readUInt16LE(20)).toBe(1);
    expect(raw.readUInt16LE(22)).toBe(1);
    expect(raw.readUInt32LE(24)).toBe(24000);
    expect(raw.readUInt16LE(34)).toBe(16);
    expect(raw.toString('ascii', 36, 40)).toBe('data');
    expect(raw.readUInt32LE(40)).toBe(raw.length - 44);
    const pcm = new Int16Array(raw.buffer, raw.byteOffset + 44, (raw.length - 44) / 2);
    const peak = pcm.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    expect(peak, file).toBeGreaterThan(10000);
    expect(peak, file).toBeLessThan(29500);
    expect(Math.abs(pcm[0])).toBeLessThan(2);
    expect(Math.abs(pcm[pcm.length - 1])).toBeLessThan(2);
    if (/^(hit|bounce|serve|tap|ready|step|breakTile|gem|net|perfect)/.test(file)) {
      const attack = pcm.findIndex((v) => Math.abs(v) >= 0.1 * peak);
      expect(attack, file).toBeGreaterThanOrEqual(0);
      expect(attack / 24, file).toBeLessThan(4);
    }
    samples.add(raw.subarray(44).toString('base64'));
  }
  expect(samples.size).toEqual(files.length);
});

it('plays every take on a sample-only host and stops scheduled cues on mute', async () => {
  mockSamples();
  const voices: { at: number; buf: AudioBuffer; speed: number; gain: number }[] = [];
  const stopped = vi.fn();
  const ctx = {
    currentTime: 1,
    createBuffer: (_channels: number, size: number) => {
      const data = new Float32Array(size);
      return { length: size, getChannelData: () => data };
    },
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createBufferSource: () => ({
      buffer: null as AudioBuffer | null,
      playbackRate: { value: 1 },
      gain: 0,
      connect(target: GainNode) { this.gain = target.gain.value; },
      stop: stopped,
      start(at: number) {
        voices.push({ at, buf: this.buffer!, speed: this.playbackRate.value, gain: this.gain });
      },
    }),
  };
  const context = ctx as unknown as AudioContext;
  try {
    preloadSamples();
    const read = makeBank(context);
    await vi.waitFor(() => expect(sampleNames.every((name) => read(name))).toBe(true));
    const stage = makeCourtAudio(context);
    for (const cue of [
      'load',
      'tap',
      'pick',
      'entry',
      'count',
      'serve',
      'serveSwing',
      'pause',
      'resume',
      'heat',
      'rush',
      'point',
      'win',
      'loss',
      'step',
      'farStep',
      'dive',
      'land',
      'down',
      'ready',
      'upgrade',
      'peel',
      'slip',
      'mentor',
      'flow',
      'flowBeat',
      'beat',
      'accent',
      'ignite',
      'skate',
      'boost',
      'lock',
      'decoy',
      'target',
      'reveal',
      'trim',
      'breakTile',
      'gem',
      'net',
      'lightning',
      'frost',
      'crack',
      'shatter',
      'save',
    ]) {
      const before = voices.length;
      stage.cue(cue);
      expect(voices.length, cue).toBeGreaterThan(before);
    }
    for(const [name,index,clip] of [['win',1,'sayWin'],['win',2,'sayGame'],['win',3,'sayStar'],['win',4,'sayIsland'],['loss',1,'sayLoss'],['loss',2,'sayClose']] as const){
      const begin=voices.length;
      stage.cue(name,index);
      const takeaway=voices.at(-1)!;
      expect(voices.length-begin).toBe(name==='win'?3:2);
      expect(takeaway.buf.length).toBe(read(clip)?.length);
      expect(takeaway.at).toBeGreaterThan(ctx.currentTime+.2);
    }
    const count = voices.length;
    stage.cue('step');
    stage.cue('tap');
    expect(voices).toHaveLength(count);
    // Three close and three distant recorded shots. A normal return plays
    // one impact, preserving the attack and echo of that take alone.
    const hits = new Set<AudioBuffer>();
    let close = 0;
    for (let i = 0; i < 6; i++) {
      const start = voices.length;
      stage.strike(1, i, 0, { to: 1 - (i % 2) });
      expect(voices.length).toBe(start + 1);
      expect(voices[start].at).toBe(ctx.currentTime);
      if (!i) close = voices[start].gain;
      if (i % 2) expect(voices[start].gain).toBeLessThan(close);
      hits.add(voices[start].buf);
    }
    expect(hits.size).toBe(6);
    stage.strike(0, 0, 0, {});
    const length = (name: string) => (readFileSync(resolve(folder, name + '.wav')).length - 44) / 2;
    expect(voices.at(-1)?.buf.length).toBe(length('serve'));
    for (let element = 0; element < 6; element++) {
      const start = voices.length;
      const hold = [0.1, 0.083, 0.067, 0.055, 0.04, 0][element];
      stage.strike(4, element, hold, { finisher: element, x: 2, to: 1 });
      expect(voices[start].at).toEqual(ctx.currentTime);
      if (hold) expect(voices[start].buf.length).toBe(length('air'));
      const impact = voices[start + Number(!!hold)];
      expect(impact.buf.length).toBe(length('body'));
      expect(impact.at).toBeCloseTo(ctx.currentTime + hold, 8);
      expect(impact.gain).toBeGreaterThan(close);
      expect(voices.at(-1)?.at).toBeGreaterThan(impact.at);
      stage.bounce({ tx: 1, tz: -4 });
    }
    stage.bounce({ tz: 8, finisher: 0, element: 0 });
    const before = voices.length;
    stage.bounce({ tz: 8, finisher: 0, element: 0, secondBounce: true });
    expect(voices.length).toBe(before + 1);
    expect(voices.at(-1)?.gain).toBeLessThan(voices[before - 2].gain);
    const perfect = voices.length;
    stage.strike(3, 6, 0.04, {});
    expect(voices[perfect].at).toBe(ctx.currentTime);
    expect(voices.every((v) => v.at >= ctx.currentTime && v.speed > 0)).toBe(true);
    expect(new Set(voices.map((v) => v.buf)).size).toBe(sampleNames.length);
    stage.clear();
    expect(stopped).toHaveBeenCalledTimes(voices.length);
    stage.enable();
    ctx.currentTime++;
    stage.cue('tap');
    expect(voices[voices.length - 1].at).toEqual(ctx.currentTime);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('decodes all three compact BGM loops with no silent padding across the seam', () => {
  const expected: Record<MusicName, number> = {
    lobby: 24.58,
    battle: 29.34,
    climax: 26.79,
  };
  let totalRaw = 0;
  for (const name of musicNames) {
    const wav = readFileSync(resolve(folder, name + '.wav'));
    totalRaw += wav.length;
    expect((wav.length * 4) / 3, name).toBeLessThan(500 * 1024);
    const pcm = decodeLoop(Uint8Array.from(wav).buffer);
    expect(pcm.length / 24000, name).toBeCloseTo(expected[name], 1);
    expect(Math.abs(pcm[0] - pcm[pcm.length - 1]), name).toBeLessThan(512);
    expect(pcm.every((v) => Math.abs(v) < 32767), name).toBe(true);
    expect(() => decodeLoop(Uint8Array.from(wav.subarray(0, -1)).buffer)).toThrow();
  }
  expect(totalRaw).toBeLessThan(1024 * 1024);
});

it('waits for unlock, keeps one lobby loop, fades on play, and obeys mute and background', async () => {
  const loops: { stop: ReturnType<typeof vi.fn> }[] = [];
  const ramps: number[][] = [];
  const ctx = {
    currentTime: 1,
    createBuffer: (_channels: number, size: number) => {
      const data = new Float32Array(size);
      return { getChannelData: () => data };
    },
    createGain: () => ({
      gain: {
        value: 1,
        setValueAtTime(value: number) {
          this.value = value;
        },
        linearRampToValueAtTime(value: number, at: number) {
          ramps.push([value, at]);
          this.value = value;
        },
      },
      connect() {},
    }),
    createBufferSource: () => ({
      loop: false,
      playbackRate: { value: 1 },
      connect() {},
      stop: vi.fn(),
      start() {
        if (this.loop) loops.push(this);
      },
    }),
    suspend: vi.fn(),
    resume: vi.fn(),
    close: vi.fn(),
  };
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', function () {
    return ctx;
  });
  mockSamples();
  try {
    const audio = createAudio();
    audio.setLobby(true);
    await preloadSamples();
    expect(loops).toHaveLength(0);
    audio.unlock(true);
    audio.unlock(true);
    audio.setLobby(true);
    audio.clear(); // match clears effects just before switching modes
    expect(loops).toHaveLength(1);
    expect(loops[0].stop).not.toHaveBeenCalled();
    expect(ramps[0][0]).toBeGreaterThan(0);
    ctx.currentTime = 2;
    vi.useFakeTimers();
    audio.setLobby(false);
    expect(ramps[1][0]).toBe(0);
    expect(ramps[1][1]).toBeGreaterThan(ctx.currentTime);
    vi.advanceTimersByTime(180);
    audio.setLobby(true);
    vi.advanceTimersByTime(300);
    expect(loops).toHaveLength(1);
    expect(loops[0].stop).not.toHaveBeenCalled();
    expect(ramps.at(-1)?.[0]).toBeGreaterThan(0);
    audio.setLobby(false);
    vi.advanceTimersByTime(425);
    expect(loops[0].stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(25);
    expect(loops[0].stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    audio.setActive(false);
    audio.setActive(true);
    expect(loops).toHaveLength(1);
    audio.setLobby(true);
    expect(loops).toHaveLength(2);
    audio.setEnabled(false);
    expect(loops[1].stop).toHaveBeenCalledWith(ctx.currentTime);
    audio.unlock(true);
    audio.setActive(false);
    audio.setActive(true);
    expect(loops).toHaveLength(2);
    audio.setEnabled(true);
    expect(loops).toHaveLength(3);
    audio.setActive(false);
    expect(loops[2].stop).toHaveBeenCalledWith(ctx.currentTime);
    audio.setActive(true);
    expect(loops).toHaveLength(4);
    audio.dispose();
    expect(loops[3].stop).toHaveBeenCalled();
    expect(ctx.close).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('fades even on hosts with a writable gain but no AudioParam automation', async () => {
  mockSamples();
  await preloadSamples();
  vi.useFakeTimers();
  try {
    const gain = { value: 1 };
    const stop = vi.fn();
    const music = makeMusic({
      currentTime: 1,
      createGain: () => ({ gain, connect() {} }),
      createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
      createBufferSource: () => ({ start() {}, stop, connect() {} }),
    } as unknown as AudioContext);
    music.setLobby(true);
    expect(gain.value).toBe(0);
    vi.advanceTimersByTime(300);
    const fullVolume = gain.value;
    music.setLobby(false);
    vi.advanceTimersByTime(200);
    expect(gain.value).toBeGreaterThan(0);
    expect(gain.value).toBeLessThan(fullVolume);
    expect(stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(260);
    expect(gain.value).toBe(0);
    expect(stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('crossfades lobby, battle and climax, muffles on pause, and ducks on heavy strikes', async () => {
  const sources: { buf: AudioBuffer | null; stop: ReturnType<typeof vi.fn>; gain: number }[] = [];
  const filters: { type: string; frequency: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> }; Q: { value: number } }[] = [];
  const gainNodes: { ramps: [number, number][]; gain: { value: number; setValueAtTime: (v: number) => void; linearRampToValueAtTime: (v: number, at: number) => void; cancelScheduledValues: () => void } }[] = [];
  const ctx = {
    currentTime: 1,
    createBuffer: (_channels: number, size: number) => {
      const data = new Float32Array(size);
      return { length: size, getChannelData: () => data };
    },
    createBiquadFilter: () => {
      const node = {
        type: 'lowpass',
        frequency: {
          value: 11500,
          cancelScheduledValues: vi.fn(),
          setTargetAtTime: vi.fn(function (this: { value: number }, v: number) {
            this.value = v;
          }),
        },
        Q: { value: 0.7 },
        connect() {},
      };
      filters.push(node);
      return node;
    },
    createGain: () => {
      const ramps: [number, number][] = [];
      const node = {
        ramps,
        gain: {
          value: 1,
          cancelScheduledValues() {},
          setValueAtTime(v: number) {
            this.value = v;
          },
          linearRampToValueAtTime(v: number, at: number) {
            ramps.push([v, at]);
            this.value = v;
          },
        },
        connect() {},
      };
      gainNodes.push(node);
      return node;
    },
    createBufferSource: () => {
      const s = {
        loop: false,
        buffer: null as AudioBuffer | null,
        playbackRate: { value: 1 },
        gain: 0,
        connect(target: { gain?: { value: number } }) {
          this.gain = target.gain?.value ?? 0;
        },
        stop: vi.fn(),
        start() {
          if (this.loop) sources.push({ buf: this.buffer, stop: this.stop, gain: this.gain });
        },
      };
      return s;
    },
    suspend: vi.fn(),
    resume: vi.fn(),
    close: vi.fn(),
  };
  vi.stubGlobal('window', {});
  vi.stubGlobal('AudioContext', function () {
    return ctx;
  });
  mockSamples();
  vi.useFakeTimers();
  try {
    const audio = createAudio();
    await preloadSamples();
    audio.setMusic('lobby', false);
    audio.unlock();
    expect(sources).toHaveLength(1);
    const bus = [...gainNodes].reverse().find((g) => g.ramps.length === 0 && g.gain.value === 1)!;

    // Crossfade lobby -> battle
    ctx.currentTime = 2;
    audio.setMusic('battle', false);
    expect(sources).toHaveLength(2);
    expect(sources[0].stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(450);
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources[1].stop).not.toHaveBeenCalled();

    // Pause muffles filter and ducks battle volume without restarting the loop
    ctx.currentTime = 3;
    audio.setMusic('battle', true);
    expect(sources).toHaveLength(2);
    expect(filters[0].frequency.value).toBeLessThan(1200);
    audio.setMusic('battle', false);
    expect(filters[0].frequency.value).toBeGreaterThan(8000);

    // Ultimate strike ducks the music bus and recovers to 1
    ctx.currentTime = 4;
    const beforeDuck = bus.ramps.length;
    audio.strike(4, 3, 0.3, { finisher: 0 });
    expect(bus.ramps.length).toBeGreaterThan(beforeDuck);
    expect(bus.ramps.at(-2)?.[0]).toBeLessThan(0.7);
    expect(bus.ramps.at(-1)?.[0]).toBe(1);

    // Crossfade battle -> climax
    ctx.currentTime = 5;
    audio.setMusic('climax', false);
    expect(sources).toHaveLength(3);
    expect(sources[2].buf?.length).not.toBe(sources[1].buf?.length);
    vi.advanceTimersByTime(700);
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(sources[2].stop).not.toHaveBeenCalled();

    // Fade out at match end
    ctx.currentTime = 6;
    audio.setMusic(null, false);
    vi.advanceTimersByTime(500);
    expect(sources[2].stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    audio.dispose();
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

function listeningMatch() {
  const audio: AudioBus = {
    clear: vi.fn(),
    enable: vi.fn(),
    setEnabled: vi.fn(),
    cue: vi.fn(),
    strike: vi.fn(),
    bounce: vi.fn(),
  };
  const game = new Match(undefined, audio);
  return { game, audio };
}

it('plays toss, wind-up and contact exactly once in solo and replicated serves', () => {
  const local = listeningMatch(), client = listeningMatch();
  local.game.play();
  const server = new Match();
  const room = server.roomEngine([1, 0], 1);
  client.game.net = true;
  const session = { started: false, done: false };
  for (let frame = 1; frame <= 261; frame++) {
    local.game.frame(1 / 60, 0, 0);
    room.step([[0, 0], [0, 0]]);
    if (frame % 3 === 0) {
      const state = room.state(1);
      client.game.receiveLan(state, session);
      client.game.receiveLan(state, session);
    }
    if (frame === 227 || frame === 231 || frame === 252 || frame === 255 || frame === 261) {
      for (const { audio } of [local, client]) {
        const cues = vi.mocked(audio.cue).mock.calls.map(([cue]) => cue);
        expect(cues.filter((c) => c === 'serve')).toHaveLength(frame >= 228 ? 1 : 0);
        expect(cues.filter((c) => c === 'serveSwing')).toHaveLength(frame >= 254 ? 1 : 0);
        expect(audio.strike).toHaveBeenCalledTimes(frame === 261 ? 1 : 0);
      }
    }
  }
});

it('replicates the incoming bounce location even if the return launches on the same tick', () => {
  const { game, audio } = listeningMatch();
  const host = new Match(), room = host.roomEngine([0, 2], 1);
  const session = { started: false, done: false };
  game.net = true;
  host.phase = 'live';
  host.eventId = -1;
  host.fire(1, 1, 0, true);
  Object.assign(host.ball, { tx: 0.13, tz: 9, duration: 1 });
  host.z = 8.25;
  for (let i = 0; i < 60; i++) {
    room.step([[0, 0], [0, 0]]);
    if (i % 2) game.receiveLan(room.state(0), session);
  }
  expect(game.turns).toBe(1);
  expect(game.ball.tz).toBeLessThan(0);
  expect(audio.bounce).toHaveBeenCalledOnce();
  expect(audio.bounce).toHaveBeenCalledWith(expect.objectContaining({ tx: 0.13, tz: 9 }));
});

it('lands a charging dive on the simulated ground contact and separates the point from the win sting', () => {
  const { game, audio } = listeningMatch();
  game.play();
  game.phase = 'live';
  game.eventId = -1;
  game.energy[0] = 4;
  game.dive[0] = game.time;
  game.fire(0, 0, 0);
  expect(game.ball.force).toBe(4);
  const count = (cue: string) => vi.mocked(audio.cue).mock.calls.filter(([key]) => key === cue).length;
  for (let i = 0; i < 80 && game.ball.age < 0.222; i++) {
    expect(count('land')).toBe(0);
    game.frame(1 / 60, 0, 0);
  }
  expect(count('land')).toBe(1);
  expect(game.ball.realAge).toBeCloseTo(game.ball.stop + game.ball.age, 8);
  expect(game.ball.age).toBeLessThan(0.222 + 1 / 60);
  game.score = [10, 8];
  game.won(0);
  expect(count('point')).toBe(1);
  expect(count('win')).toBe(0);
  for (let i = 0; i < 87; i++) game.frame(1 / 60, 0, 0);
  expect(count('win')).toBe(1);
  expect(count('point')).toBe(1);
});
