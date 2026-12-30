import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const out=resolve('qa-output/m3/night6/render');
await mkdir(out,{recursive:true});
const outfile=resolve(out,'material-probe.mjs');
await build({entryPoints:['src/present/vinyl.ts'],platform:'node',format:'esm',bundle:true,external:['three'],outfile});
const ctx=new Proxy({},{get:()=>()=>({addColorStop(){},width:30})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D=class {};
const {athlete}=await import(pathToFileURL(outfile).href);
const collect=rig=>{const meshes=[];rig.traverse(o=>{if(o.isMesh)meshes.push(o)});return meshes};
const result=[];
for(let id=0;id<6;id++){
 for(const opaque of [true,false]){
  const original=athlete(id,opaque,false,false),shared=athlete(id,opaque,false,true);
  const a=collect(original),b=collect(shared);
  assert.equal(a.length,b.length);
  const layers=new Set();
  let tris=0;
  for(const [i,p] of a.entries()){
   const q=b[i],x=p.material,y=q.material;
   assert.equal(p.name,q.name);assert.equal(x.side,y.side);assert.equal(x.opacity,y.opacity);
   assert.equal(x.color?.getHex(),y.color?.getHex());assert.equal(x.roughness,y.roughness);
   assert.equal(x.metalness,y.metalness);assert.equal(x.vertexColors,y.vertexColors);
   assert.deepEqual(p.geometry.index?.array,q.geometry.index?.array);
   for(const [key,attr] of Object.entries(p.geometry.attributes)){
    assert.deepEqual(attr.array,q.geometry.attributes[key].array,p.name+' '+key);
   }
   tris+=(p.geometry.index?.count??p.geometry.attributes.position.count)/3;
   const key=x.customProgramCacheKey();
   if(!key.startsWith('courtInk3_'))continue;
   const layer=Number(key.split('_')[1]);
   const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
   y.onBeforeCompile(shader,{});
   assert.equal(y.userData.inkLayer,layer);
   assert.equal(shader.uniforms.courtLayer.value,layer);
   assert.equal(y.customProgramCacheKey(),'courtInk3_guest');
   layers.add(layer);
  }
  result.push({id,opaque,parts:a.length,tris,layers:[...layers]});
  original.userData.vinyl.dispose();
  shared.userData.vinyl.dispose();
 }
}
await writeFile(resolve(out,'materials.json'),JSON.stringify(result,null,2));
console.log('Verified',result.length,'rigs,',result.reduce((n,r)=>n+r.parts,0),'parts');
