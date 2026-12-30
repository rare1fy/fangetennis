import type * as T from 'three';
import { gearSet, gearTier } from '../../equipment/gear';
import { assistSets } from '../../core/tourAI';
import type { CourtFrame } from '../state';
import { disposeScenes } from '../dispose';
import { racketModel } from './design';
import { enchant, updateEnchant } from './glints';

type Replacement = {
  original: T.Object3D[];
  frame: ReturnType<typeof racketModel>;
  fx: ReturnType<typeof enchant>;
  theme: number;
  skin?: string;
};
const kits = new WeakMap<T.Object3D, Replacement>();
const islandThemes: Record<string, number> = { 'skin-0': 2, 'skin-1': 5, 'skin-2': 0, 'skin-3': 9, 'racket-tide': 5 };

// Equipment belongs to the local player. A CPU (including a mirror match)
// must not inherit the inventory attached to a previous local use of its rig.
export function activeRacket(state: CourtFrame, side: number) {
  if (side !== 0) return -1;
  const trial = state.islandTrial ? assistSets[Math.floor(state.activitySlot / 10)] : undefined;
  // Settlement can consume the last borrowed game while its final frame still renders.
  const kit = state.activity === 'island' ? state.islandGear : null;
  const id = kit?.racket ?? (trial === undefined ? state.gear?.slots[state.hero]?.[0] : 60 + trial * 3);
  return Number.isInteger(id) && id >= 0 && id < 90 && id % 3 === 0 ? id : -1;
}

// Keep the original Racket object. Animation, sweeps, hand pose and ball contact
// continue to read the exact same parent transform, even during a wardrobe swap.
export function equipRacket(
  socket: T.Object3D,
  id: number,
  time: number,
  swing: number,
  compact: boolean,
  motion: boolean,
  skin?: string,
) {
  // Cosmetics preserve the equipped item's real stats and enchantment grade.
  const theme = islandThemes[skin] ?? gearSet(id);
  let kit = kits.get(socket);
  if (kit && (kit.theme !== theme || kit.skin !== skin)) {
    kit.frame.removeFromParent();
    disposeScenes(kit.frame);
    kit.original.forEach((child) => (child.visible = true));
    kits.delete(socket);
    kit = undefined;
  }
  if (theme < 0) return;
  if (!kit) {
    const original = socket.children.slice();
    const frame = racketModel(theme, skin),
      fx = enchant(theme);
    frame.add(fx);
    original.forEach((child) => (child.visible = false));
    socket.add(frame);
    kit = { original, frame, fx, theme, skin };
    kits.set(socket, kit);
  }
  const power = swing >= 0 && swing < 0.38 ? 1 - swing / 0.38 : 0;
  updateEnchant(kit.fx, Math.max(0, gearTier(id)), time, power, compact, motion);
}
