import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const folder='qa-output/m3/night12/render/';
const read=(label,id=12)=>JSON.parse(readFileSync('qa-output/m3/night'+id+'/render/'+label+'.json','utf8'));
const now=read('all'),past=read('all',11);
const lines=['# 横幅修订后同条件复测','','表内顺序为第十一轮 → 本轮。FPS 和 P95 均只计实战，不含准备、截图或记录导出。A 记录 WebGL 调用，B 为轻量复跑并交换两端角色。两次测试使用真实服务端自行选择发球方，不能当作同一帧重放。','','| 场次 | 实战秒 | FPS | P95 ms | 最长间隔 ms | >33.5ms | >100ms | CPU 中位 ms |','|---|---:|---:|---:|---:|---:|---:|---:|'];
const alpha=[],probes={};
for(const key of ['gpuA','gpuB','softA','softB']){
 const row=now.trials.find(t=>t.key===key);
 if(!row)continue;
 const was=past.trials.find(t=>t.key===key);
 for(const [i,c] of row.clients.entries()){
   const old=was.clients[i].live;
   lines.push('| '+[c.name,...['sec','fps','p95','max','slow33','slow100','cpu'].map(k=>old[k]+' → '+c.live[k])].join(' | ')+' |');
   const frames=read(key+'/frames'+(i?800:640)).filter(f=>f.phase==='live');
   const range=(a,k)=>{
    const values=a.map(r=>r[k]).filter(Number.isFinite);
    if(!values.length)return '—';
    return [values.length,Number(Math.min(...values).toFixed(4)),Number(Math.max(...values).toFixed(4))];
   };
   const groups={
     own:frames.filter(f=>f.banner?.includes('我方')),
     target:frames.filter(f=>f.banner?.includes('对方')),
     none:frames.filter(f=>!f.banner),
   };
   probes[c.name]={};
   for(const [kind,a] of Object.entries(groups)){
     const base=range(a,'baseAlpha'),arrow=range(a,'directionAlpha');
     const held=a.filter(x=>x.baseAlpha<.17).length;
     const details={sample:a.length,base,arrow,held};
     probes[c.name][kind]=details;
     if(kind==='target')alpha.push([c.name,a.length,base[0],base[1],base[2],held,arrow[0],arrow[1],arrow[2]]);
   }
 }
}
lines.push('','## 对方横幅相交时的摇杆','','| 样本 | 对方横幅帧 | 底盘记录 | 最低 | 最高 | 低于 0.17 | 方向弧记录 | 最低 | 最高 |','|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for(const a of alpha)lines.push('| '+a.map(v=>v??'—').join(' | ')+' |');
lines.push('','记录画布描边时的 globalAlpha，检验底盘和方向弧独立还原。底盘还叠加原材质颜色自身的 alpha。方向弧仅在有移动时绘制。');
writeFileSync(folder+'opacity.json',JSON.stringify(probes,null,2));
writeFileSync(folder+'前后对照.md',lines.join('\n')+'\n');
console.log(lines.join('\n'));
