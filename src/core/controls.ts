import type { Match } from './match';
import type { PointerType } from '../platform';

interface CourtUI {
  readonly controls: boolean;
  pointer(type: PointerType, x: number, y: number, id: number): boolean;
}

export function createCourtControls(s: Match, sendAim: (x: number, z: number) => void) {
  let button: { x: number; y: number; id: number } | undefined;

  function touch(type: PointerType, x: number, y: number, id: number, ui?: CourtUI) {
    // The steering finger owns the entire drag, across shots, points and HUD buttons.
    if (s.joy?.[4] === id) {
      if (type === 'move') s.steer(x, y);
      if (type === 'up' || type === 'cancel') s.joy = null;
      return;
    }
    if (button?.id === id) {
      const origin = button;
      if (type !== 'move' || !ui?.controls) button = undefined;
      else if (!s.joy && Math.hypot(x - origin.x, y - origin.y) >= 18) {
        // A tap still opens the mentor or toggles the ultimate. Dragging
        // from either footer button is ordinary one-thumb movement.
        button = undefined;
        ui.pointer('cancel', x, y, id);
        s.joy = [origin.x, origin.y, 0, 0, id];
        s.steer(x, y);
        return;
      }
    }
    const handled = ui?.pointer(type, x, y, id);
    if (type !== 'down' || s.mode !== 'play' || s.joy || (ui && !ui.controls)) return;
    if (!handled) s.joy = [x, y, 0, 0, id];
    else if (y >= 1400) button = { x, y, id };
  }

  // Desktop shortcut only. Touch input never queues or cancels a shot.
  function key(k: string) {
    const i = 'wasd'.indexOf(k.toLowerCase());
    if (i < 0 || k.length !== 1) return false;
    const x = [0, -1, 0, 1][i],
      z = [-1, 0, 1, 0][i];
    if (s.queueAim(x, z)) sendAim(x, z);
    return true;
  }

  return {
    touch,
    key,
    reset() {
      button = undefined;
    },
  };
}
