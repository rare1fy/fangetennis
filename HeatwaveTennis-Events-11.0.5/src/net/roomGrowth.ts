import type { Growth } from '../core/types';

// Fixed wire defaults, not balance settings. Only scalar values can be
// shared between ticks. New fields and arrays always travel verbatim.
const defaults: Record<string, number | boolean | null> = {
  meter: 0, cd: 0, burn: 0, scars: 0, addedHeat: 0, level: 0, perfect: 0,
  flow: 0, timer: 0, flows: 0, fused: 0, links: 0, primed: false, relay: false,
  spent: false, starUntil: 0, phantomUntil: 0, centerRead: false, recoverUntil: 0,
  precisionUntil: 0, precisionGain: 0, vz: 0, sidePush: 0, cutNext: false,
  dashBack: 0, returnStart: -1, returnSpan: 0, insight: false, push: 0,
  recoil: null, vx: 0, earned: 0, hotAt: -10, prev: 0, peel: null, slide10: 0,
  combo10: 0, arm10: false, next10: false, pos10: null, read10: 0, save10: 0,
};
const fields = Object.keys(defaults).length;

// A packet must stand on its own after a reconnect or a skipped send.
// If the simulation ever omits a required field, fall back to plain JSON.
export function packGrowth(players: Growth[]) {
  const rows: Partial<Growth>[] = [];
  for (const player of players) {
    const row: Partial<Growth> = {};
    let count = 0;
    for (const key in player) {
      const value = player[key];
      if (value === undefined) continue;
      if (Object.prototype.hasOwnProperty.call(defaults, key)) count++;
      if (value !== defaults[key]) row[key] = value;
    }
    if (count !== fields) return;
    rows.push(row);
  }
  return rows;
}

export function unpackGrowth(rows: Partial<Growth>[]) {
  return rows.map(row => ({ ...defaults, ...row } as Growth));
}
