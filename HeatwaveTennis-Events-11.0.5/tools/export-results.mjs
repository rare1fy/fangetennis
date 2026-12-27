import fs from 'node:fs';
import {buildSync} from 'esbuild';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const path='../output/Human11-Events-M1/Spine/';
fs.mkdirSync(path,{recursive:true});
const mod=buildSync({stdin:{contents:"export * from './src/present/resultRig';export * from './src/present/defeat'",resolveDir:process.cwd()},bundle:true,write:false,format:'cjs'});
const api={};
new Function('module','require',mod.outputFiles[0].text)(api,createRequire(import.meta.url));
const {makeResultRig,defeatPlayer}=api.exports;
const report=[];
for(const win of [true,false]) for(let i=0;i<6;i++){
 const doc=makeResultRig(i,win);
 const entrance=win?'victory':'defeat',name=entrance+i;
 const sheet=(win?'m1Celebration':'m1Rest')+(i<3?'Sun':'Sea')+'.png';
 const art='src/assets/'+sheet;
 const meta=await sharp(art).metadata();
 assert(meta.hasAlpha&&meta.width===2172&&meta.height===724);
 fs.copyFileSync(art,path+sheet);
 fs.writeFileSync(path+name+'.atlas',sheet+'\nsize: 2172,724\nfilter: Linear,Linear\npma: false\n'+name+'\nbounds: '+i%3*724+',0,724,724\n');
 fs.writeFileSync(path+name+'.json',JSON.stringify(doc));
 const d=JSON.parse(fs.readFileSync(path+name+'.json','utf8'));
 const {mesh,animate}=defeatPlayer({...d,animations:{defeat:d.animations[entrance],settle:d.animations.settle}});
 const pos=new Float32Array(mesh.uvs.length*1.5);
 let motion=0,drift=0,min=Infinity;
 const tri=mesh.triangles;
 for(let step=0;step<439;step++){
  animate(step/60,pos);
  for(let j=0;j<pos.length;j+=3){
   const x=mesh.uvs[j/3*2]*724,y=mesh.uvs[j/3*2+1]*724;
   const dif=Math.max(Math.abs(pos[j]-x),Math.abs(pos[j+1]-y));
   motion=Math.max(motion,dif);
   if(y>(win?580:465))drift=Math.max(drift,dif);
  }
  for(let j=0;j<tri.length;j+=3){
   const a=tri[j]*3,b=tri[j+1]*3,c=tri[j+2]*3;
   min=Math.min(min,(pos[b+1]-pos[a+1])*(pos[c]-pos[a])-(pos[c+1]-pos[a+1])*(pos[b]-pos[a]));
  }
 }
 console.log(name,min.toFixed(2),motion.toFixed(2),drift.toFixed(3));
 assert(min>0&&motion>7&&drift<.01);
 report.push({name,role:['赤焰','雷影','霜月','风铃','夜瞳','星璃'][i],frames:439,minArea2:min,maxMotion:motion,fixedDrift:drift});
}
fs.writeFileSync(path+'验收.json',JSON.stringify(report,null,2));
fs.writeFileSync(path+'说明.md','# 结算立绘 · Spine 4.2\n\n同名 JSON 和 atlas 配对，四张透明 PNG 与图集放在同一目录。编号 0～5 依次为赤焰、雷影、霜月、风铃、夜瞳、星璃。胜利播放 victory，惜败播放 defeat，2.5 秒后接 settle 循环 4.8 秒。与游戏内共用骨骼、权重和时间线。\n\n通过 node tools/export-results.mjs 重新导出并按 60 帧每秒检查每组 439 帧。验收.json 列出三角形最小双倍面积、最大移动量、固定区域最大偏差。');
