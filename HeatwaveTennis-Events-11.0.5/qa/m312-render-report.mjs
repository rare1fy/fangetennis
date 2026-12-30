import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const r=n=>Math.round(n*100)/100;
const metrics={
  gap:x=>x.gap,uploads:x=>x.skinUploads||0,floats:x=>x.skinFloats||0,logic:x=>x.ts-x.beginReport,scene:x=>x.beforeRig-x.ts,actor:x=>x.afterRig-x.beforeRig,partner:x=>x.partner||0,
  effects3D:x=>x.submit-x.afterRig,webgl:x=>x.sent-x.submit,sync:x=>x.sync||0,
  crowd:x=>x.crowdEnd-x.crowdAt,cull:x=>x.cullEnd-x.crowdEnd,post:x=>x.beforeFX-x.sent,
  effects2D:x=>x.afterFX-x.beforeFX,hud:x=>x.end-x.afterFX,total:x=>x.end-x.beginReport,calls:x=>x.calls,tris:x=>x.tris,
};
function stats(list){
  if(!list.length)return;
  const result={n:list.length};
  for(const [name,fn] of Object.entries(metrics)){
    const x=list.map(fn).sort((a,b)=>a-b);
    result[name]={avg:r(x.reduce((a,b)=>a+b,0)/x.length),p50:r(x[Math.floor(x.length*.5)]),p95:r(x[Math.floor(x.length*.95)]),p99:r(x[Math.floor(x.length*.99)]),max:r(x.at(-1))};
  }
  return {...result,fps:r(list.length*1000/list.reduce((a,b)=>a+b.gap,0)),slow33:list.filter(x=>x.gap>33.5).length,slow50:list.filter(x=>x.gap>50.1).length,slow100:list.filter(x=>x.gap>100).length};
}
for(const dir of process.argv.slice(2)){
 const root=resolve('qa-output/m3/night10/render',dir);
 const report=[];
 for(const id of [1,2]){
  const a=JSON.parse(readFileSync(resolve(root,'dual'+id+'.json')));
  const live=a.filter(x=>x.phase==='live');
  const data={seconds:r((a.at(-1).ts-a[0].ts)/1000),activeSeconds:r(live.reduce((s,x)=>s+x.gap,0)/1000),score:a.at(-1).score,rallies:[...new Set(a.map(x=>x.round))],combos:[...new Set(a.filter(x=>x.guest).map(x=>x.combo))],turns:Math.max(...a.map(x=>x.turn)),hidden:a.filter(x=>x.visible!=='visible').length,
    all:stats(a),ready:stats(a.filter(x=>x.phase==='ready')),point:stats(a.filter(x=>x.phase==='point')),live:stats(live),combo:stats(live.filter(x=>x.guest)),hot:stats(live.filter(x=>x.focus)),regular:stats(live.filter(x=>!x.focus&&!x.guest))};
  data.events=a.map((x,i)=>({sec:r((x.ts-a[0].ts)/1000),phase:x.phase,score:x.score,t:x.turn,combo:x.combo,fin:x.fin,el:x.el,perks:[x.p0,x.p1],next:r(a[i+1]?.gap),programs:x.linked,new:x.shaders?.length,...Object.fromEntries(Object.entries(metrics).map(([name,fn])=>[name,r(fn(x))]))})).filter(x=>x.total>22||x.next>60||x.new>0);
  report.push(data);
  console.log(dir,id,data.seconds,data.activeSeconds,data.score,data.combos,'live',data.live.fps,data.live.gap.p95,data.live.gap.max,'slow',data.live.slow33,data.live.slow50,data.live.slow100);
  for(const e of data.events.filter(x=>x.total>35||x.new>0||x.next>100).slice(0,30)) console.log(e.sec,e.phase,e.t,e.combo||'-',e.next,e.total,e.sync,e.actor,e.webgl,e.effects2D,e.hud,e.programs,e.new||'');
 }
 writeFileSync(resolve(root,'details.json'),JSON.stringify(report,null,2));
}
