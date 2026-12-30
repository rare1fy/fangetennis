import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const third=process.argv[2]==='--third', fourth=process.argv[2]==='--fourth';
const start=fourth?30:third?20:10;
const seriesList=process.argv.slice(third||fourth?3:2);
const dir='qa-output/m3/'+(fourth?'night11/fourth/':third?'night9/third/':'night7/second/');
const all=[];
for (const series of seriesList.length?seriesList:third||fourth?['baseline']:['baseline','after']) {
 for(const height of [640,800]) {
  const f=series+'/'+height+'/touches.json';
  const {trace,errors}=JSON.parse(await readFile(dir+f,'utf8'));
  assert.deepEqual(errors,[]);
  const elapsed=(a,b)=>Math.round((Date.parse(b.time)-Date.parse(a.time))/1000);
  const at=label=>trace.find(t=>t.label===label);
  const last=at('restart'),daily=at('daily'),boss=at('boss');
  assert.ok(trace.every(t=>t.offers===0&&!t.stickers.length));
  assert.equal(last.balls-daily.balls,5);
  assert.equal(last.cleared,10);
  assert.equal(last.hero,fourth?5:third?4:3);
  if(third)assert.equal(last.boat,'skin-4');
  if(fourth){
    assert.equal(last.boat,'boat-tide');assert.equal(last.wear.trail,'trail-tide');
    assert.equal(last.stamps,15);
  }
  assert.deepEqual(last.boxes.map(b=>b[0]),[1,2,3,4]);
  assert.deepEqual(last.credits,Array.from({length:10},(_,i)=>i+start));
  assert.equal(last.voyage.paid&1,1);
  const matches=trace.filter(t=>t.label.startsWith('lv')&&t.label.endsWith('result'));
  const stars=last.stars.reduce((sum,x)=>sum+((x&1)+((x>>1)&1)+((x>>2)&1)),0);
  const miss=last.stars.flatMap((x,i)=>x===7?[]:[start+1+i]).join('、')||'无';
  all.push('| ['+series+' '+height+']('+f+') | '+[elapsed(at('home'),boss),elapsed(at('home'),last),matches.length,last.moves,stars,miss,last.balls-daily.balls].join(' | ')+' |');
 }
}
const island=fourth?'风铃岛':third?'冰晶岛':'雷霆岛';
const setup=fourth?'前三馆通关、四枚印章、使用飞鱼快艇和月潮拖尾':third?'前两馆通关、穿戴闪电摩托艇':'第一馆通关';
const lead=fourth?'短屏夜瞳、长屏霜月':third?'短屏风铃、长屏赤焰':'短屏雷影、长屏霜月';
const recruit=fourth?'星璃':third?'夜瞳':'风铃';
const range='第 '+(start+1)+'～'+(start+10)+' 关';
await writeFile(dir+(fourth?'第四馆触控.md':third?'第三馆触控.md':'第二馆触控.md'),[
 '# '+island+'到首个每日挑战','',
 'Edge 全新上下文，预设'+setup+'和四个冷却中的木箱。'+lead+'。只读对局数据，靠游戏摇杆追球回中，不改比分、球路、时钟、随机数。'+range+'和每日均在真实游戏循环运行。每局自行点选放弃本局箱子，保留四箱。解锁'+recruit+'时点换人，启程下一岛，然后进入并打完当天首个每日，刷新后回到大厅。双端同时运行，耗时受回合、随机抽取、测试机负载影响，不能据此估算真人通关率。','',
 '| 运行与逐步记录 | 至本馆通关领奖秒 | 至重开秒 | 主线场数 | 摇杆移动次数 | 本馆星 | 未满星关 | 每日净得球 |',
 '|---|---:|---:|---:|---:|---:|---|---:|',...all,'',
 '全程无激励，重开后保留'+range+'首胜、'+recruit+'、四箱和每日领取记录，贴纸为零。每次遇到箱满确认、得分和结算均留图，详见各记录所在目录。',''].join('\n'));
console.log(all.join('\n'));
