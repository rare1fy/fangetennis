import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const root='qa-output/m3/trails/';
const read=async dir=>JSON.parse(await readFile(root+dir+'/report.json','utf8'));
const original=await read('before'),latest=await read('final');
for (const h of [640,800]){
 const rows=latest.rows.filter(row=>row.h===h && !row.key);assert.equal(rows.length,18);
 for(const row of rows)assert.deepEqual(row,original.rows.find(r=>!r.key && r.h===h && r.id===row.id));
 assert.equal(latest.rows.find(r=>r.h===h&&r.key==='impact').bounced,true);
}
const items=latest.rows.filter(r=>r.h===640&&!r.key);
const tile=(path,title,kind='shot')=>'<a href="'+path+'.png"><div class="'+kind+'"><img alt="'+title+'" src="'+path+'.png"></div>'+title+'</a>';
const section=(title,rows,cls='')=>'<h2>'+title+'</h2><section class="'+cls+'">'+rows.join('')+'</section>';
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>球场拖尾与基础拍 · 双屏实拍</title><style>body{background:#061934;color:#edf6ff;font:16px/1.5 system-ui;margin:18px auto;max-width:1000px;padding:0 14px}h1,h2{font-size:21px;color:#fce872}section{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}a{text-align:center;min-width:0;text-decoration:none;color:white}div{position:relative;overflow:hidden;border-radius:12px;aspect-ratio:1}img{position:absolute;width:360%;left:-132%;top:-256%}.tall img{top:-336%}.compare,.high{aspect-ratio:1/1.57}.compare img{left:-132%;top:-164%}.high img{left:-110%;top:-136%}.preview{aspect-ratio:1.5}.preview img{width:100%;top:-19%;left:0}.pair{grid-template-columns:repeat(2,1fr)}.all{grid-template-columns:repeat(4,1fr)}@media(max-width:690px){section{grid-template-columns:repeat(3,1fr)}.pair,.all{grid-template-columns:repeat(2,1fr)}}</style><h1>球场拖尾与基础拍 · 双屏实拍</h1><p>点击画面可看完整截图。对打使用同一关、同一发球、同一时刻，暂停模拟切换外观。仅用于画面检查。</p>'+
section('基础拍与浪花拖尾',['before','final'].map((d,i)=>tile(d+'/640-preview-trail-surf',i?'调整后':'调整前','preview')),'pair')+
section('同球逐帧对比',['match-trail-surf','mid','far'].flatMap((k,j)=>['before','final'].map((d,i)=>tile(d+'/640-'+k,['出手','过网','远场'][j]+' · '+(i?'后':'前'),j?'high':'compare'))))+
[640,800].map(h=>section('360 × '+h+' · 对打实拍',items.map(r=>tile('final/'+h+'-match-'+r.id,r.name,h===800?'tall':'shot')))).join('')+
section('试搭预览',items.slice(0,17).map(r=>tile('final/640-preview-'+r.id,r.name,'preview')),'all');
await writeFile(root+'双屏实拍.html',html);
const b=await chromium.launch({channel:'msedge'});try{const p=await b.newPage({viewport:{width:1000,height:780}});
await p.goto(pathToFileURL(root+'双屏实拍.html').href);
console.log('validated',await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));return document.images.length}));
await p.screenshot({path:root+'gallery.png',fullPage:true});
await p.screenshot({path:root+'compare.png',clip:{x:0,y:0,width:1000,height:880}});
await p.setViewportSize({width:360,height:640});assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
}finally{await b.close()}
