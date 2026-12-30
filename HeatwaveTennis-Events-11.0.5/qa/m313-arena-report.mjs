import { readFile, writeFile, copyFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='qa-output/m3/night11/arena/';
async function records(tag){
  const data=JSON.parse(await readFile(root+tag+'/results.json','utf8'));
  assert.deepEqual(data.errors,[]);
  for(const item of data.screens){
    assert.equal(item.ads,0);
    assert.equal(item.used,0);
  }
  return data.screens;
}
const summary={fixed:[],live:[]};
let original;
for(const tag of ['before','pass1','pass2']){
  const state=(await records(tag)).map(({key,h,arena,balls,gear,hero,ads,used,mode})=>
    ({key,h,arena,balls,gear,hero,ads,used,mode}));
  assert.equal(state.length,54);
  if(original)assert.deepEqual(state,original);
  else original=state;
  summary.fixed.push({tag,screens:state.length,semanticsIdentical:true,ads:0,used:0});
}
const live=await records('live');
for(const h of [640,800]){
  const key=h===640?'won':'loss';
  const at=id=>live.find(t=>t.h===h&&t.key===key+'-'+id);
  const start=at('six'), result=at('result'), resumed=at('restore');
  assert.equal(start.arena.hero,5);
  assert.equal(start.arena.length,6);
  assert.equal(start.arena.stage,0);
  assert.equal(result.arena.stage,1);
  assert.equal(result.arena.wins,3);
  assert.equal(result.balls,12);
  assert.equal(at('away').hero,4);
  assert.equal(resumed.hero,5);
  assert.equal(resumed.mode,'home');
  assert.deepEqual(resumed.arena,at('ready').arena);
  assert.deepEqual(resumed.gear,at('entry').gear);
  assert.ok(result.moves>0);
  const seconds=(Date.parse(result.wall)-Date.parse(start.wall))/1000;
  summary.live.push({h,previous:key,score:result.score,seconds,moves:result.moves,
    priorWins:start.arena.wins,paid:result.balls-start.balls,balls:resumed.balls,
    cards:resumed.arena.skills,ads:resumed.ads,used:resumed.used});
  for(const id of ['award','entry','six','result-point','result','next','ready','away','restore']){
    const file=root+'live/'+h+'-';
    await copyFile(file+key+'-'+id+'.png',file+id+'.png');
  }
}
await writeFile(root+'summary.json',JSON.stringify(summary,null,2));
console.log(summary);
