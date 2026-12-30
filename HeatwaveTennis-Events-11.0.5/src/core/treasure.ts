import type { Ball } from './types';

// Explicit stops leave tutorial feeds, obstacle lessons and bosses intact.
const stops = [1, 6, 11, 16, 21, 26, 33, 36, 41, 46, 51, 56, 61, 67, 71, 76, 81, 86, 91, 97];
export function treasureStop(slot: number) {
  return stops.indexOf(slot);
}

export function hasTreasureChoice(slot: number, ledger: number[]) {
  const index = treasureStop(slot);
  return slot >= 30 && index >= 0 && ledger[index] === 0;
}

export function treasureCap(slot: number) {
  return slot === 1 ? 4 : slot < 30 ? 6 : 8;
}

// One high-water mark per stop. An older save can earn every cache on replay.
export function treasureLedger(raw: unknown) {
  return stops.map((slot, i) => {
    const value = Array.isArray(raw) ? raw[i] : 0;
    return value === treasureCap(slot) || (slot !== 1 && value === (slot < 30 ? 3 : 4)) ? value : 0;
  });
}

export type TreasureCourse = ReturnType<typeof startTreasure>;
export function startTreasure(slot: number, ledger: number[], double: boolean) {
  const index = treasureStop(slot);
  if (index < 0) return null;
  const paid = ledger[index];
  if (paid >= treasureCap(slot)) return null;
  const route = slot === 1 ? 'first' : slot < 30 ? 'both' : double || paid > 0 ? 'double' : 'steady';
  return {
    slot,
    index,
    paid,
    route,
    sides: 0,
    hits: 0,
    amount: 0,
    contact: -100,
    x: 0,
    z: 0,
    gem: 0,
    collected: false,
    shot: null as Ball | null,
  };
}

export function treasureBrief(c: TreasureCourse) {
  if (c.route === 'first') return '回球落地破砖 · 赢球拿4球';
  if (c.route === 'steady') return '回球落地2次 · 赢球拿4球';
  if (c.route === 'double') return '左右破砖再捡宝 · 赢球拿' + (8 - c.paid) + '球';
  return c.paid ? '左右各破1砖 · 赢球再拿3球' : '回球落地破砖 · 赢球每侧3球';
}

// Only an actual first bounce of a return marked at launch counts. The ball
// may be replaced in this very simulation slice by the opponent's swing.
export function breakTile(c: TreasureCourse, p: Ball, time: number) {
  if (!c || p !== c.shot || !p.bounced || !p.to || p.tz >= 0) return;
  c.shot = null;
  const side = p.tx < 0 ? 1 : 2;
  if (c.amount + c.paid === treasureCap(c.slot) || (c.route === 'steady' && c.hits >= 2)) return;
  if ((c.route === 'both' || c.route === 'double') && c.sides & side) return;
  c.sides |= side;
  c.hits++;
  if (c.route === 'double' && !c.gem) c.gem = side === 1 ? -3.25 : 3.25;
  c.contact = time;
  c.x = p.tx;
  c.z = p.tz;
  const gross =
    c.route === 'first'
      ? 4
      : c.route === 'steady'
        ? c.hits >= 2
          ? 4
          : 0
        : c.route === 'double'
          ? c.collected && c.sides === 3
            ? 8
            : 0
          : c.sides === 3
            ? 6
            : 3;
  c.amount = Math.max(0, gross - c.paid);
  return true;
}

// Let the runner choose when to collect, even on a subsequent point.
export function gatherGem(c: TreasureCourse, x: number, z: number, time: number) {
  if (!c.gem || c.collected || Math.hypot(x - c.gem, z - 4.2) > 1.1) return;
  c.collected = true;
  c.x = c.gem;
  c.z = 4.2;
  c.contact = time;
  if (c.sides === 3) c.amount = 8 - c.paid;
  return true;
}

export function payTreasure(c: TreasureCourse, slot: number, ledger: number[]) {
  if (!c || c.slot !== slot || c.index !== treasureStop(slot) || !c.amount || ledger[c.index] !== c.paid)
    return 0;
  ledger[c.index] += c.amount;
  return c.amount;
}
