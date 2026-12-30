import * as T from 'three';
import { createVinyl } from './Vinyl42.mjs';
import type { Athlete } from './athletes';
import { batchCourtParts } from './courtParts';

export const unit = 3.5;
export function athlete(id: number, opaque = true, software = false, shareLayers = false) {
  const model = new T.Group() as Athlete;
  const rig = createVinyl(T, id, { court: true, sharedInk: shareLayers || (!opaque && software) });
  if (opaque) batchCourtParts(rig.root);
  model.userData.number = id;
  model.name = 'Vinyl42_' + id;
  model.add(rig.root);
  rig.root.scale.setScalar(unit);
  model.userData.vinyl = rig;
  model.parts = {
    Racket: rig.racket,
    ShoeL: rig.root.getObjectByName('Foot_L'),
    ShoeR: rig.root.getObjectByName('Foot_R'),
  };
  model.skin = rig.root.getObjectByName('Jersey');
  return model;
}

export function play(m: Athlete, k: number, t: number, repeat = false) {
  const rig = m.userData.vinyl;
  m.userData.clip = k;
  rig.sample(k, repeat ? t % rig.clips[k].duration : t);
}
