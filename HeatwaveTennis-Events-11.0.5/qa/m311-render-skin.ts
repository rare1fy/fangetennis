// QA-only feasibility probe. Keep the original meshes alive to compare every
// deformed vertex with the equivalent two batched, independently bound meshes.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { athlete, play } from '../src/present/vinyl';
import { disposeScenes } from '../src/present/dispose';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
globalThis.Path2D = class {} as any;
globalThis.document = {createElement:canvas} as any;
const rows=[];
for(let id=0;id<6;id++){
  const model=athlete(id,true,true);
  const skin:T.SkinnedMesh[]=[];
  model.traverse(o=>{if(o instanceof T.SkinnedMesh)skin.push(o)});
  assert.equal(skin.length,6);
  const materials=[...new Set(skin.map(o=>o.material))];
  assert.equal(materials.length,2);
  const batches=materials.map(material=>{
    const parts=skin.filter(o=>o.material===material);
    const parent=parts[0].parent!;
    assert(parts.every(p=>p.parent===parent&&p.bindMatrix.equals(parts[0].bindMatrix)));
    const geo=mergeGeometries(parts.map(o=>o.geometry));
    const bones:T.Bone[]=[], inverses:T.Matrix4[]=[];
    const joints=geo.attributes.skinIndex.array;
    let k=0;
    for(const obj of parts) {
      const count=obj.geometry.attributes.skinIndex.array.length;
      for(let j=0;j<count;j++)joints[k++] += bones.length;
      bones.push(...obj.skeleton.bones);
      inverses.push(...obj.skeleton.boneInverses);
    }
    const merged=new T.SkinnedMesh(geo,material);
    merged.bind(new T.Skeleton(bones,inverses),parts[0].bindMatrix);
    merged.frustumCulled=false;
    parent.add(merged);
    return {parts,merged};
  });
  const v=new T.Vector3(),w=new T.Vector3();
  let count=0, maxError=0, changed=0;
  const clips=[1,2,4,5,8,14],samples=[.025,.095,.155,.28,.43];
  for(const clip of clips)for(const t of samples){
    model.position.set(id-3,.1,t*20);
    model.rotation.y=t*8+id;
    play(model,clip,t);
    model.updateMatrixWorld(true);
    for(const {parts,merged} of batches){
      let n=0;
      for(const obj of parts){
        assert(obj.matrixWorld.equals(merged.matrixWorld));
        for(let j=0;j<obj.geometry.attributes.position.count;j++){
          obj.getVertexPosition(j,v).applyMatrix4(obj.matrixWorld);
          merged.getVertexPosition(n++,w).applyMatrix4(merged.matrixWorld);
          count++;
          if(!v.equals(w)){changed++;maxError=Math.max(maxError,v.distanceTo(w))}
        }
      }
      assert.equal(merged.geometry.attributes.position.count,n);
    }
  }
  rows.push({id,source:skin.length,batches:batches.length,poses:clips.length*samples.length,count,maxError,changed});
  disposeScenes(model);
}
console.table(rows);
writeFileSync('qa-output/m3/night9/render/skin-precheck.json',JSON.stringify(rows,null,2));
assert(rows.every(r=>r.changed===0));
