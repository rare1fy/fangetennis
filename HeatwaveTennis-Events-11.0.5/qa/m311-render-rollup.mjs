import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const dir=resolve('qa-output/m3/night9/render');
const json=(name,id)=>JSON.parse(readFileSync(resolve(dir,name,id+'.json'),'utf8'));
const sum=(a,fn)=>a.reduce((s,x)=>s+fn(x),0);
const r=n=>Math.round(n*100)/100;
function stats(a){
 const q=(f,p=.95)=>r(a.map(f).sort((a,b)=>a-b)[Math.floor(a.length*p)]);
 const seconds=sum(a,x=>x.gap)*.001;
 return {n:a.length,seconds:r(seconds),fps:r(a.length/seconds),p95:q(x=>x.gap),late:r(a.filter(x=>x.gap>100).length/seconds),cpu:r(q(x=>x.end-(x.beginReport||x.ts),.5)),peak:q(x=>x.end-(x.beginReport||x.ts)),actor:q(x=>x.afterRig-x.beforeRig),webgl:q(x=>x.sent-x.submit),filter:q(x=>x.faces||x.cull||0),tris:q(x=>x.tris,.5),calls:q(x=>x.calls,.5)};
}
const summary={},same={};
for (const key of ['base','mask']){
 const all=[];
 for(const run of ['A','B']){
   const name=key+run;
   if(!existsSync(resolve(dir,name,'dual2.json')))continue;
   for(const i of [1,2]){
     const a=json(name,'dual'+i).filter(x=>x.phase==='live');
     assert(a.every(x=>x.hero===(i===1?0:3)&&x.rival===(i===1?3:0)&&x.net&&x.visible==='visible'));
     const repeat=a.filter((x,k)=>k&&x.time===a[k-1].time);
     const still=a.filter((x,k)=>k&&x.time===a[k-1].time&&x.x===a[k-1].x&&x.z===a[k-1].z&&x.age===a[k-1].age&&x.tris===a[k-1].tris);
     same[name+i]={n:a.length,sameTime:repeat.length,sameTimePositionBallAgeAndTris:still.length};
     all.push(...a);
   }
 }
 summary['room-'+key]=stats(all);
 summary['normal-'+key]=stats(all.filter(x=>!x.guest&&!x.focus));
 for(const type of ['single','dual']){
   const frames=[];
   for(const label of ['fixed','fixed2'])for(const i of (type==='dual'?[1,2]:[1]))for(const n of [1,2]){
     const file=type+i+'-'+key+n;
     if(existsSync(resolve(dir,label,file+'.json')))frames.push(...json(label,file));
   }
   if(frames.length)summary[type+'-'+key]=stats(frames);
 }
}
console.table(summary);
console.table(same);
writeFileSync(resolve(dir,'rollup.json'),JSON.stringify({summary,same},null,2));
