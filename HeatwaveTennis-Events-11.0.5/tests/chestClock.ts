import { vi } from 'vitest';
import type { Match } from '../src/core/match';

// Fast-forward just the opening transaction, leaving season and daily clocks unchanged.
export function openWhenReady(game: Match, index: number) {
  const at = game.islands.boxes[index]?.readyAt;
  if (!at) return game.takeChest(index);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(at);
  try { return game.takeChest(index); }
  finally { clock.mockRestore(); }
}
