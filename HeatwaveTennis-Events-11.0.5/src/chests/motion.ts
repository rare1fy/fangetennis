// The WebGL stage and the exported GLB share the same timeline in milliseconds.
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const range = (x: number, start: number, end: number) => clamp((x - start) / (end - start));
const smooth = (t: number) => t * t * (3 - 2 * t);
const wave = (t: number) => Math.sin(Math.PI * t);
export const REWARD_START = 1200;
export const OPEN_MS = 1800;
export const MAX_SWING = 1.81;

export function action(ms: number) {
  const drop = range(ms, 0, 170);
  const land = range(ms, 170, 300);
  const rattle = range(ms, 300, 600);
  const light = range(ms, 600, 900);
  const open = range(ms, 900, REWARD_START);
  const jolt = smooth(range(ms, 0, 65)) * (1 - drop * drop);
  const squash = wave(land) * 0.15 + wave(light) * 0.038 - wave(open) * 0.05;
  const twist = wave(rattle) * Math.sin(Math.PI * rattle * 5) * 0.084;
  const jump = Math.sin(Math.PI * rattle * 3) ** 2 * wave(rattle);
  const unlock = smooth(range(ms, 660, 950));
  // A very small crack appears before the lid snaps up. The latch drops out of its path.
  const lifted =
    0.026 * smooth(light) +
    0.974 * (1 - (1 - open) ** 3) +
    0.13 * wave(open) * Math.sin(Math.PI * open * 1.6);
  return {
    lifted,
    open,
    twist,
    squash,
    y: 0.41 * jolt - 1.38 * squash + 0.09 * wave(open),
    latchY: jump * 0.138 + wave(unlock) * 0.065 - 0.286 * unlock,
    latchZ: jump * 0.051 + 0.142 * wave(unlock),
    glow: smooth(light) * (1 - smooth(range(ms, 1040, 1720)) * 0.42),
  };
}
