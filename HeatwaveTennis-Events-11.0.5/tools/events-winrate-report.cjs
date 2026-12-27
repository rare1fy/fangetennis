/**
 * Reports the exact match results captured by events-winrate.cjs.
 * Pair clusters preserve player exchange and matched server assignments.
 */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
process.chdir(path.resolve(__dirname,'..'));
const prefix='balance-review/winrate-';
const [baseline,a,b,m,n]=['baseline','final','repeat','mirror','mirror2'].map(k=>JSON.parse(fs.readFileSync(prefix+k+'.json')));
const {names,events}=a;
for(let d of [a,b,m,n])assert.equal(d.hash,a.hash);
assert.equal(baseline.seed,a.seed);assert.notEqual(a.seed,b.seed);
const all=[...a.runs,...b.runs],mirror=[...m.runs,...n.runs];
function check(data,same){
 for(let q of data.runs){
   assert.equal(q.games.length,2);
   const [g,h]=q.games;
   assert.equal(g.left,h.right);assert.equal(g.right,h.left);
   assert.equal(q.i===q.j,same);
   for(let t of q.games){assert.equal(t.points.length,t.score[0]+t.score[1]);assert.equal(t.points[0][0],q.event)}
 }
}
for(let d of [a,b,baseline])check(d,false);
for(let d of [m,n])check(d,true);
const sum=l=>l.reduce((s,x)=>s+x,0);
function est(rows,score){
 // Use each same-seed mirror pair as one observation, not two independent games.
 // Fixed strata: character pairing, starting event, style and first server.
 const groups=new Map();
 for(let q of rows){
   const k=[q.i,q.j,q.event,q.style,q.i===q.j?'mirror':q.serve].join(':');
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(score(q));
 }
 const N=rows.length;
 let wins=0,varTotal=0;
 for(let v of groups.values()){
   const count=v.length,r=sum(v)/count;
   assert(count>=2);wins+=sum(v);
   varTotal+=count*sum(v.map(x=>(x-r)**2))/(count-1);
 }
 const mean=wins/N,se=Math.sqrt(varTotal)/N;
 return {games:N*2,clusters:N,count:wins*2,rate:mean,se,lo:mean-1.96*se,hi:mean+1.96*se};
}
const win=i=>q=>q.games.filter(g=>g.winner===i).length/2;
const south=q=>q.games.filter(g=>g.score[0]>g.score[1]).length/2;
const first=q=>q.games.filter((g,k)=>{const s=q.i===q.j?k:q.serve;return g.score[s]>g.score[1-s]}).length/2;
const includes=i=>q=>q.i===i||q.j===i;
const sides=q=>({south:est(q,south),first:est(q,first)});
const h2h=[],players=[],start=[],actual=[];
for(let i=0;i<6;i++){
  const test=includes(i),f=win(i),q=all.filter(test),trial=a.runs.filter(test);
  const pairedDelta=est(trial,x=>{
    const z=baseline.runs[x.key];assert.equal(x.seed,z.seed);assert.equal(x.event,z.event);assert.equal(x.style,z.style);
    return f(x)-f(z);
  });
  players.push({name:names[i],base:est(baseline.runs.filter(test),f),primary:est(trial,f),repeat:est(b.runs.filter(test),f),
    combined:est(q,f),pairedDelta,self:sides(mirror.filter(test)),mirrorA:sides(m.runs.filter(test)),mirrorB:sides(n.runs.filter(test))});
  for(let j=i+1;j<6;j++){
    const contest=all.filter(x=>x.i===i&&x.j===j);
    h2h.push({i,j,name:names[i]+' / '+names[j],win:est(contest,f),...sides(contest)});
  }
}
for(let event=0;event<events.length;event++){
  const q=all.filter(x=>x.event===event);
  if(q.length){
    const rates=names.map((name,i)=>est(q.filter(includes(i)),win(i)));
    const effects=rates.map((v,i)=>{
      const rest=est(all.filter(x=>x.event!==event&&includes(i)(x)),win(i));
      const diff=v.rate-rest.rate,z=diff/Math.hypot(v.se,rest.se);
      return {name:names[i],diff,z,signal:Math.abs(z)>3.40};
    });
    start.push({event,name:events[event],rates,effects,...sides(q)});
  }
  const shots=all.flatMap(x=>x.games.flatMap(g=>g.points.filter(p=>p[0]===event).map(p=>p[2])));
  actual.push({event,name:events[event],points:shots.length,turns:sum(shots)/shots.length});
}
const style=Array.from({length:3},(_,k)=>names.map((_,i)=>est(all.filter(x=>x.style===k&&includes(i)(x)),win(i))));
const total={...sides(all),self:sides(mirror),matches:all.length*2,points:sum(actual.map(x=>x.points)),selfMatches:mirror.length*2};
const alt=['branch','branch2'].map(k=>JSON.parse(fs.readFileSync(prefix+k+'.json')));
const original=all.filter(q=>q.style===1&&includes(4)(q));
const altRows=alt.flatMap(d=>{assert.equal(d.hash,a.hash);return d.runs});
assert.equal(altRows.length,original.length);
for(let i=0;i<original.length;i++){
 const left=original[i],right=altRows[i];
 for(let k of ['seed','i','j','style','phase','event','serve','delay'])assert.equal(left[k],right[k]);
}
const baseWin=win(4), branchControl={
 original:est(original,baseWin),alternative:est(altRows,baseWin),
 delta:est(original,((i=0)=>row=>baseWin(altRows[i++])-baseWin(row))())
};
const summary={branchControl,core:a.hash,baseline:baseline.hash,total,players,h2h,start,actual,style};
fs.writeFileSync(prefix+'summary.json',JSON.stringify(summary,null,2));
const pct=r=>(100*r).toFixed(2)+'%',pp=r=>(r>0?'+':'')+(100*r).toFixed(2);
const ci=x=>pct(x.lo)+'–'+pct(x.hi);
const line=[],add=s=>line.push(s);
function table(header,rows){
 add('| '+header.join(' | ')+' |');add('|'+header.map((_,i)=>i?'---:':'---').join('|')+'|');
 for(let row of rows)add('| '+row.join(' | ')+' |');add('');
}
const best=players.toSorted((x,y)=>y.combined.rate-x.combined.rate),hi=best[0],lo=best.at(-1);
add('# 六人事件对战复测\n');
add('两批共 '+total.matches+' 局，'+total.points+' 分。每名球员对其他五人各打 '+h2h[0].win.games+' 局，另有 '+total.selfMatches+' 局同角色对照，未计入球员排名。\n');
add('最高为'+hi.name+'（'+pct(hi.combined.rate)+'），最低为'+lo.name+'（'+pct(lo.combined.rate)+'），相差 '+pp(hi.combined.rate-lo.combined.rate).slice(1)+' 个百分点。此处测量固定操作策略下的对战结果，不能直接预言真人胜率。\n');
add('## 球员表现\n');
table(['球员','旧核心','新版 A','新版 B','合计胜场 / 局数','新版合计','约 95% 区间','A 对旧版变化（百分点）'],players.map(p=>[p.name,pct(p.base.rate),pct(p.primary.rate),pct(p.repeat.rate),p.combined.count+' / '+p.combined.games,pct(p.combined.rate),ci(p.combined),pp(p.pairedDelta.rate)]));
add('旧核心与 A 批次使用相同种子和操作设置，各 '+a.matches+' 局。B 更换独立种子。对比是整体版本差异，不单独归因某个技能。\n');
add('## 逐对结果\n');
add('各行胜率以对阵中的前一名球员为准。场地 0 号位和首发方按两场换边后的实际胜方统计。\n');
table(['对阵','前者胜场','前者胜率','约 95% 区间','0 号位胜率','首发方胜率'],h2h.map(p=>[p.name,p.win.count,pct(p.win.rate),ci(p.win),pct(p.south.rate),pct(p.first.rate)]));
add('全部不同球员的对战中，0 号位胜率 '+pct(total.south.rate)+'（'+ci(total.south)+'），首发方胜率 '+pct(total.first.rate)+'（'+ci(total.first)+'）。匹配双方均衡交换站位与发球顺序。\n');
add('## 同角色对照\n');
add('双方选同一球员，第二局仅交换首发方。每名球员 '+players[0].self.south.games+' 局。\n');
table(['角色','0 号位胜率','约 95% 区间','首发方胜率','约 95% 区间','首发批次一','首发批次二'],players.map(p=>[p.name,pct(p.self.south.rate),ci(p.self.south),pct(p.self.first.rate),ci(p.self.first),pct(p.mirrorA.first.rate),pct(p.mirrorB.first.rate)]));
add('同角色对战中，两批都出现了夜瞳先发占优、赤焰与星璃先发吃亏的情况。不同角色之间，首发方总体区间包含 50%，场地 0 号位有轻微劣势。单对结果要结合样本误差看。\n');
add('## 开局事件\n');
add('每格 '+start[0].rates[0].games+' 局。以开局事件分组，后续极限对决仍按游戏规则触发。每格对比同球员其他 11 个事件，按 72 次双侧比较做 Bonferroni 近似校正，|z| > 3.40 才列为异常候选。\n');
table(['开局事件',...names],start.map(p=>[p.name,...p.rates.map(r=>pct(r.rate))]));
const signals=start.flatMap(p=>p.effects.filter(e=>e.signal).map(e=>p.name+'的'+e.name+'（'+pp(e.diff)+' 个百分点）'));
add(signals.length?'异常候选包括'+signals.join('、')+'。这只表示在当前操作策略下的差异，需在实战中复核。\n':'本批未发现超过校正阈值的异常。\n');
add('按各分实际生效的事件归类，极限对决共 '+actual[4].points+' 分。各事件样本及平均回合计数见 winrate-summary.json 的 actual。\n');
add('## 操作策略与限制\n');
table(['策略',...names],style.map((p,k)=>[['底线跟球','分球守中','前压抢网'][k],...p.map(r=>pct(r.rate))]));
add('### 夜瞳的守中对照\n');
add('夜瞳对守中策略的胜率仅 '+pct(branchControl.original.rate)+'。单独重放涉及她的 '+original.length*2+' 局，保留同种子、反应时间、站位和落点误差，仅把分球揭晓前的横移目标从中间改成按误差方向先追一侧。双方采用同样的改法，夜瞳胜率变为 '+pct(branchControl.alternative.rate)+'，增加 '+(100*branchControl.delta.rate).toFixed(2)+' 个百分点。这批额外对照不计入排名。守中对她形成了很强的克制，建议优先复核真假分球的横向距离和揭晓后的追球时间。\n');
add('使用 Match 双人路径，11 分且净胜 2 分，固定 30 Hz。每场独立实例。开球前将事件池限定为指定开局事件，后续对局逻辑不干预。两端使用相同输入算法与反应延迟（140、180、220、250、280 毫秒等概率），根据来球计算摇杆，按策略加入落点误差。相同策略不代表逐帧相同坐标。程序读取落点预测，对识别假球、技能释放及真人决策的模拟有限。\n');
add('同一种子、同一首发位置连续两局交换球员，两局均值作为一个独立样本。按对阵、开局事件、策略及首发位置分层，用层内样本方差和正态近似估计误差，区间仅描述随机种子波动。不同球路会改变随机数消耗。未模拟联机时延、单人 AI 和设备帧率。\n');
add('## 复现\n');
add('在工程根目录执行以下命令。baseline 读取本次保留的旧核心快照，其他测试读取 src/core。\n');
add('```sh');
for(let d of [baseline,a,b,m,n,...alt])add('node tools/events-winrate.cjs '+d.version+' '+d.n+' '+d.seed);
add('node tools/events-winrate-report.cjs');add('```\n');
add('逐场文件名形如 winrate-final.json。runs 每行保存对阵、事件、策略、首发位、反应时间、误差相位、种子和换边两局。games 内 left、right 对应位置 0、1，points 每项依次是事件号、得分位置、回合计数。同角镜像的实际首发位以 games 中的顺序 0、1 为准。\n');
add('旧核心 SHA-256 为 '+baseline.hash+'。新版为 '+a.hash+'。');
fs.writeFileSync(prefix+'report.md',line.join('\n')+'\n');
console.log(line.slice(0,15).join('\n'),signals);
