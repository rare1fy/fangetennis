import { it, expect } from 'vitest';
import * as T from 'three';
import { createArena } from '../src/present/arena';
import { disposeScenes } from '../src/present/dispose';

it('keeps the original index order and all camera-facing triangles throughout the rally box', () => {
  const scene = new T.Scene();
  const update = createArena(scene).batchScenery(true)!;
  const deck = scene.children.find(o => o instanceof T.Group)!;
  const chunk = deck.children.find(o => (o as T.Mesh).geometry?.index?.usage === T.DynamicDrawUsage) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const g = chunk.geometry, index = g.index!, pos = g.attributes.position;
  const full = index.array.slice();
  const camera = new T.PerspectiveCamera(43,9/16,.1,260);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), normal = new T.Vector3(), ray = new T.Vector3();
  try {
    for (const x of [-4,0,4]) for (const y of [18.5,24.5]) for (const z of [29,39]) {
      camera.position.set(x,y,z);
      camera.lookAt(0,0,2.44);
      camera.updateMatrixWorld();
      chunk.material.side = T.DoubleSide;
      update(camera);
      const original = index.array.slice(0,g.drawRange.count);
      chunk.material.side = T.FrontSide;
      update(camera);
      const reduced = index.array.slice(0,g.drawRange.count);
      expect(reduced.length).toBeLessThan(original.length);
      let k = 0, missed = 0;
      for(let i=0;i<original.length;i+=3){
        if(reduced[k]===original[i] && reduced[k+1]===original[i+1] && reduced[k+2]===original[i+2]){
          k+=3;
          continue;
        }
        a.fromBufferAttribute(pos,original[i]);
        b.fromBufferAttribute(pos,original[i+1]);
        c.fromBufferAttribute(pos,original[i+2]);
        normal.crossVectors(b.sub(a),c.sub(a)).normalize();
        if(normal.dot(ray.subVectors(camera.position,a))>=-.49999)missed++;
      }
      expect(missed).toBe(0);
      expect(k).toBe(reduced.length);
      const version=index.version;
      update(camera);
      expect(index.version).toBe(version);
    }
    for(const lens of [camera,new T.OrthographicCamera(-14,14,22,-22,.1,260)]){
      lens.position.set(lens===camera?4.01:0,21.6,34);
      lens.lookAt(0,0,2.44);
      lens.updateMatrixWorld();
      chunk.material.side=T.DoubleSide;
      update(lens);
      const original=index.array.slice(0,g.drawRange.count);
      chunk.material.side=T.FrontSide;
      update(lens);
      expect(index.array.slice(0,g.drawRange.count)).toEqual(original);
    }
    camera.position.set(0,21.6,34);
    camera.updateMatrixWorld();
    chunk.castShadow=true;
    update(camera);
    expect(index.array).toEqual(full);
    expect(g.drawRange.count).toBe(full.length);
  } finally { disposeScenes(scene); }
});
