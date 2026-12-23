import type { PerspectiveCamera } from 'three';
import { tempo } from '../core/tempo';
import type { CourtFrame } from './state';

function ease(value: number) {
  const t = Math.max(0, Math.min(1, value));
  // Vanishing speed and acceleration at both ends avoids a visible hitch
  // as the dolly hands over to the regular rally camera.
  return t * t * t * (10 + t * (6 * t - 15));
}

// Camera and HUD projection share a lens. Finish the move before the toss
// so judgement of the serve and all returns uses the normal playing view.
export function frameCourt(camera: PerspectiveCamera, state: CourtFrame, surge: number) {
  const moved = state.motionOK && state.training < 0;
  const lead =
    moved && state.phase === 'ready' && state.round === 0
      ? ease((state.delay - 0.88) / (tempo.countdown - 0.88))
      : 0;
  const point =
    moved && state.phase === 'point'
      ? ease(((state.finalPoint ? tempo.finalPoint : tempo.point) - state.delay) / 0.48) *
        (state.finalPoint ? 1 : ease(state.delay / 0.46))
      : 0;
  const intensity =
    moved && state.ignition() && state.phase === 'ready' && [12, 18, 20].includes(state.round)
      ? 2.5 * Math.sin((Math.PI * state.delay) / tempo.serve)
      : 0;
  const finish = point * (state.finalPoint ? 1.42 : 1);
  const pan = finish * (state.lastWin ? state.ai : state.x) * 0.29;
  const depth = finish * (state.lastWin ? -state.aiZ : state.z) * 0.23;
  const arc = 4 * lead * (1 - lead);
  camera.fov = (state.follow ? 38 : 43) - (state.motionOK ? surge * 1.48 : 0) + intensity - 3.2 * finish;
  camera.position.set(
    state.cx - lead * 2.6 - arc * 0.77 + pan * 0.32,
    21.6 + state.cz * 0.16 - lead * 13.2 - finish * 1.1 + arc * 0.54,
    34 + state.cz - lead * 16.4 - finish * 1.28,
  );
  camera.lookAt(state.cx + pan, lead * 0.57, 2.44 + state.cz * 0.68 + lead * 3.62 + depth);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
