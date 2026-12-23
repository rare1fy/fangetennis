// All values are seconds of active play. The opening includes the countdown,
// and the toss is part of each serve, not a wait appended to it.
export const tempo = {
  opening: 4.35,
  countdown: 2.7,
  serve: 1.35,
  toss: 0.56,
  point: 1.2,
  finalPoint: 1.45,
  practice: 0.9,
  slow: 0.54,
  replySlow: 0.32,
  banner: 1.12,
  replyBanner: 0.72,
} as const;

// Speed returns from 22% to 100% with smoothstep. Integrating the lost
// time over each slice preserves the same trajectory at 30, 60 and 120 Hz,
// including the slice that straddles the end of slow motion.
export function ultimateDelta(start: number, dt: number, span: number) {
  if (start >= span) return dt;
  const lost = (t: number) => {
    const u = Math.min(1, t / span);
    return 0.78 * span * (u - u ** 3 + 0.5 * u ** 4);
  };
  return Math.min(dt, dt - (lost(start + dt) - lost(start)));
}
