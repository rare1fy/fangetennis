import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const root='qa-output/m3/online-final/render/';
const read=(name,file)=>JSON.parse(readFileSync(root+name+'/'+file+'.json','utf8'));
const avg=(v,f)=>v.reduce((s,x)=>s+f(x),0);
const rnd=n=>Math.round(n*100)/100;
const max=(a,f)=>rnd(Math.max(0,...a.map(f)));
const quant=(a,f,p=.95)=>a.length?rnd(a.map(f).sort((x,y)=>x-y)[Math.floor(a.length*p)]):0;
const results={},pictures={};
const lines=['# 空闲准备与入场复测','','单位毫秒。A 组顺序原版、候选，B 组顺序候选、原版。每次启动独立进程、短宽与长宽两端。','','| 组别 | 空闲任务数 | 空闲最长 | 空闲程序读取 | 选择期最大间隔 | 准备最长 | 准备 CPU 峰 | 准备程序等待峰 | live 秒 | FPS | live P95 | live 最大 | live >33.5ms | 首拍峰值 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
for(const label of ['baseA','idleA','idleB','baseB','swBase','swIdle']){
 if(!existsSync(root+label+'/report.json'))continue;
 const r=read(label,'report');if(!r.success)continue;
 const version=label.startsWith('idle')||label==='swIdle'?'idle':'base';
 assert.deepEqual(r.manifest,read(version+'Digest','report').manifest);
 for(const c of r.clients){
  const key=label+c.h;
  const frames=read(label,'frames'+c.h);
  const a=frames.slice(0,-1).map((x,i)=>({...x,gap:frames[i+1].at-x.at}));
  const {idle,menus,first,entered}=c.stats;
  const before=idle.filter(x=>x.at<first);
  const start=before.find(x=>x.links>0)?.at??first-1100;
  const menu=menus.slice(1).map(([ts,cpu],i)=>({ts,cpu,gap:ts-menus[i][0]})).filter(x=>x.ts>=start-150&&x.ts<=first);
  const ready=a.filter(x=>x.phase==='ready');
  const live=a.filter(x=>x.phase==='live');
  const hit=live.filter(x=>x.round===0&&x.turn<=1);
  const sec=avg(live,x=>x.gap)/1000;
  const m=results[key]={n:before.length,idlePeak:max(before,x=>x.cpu),idleReflect:avg(before,x=>x.reflect),idleLinks:avg(before,x=>x.links),idleCompile:max(before,x=>x.compile),menu:max(menu,x=>x.gap),menu95:quant(menu,x=>x.gap),menuCPU:max(menu,x=>x.cpu),
    ready:max(ready,x=>x.gap),readyCPU:max(ready,x=>x.cpu),readyCompile:max(ready,x=>x.compile),readyLinks:avg(ready,x=>x.links),readyMS:rnd(entered-first),
    sec:rnd(sec),fps:rnd(live.length/sec),gap95:quant(live,x=>x.gap),gapMax:max(live,x=>x.gap),slow:live.filter(x=>x.gap>33.5).length,opener:max(hit,x=>x.gap),
    cpu95:quant(live,x=>x.cpu),liveCompile:max(live,x=>x.compile),swings:max(live,x=>x.turn),synced:r.shared.common,errors:r.errors.length,hidden:c.stats.hidden,
    events:live.filter(x=>x.links||x.compile>5||x.gap>40).slice(0,24).map(x=>[rnd(x.at-entered),x.turn,x.special,x.banner,rnd(x.gap),rnd(x.cpu),rnd(x.compile),x.links])};
   lines.push('| '+[key,...['n','idlePeak','idleReflect','menu','ready','readyCPU','readyCompile','sec','fps','gap95','gapMax','slow','opener'].map(k=>m[k])].join(' | ')+' |');
 }
}
lines.push('','## 同帧图像','','| 视口与动作 | 像素 | 首对差异 | 最大颜色差 | 四次重绘区间不相交 | 区间最大差 |','|---|---:|---:|---:|---:|---:|');
for(const key of Object.keys(read('baseFrames','pixels'))){
 const grab=async label=>Promise.all(['reference','candidate','repeat','again'].map(id=>sharp(root+label+'/'+key+'-'+id+'.png').ensureAlpha().raw().toBuffer()));
 const a=await grab('baseFrames'),b=await grab('idleFrames');
 const pixels=a[0].length/4;
 let count=0,peak=0,stable=0,diff=0;
 if(!a.every(x=>x.equals(a[0]))||!b.every(x=>x.equals(a[0])))for(let i=0;i<a[0].length;i+=4){
   let d=0,g=0;
   for(let j=i;j<i+4;j++){
     d=Math.max(d,Math.abs(a[0][j]-b[0][j]));
     const al=Math.min(a[0][j],a[1][j],a[2][j],a[3][j]),ah=Math.max(a[0][j],a[1][j],a[2][j],a[3][j]),bl=Math.min(b[0][j],b[1][j],b[2][j],b[3][j]),bh=Math.max(b[0][j],b[1][j],b[2][j],b[3][j]);
     g=Math.max(g,bl-ah,al-bh);
   }
   if(d)count++;
   if(g)stable++;
   peak=Math.max(d,peak);diff=Math.max(g,diff);
 }
 pictures[key]={pixels,count,peak,stable,diff};
 lines.push('| '+[key,pixels,count,peak,stable,diff].join(' | ')+' |');
}
writeFileSync(root+'metrics.json',JSON.stringify({results,pictures},null,2));
writeFileSync(root+'分项.md',lines.join('\n')+'\n');
console.log(lines.join('\n'));
