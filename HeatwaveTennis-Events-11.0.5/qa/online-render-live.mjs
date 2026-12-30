import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const folder='qa-output/m3/online-final/render/';
const read=p=>JSON.parse(readFileSync(folder+p+'.json','utf8'));
const max=(arr,key)=>+Math.max(0,...arr.map(x=>x[key])).toFixed(2);
const q=(arr,key,p=.95)=>+(arr.map(x=>x[key]).sort((a,b)=>a-b)[Math.floor(p*arr.length)]??0).toFixed(2);
const n=(a,k)=>a.reduce((s,x)=>s+x[k],0);
const m=read('metrics').results;
const names=['base','idle','swBase','swIdle'];
let out='# 联机实房局中长帧复核\n\n帧间隔和主线程回调耗时均以毫秒计。横幅优先分组，剩余帧按收包中的技能名称区分。两端总帧数含同一时刻的不同视角。\n\n';
out+='| 版本 | 可见内容 | 帧数 | 客户端秒 | 间隔 P95 | 回调 P95 | 间隔峰值 | >33.5 ms |\n|---|---|---:|---:|---:|---:|---:|---:|\n';
const alerts=[];
for(const name of names){
 const rooms=['swBase','swIdle'].includes(name)?[name]:[name+'A',name+'B'];
 const live=[],events=[],stats=[];
 let sync=0;
 for(const k of rooms){
  const report=read(k+'/report');
  assert(report.success&&!report.errors.length&&!report.shared.mismatch);
  sync+=report.shared.common;
  for(const c of report.clients){
   const key=k+c.h;
   const {entered,idle,first}=c.stats;
   stats.push(m[key]);events.push(...idle.filter(f=>f.at<first&&f.reflect>0));
   const frames=read(k+'/frames'+c.h);
   assert.equal(frames.length,c.stats.n);
   for(let i=0;i<frames.length-1;i++){
    const x=frames[i];
    if(x.phase!=='live')continue;
    x.gap=frames[i+1].at-x.at;
    live.push(x);
    if(x.gap>33.5&&!report.software)alerts.push([key,+(x.at-entered).toFixed(2),x.banner||x.special||'普通',+x.gap.toFixed(2),+x.cpu.toFixed(2),+x.compile.toFixed(2),x.links]);
   }
  }
 }
 console.log(name,{sync,reads:events.length,peak:max(events,'cpu'),total:live.length,sec:n(live,'gap')/1000,slow:live.filter(x=>x.gap>33.5).length});
 for(const [id,filter] of [['普通',x=>!x.banner&&!x.special],['有技能',x=>!x.banner&&x.special],['有横幅',x=>x.banner]]){
  const g=live.filter(filter);
  out+='| '+[name,id,g.length,(n(g,'gap')/1000).toFixed(2),q(g,'gap'),q(g,'cpu'),max(g,'gap'),g.filter(x=>x.gap>33.5).length].join(' | ')+' |\n';
 }
}
out+='\n## 硬件加速实战超过 33.5 ms 的帧\n\n| 环境 | 开打后 ms | 内容 | 间隔 | 回调 | 编译相关 API | 链接数 |\n|---|---:|---|---:|---:|---:|---:|\n';
for(const r of alerts)out+='| '+r.join(' | ')+' |\n';
writeFileSync(folder+'实战分项.md',out);
console.log(out);
