import { Vector3 } from 'three';

// Move the straight fitting mesh to the middle of the movement range
// before the inverse bind matrices are calculated. Rotate points along
// arcs rather than using linear blends, which would bake a pinched
// shoulder or a flattened kneecap into the reference surface itself.
export function fitNeutralStance({ g, bones, body }) {
  if (!body?.hipHeight || body.stance) return;
  const { position, skinWeight, skinIndex } = g.attributes;
  const stance = (body.stance = {
    spread: 0.81,
    elbow: -0.9,
    hip: -0.38,
    knee: 0.76,
    shoe: -0.38,
  });
  const p = new Vector3();
  const forward = new Vector3(1, 0, 0);
  const lateral = new Vector3(0, 0, 1);
  const parts = new Map(bones.map((bone, i) => [bone.name, i]));
  for (const s of [-1, 1]) {
    const id = (name) => parts.get(name + (s < 0 ? 'R' : 'L'));
    const arm = id('Arm'),
      fore = id('Elbow'),
      palm = id('Wrist');
    const thigh = id('Hip'),
      shin = id('Knee'),
      boot = id('Shoe');
    const cap = bones.length;
    bones.push({
      name: 'Deltoid' + (s < 0 ? 'R' : 'L'),
      translation: bones[arm].translation,
    });
    const chest = parts.get('Chest');
    const spine = parts.get('Spine');
    const shoulder = new Vector3((s * body.shoulderWidth) / 2, body.shoulderHeight, 0);
    const elbow = shoulder.clone().add(new Vector3(0, -body.upperArm, 0));
    const hip = new Vector3((s * body.hipWidth) / 2, body.hipHeight, body.hipDepth);
    const knee = hip.clone().add(new Vector3(0, -body.thigh, 0));
    const ankle = knee.clone().add(new Vector3(0, -body.shin, 0));
    for (let v = 0; v < position.count; v++) {
      let sleeve = 0,
        lower = 0,
        leg = 0,
        calf = 0,
        foot = 0;
      for (let j = 0; j < 4; j++) {
        const k = skinIndex.getComponent(v, j);
        const w = skinWeight.getComponent(v, j);
        if (k === arm || k === fore || k === palm) sleeve += w;
        if (k === fore || k === palm) lower += w;
        if (k === thigh || k === shin || k === boot) leg += w;
        if (k === shin || k === boot) calf += w;
        if (k === boot) foot += w;
      }
      if (!leg && !sleeve) continue;
      p.fromBufferAttribute(position, v);
      if (lower)
        p.sub(elbow)
          .applyAxisAngle(forward, stance.elbow * lower)
          .add(elbow);
      if (sleeve)
        p.sub(shoulder)
          .applyAxisAngle(lateral, s * stance.spread * sleeve)
          .add(shoulder);
      if (foot)
        p.sub(ankle)
          .applyAxisAngle(forward, stance.shoe * foot)
          .add(ankle);
      if (calf)
        p.sub(knee)
          .applyAxisAngle(forward, stance.knee * calf)
          .add(knee);
      if (leg)
        p.sub(hip)
          .applyAxisAngle(forward, stance.hip * leg)
          .add(hip);
      position.setXYZ(v, p.x, p.y, p.z);

      // The axilla and deltoid must move along the outside of the arc.
      // Replace part of the torso/arm pair by the shoulder's halfway frame.
      // Keep the same mean influence, including at split UV seams.
      if (sleeve <= 0 || sleeve >= 1) continue;
      const weights = [];
      let torso = 0,
        upper = 0;
      for (let j = 0; j < 4; j++) {
        const k = skinIndex.getComponent(v, j);
        const w = skinWeight.getComponent(v, j);
        if (!w) continue;
        if (k === chest || k === spine) torso += w;
        if (k === arm) upper += w;
        weights.push([k, w]);
      }
      const shift = Math.min(torso, upper) * 0.92;
      if (shift < 0.0001) continue;
      for (const pair of weights) {
        if (pair[0] === chest || pair[0] === spine) pair[1] *= 1 - shift / torso;
        if (pair[0] === arm) pair[1] -= shift;
      }
      weights.push([cap, 2 * shift]);
      weights.sort((a, b) => b[1] - a[1]);
      const total = weights.slice(0, 4).reduce((sum, pair) => sum + pair[1], 0);
      for (let j = 0; j < 4; j++) {
        skinIndex.setComponent(v, j, weights[j]?.[0] ?? 0);
        skinWeight.setComponent(v, j, (weights[j]?.[1] ?? 0) / total);
      }
    }
  }
}
