import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve('qa-output/m3/night9/render');
const json=(label,id)=>JSON.parse(readFileSync(resolve(out,label,id+'.json'),'utf8'));
const r=n=>Math.round(n*100)/100;
const sum=a=>a.reduce((s,n)=>s+n,0);
const lines=['# 第九轮球员实测','','## 软件双端实房','',
  '单位为毫秒，平均帧率另列。实战按 live 汇总，时间包含击球与对局动画。统计两端 P95、每秒超过 100 毫秒的帧数与主线程 CPU 开销，不将等待驱动的耗时单独视作 GPU 工作量。',
  '', '| 组 | 端 | 实战秒 | 最长拍 | 末比分 | FPS | 间隔 P95 | >100ms 次/秒 | CPU 中位 | CPU P95 | 头部背面筛选 P95 | 三角形中位 | 入场主线程 |',
  '|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
for(const label of ['baseA','maskA','maskB','baseB']){
  if(!existsSync(resolve(out,label,'details.json')))continue;
  const details=json(label,'details');
  for(const i of [1,2]){
    const a=json(label,'dual'+i),d=details[i-1],s=d.live;
    assert(a.every(x=>x.visible==='visible'&&x.net));
    const row=[label,i,d.activeSeconds,d.turns,d.score,s.fps,s.gap.p95,r(s.slow100/d.activeSeconds),s.total.p50,s.total.p95,s.faces.p95,s.tris.p50,r(a[0].end-a[0].beginReport)];
    lines.push('| '+row.join(' | ')+' |');
  }
}
for(const label of ['fixed','fixed2']){
 if(!existsSync(resolve(out,label,'summary.json')))continue;
 const {tests,scene}=json(label,'summary');
 lines.push('','## '+label+' 软件同帧测试','','同一 432×768 发球画面。每端交错原版与候选版。单开与双开顺序相反，第二轮对调两端测试次序。每个窗口保持 '+scene.samples+' 倍多重采样。每段帧率根据总有效帧数除以总时间。','',
  '| 客户端 | 组 | 三角形 | 帧率前段 | 帧率后段 | 合计帧率 | P95 | 主线程中位 | 头部背面筛选 P95 |','|---|---|---:|---:|---:|---:|---:|---:|---:|');
 for(const id of ['single1','dual1','dual2']){
   for(const key of ['base','mask']){
     const labels=['1','2'].map(n=>id+'-'+key+n);
     if(labels.some(k=>!tests[k]))continue;
     const data=labels.flatMap(k=>json(label,k));
     const p=(fn,percent=.95)=>r(data.map(fn).sort((a,b)=>a-b)[Math.floor(data.length*percent)]);
     const fps=r(1000*data.length/sum(data.map(x=>x.gap)));
     lines.push('| '+[id,key,tests[labels[0]].triangles.p50,...labels.map(k=>r(tests[k].fps)),fps,p(x=>x.gap),p(x=>x.end-x.ts,.5),p(x=>x.cull)].join(' | ')+' |');
   }
 }
}
lines.push('','## 画质对照','','| 档位 | 场次 | 总像素数 | 差异像素 | 最大通道差 | 重绘差异像素 |','|---|---:|---:|---:|---:|---:|');
for(const label of ['trial','headTurn','headPlay','safeTurn','safePlay','high','switch']){
  if(!existsSync(resolve(out,label,'pixels.json')))continue;
  const records=Object.values(json(label,'pixels'));
  assert(records.length>=24 && records.every(x=>x.meta.samples===4));
  lines.push('| '+[label,records.length,sum(records.map(x=>x.change.pixels)),sum(records.map(x=>x.change.count)),Math.max(...records.map(x=>x.change.max)),sum(records.map(x=>x.jitter.count))].join(' | ')+' |');
}
writeFileSync(resolve(out,'分项实测.md'),lines.join('\n')+'\n');
console.log(lines.join('\n'));
