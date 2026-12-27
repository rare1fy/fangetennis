// All values are seconds of active play. The opening includes the countdown,
// and the toss is part of each serve, not a wait appended to it.
export const tempo = {
  opening: 4.35,
  countdown: 2.7,
  serve: 1.35,
  toss: 0.56,
  point: 1.2,
  finalPoint: 1.45,
  practice: 0.82,
  slow: 0.54,
  replySlow: 0.32,
  banner: 1.12,
  replyBanner: 0.72,
} as const;
