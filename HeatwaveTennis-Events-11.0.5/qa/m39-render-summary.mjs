import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve('qa-output/m3/night7/render');
const json=(label,id)=>JSON.parse(readFileSync(resolve(out,label,id+'.json'),'utf8'));
const r=n=>Math.round(n*100)/100;
const sum=a=>a.reduce((s,n)=>s+n,0);
const lines=['# 双端首拍及画面实测','','## 第一次合击','',
  '单位毫秒。首拍后峰值覆盖首次合击后连续 16 个帧间隔，包含驱动延迟。倒计时峰值只取确认首位搭档到下一次发球之间的 ready 帧。预读耗时为该帧所测的程序、着色器查询总和，不含调用之外的渲染耗时。',
  '', '| 组 | 端 | 配对 | 首拍同步 | 首拍后下一帧 | 后16帧最大 | 预读个数 | 预读单帧最高 | 倒计时峰值 | 实战 P95 | 实战最高 | >33.5ms | >50.1ms | 入场主线程 |',
  '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
for(const label of ['baseA','baseB','pilot','finalA','finalB','finalC']){
  if(!existsSync(resolve(out,label,'details.json')))continue;
  const details=json(label,'details');
  for(const i of [1,2]){
    const a=json(label,'dual'+i),data=details[i-1];
    assert(a.every(x=>x.visible==='visible'&&x.net));
    const hit=a.findIndex(x=>x.combo);
    if(hit<0) continue;
    const start=a.findIndex(x=>x.phase==='ready' && x.time>15 && x.shaders?.length);
    if(start<0)continue;
    const ready=a.slice(start,hit).filter(x=>x.phase==='ready');
    const ids=a[start].ops.filter(o=>o.name==='linkProgram').map(o=>o.id);
    const reads=ready.filter(x=>x.ops?.some(o=>o.name==='getProgramInfoLog' && ids.includes(o.id)));
    const row=[label,i,a[hit].combo,r(a[hit].sync||0),r(a[hit+1].gap),
      r(Math.max(...a.slice(hit+1,hit+17).map(x=>x.gap))),reads.length,r(Math.max(0,...reads.map(x=>x.sync))),
      r(Math.max(...a.slice(start+1,start+ready.length+1).map(x=>x.gap))),
      data.live.gap.p95,data.live.gap.max,data.live.slow33,data.live.slow50,r(a[0].end-a[0].beginReport)];
    lines.push('| '+row.join(' | ')+' |');
  }
}
lines.push('','## 画质对照','','| 档位 | 场次 | 总像素数 | 差异像素 | 最大通道差 |','|---|---:|---:|---:|---:|');
for(const label of ['finalHD','finalLow']){
  const records=Object.values(json(label,'pixels'));
  assert(records.length===12 && records.every(x=>x.samples===4));
  lines.push('| '+[label,records.length,sum(records.map(x=>x.change.pixels)),
    sum(records.map(x=>x.change.count)),Math.max(...records.map(x=>x.change.max))].join(' | ')+' |');
}
for(const label of ['fill2']){
 if(!existsSync(resolve(out,label,'summary.json')))continue;
 const {tests,scene}=json(label,'summary');
 lines.push('','## '+label+' 固定场景软件光栅测试','','仅诊断阶段有意减少绘制。每个客户端的界面、场景逻辑和动作更新仍运行。'+scene.samples+' 倍多重采样。','',
  '| 配置 | 三角形 | 单端 FPS | 双开 A | 双开 B | 单端 P95 | 双开 A P95 | 双开 B P95 |','|---|---:|---:|---:|---:|---:|---:|---:|');
 for(const [id,title] of Object.entries({full:'原画面',quarter:'四分之一像素',players:'隐藏运动员',crowd:'隐藏看台观众',deck:'隐藏场景静态几何',scissor:'仅绘一个像素',clipped:'仅绘一个像素且隐藏球员',none:'隐藏全部三维',repeat:'恢复原画面'})){
   const samples=['single1','dual1','dual2'].map(k=>tests[k+'-'+id]);
   if(samples.some(x=>!x))continue;
   lines.push('| '+[title,samples[0].triangles.p50,...samples.map(x=>r(x.fps)),...samples.map(x=>r(x.gap.p95))].join(' | ')+' |');
 }
}
writeFileSync(resolve(out,'分项实测.md'),lines.join('\n')+'\n');
console.log(lines.join('\n'));
