import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { athlete, play } from '../src/present/vinyl';
import { equipRacket } from '../src/present/rackets';
import { disposeScenes } from '../src/present/dispose';
import { rallyFaces } from './m311-render-faces';

it('preserves front faces and index order across both sides of the court for every hero', () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
  vi.stubGlobal('Path2D',class {});
  vi.stubGlobal('document',{ createElement: () => ({ getContext: () => ctx }) });
  const cull = rallyFaces();
  const view = new T.PerspectiveCamera(43,9/16,.1,260);
  view.position.set(0,21.6,34);
  view.lookAt(0,0,2.44);
  view.updateMatrixWorld();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), eye = new T.Vector3();
  try {
    for (let id=0;id<6;id++) {
      const m = athlete(id,true,true);
      equipRacket(m.parts.Racket,-1,4,.1,true,true,'racket-tide');
      const originals = new Map<T.Mesh, {array: T.TypedArray, count: number}>();
      m.traverse(o => {
        if(o instanceof T.Mesh && o.geometry.index) originals.set(o,{array:o.geometry.index.array,count:o.geometry.drawRange.count});
      });
      for (let s=0;s<16;s++) {
        play(m,[1,14,4,5][s%4],.1+s*.02);
        m.rotation.y=s*Math.PI/8;
        m.position.set(s%2?-5:5,0,s%2?-10:10);
        m.updateMatrixWorld(true);
        cull.select(view,[m]);
        let removed=0, missed=0;
        originals.forEach(({array:full},mesh)=>{
          const g=mesh.geometry,index=g.index!,pos=g.attributes.position;
          if(index.array===full)return;
          expect(mesh).not.toBeInstanceOf(T.SkinnedMesh);
          expect(mesh.parent?.name.startsWith('Head_')).toBe(true);
          expect(mesh.material.side).toBe(T.FrontSide);
          expect(mesh.material.transparent).toBe(false);
          eye.copy(view.position).applyMatrix4(new T.Matrix4().copy(mesh.matrixWorld).invert());
          let k=0;
          for(let j=0;j<full.length;j+=3){
            if(k<g.drawRange.count && index.array[k]===full[j] && index.array[k+1]===full[j+1] && index.array[k+2]===full[j+2]){
              k+=3;
              continue;
            }
            a.fromBufferAttribute(pos,full[j]);
            b.fromBufferAttribute(pos,full[j+1]).sub(a);
            c.fromBufferAttribute(pos,full[j+2]).sub(a);
            b.cross(c).normalize();
            if(b.dot(eye)-b.dot(a)>=-.35999*eye.length())missed++;
            removed++;
          }
          expect(k).toBe(g.drawRange.count);
        });
        expect(removed).toBeGreaterThan(0);
        expect(missed).toBe(0);
        cull.restore();
        originals.forEach(({array,count},mesh)=>{
          expect(mesh.geometry.index!.array===array).toBe(true);
          expect(mesh.geometry.drawRange.count).toBe(count);
        });
      }
      disposeScenes(m);
    }
  } finally {
    cull.restore();
    vi.unstubAllGlobals();
  }
});
