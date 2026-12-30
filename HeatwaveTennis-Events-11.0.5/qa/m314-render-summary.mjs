import {existsSync,writeFileSync,readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('qa-output/m3/night12/render');
const read=(...files)=>JSON.parse(readFileSync(resolve(root,...files)+'.json','utf8'));
const manifest=read('manifest','report');
const math=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const round=n=>Math.round(n*100)/100;
const common={};
function stats(a) {
  if(!a.length)return null;
  const q=(fn,p=.5,list=a)=>{
    const values=list.map(fn).filter(Number.isFinite).sort((x,y)=>x-y);
    return values.length?round(values[Math.floor(values.length*p)]):null;
  };
  const sec=math(a,x=>x.gap)/1000;
  const gl=a.filter(x=>x.calls);
  const o={n:a.length,sec:round(sec),fps:round(a.length/sec),gap:q(x=>x.gap),p95:q(x=>x.gap,.95),p99:q(x=>x.gap,.99),max:round(Math.max(...a.map(x=>x.gap))),
    slow16:a.filter(x=>x.gap>16.7).length,slow33:a.filter(x=>x.gap>33.5).length,slow50:a.filter(x=>x.gap>50.1).length,slow100:a.filter(x=>x.gap>100).length,late:round(a.filter(x=>x.gap>100).length/sec),
    cpu:q(x=>x.cpu),cpu95:q(x=>x.cpu,.95),cpuMax:round(Math.max(...a.map(x=>x.cpu))),
    glN:gl.length,prepare:q(x=>x.firstDraw,.5,gl),draw:q(x=>x.lastDraw-x.firstDraw,.5,gl),
    draw95:q(x=>x.lastDraw-x.firstDraw,.95,gl),post:q(x=>x.cpu-x.lastDraw,.5,gl),
    calls:q(x=>x.calls,.5,gl),shadow:q(x=>x.depthCalls,.5,gl),tris:q(x=>x.tris,.5,gl),depth:q(x=>x.depthTris,.5,gl),uploads:q(x=>x.bones,.5,gl),
    links:gl.length?math(gl,x=>x.links):null,compile:gl.length?round(Math.max(...gl.map(x=>x.compile))):null};
  return o;
}
const labelOf=x=>x.banner?'banner':x.finisher>=0?'flight':x.special?'skill':x.hit>0?'contact':'rally';
const worst=a=>a.slice().sort((x,y)=>y.gap-x.gap).slice(0,12).map(x=>({
    t:round(x.time),score:x.score,turn:x.turn,frame:x.frame,kind:labelOf(x),name:x.special,banner:x.banner,
    gap:round(x.gap),cpu:round(x.cpu),build:x.firstDraw!=null?round(x.firstDraw):null,
    render:x.firstDraw!=null?round(x.lastDraw-x.firstDraw):null,post:x.lastDraw!=null?round(x.cpu-x.lastDraw):null,
    calls:x.calls,uploads:x.bones,tris:x.tris,compile:round(x.compile),links:x.links}));
const lines=['# 交付包双端实房分项','','游戏窗口为 360×640 与 360×800，像素比 2。时间为毫秒，帧率、秒数和次数另列。每个回调与下次回调开头之间的间隔记在当前画面。截屏和记录传输均在有效样本之后。','','## 实战总览','',
 '| 样本 | 人物 | 秒 | 最长拍 | FPS | P95 | 最长间隔 | >33.5ms | >100ms 每秒 | CPU 中位 | CPU P95 | 隐藏帧 |',
 '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
const rows=[],art=[],sync=[],trials=[],groups={};
const names=['赤焰','雷影','霜月','风铃','夜瞳','星璃'];
for(const key of readdirSync(root).sort()){
 if(key==='manifest'||!existsSync(resolve(root,key,'report.json')))continue;
 const report=read(key,'report');
 if(!report.success)continue;
 assert.equal(report.clientDigest,manifest.clientDigest);
 assert.deepEqual(report.manifest,manifest.manifest);
 sync.push([key,report.shared.common,report.shared.mismatch,report.errors.length]);
 const clients=[];
 for(const c of report.clients){
   const frames=read(key,'frames'+c.h);
   const data=frames.slice(0,-1).map((r,i)=>({...r,time:(r.at-c.stats.entered)/1000,gap:frames[i+1].at-r.at}));
   const name=key+'-'+c.h;
   const live=data.filter(r=>r.phase==='live');
   const tags=Array.from(new Set(live.map(x=>x.banner).filter(Boolean)));
   const aspects=live.map(x=>x.aspect).filter(Number.isFinite);
   const client={name,hero:names[c.stats.current[1]],moved:c.stats.moved,pointers:c.stats.pointers,score:c.stats.current[4],
     turns:Math.max(...live.map(r=>r.turn)),ready:stats(data.filter(x=>x.phase==='ready')),live:stats(live),tags,
     worst:worst(live),aspects:aspects.length?[aspects.length,Math.min(...aspects),Math.max(...aspects)]:null,categories:{}};
   clients.push(client);
   if(report.seconds<30)continue;
   const s=client.live;
   lines.push('| '+[name,client.hero,s.sec,client.turns,s.fps,s.p95,s.max,s.slow33,s.late,s.cpu,s.cpu95,c.stats.hidden].join(' | ')+' |');
   const hardware=report.software?'软件':'独显';
   const mode=report.short?'短回合':report.light?'轻量':'详细';
   for(const kind of ['all','rally','banner','flight','skill','contact']){
     const a=kind==='all'?live:live.filter(x=>labelOf(x)===kind);
     client.categories[kind]=stats(a);
     if(!a.length)continue;
     const id=hardware+mode+' '+kind;
     (groups[id]??=[]).push(...a);
   }
   if(!report.light)art.push([name,tags.join('、'),aspects.length,...(aspects.length?[Math.min(...aspects).toFixed(5),Math.max(...aspects).toFixed(5)]:['—','—'])]);
 }
 trials.push({key,clients});
}
const detailed={};
for(const [key,a] of Object.entries(groups))detailed[key]=stats(a);
function table(title,head,rows){
 lines.push('','## '+title,'','| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|');
 for(const row of rows)lines.push('| '+row.map(x=>x??'—').join(' | ')+' |');
}
table('动作分项',['场景','帧数','秒','FPS','P95','最长间隔','CPU 中位','CPU P95','首次绘制前','绘制区间','绘制后','绘制次数','深度批次','骨骼上传'],Object.entries(detailed).map(([k,v])=>[k,v.n,v.sec,v.fps,v.p95,v.max,v.cpu,v.cpu95,v.prepare,v.draw,v.post,v.calls,v.shadow,v.uploads]));
lines.push('','all 为合计，rally 为常规回合，banner 以实际绘制我方、对方或合击横幅的文字为准，flight 为无横幅时服务端处于必杀球，skill 为其他带名称的球，contact 为剩余击球停顿时刻。可见横幅优先归类。绘制区间为主线程第一次 3D 提交到最后一次返回，包含驱动等待。深度批次按非默认目标统计。球员蒙皮上传按 WebGL 浮点骨骼纹理统计。');
table('实际横幅头像',['样本','实际绘制的标题','头像绘制次数','最小宽高比','最大宽高比'],art);
table('本机联机一致性',['样本','双方共有实战帧','比分或球位不镜像','运行错误'],sync);
lines.push('','帧率按有效总帧数除以总秒数。轻量组省略 WebGL 调用计数。浏览器、游戏版本和服务器均相同。每场由交付版自行选择发球方，实际回合不同。');
writeFileSync(resolve(root,'分项实测.md'),lines.join('\n')+'\n');
writeFileSync(resolve(root,'all.json'),JSON.stringify({trials,detailed},null,2));
console.log(lines.join('\n'));
