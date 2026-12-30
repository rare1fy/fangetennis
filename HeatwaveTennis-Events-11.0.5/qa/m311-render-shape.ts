import * as T from 'three';
import { Match } from '../src/core/match';
import { athlete, play } from '../src/present/vinyl';
import { equipRacket } from '../src/present/rackets';
import { disposeScenes } from '../src/present/dispose';
import { writeFileSync } from 'node:fs';
const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
globalThis.Path2D = class {} as any;
globalThis.document = {createElement:canvas} as any;
const game=new Match();
const scans=[];
for(let id=0;id<6;id++){
 for(const kind of ['standard','tide','guest']){
  const m=athlete(id,kind!=='guest',true);
  play(m,1,.25);
  if(kind==='tide') equipRacket(m.parts.Racket,-1,4,.1,true,true,'racket-tide');
  m.updateMatrixWorld(true);
  const groups={},raw=[];
  const empty=()=>({calls:0,vertices:0,shadows:0,tris:0,bones:0});
  const total=empty();
  m.traverseVisible(o=>{
    if(!(o instanceof T.Mesh))return;
    const g=o.geometry, attrs=g.attributes;
    let node=o, ancestors=[];
    while(node){ ancestors.push(node.name);node=node.parent }
    const key=ancestors.includes('Racket')?o.name==='Strings'?'strings':'racket':
      o instanceof T.SkinnedMesh?'rig':
      o.userData.surface==='hair'?'hair':ancestors.includes('Head_'+id)?'head':'body';
    const tris=(g.index?.count??attrs.position.count)/3;
    const vertices=attrs.position.count;
    const data={tris,vertices,bones:o.skeleton?.bones.length??0,calls:1,shadows:vertices>60?1:0};
    const group=groups[key]??=empty();
    for(const k in data){group[k]+=data[k];total[k]+=data[k];}
    const bones=o.skeleton?.bones.map(b=>({id:b.id,name:b.name}));
    const bind=o.bindMatrix?.toArray();
    const material={id:o.material.id,name:o.material.name,color:o.material.color?.getHexString(),metalness:o.material.metalness,roughness:o.material.roughness,side:o.material.side,map:o.material.map?.id,vertexColors:o.material.vertexColors};
    raw.push({name:o.name,parent:o.parent?.name,key,material,bind,boneRefs:bones,...data,layer:o.material.userData.inkLayer??o.material.customProgramCacheKey(),surface:o.userData.surface,attrs:Object.keys(attrs),indexed:!!g.index});
  });
  const actor=game.names[id];
  scans.push({id,actor,kind,total,groups,raw});
  if(kind==='standard')console.log(actor,groups,total);
  disposeScenes(m);
 }
}
writeFileSync('qa-output/m3/night9/render/geometry.json',JSON.stringify(scans,null,2));
