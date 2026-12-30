import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import sharp from 'sharp';
const base=resolve('qa-output/m3/night5/render');
const dir=process.argv[2]||'ctrlproof';
const refs=JSON.parse(readFileSync(resolve(base,dir,'shots.json'),'utf8'));
for(const target of process.argv.slice(3)){
  const frames=JSON.parse(readFileSync(resolve(base,target,'shots.json'),'utf8'));
  const results={};
  for(const key of Object.keys(refs)){
    const [a,b]=await Promise.all([dir,target].map(d=>sharp(resolve(base,d,key+'.png')).ensureAlpha().raw().toBuffer()));
    if(a.length!==b.length)throw Error('Resolution mismatch');
    let max=0,pixels=0;
    for(let i=0;i<a.length;i+=4){
      let diff=0;
      for(let j=i;j<i+4;j++)diff=Math.max(diff,Math.abs(a[j]-b[j]));
      if(diff>0)pixels++;
      max=Math.max(diff,max);
    }
    const proof=results[key]={frames:frames[key],refs:refs[key],max,pixels};
    console.log(target,key,proof.frames.time,proof.refs.time,proof.pixels,proof.max);
  }
  writeFileSync(resolve(base,target,'pixels.json'),JSON.stringify(results,null,2));
}
