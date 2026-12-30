import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='qa-output/m3/night5/debut';
const rows=[];
for(const series of ['first',process.argv[2]??'after']) for(const h of [640,800]){
 const folder=series+'/'+h;
 const {trace,errors}=JSON.parse(await readFile(dir+'/'+folder+'/touches.json','utf8'));
 assert.deepEqual(errors,[]);
 const lookup=label=>trace.find(s=>s.label===label);
 const games=trace.filter(s=>s.label.endsWith('-result'));
 const win=lookup('boss'),back=lookup('restart');
 assert.ok(lookup('stage11'));
 assert.equal(win.cleared,10);
 assert.equal(back.cleared,10);
 assert.deepEqual(back.stars,win.stars);
 assert.ok(trace.every(s=>!s.offers&&!s.stickers.length));
 assert.equal(win.credits.length,10);
 assert.equal(win.hero,h===640?1:2);
 if(series!=='first')assert.equal(win.hero,back.hero);
 const stars=win.stars.reduce((n,m)=>n+(m&1)+((m>>1)&1)+((m>>2)&1),0);
 const elapsed=Math.round((Date.parse(win.time)-Date.parse(trace[0].time))/1000);
 rows.push('| ['+series+' · '+h+']('+folder+'/touches.json) | '+[elapsed,games.length,win.moves,stars,win.rank,back.boxes.length,win.hero+' → '+back.hero].join(' | ')+' |');
}
await writeFile(dir+'/首馆触控.md', [
 '# 新档首馆与重开',
 '',
 '四次均由 Playwright 在全新的 Edge 上下文打开独立 Vite 页面。单指输入按落点遥测追球、自动回中，未改比分、时间、随机数或存档。先看完四句对白，四箱满后先确认本场不掉箱。短屏在第 3 关换雷影，长屏留赤焰到第 10 关换霜月。选护腕，能满星就领奖，启程到雷霆岛第一关，再重载。没有使用激励。记录用于验证操作、结算与重载，两个窗口并行且随机过程不同，不能拿时长比较性能或推断真人胜率。',
 '',
 '| 运行与触控记录 | 大厅至领奖秒 | 场次 | 移动事件 | 首馆星 | 积分 | 保留箱 | 重开前后球员编号 |',
 '|---|---:|---:|---:|---:|---:|---:|---|',
 ...rows,
 '',
 '编号 0 赤焰，1 雷影，2 霜月。首轮重载后都变成默认球员，调整后恢复手动选择，开启下一场和印章回访都不需要再换人。每局点按前后的截图与 touches.json 在同一目录。',
 ''].join('\n'));
console.log(rows.join('\n'));
