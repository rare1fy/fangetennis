import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { athlete, play } from '../src/present/vinyl';
import { disposeScenes } from '../src/present/dispose';
import { equipRacket } from '../src/present/rackets';
import { updateEchoes, type Echo } from '../src/present/courtEcho';
import { batchCourtSkin, canBatchCourtSkin } from '../src/present/courtSkin';

function collect(model: T.Object3D) {
  const parts: T.SkinnedMesh[] = [];
  model.traverseVisible(o => { if (o instanceof T.SkinnedMesh) parts.push(o); });
  return parts;
}
it('keeps six athletes’ world positions, bone weights, draw order, echo silhouettes and racket swaps', () => {
  vi.stubGlobal('Path2D', class {});
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  let samples=0;
  try {
    for(const id of [0,3,1,2,4,5]) {
      const old=athlete(id,true,false,true), now=athlete(id,true,false,true);
      const raw=collect(now);
      expect(raw).toHaveLength(6);
      const refs=raw.flatMap(o=>o.skeleton.bones), mats=raw.map(o=>o.material);
      batchCourtSkin(now);
      const packed=collect(now);
      expect(packed).toHaveLength(2);
      expect(packed[0].material===mats[0]&&packed[1].material===mats[2]).toBe(true);
      expect(packed.flatMap(o=>o.skeleton.bones).every((b,i)=>b===refs[i])).toBe(true);
      expect(packed.flatMap(o=>o.skeleton.bones)).toHaveLength(44);
      for(const mesh of packed){
        const original=raw.filter(part=>part.material===mesh.material);
        const indices=mesh.geometry.index!.array;
        let vertex=0,element=0,delta=0;
        for(const part of original) {
          const pos=part.geometry.attributes.position;
          for(const index of part.geometry.index!.array)if(index+vertex!==indices[element++])delta++;
          for(const name of ['position','normal','uv','skinWeight']){
            const attr=part.geometry.attributes[name];
            if(!attr)continue;
            const dst=mesh.geometry.attributes[name];
            for(let j=0;j<attr.array.length;j++)if(attr.array[j]!==dst.array[vertex*attr.itemSize+j])delta++;
          }
          vertex+=pos.count;
        }
        expect(element).toBe(indices.length);
        expect(delta).toBe(0);
      }
      const before=collect(old);
      const v=new T.Vector3(),w=new T.Vector3();
      let errors=0;
      for(const clip of [1,2,4,5,8,14]) for(const t of [.025,.095,.155,.28,.43]){
        for(const m of [old,now]){
          m.position.set(id-3,.1,t*20);
          m.rotation.y=t*8+id;
          play(m,clip,t);
          m.updateMatrixWorld(true);
        }
        const count=[0,0];
        for(const [part,mesh] of before.entries()){
          const group=part<2?0:1;
          for(let j=0;j<mesh.geometry.attributes.position.count;j++){
            mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld);
            packed[group].getVertexPosition(count[group]++,w).applyMatrix4(packed[group].matrixWorld);
            samples++;
            if(!v.equals(w))errors++;
          }
        }
      }
      expect(errors).toBe(0);
      const scene = new T.Scene(), queues: Echo[][]=[[],[]];
      let time=1;
      for(const token of [undefined,'racket-tide',undefined]) {
        for(const [k,model] of [old,now].entries()){
          equipRacket(model.parts.Racket,-1,time,.1,false,true,token);
          updateEchoes(scene,queues[k],model,time,true,1,-1);
        }
        const [a,b]=queues.map(q=>q[0].geometry);
        const p=a.attributes.position.array,q=b.attributes.position.array;
        expect(p.length).toBe(q.length);
        expect(p.every((n,i)=>n===q[i])).toBe(true);
        const x=a.index!.array,y=b.index!.array;
        expect(x.length).toBe(y.length);
        expect(x.every((n,i)=>n===y[i])).toBe(true);
        time++;
      }
      const release=packed.map(mesh=>vi.spyOn(mesh.skeleton,'dispose'));
      disposeScenes(scene,old,now);
      for(const dispose of release)expect(dispose).toHaveBeenCalledOnce();
    }
    expect(samples).toBe(570720);
  } finally {vi.unstubAllGlobals();}
});


it('requires confirmed GPU, WebGL2 and float vertex textures',()=>{
  const caps={isWebGL2:true,floatVertexTextures:true};
  expect(canBatchCourtSkin(false,caps)).toBe(true);
  expect(canBatchCourtSkin(true,caps)).toBe(false);
  expect(canBatchCourtSkin(undefined,caps)).toBe(false);
  expect(canBatchCourtSkin(false)).toBe(false);
  expect(canBatchCourtSkin(false,{...caps,isWebGL2:false})).toBe(false);
  expect(canBatchCourtSkin(false,{...caps,floatVertexTextures:false})).toBe(false);
});
