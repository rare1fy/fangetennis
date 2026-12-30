import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const dir=resolve('qa-output/m3/night10/render');
const has=(name,id)=>existsSync(resolve(dir,name,id+'.json'));
const json=(name,id)=>JSON.parse(readFileSync(resolve(dir,name,id+'.json'),'utf8'));
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const round=n=>Math.round(n*1000)/1000;
function stats(a){
  const q=(fn,p=.5,list=a)=>list.length?round(list.map(fn).sort((x,y)=>x-y)[Math.floor(list.length*p)]):null;
  const seconds=sum(a,x=>x.gap)*.001;
  const gpu=a.filter(x=>x.gpu>0);
  const cpu=x=>x.end-(x.beginReport||x.ts);
  return {n:a.length,seconds:round(seconds),fps:round(a.length/seconds),
    gap:q(x=>x.gap),p95:q(x=>x.gap,.95),p99:q(x=>x.gap,.99),late:round(a.filter(x=>x.gap>100).length/seconds),
    over16:a.filter(x=>x.gap>16.7).length,over33:a.filter(x=>x.gap>33.5).length,
    max:round(Math.max(...a.map(x=>x.gap))),cpu:q(cpu),peak:q(cpu,.95),actor:q(x=>x.afterRig-x.beforeRig),
    webgl:q(x=>x.sent-x.submit),webgl95:q(x=>x.sent-x.submit,.95),
    uploads:q(x=>x.skinUploads||0),floats:q(x=>x.skinFloats||0),tris:q(x=>x.tris),calls:q(x=>x.calls),
    samples:gpu.length,gpu:q(x=>x.gpu,.5,gpu),gpu95:q(x=>x.gpu,.95,gpu)};
}
const combined={},perRun={},raw={},art={};
for (const key of ['base','mask']) {
  for(const hw of ['soft','gpu']){
    const all=[];
    for(const run of ['A','B']){
      const name=(hw==='gpu'?'gpu'+key[0].toUpperCase()+key.slice(1):key)+run;
      if(!has(name,'dual2'))continue;
      for(const i of [1,2]){
        const frames=json(name,'dual'+i);
        const a=frames.filter(x=>x.phase==='live');
        assert(a.every(x=>x.hero===(i===1?0:3)&&x.rival===(i===1?3:0)&&x.net&&x.visible==='visible'));
        const stat=stats(a);
        perRun[name+i]={...stat,score:a.at(-1).score,turns:Math.max(...a.map(x=>x.turn)),first:round(frames[0].end-frames[0].beginReport),size:[a[0].w,a[0].h]};
        all.push(...a);
      }
    }
    if(all.length){
      combined[hw+'-'+key]=stats(all);
      const ordinary=all.filter(x=>!x.guest&&!x.focus);
      if(ordinary.length)combined[hw+'Normal-'+key]=stats(ordinary);
    }
  }
  for(const type of ['single','dual']){
    const frames=[];
    for(const label of ['fixed','fixed2','gpuFixed','gpuFixed2']){
      const set=[];
      for(const i of (type==='dual'?[1,2]:[1]))for(const n of [1,2]){
        const file=type+i+'-'+key+n;
        if(has(label,file))set.push(...json(label,file));
      }
      if(set.length)perRun[label+'-'+type+'-'+key]=stats(set);
      if(!label.startsWith('gpu'))frames.push(...set);
    }
    if(frames.length)combined[type+'-'+key]=stats(frames);
  }
}
for(const label of ['softPlay','softTurn','gpuPlay','gpuTurn','gpuControl','gpuRepeat','switch','replay']){
  if(!has(label,'pixels'))continue;
  const all=Object.values(json(label,'pixels'));
  assert(all.every(r=>r.reference.triangles===r.candidate.triangles&&r.meta.samples===4));
  art[label]={n:all.length,pixels:sum(all,x=>x.change.pixels),first:sum(all,x=>x.change.count),max:Math.max(...all.map(x=>x.change.max)),jitter:sum(all,x=>x.jitter.count),variation:sum(all,x=>x.variation.count),stable:sum(all,x=>x.stable),stableMax:Math.max(...all.map(x=>x.stableMax)),minSaved:Math.min(...all.map(x=>x.reference.calls-x.candidate.calls)),maxSaved:Math.max(...all.map(x=>x.reference.calls-x.candidate.calls))};
}
const lines=['# 第十轮球员蒙皮实测','','base 为原版，mask 为候选。实房按双方 live 总帧数除以总秒数。固定测试单开、双开各按交错顺序重复两遍。数值均以毫秒记录，帧率、提交量和计数另列。'];
function table(title,rows,headers,keys){
  lines.push('','## '+title,'','| 组别 | '+headers.join(' | ')+' |','|---|'+'---:|'.repeat(headers.length));
  for(const [name,o] of Object.entries(rows))lines.push('| '+[name,...keys.map(k=>o[k]??'—')].join(' | ')+' |');
}
table('合计',combined,['FPS','帧间隔 P95','CPU 中位','CPU P95','WebGL 中位','骨骼上传','浮点数','绘制次数','三角数','>100ms 每秒'],['fps','p95','cpu','peak','webgl','uploads','floats','calls','tris','late']);
table('实房与同帧复测',perRun,['秒','FPS','帧间隔 P95','CPU 中位','CPU P95','骨骼上传','绘制次数','>33ms 帧','入场 CPU','最长拍','比分'],['seconds','fps','p95','cpu','peak','uploads','calls','over33','first','turns','score']);
table('片段采样',Object.fromEntries(Object.entries(combined).filter(([,o])=>o.samples)),['样本','中位','P95'],['samples','gpu','gpu95']);
lines.push('','高清通过 WebGL2 分离计时器每四帧异步记录一次球场命令间隔，丢弃标记为不连续的测量。跨进程、驱动排队和垂直同步会影响数值。不能将此项等同于纯着色器耗时。');
table('同帧像素',art,['画面','像素','首对差异','峰值','原版重绘差异','候选重绘差异','区间不重叠','区间差最大','最少省批','最多省批'],['n','pixels','first','max','jitter','variation','stable','stableMax','minSaved','maxSaved']);
lines.push('','每次画面连续绘制原版、候选、原版、候选。区间不重叠指在某个颜色通道上，两次原版与两次候选各自的最小和最大值范围没有交集。gpuControl 四次均绘制原版。');
writeFileSync(resolve(dir,'rollup.json'),JSON.stringify({combined,perRun,art},null,2));
writeFileSync(resolve(dir,'分项实测.md'),lines.join('\n')+'\n');
console.log(lines.join('\n'));
