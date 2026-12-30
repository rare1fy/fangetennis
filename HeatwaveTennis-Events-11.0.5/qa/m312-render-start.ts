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
import {batchCourtSkin} from '../src/present/courtSkin';

const runs=[];
for(let i=0;i<36;i++){
  const start=performance.now();
  const model=athlete(i%6,true,false,true);
  const ready=performance.now();
  batchCourtSkin(model);
  const end=performance.now();
  runs.push({hero:i%6,build:ready-start,group:end-ready});
  disposeScenes(model);
}
writeFileSync('qa-output/m3/night10/render/setup.json',JSON.stringify(runs,null,2));
const times=runs.slice(6).map(x=>x.group).sort((a,b)=>a-b);
console.log('first',runs[0].group,'steady median',times[15],'p95',times[28]);
