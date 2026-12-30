export interface SaveStore {
  readStore(key: string): string | null;
  writeStore(key: string, value: string): void;
}
export interface AudioBus {
  clear(): void;
  enable(): void;
  setEnabled(enabled: boolean): void;
  setChannels?(fx: boolean, music: boolean): void;
  cue(key: string, arg?: number): void;
  strike(power: number, rally: number, hold: number, ball: Ball): void;
  bounce(ball: Ball): void;
}
export interface Standing {
  uid: string;
  id: number;
  score: number;
  wins: number;
  losses: number;
  rank: number;
}
export interface Board {
  season: number;
  endsAt: number;
  me: Standing;
  rows: Standing[];
}
export interface RoomStatus {
  cloud?: import('../net/profile').CloudView;
  ranked?: boolean;
  board?: Board;
  ladder?: Omit<Standing, 'uid' | 'id'> & { delta: number; reason: string };
  status: 'menu' | 'cloud' | 'leaderboard' | 'connecting' | 'waiting' | 'hold' | 'error' | 'again';
  code?: string;
  message?: string;
  url?: string;
  prefill?: string;
  ping?: number;
}
export interface Tour {
  soloScore?: number;
  /** First-clear receipts are committed in the same write as soloScore and elo. */
  islandCredits?: number[];
  cash: number;
  mat: number;
  bag: { q: number; l: number; f: number }[];
  slots: number[][];
  box: { type: number; end: number }[];
  elo: number[];
  games: number[];
  appearances: number[];
  perfect: number[];
  mp: number[];
  wins: number[];
  best: number;
  pity: number;
  ads: number;
  day: number;
  wish: number;
  set: number;
  history: number[];
  recent: number[];
  start: number;
  tickets: number;
  bonus?: number;
  free?: number;
  boost?: number;
  refresh?: number;
}
export interface Grade {
  time: number;
  quality: number;
  gained: number;
}
export interface Callout {
  name: string;
  detail: string;
  t: number;
  kind: number;
  ultimate: boolean;
  icon: number;
  guest: number;
}
export interface Spark {
  a: number;
  b: number;
  h: number;
  col: string;
  size: number;
  time: number;
}
export interface Impact {
  time: number;
  x: number;
  z: number;
  h: number;
  col: string;
  r: number;
}
export interface SwingState {
  partnerSide: number;
  volleyId: number;
  guest: number;
  combo: string;
  debut: boolean;
  low: boolean;
  impact: number;
  t: number;
  kind: number;
  ult: boolean;
  serve: boolean;
  high: boolean;
  front: boolean;
  quality: number;
  hold?: number;
  // Player-local X. Neither value changes sign in a mirrored room snapshot.
  localGap?: number;
  diveShift?: number;
  volley?: boolean;
}
// Ball starts on the service line. Flight, bounce, and signature shot fields are set as each phase begins.
export interface Ball {
  x: number;
  z: number;
  h: number;
  to: number;
  tx: number;
  tz: number;
  sx?: number;
  sz?: number;
  sh?: number;
  speed?: number;
  age?: number;
  realAge?: number;
  arenaSprint?: boolean;
  cutIn?: boolean;
  duration?: number;
  stop?: number;
  element?: number;
  finisher?: number;
  mix?: number;
  skill?: number;
  combo?: string;
  bounced?: boolean;
  clip?: boolean;
  clipX?: number;
  clipAt?: number;
  bounceSpan?: number;
  carry?: number;
  firstGap?: 'left' | 'right' | 'short' | 'deep' | 'near';
  split?: boolean;
  hidden?: boolean;
  dest?: number[];
  force?: number;
  spin?: number;
  travel?: number;
  [effect: string]: any;
}
export interface Growth {
  level: number;
  perks: number[];
  weights: number[];
  joined: number[];
  meter: number;
  perfect: number;
  flow: number;
  flows: number;
  fused: number;
  timer: number;
  cd: number;
  burn: number;
  scars: number;
  addedHeat: number;
  pulse?: number;
  phantomUntil?: number;
  centerRead?: boolean;
  slide10?: number;
  dir10?: number;
  promoted?: number;
  returnStart?: number;
  returnSpan?: number;
  recoil?: { skid?: number; at: number; power: number; guard: boolean; depth: number };
  [modifier: string]: any;
}
