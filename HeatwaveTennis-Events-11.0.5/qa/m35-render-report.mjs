import { readFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const base = resolve('qa-output/m3/night3/render');
const results={};
const ms=n=>Math.round(n*10)/10;
const framesOf=(dir, file)=>JSON.parse(readFileSync(resolve(base,dir,file+'.json'),'utf8'));
for(const dir of readdirSync(base)){
  if(!existsSync(resolve(base,dir,'fusion.json'))) continue;
  const data=framesOf(dir,'fusion'),solo=framesOf(dir,'solo'), start=data.findIndex(f=>f.phase==='live'&&f.guest);
  if(start<0)continue;
  const end=data.findIndex((f,i)=>i>start&&!f.guest);
  const ready=data.slice(0,start);
  const first=data.slice(start,end);
  const second=data.slice(end).filter(f=>f.guest);
  function state(list){
    const max=fn=>ms(Math.max(...list.map(fn)));
    return {n:list.length,total:ms(list.reduce((a,b)=>a+b.gap,0)),maxGap:max(f=>f.gap),maxCPU:max(f=>f.end-f.ts),slow100:list.filter(f=>f.gap>100).length,
      slow34:list.filter(f=>f.gap>34).length,worstCall:max(f=>f.calls),programs:max(f=>f.programs)};
  }
  const r=results[dir]={
    solo:state(solo),
    firstReadyCPU:ms(data[0].end-data[0].ts),
    ready:state(ready.slice(1)),
    first:state(first),
    second:state(second),
    firstToSecond:ms(data[end].ts-data[start].ts),
    wall:ms(data[end].ts-data[0].ts)
  };
  console.log(dir,r.firstReadyCPU,r.ready.maxGap,r.ready.programs,'|',r.first.maxGap,r.first.maxCPU,r.first.slow100,r.first.programs,'|',r.firstToSecond,r.second.maxGap,r.wall);
}
writeFileSync(resolve(base,'metrics.json'),JSON.stringify(results,null,2));
