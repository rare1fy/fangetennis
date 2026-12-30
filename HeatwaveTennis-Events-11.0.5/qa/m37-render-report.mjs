import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const base=resolve('qa-output/m3/night5/render');
const results=[];
const r=x=>Math.round(x*10)/10;
const max=list=>r(Math.max(0,...list));
for(const name of readdirSync(base)){
  const read=file=>JSON.parse(readFileSync(resolve(base,name,file+'.json'),'utf8'));
  if(!existsSync(resolve(base,name,'pick.json'))) continue;
  const p=read('pick'),s=read('solo'),first=s[0],live=s.filter(x=>x.phase==='live'),stable=live.filter(x=>x.time>6);
  const menu=p.menu?.slice(1).map((t,i)=>t-p.menu[i])??[];
  const row={
    name,
    jobs:p.stats?.length,
    menu:max(menu),
    late:max(menu.slice(5)),
    warm:r(p.stats?.reduce((a,x)=>a+x.ms,0)??0),
    start:r(first.ts-p.at),
    cpu:r(first.end-first.ts),
    submit:r(first.sent-first.submit),
    progs:first.programs,
    max:max(s.map(x=>x.gap)),
    first5:r(s[4].ts-p.at),
    liveAt:r(live[0].ts-p.at),
    hitAt:r(s.find(x=>x.turn>=1)?.ts-p.at),
    tris:first.tris,
    fps:r(1000*live.length/live.reduce((a,x)=>a+x.gap,0)),
    p50:r(live.map(x=>x.gap).sort((a,b)=>a-b)[Math.floor(live.length/2)]),
    slow:live.filter(x=>x.gap>100).length,
    rally:max(live.map(x=>x.gap)),
    stable:r(1000*stable.length/stable.reduce((a,x)=>a+x.gap,0))
  };
  results.push(row);
}
writeFileSync(resolve(base,'metrics.json'),JSON.stringify(results,null,2));
for(const row of results)console.log(Object.values(row).join(' '));
