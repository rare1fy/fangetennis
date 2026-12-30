import {readFile,writeFile} from 'node:fs/promises';
const dir='qa-output/m3/online-final/input';
const report={};
function percentiles(list){
 const values=list.filter(Number.isFinite).sort((a,b)=>a-b);
 const pct=q=>values[Math.ceil(q*values.length)-1];
 return [values.length,pct(.5),pct(.95),values.at(-1)];
}
for(const build of ['before','after']){
 const v=report[build]={frames:0,ticks:0,peak:0,rows:[]};
 const events=[];
 for(const suffix of ['','2','3']){
   const read=async stem=>JSON.parse(await readFile(dir+'/'+build+suffix+'/'+stem+'.json','utf8'));
   const result=await read('summary');
   v.frames+=result.frames;v.ticks+=result.simulation;v.peak=Math.max(v.peak,...result.peakInputsPerSecond);
   events.push(...(await read('trace')).events);
 }
 for(const seat of [0,1])for(const kind of ['adjust','centre','release']){
   const chosen=events.filter(e=>e.seat===seat&&e.kind===kind);
   v.rows.push({seat,kind,n:chosen.length,dispatch:percentiles(chosen.map(e=>e.dispatch)),
     addedUplink:percentiles(chosen.map(e=>e.wire-e.dispatch)),applied:percentiles(chosen.map(e=>e.applied))});
 }
}
await writeFile(dir+'/aggregate.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
