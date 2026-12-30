import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
const root='qa-output/m3/night10/arena/';
const read=async dir=>{
  const {screens,errors}=JSON.parse(await readFile(root+dir+'/results.json','utf8'));
  assert.deepEqual(errors,[]);
  assert.ok(screens.every(s=>s.used===0));
  return screens;
};
const get=(items,h,key)=>{
  const found=items.find(s=>s.h===h&&s.key===key);
  assert.ok(found,'missing '+h+'-'+key);
  return found;
};
const heights=[640,800];
for(const tag of ['before','pass1','pass2']){
  const items=await read(tag);
  for(const h of heights){
    const at=key=>get(items,h,key);
    assert.equal(at('retire-double').mode,tag==='before'?'play':'home');
    assert.equal(at('retire-double').arena.phase,tag==='before'?'playing':'out');
    assert.equal(at('second').arena.wins,3);
    assert.equal(at('second').arena.phase,'pick');
    assert.equal(at('second').arena.stage,2);
    assert.equal(at('second').arena.best,2);
    assert.equal(at('result-monday').arena.week+1,at('monday').arena.week);
    assert.equal(at('reload').arena.best,2);
    assert.equal(at('reload').arena.wins,0);
    assert.equal(at('reload').balls-at('award').balls,12);
    assert.deepEqual(at('reload').arena.skills,[]);
    assert.equal(at('new-run').arena.serial,4);
  }
}
const keys='first-point first pick second-point second next final third-point third finished monday reload new-run'.split(' ');
await mkdir(root+'live',{recursive:true});
const rows=[],all=[];
for(const h of heights){
  const tag='live'+h;
  const items=await read(tag);
  const at=key=>get(items,h,key);
  const elapsed=(a,b)=>((Date.parse(at(b).wall)-Date.parse(at(a).wall))/1000).toFixed(1);
  assert.equal(at('quit').arena.phase,'playing');
  assert.equal(at('loss').arena.phase,'loss');
  assert.equal(at('first').arena.serial,2);
  assert.equal(at('final').arena.skills.length,2);
  console.log(h,'skills',at('final').arena.skills);
  assert.ok(at('third').moves>at('second').moves&&at('second').moves>at('first').moves);
  assert.equal(at('reload').arena.phase,'expired');
  assert.equal(at('reload').arena.wins,0);
  assert.equal(at('reload').balls,at('finished').balls);
  assert.equal(at('new-run').arena.serial,3);
  assert.equal(at('new-run').arena.length,3);
  assert.equal(at('new-run').arena.stage,0);
  rows.push('| ['+h+']('+tag+'/results.json) | '+
    ['first','second','third'].map((k,i)=>{
      const t = ['restart','ready','final'][i];
      return '['+at(k).score.join(' 比 ')+'](live/'+h+'-'+k+'.png)，'+elapsed(t,k)+' 秒，'+
        (at(k).moves-at(t).moves)+' 次';
    }).join(' | ')+' | '+elapsed('restart','third')+' 秒，'+at('third').moves+' 次 | '+
    at('reload').arena.best+' 胜，'+(at('reload').balls-at('award').balls)+' 球 |');
  for(const key of keys){
    const img=h+'-'+key+'.png';
    await copyFile(root+tag+'/'+img,root+'live/'+img);
  }
  all.push(...items);
}
await writeFile(root+'live/results.json',JSON.stringify({screens:all,errors:[]},null,2));
console.log(rows.join('\n'));
console.log(keys.join(' '));
