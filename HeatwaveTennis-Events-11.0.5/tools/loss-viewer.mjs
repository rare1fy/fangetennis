import fs from 'node:fs';
import { buildSync } from 'esbuild';
const dir = 'review-next/';
const sheets = ['teamSun', 'teamSea'].map(
  (k) => 'data:image/png;base64,' + fs.readFileSync('src/assets/' + k + '.png').toString('base64'),
);
const contents = `
import {WebGLRenderer} from 'three';
import {createLobbyRig} from './src/present/lobbyRig';
import {defeatNames} from './src/present/defeat';
const $=id=>document.getElementById(id);
const sheets=images.map(url=>{let i=new Image;i.src=url;return i});
const r=new WebGLRenderer({alpha:true,antialias:true});
r.setSize(450,800);
const rig=createLobbyRig(r);
const cards=defeatNames.map((label,i)=>{
 const el=document.createElement('article');
 el.innerHTML='<canvas width="376" height="460"></canvas><h2>'+label.replace(' · ','<span>')+'</span></h2>';
 $('team').append(el);
 return el.querySelector('canvas').getContext('2d');
});
let play=true,now=0,last=0,dirty=true;
function toggle(run){play=run;$('toggle').textContent=run?'暂停':'播放'}
$('toggle').onclick=()=>toggle(!play);
$('reset').onclick=()=>{now=0;dirty=true;toggle(true)};
$('seek').oninput=()=>{now=+$('seek').value;toggle(false);dirty=true};
onkeydown=e=>{if(e.key===' '){e.preventDefault();toggle(!play)}if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();toggle(false);now=Math.min(7.3,Math.max(0,now+(e.key==='ArrowRight'?1:-1)/60));dirty=true}};
function frame(t){
 const dt=last?Math.min(.15,(t-last)*.001):0;last=t;
 if(play||dirty){
   if(play)now=(now+dt*Number($('rate').value))%7.3;
   $('seek').value=now;$('clock').textContent=(now<2.5?'落败':'回落')+'  '+now.toFixed(2)+' s';
   cards.forEach((ctx,i)=>{
     rig.draw(i,now*1000,0,0,sheets[i<3?0:1],845,true);
     ctx.clearRect(0,0,376,460);ctx.drawImage(r.domElement,37,126,376,460,0,0,376,460);
   });
   dirty=false;
 }
 requestAnimationFrame(frame)
}
Promise.all(sheets.map(s=>s.decode())).then(()=>requestAnimationFrame(frame));
`;
const js = buildSync({
  stdin: { contents, resolveDir: process.cwd() },
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
}).outputFiles[0].text;
fs.writeFileSync(
  dir + '六人落败立绘.html',
  `<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">
<title>热浪网球 · 六人落败立绘</title><style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1190px;background:#0b1931;color:white;padding:22px 3%;font:15px system-ui,'Microsoft Yahei',sans-serif}header{display:flex;align-items:baseline;gap:16px;flex-wrap:wrap}h1{font-size:25px;margin:0}small{color:#ccfb68;font-weight:800;letter-spacing:.14em}section{display:flex;align-items:center;gap:10px;padding:16px 0;position:sticky;top:0;z-index:10;background:#0b1931}button,select{cursor:pointer;border-radius:9px;padding:10px 14px;font:inherit;font-weight:bold;background:#213855;border:0;color:white}button:first-child{background:#d8fe58;color:#051530}input{flex:1;min-width:50px;accent-color:#acdaff}output{font-variant-numeric:tabular-nums;width:104px;text-align:right;color:#b1e4ff}
main{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}article{background:radial-gradient(ellipse 35% 3% at 50% 88%,#92adcd,transparent),linear-gradient(#dceeff,#f8fbff);position:relative;border-radius:14px;overflow:hidden}canvas{max-height:33vh;width:100%;display:block;object-fit:contain}h2{background:#182e4b;padding:10px 16px;margin:0;font-size:17px;display:flex;align-items:center;justify-content:space-between}h2 span,p{font-size:14px;font-weight:400;color:#b5cfe4}@media(max-width:680px){main{grid-template-columns:1fr 1fr;gap:8px}h2{padding:8px;font-size:14px}h2 span{font-size:11px}section{gap:5px;font-size:13px}button,select{padding:8px}header{gap:5px}output{width:84px}canvas{max-height:25vh}}
</style><header><small>HUMAN 11　/　EVENTS</small><h1>六人落败立绘</h1></header>
<section><button id=toggle>暂停</button><button id=reset>重播</button><select id=rate aria-label="速度"><option value="1">1×</option><option value=".5">0.5×</option><option value=".25">0.25×</option></select><input aria-label="时间" type=range id=seek min=0 max=7.3 step=.001 value=0><output id=clock></output></section><main id=team></main>
<p>空格暂停或播放，左右键逐帧。此页循环展示整段，比赛结算时只循环 2.5 秒后的呼吸和回位。</p>
<script>const images=${JSON.stringify(sheets)};${js}</script></html>`,
);
