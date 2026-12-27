import { levels10 } from './data';
import type { Tour } from './types';

// Local solo milestones are earned by the player, regardless of who they pick.
// Each threshold also marks the start of the progress bar on the standings page.
export const soloTiers = [
  // minimum, win, loss (standard difficulty, first to seven)
  { minimum: 1000, win: 34, loss: 0 },
  { minimum: 1080, win: 32, loss: 0 },
  { minimum: 1200, win: 30, loss: 4 },
  { minimum: 1360, win: 28, loss: 6 },
  { minimum: 1560, win: 25, loss: 8 },
  { minimum: 1800, win: 23, loss: 10 },
] as const;
export const soloSeasonMs = 28 * 86400000;
const floor = soloTiers[0].minimum;

export function soloTier(score: number) {
  const next = soloTiers.findIndex((tier) => score < tier.minimum);
  return next === -1 ? soloTiers.length - 1 : Math.max(0, next - 1);
}

export function soloRank(tour: Tour) {
  if (Number.isSafeInteger(tour.soloScore)) return Math.max(floor, tour.soloScore);
  // Import the old displayed score once. Six per-player ratings no longer
  // determine promotion after this save has been opened.
  const ratings = tour.elo.map((n) => (Number.isSafeInteger(n) ? n : floor)).sort((a, b) => b - a);
  const weights = [0.35, 0.25, 0.15, 0.1, 0.08, 0.07];
  return Math.max(floor, Math.round(ratings.reduce((score, n, i) => score + n * weights[i], 0)));
}

export function rollSoloSeason(tour: Tour, now: number) {
  const score = soloRank(tour);
  tour.soloScore = score;
  if (now - tour.start < soloSeasonMs) return false;
  const carry = (value: number) => Math.round(floor + 0.7 * (value - floor));
  tour.history.unshift(score);
  // Leave the final tier to earn again, even after an exceptionally active season.
  tour.soloScore = Math.min(soloTiers[soloTiers.length - 1].minimum - 100, carry(score));
  tour.elo = tour.elo.map(carry);
  tour.games.fill(0);
  tour.start = now;
  return true;
}

// Called only when finishIsland advanced the permanent clear count. Replays,
// losses and re-opening the results page never grant a second clear bonus.
export function creditIsland(tour: Tour, hero: number, tier: number) {
  const gain = [0, 8, 12, 20][tier];
  if (!gain) return '';
  const old = soloRank(tour);
  const score = old + gain;
  tour.soloScore = score;
  tour.elo[hero] += gain;
  const promotion = soloTier(score) > soloTier(old) ? '  晋级' + levels10[soloTier(score)] : '';
  return '首次通关  +' + gain + '  ' + old + ' → ' + score + promotion;
}

export function settleSolo(
  tour: Tour,
  hero: number,
  win: boolean,
  stat: { perfect: number; longest: number },
  difficulty: number,
  target = 11,
) {
  const old = soloRank(tour);
  const before = soloTier(old);
  const rule = soloTiers[before];
  // Short games and easier opponents still make useful progress. A loss
  // cannot demote a player within a season, including old imported saves.
  const multiplier = difficulty === 2 ? 1.2 : difficulty === 0 ? 0.8 : 1;
  const distance = target === 5 || target === 7 ? target : 11;
  const duration = distance === 5 ? 0.8 : distance === 11 ? 1.3 : 1;
  const change = Math.round((win ? rule.win : rule.loss) * duration * multiplier);
  const score = Math.max(rule.minimum, old + (win ? change : -change));
  tour.soloScore = score;
  const delta = score - old;
  // Retain the old field as the local character leaderboard. Its value
  // never feeds back into the account score, even when switching players.
  const personal = tour.elo[hero];
  tour.elo[hero] = Math.max(Math.min(personal, floor), personal + delta);
  tour.games[hero]++;
  tour.appearances[hero]++;
  tour.perfect[hero] += stat.perfect;
  tour.wins[hero] += Number(win);
  tour.best = Math.max(tour.best, stat.longest);
  const xp =
    Math.round(((win ? 30 : 12) * distance) / 11) + Math.min(stat.perfect, Math.round((15 * distance) / 11));
  tour.mp[hero] += xp;
  const after = soloTier(score);
  const head = after > before ? '晋级' + levels10[after] : '综合';
  const label = head + ' ' + (delta > 0 ? '+' : '') + delta + '　' + old + ' → ' + score + '　熟练 +' + xp;
  return { old, delta, xp, label };
}
