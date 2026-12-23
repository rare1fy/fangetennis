import type { Match } from './match';

export function createShotControls(s: Match, send: (x: number, z: number) => void) {
  let pointer: number | undefined;
  let start: { id: number; x: number; y: number; at: number; round: number; turn: number } | undefined;
  function aim(x: number, z: number) {
    const previous = s.aim[0];
    if (s.queueAim(x, z)) {
      const [u, v] = s.aim[0];
      if (Math.hypot(previous[0] - u, previous[1] - v) > 0.01 || (!u && !v)) send(u, v);
    }
  }
  function touch(type: string, x: number, y: number, id: number, now: number) {
    const dx = x - 757,
      dz = y - 1440;
    if (type === 'down' && Math.hypot(dx, dz) < 128 && pointer == null) {
      pointer = id;
    }
    if (pointer === id) {
      if (type === 'up' || type === 'cancel') pointer = undefined;
      else if (Math.hypot(dx, dz) > 20) aim(dx / 79, dz / 79);
      else if (type === 'down') aim(0, 0);
      return true;
    }
    // A new flick *after* planting can choose a line without dragging
    // the player out of the perfect zone. Holding restores ordinary movement.
    if (type === 'down' && !s.joy && s.phase === 'live' && s.contactZone().ready) {
      start = { id, x, y, at: now, round: s.round, turn: s.turns };
      return true;
    }
    if (start?.id !== id) return false;
    const a = start;
    if (
      type === 'cancel' ||
      s.round !== a.round ||
      s.turns !== a.turn ||
      s.phase !== 'live' ||
      s.mode !== 'play'
    ) {
      start = undefined;
      return true;
    }
    if (type === 'move' || type === 'up') {
      const mx = x - a.x,
        mz = y - a.y;
      if (now - a.at <= 195 && Math.hypot(mx, mz) > 28) aim(mx / 95, mz / 95);
      else if (type === 'move' && now - a.at > 195 && !s.joy) {
        s.joy = [a.x, a.y, 0, 0, id];
        s.steer(x, y);
        start = undefined;
      }
      if (type === 'up') start = undefined;
    }
    return true;
  }
  function key(k: string) {
    const i = 'wasd'.indexOf(k.toLowerCase());
    if (i < 0 || k.length !== 1) return false;
    aim([0, -1, 0, 1][i], [-1, 0, 1, 0][i]);
    return true;
  }
  return {
    touch,
    key,
    reset() {
      pointer = undefined;
      start = undefined;
    },
  };
}
