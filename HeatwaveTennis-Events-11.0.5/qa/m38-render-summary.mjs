import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const base=resolve('qa-output/m3/night6/render');
const read=(dir,file)=>JSON.parse(readFileSync(resolve(base,dir,file+'.json'),'utf8'));
const round=x=>Math.round(x*100)/100;
const measure={},phases=[],duals=[],entry=[],singles=[],art=[];
for(const dir of ['basegpu','finalgpu','growgpu','finalgrow','basesw','finalsw']){
 if(!existsSync(resolve(base,dir,'details.json')))continue;
 const run=read(dir,'details');
 for(let i=0;i<2;i++){
  const key=dir+' / '+(i+1),d=run[i],f=d.live;
  const a=read(dir,'dual'+(i+1));
  const stage=a.findIndex(x=>x.p0!=null||x.p1!=null);
  const promoted=stage<0?undefined:a[stage];
  const first=a.findIndex(x=>x.guest&&x.phase==='live');
  const end=first<0?-1:a.findIndex((x,j)=>j>first&&!x.guest);
  const combo=first<0?[]:a.slice(first,end<0?a.length:end);
  const gt=f=>f?round(f):0;
  const gap3=j=>Math.max(...a.slice(j+1,j+4).map(x=>x.gap));
  const x=measure[key]={duration:d.seconds,live:d.activeSeconds,hidden:d.hidden,score:d.score,maxTurn:d.turns,
   cpu0:round(a[0].end-a[0].beginReport),initialPrograms:a[0].linked,
   startup:round(gap3(0)),entry:promoted&&{
    frame:stage,score:promoted.score,phase:promoted.phase,
    secs:round((promoted.ts-a[0].ts)/1000),mentors:[promoted.p0,promoted.p1],
    gpuWait:gt(promoted.sync),cpu:round(promoted.end-promoted.beginReport),
    gap:round(gap3(stage)),newPrograms:promoted.linked-a[stage-1].linked,
   },combos:d.combos,firstCombo:combo.length?round(Math.max(...combo.map(x=>x.gap))):null};
  duals.push([key,d.seconds,d.activeSeconds,d.score,d.turns,x.cpu0,f.fps,f.gap.p95,f.gap.max,f.slow50,f.slow100]);
  phases.push([key,f.logic.p50,f.scene.p50,f.actor.p50,f.effects3D.p50,f.webgl.p50,f.effects2D.p50,f.hud.p50,f.total.p50,f.total.p95]);
  if(x.entry)entry.push([key,x.entry.secs,x.entry.mentors.join('/'),x.entry.phase,x.entry.newPrograms,x.entry.gpuWait,x.entry.cpu,x.entry.gap,x.combos.join('/')||'—',x.firstCombo??'—']);
 }
}
for(const dir of ['ctrlSolo','finalSolo']){
 if(!existsSync(resolve(base,dir,'summary.json')))continue;
 const s=read(dir,'summary').tests;
 for(const game of ['solo','fusion']){
  const list=read(dir,game),f=s[game+'Live'];
  singles.push([dir+' / '+game,round(list[0].end-list[0].ts),list[0].programs,f.frames,f.fps,f.gap.p95,f.gap.max,f.slow50]);
 }
}
for(const dir of ['fullHD','fullLow']){
 const frames=read(dir,'pixels');
 let peak=0,total=0,count=0;
 const values=Object.values(frames);
 for(const [key,v] of Object.entries(frames)){
  const size=readFileSync(resolve(base,dir,key+'-primary.png'));
  const w=size.readUInt32BE(16),h=size.readUInt32BE(20);
  const pixels=v.change.count;
  peak=Math.max(peak,pixels/(w*h));total+=w*h;count+=pixels;
 }
 art.push([dir,values.length,count,total,+(100*peak).toFixed(4)+'%',Math.max(...values.map(x=>x.change.max)),Math.max(...values.map(x=>x.repeat.max))]);
}
function table(header,rows){
 return [header,header.map(()=>'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n');
}
const doc=[
 '# 双端分项实测',
 '1 为 360×640，2 为 360×800。两端同时开局，分数为各自视角。时间除时长列外均为毫秒。',
 '## 私房对局',
 table(['样本 / 端','采集秒','实战秒','比分','最长回合拍数','冷启动主线程','实战 FPS','P95 间隔','峰值间隔','>50.1 帧数','>100 帧数'],duals),
 '## 实战主线程分项中位数',
 '计时从游戏帧入口开始，WebGL 提交包含看台更新和同步等候。主线程用时包含进程等待，不等同于显卡绘制时长。各分项中位数不可直接相加。',
 table(['样本 / 端','逻辑与输入','场景','角色与动作','3D 效果及板凳','WebGL 提交','2D 效果','界面','合计中位','合计 P95'],phases),
 '## 首位导师入席',
 '从第一次出现已选导师的帧起算，后续 3 帧的最大间隔反映显示等待。回合与抽签均由真实本地房间裁定。首合击仅列出第一次连续合击区间的最大帧间隔。',
 table(['样本 / 端','入席秒','导师编号','阶段','新程序','同步等待','入席帧主线程','随后最大间隔','合击组合','首合击间隔'],entry),
 '## 高画质单打与训练对照',
 table(['样本','首帧渲染','首帧程序','实战帧数','实战 FPS','P95 间隔','峰值间隔','>50.1 帧数'],singles),
 '## 画布像素自检',
 table(['样本','组数','变化像素合计','总像素','单帧最大变化占比','最大通道差值','相同程序复绘最大差值'],art)
].join('\n\n');
writeFileSync(resolve(base,'分项实测.md'),doc+'\n');
writeFileSync(resolve(base,'entries.json'),JSON.stringify(measure,null,2));
console.log(doc);
