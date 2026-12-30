import {readFileSync,writeFileSync} from 'node:fs';
const root='qa-output/m3/night11/render/';
const read=f=>JSON.parse(readFileSync(root+f+'.json'));
const r=v=>Math.round(v*100)/100;
const rows=['# 回合与横幅时长','','按每端的回调起点和下次回调起点之差累计，计入实战 live 时间。游戏时间仅在有采样且连续有效时累计，不用于推断实际画面时长。最后一分可能尚未结束。','','| 组 | 开分比分 | 最长拍 | 实战秒 | 横幅秒 | 横幅占比 | 连续横幅段 |','|---|---|---:|---:|---:|---:|---:|'];
const totals={};
for(const key of ['gpuA','gpuB','softA','softB','gpuShort']){
 for(const h of [640,800]){
   const label=key+'-'+h;
   const frames=read(key+'/frames'+h);
   let total=0,cover=0,game=0,events=0,continuous=0,prior='',kind='',score='',seg=0,moveTime=0;
   const rounds=new Map();
   for(let i=0;i+1<frames.length;i++){
     const x=frames[i],y=frames[i+1];
     if(x.phase!=='live'){prior='';continue;}
     const dt=(y.at-x.at)*.001;
     total+=dt;
     const delta=y.gameTime-x.gameTime;
     if(Number.isFinite(delta)&&delta>=0&&delta<.5&&x.round===y.round)game+=delta;
     const id=x.round+' '+x.score;
     if(!rounds.has(id))rounds.set(id,{sec:0,cover:0,turns:0,events:0});
     const o=rounds.get(id);o.sec+=dt;o.turns=Math.max(o.turns,x.turn);
     if(x.banner){
       o.cover+=dt;cover+=dt;
       if(x.banner!==prior){o.events++;events++;seg=0;}
       seg+=dt;continuous=Math.max(continuous,seg);
     }else seg=0;
     prior=x.banner;
   }
   const turns=[];
   for(const [id,o] of rounds){
     turns.push(o.turns);
     rows.push('| '+[label,id,r(o.turns),r(o.sec),r(o.cover),r(100*o.cover/o.sec)+'%',o.events].join(' | ')+' |');
   }
   totals[label]={wall:r((frames.at(-1).at-frames[0].at)/1000),live:r(total),cover:r(cover),pct:r(100*cover/total),events,max:r(continuous),turns:turns.join('/'),game:game?r(game):null};
 }
}
writeFileSync(root+'逐分.md',rows.join('\n')+'\n');
writeFileSync(root+'coverage.json',JSON.stringify(totals,null,2));
console.table(totals);
