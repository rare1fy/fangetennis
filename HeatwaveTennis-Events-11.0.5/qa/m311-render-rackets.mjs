import {build} from 'esbuild';
import {resolve} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=resolve('qa-output/m3/night9/render');
const src=await readFile('src/present/rackets/design.ts','utf8');
const outfile=resolve(dir,'rackets.mjs');
const code=src
  .replace('  strings(b, theme);', '  const a=b.indices.length/3; strings(b, theme); const s=b.indices.length/3;')
  .replace('  if (skin) islandFinish(b, skin);','  const f=b.indices.length/3; if (skin) islandFinish(b, skin);')
  .replace('  const mesh = b.mesh(mat);', '  const mesh = b.mesh(mat);mesh.userData={grip:a,net:s-a,frame:f-s,finish:b.indices.length/3-f};')
  + '\nexport const styles = themes.map(f=>f.name);';
await build({stdin:{contents:code,resolveDir:resolve('src/present/rackets'),loader:'ts'},bundle:true,external:['three'],format:'esm',platform:'node',outfile});
const {racketModel,styles}=await import(pathToFileURL(outfile).href);
const table=[];
for(const [idx,name] of [...styles,'racket-tide','skin-1','skin-2','skin-3'].entries()){
  const mesh=idx<styles.length?racketModel(idx):racketModel(4,name);
  const g=mesh.geometry, attrs=Object.values(g.attributes);
  const vertices=g.attributes.position.count, tris=g.index.count/3;
  const uniq=new Map(), map=[], equal=new Set(), zero=new Set();
  let tiny=0;
  for(let i=0;i<vertices;i++){
    const k=attrs.map(a=>{
      const len=a.array.BYTES_PER_ELEMENT*a.itemSize;
      return Buffer.from(a.array.buffer,a.array.byteOffset+i*len,len).toString('hex');
    }).join('');
    if(!uniq.has(k))uniq.set(k,uniq.size);
    map.push(uniq.get(k));
  }
  for(let j=0;j<g.index.count;j+=3){
    const ids=Array.from(g.index.array.slice(j,j+3)), p=g.attributes.position;
    const edge=(a,b)=>Math.hypot(...[0,1,2].map(k=>(p.array[ids[a]*3+k]-p.array[ids[b]*3+k])*1000));
    if(Math.max(edge(0,1),edge(0,2),edge(1,2))<10)tiny++;
    equal.add(ids.map(i=>map[i]).sort((a,b)=>a-b).join(','));
    zero.add(ids.map(i=>[p.getX(i),p.getY(i),p.getZ(i)].join(':')).sort().join(','));
  }
  assert.equal(Object.values(mesh.userData).reduce((a,b)=>a+b),tris);
  table.push({name,vertices,vertexDup:vertices-uniq.size,tris,triDup:tris-equal.size,overlap:tris-zero.size,tiny,...mesh.userData});
  mesh.material.dispose();g.dispose();
}
console.table(table);
await writeFile(resolve(dir,'rackets.json'),JSON.stringify(table,null,2));
