import type { Match } from './match';
import type { IslandSave } from './islandTour';
import { gearSet } from '../equipment/gear';
import { canField } from './m3Career';

export type Offer = 'silver' | 'opener' | 'skipChest' | 'part' | 'trial' | 'revive' | 'extra' | 'supply' | 'gift' | 'replay';
type Loan = { hero: number; id: number; left: number };
export type Offers = {
  date: number;
  used: number;
  opener: number;
  part: number;
  trial: number;
  supply: number;
  gift: number;
  replay: number;
  serves: number;
  loan: Loan | null;
  encounter: number;
  extra: number;
};
type Account = Pick<Match, 'islands' | 'saveIsland'>;
type Kit = Pick<Match, 'mode' | 'gear' | 'hero' | 'islands' | 'tour' | 'circuit'>;
export const dailyLimit = 6;
export function localDate(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
export const validDate = (day: number) =>
  Number.isSafeInteger(day) && day >= 20000101 && day <= 99991231 &&
  localDate(new Date(Math.floor(day / 10000), Math.floor(day / 100) % 100 - 1, day % 100)) === day;
const count = (n: number, max: number) => Number.isInteger(n) ? Math.max(0, Math.min(max, n)) : 0;

export function offersFrom(data: Partial<Offers>, silverDay: number, silverUsed: number,
  legacy?: { date?: number; opener?: number }): Offers {
  const migrated = validDate(data?.date);
  const previous = migrated ? data.date : validDate(legacy?.date) ? legacy.date : 0;
  const date = Math.max(silverDay, previous);
  const same = date === previous;
  const opener = same ? count(migrated ? data.opener : legacy?.opener, 2) : 0;
  const part = same ? count(data?.part, 1) : 0;
  const trial = same ? count(data?.trial, 1) : 0;
  const supply = same ? count(data?.supply, 1) : 0;
  const gift = same ? count(data?.gift, 1) : 0;
  const replay = same ? count(data?.replay, 1) : 0;
  const serves = same ? count(data?.serves, 1 + replay) : 0;
  const sum = opener + part + trial + supply + gift + replay + (silverDay === date ? silverUsed : 0);
  const used = Math.min(dailyLimit, Math.max(sum, same ? count(data?.used, dailyLimit) : 0));
  const l = data?.loan;
  const loan = Number.isInteger(l?.hero) && l.hero >= 0 && l.hero < 6 &&
    Number.isInteger(l.id) && l.id >= 60 && l.id < 90 && Number.isInteger(l.left) && l.left >= 1 && l.left <= 3
    ? { hero: l.hero, id: l.id, left: l.left } : null;
  return { date, used, opener, part, trial, supply, gift, replay, serves, loan,
    encounter: count(data?.encounter, 29328963), extra: count(data?.extra, 29328963) };
}

function dailyLedger(a: Offers, day: number): Offers {
  return day > a.date
    ? { ...a, date: day, used: 0, opener: 0, part: 0, trial: 0, gift: 0, supply: 0, replay: 0, serves: 0 }
    : { ...a };
}

const perDay = { opener: 2, part: 1, trial: 1, gift: 1, supply: 1, replay: 1 };
const capped = (kind: Offer): kind is keyof typeof perDay => kind in perDay;

export function offersLeft(save: IslandSave, kind?: Offer, today = localDate()) {
  const a = save.offers;
  const fresh = today > a.date;
  const total = dailyLimit - (fresh ? 0 : a.used);
  if (kind === 'silver') return Math.min(total, 2 - (Math.max(today, a.date) > save.silverDay ? 0 : save.silverUsed));
  if (kind && capped(kind))
    return Math.min(total, perDay[kind] - (fresh ? 0 : a[kind]));
  return total;
}

// Replace changed island fields instead of mutating nested inventory in place.
// The quota, reward and individual receipt are committed with one island write.
export function commitOffer(s: Account, kind: Offer, apply: () => boolean) {
  const day = localDate();
  if (offersLeft(s.islands, kind, day) <= 0) return false;
  const before = { ...s.islands };
  const a = before.offers;
  const next = dailyLedger(a, day);
  next.used++;
  if (kind && capped(kind)) next[kind]++;
  s.islands.offers = next;
  try {
    if (apply() && s.saveIsland()) return true;
  } catch { /* Restore all touched island fields together. */ }
  Object.assign(s.islands, before);
  return false;
}

type ShopAccount = Account & Pick<Match, 'mode'>;
export const giftBalls = 8;

// The first hit is free. A completed video banks a second hit until rollover,
// even if the player closes the shop or restarts before swinging.
export function serveRound(save: IslandSave, day = localDate()) {
  const { serves, replay } = save.offers;
  if (day > save.offers.date || !serves) return 'first';
  return !replay ? 'offer' : serves === 1 ? 'second' : 'done';
}

export function shopOffer(s: ShopAccount, kind: 'gift' | 'replay', day: number) {
  if (s.mode !== 'home' || day !== localDate() ||
      (kind === 'replay' && serveRound(s.islands, day) !== 'offer')) return false;
  return commitOffer(s, kind, () => {
    const m = s.islands.m1;
    if (kind === 'gift') s.islands.m1 = { ...m, balls: m.balls + giftBalls };
    return true;
  });
}

export const perfectRadius = 0.12;
export function scoreServe(s: ShopAccount, day: number, round: 'first' | 'second', position: number) {
  if (s.mode !== 'home' || day !== localDate() || serveRound(s.islands, day) !== round ||
      !Number.isFinite(position) || position < 0 || position > 1) return 0;
  const { offers, m1 } = s.islands;
  const amount = Math.abs(position - 0.5) <= perfectRadius ? 15 : 5;
  const next = dailyLedger(offers, day);
  next.serves++;
  s.islands.offers = next;
  s.islands.m1 = { ...m1, balls: m1.balls + amount };
  try {
    if (s.saveIsland()) return amount;
  } catch { /* Keep the hit available on failed saves. */ }
  Object.assign(s.islands, { offers, m1 });
  return 0;
}

export function gearOffer(s: Kit, id: number): 'part' | 'trial' | null {
  if (s.mode !== 'home' || !Number.isInteger(id) || id < 0 || id >= 90 ||
      s.gear.owned.includes(id) || !s.gear.slots[s.hero] || !canField(s,s.hero)) return null;
  if (id >= 60) return s.islands.offers.loan ? null : 'trial';
  if (id >= 30) return null;
  // Different qualities of the same part count once. Sealed gear is reserved,
  // but cannot count towards the two playable pieces needed for the offer.
  const pieces = new Set(s.gear.owned.filter(i => gearSet(i) === gearSet(id)).map(i => i % 3));
  if (pieces.size !== 2 || pieces.has(id % 3)) return null;
  const reserved = [...s.islands.boxes, s.islands.pending].some(box => box?.items.some(i => i % 30 === id));
  return reserved ? null : 'part';
}

export function redeemGearOffer(s: Kit & Account, id: number, hero: number) {
  const kind = gearOffer(s, id);
  if (!kind || hero !== s.hero) return false;
  const owned = s.gear.owned;
  const ok = commitOffer(s, kind, () => {
    if (kind === 'trial') s.islands.offers.loan = { hero, id, left: 3 };
    else {
      s.gear.owned = [...owned, id];
      if (s.islands.m1.wish === id) s.islands.m1 = { ...s.islands.m1, wish: -1 };
    }
    return true;
  });
  if (!ok) s.gear.owned = owned;
  return ok;
}

export function borrowedGear(s: Pick<Match, 'hero' | 'islands' | 'gear'> & {islandTrial?: boolean}) {
  const slots = s.gear.slots[s.hero];
  const loan = s.islands.offers.loan;
  if (!loan || s.islandTrial || loan.hero !== s.hero) return slots;
  return slots.map((id, i) => i === loan.id % 3 ? loan.id : id);
}

export function useLoan(s: Match) {
  const a = s.islands.offers;
  if (s.islandTrial || a.loan?.hero !== s.hero) return;
  a.loan = a.loan.left > 1 ? { ...a.loan, left: a.loan.left - 1 } : null;
}

export function extraAvailable(s: Pick<Match, 'mode' | 'special' | 'islands' | 'lastWin' | 'activity'>) {
  const a = s.islands.offers;
  return s.mode === 'end' && s.activity === 'encounter' && s.lastWin === 0 &&
    s.special?.kind === 'encounter' && s.special.slot === a.encounter && a.extra < a.encounter;
}

export function claimExtra(s: Parameters<typeof extraAvailable>[0] & Account, slot: number) {
  if (!extraAvailable(s) || s.special.slot !== slot) return false;
  return commitOffer(s, 'extra', () => {
    s.islands.offers.extra = slot;
    s.islands.m1 = { ...s.islands.m1, balls: s.islands.m1.balls + s.special.balls };
    return true;
  });
}
