import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const root='qa-output/m3/night8/arena/';
const load=name=>readFileSync(root+name+'.json','utf8');
const name=process.argv[2]??'after';
const raw=load(name);
if(name==='after') assert.equal(raw===load('before'),true);
const quantile=(a,p)=>a.length?+(a.sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]/30).toFixed(1):null;
const report={};
for(const [key,data] of [['route',JSON.parse(raw)],['paired',JSON.parse(load('paired'))]]){
  const {results,controls}=data;
  const stats=[];
  const baseline=results.filter(r=>r.trial==='slow'&&!r.revived&&r.stage===5);
  for(const trial of Object.keys(controls)){
    for(const hero of (key==='route'?[0,3]:[0])){
      const games=results.filter(r=>r.trial===trial&&r.hero===hero);
      const finals=games.filter(r=>r.stage===5&&!r.revived);
      const retries=games.filter(r=>r.revived);
      const runs=new Map();
      for(const row of games){
        const id=row.week+'-'+row.serial;
        const item=runs.get(id)??{pre:0,total:0,won:false,final:false};
        if(row.stage<5)item.pre+=row.frames;
        else item.final=true;
        if(!row.revived)item.total+=row.frames;
        if(row.stage===5&&row.won&&!row.revived)item.won=true;
        runs.set(id,item);
      }
      const list=[...runs.values()];
      if(key==='paired'){
        assert.equal(finals.length,baseline.length);
        for(const [i,f] of finals.entries())for(const field of ['cards','seed','event','rival'])
          assert.deepEqual(f[field],baseline[i][field]);
      }
      assert.equal(finals.length,finals.filter(f=>f.won).length+retries.length);
      stats.push({
        hero,trial,runs:list.length,finals:finals.length,crowns:finals.filter(f=>f.won).length,
        retries:retries.length,reviveCrowns:retries.filter(r=>r.won).length,
        toFinalSec:quantile(list.filter(r=>r.final).map(r=>r.pre),.5),
        toFinalP90:quantile(list.filter(r=>r.final).map(r=>r.pre),.9),
        attemptSec:quantile(list.map(r=>r.total),.5),
        wonSec:quantile(list.filter(r=>r.won).map(r=>r.total),.5),
        wide:finals.reduce((a,r)=>a+r.wide,0),conceded:finals.reduce((a,r)=>a+r.conceded,0),
      });
    }
  }
  report[key]={games:results.length,stats};
  console.table(stats);
}
writeFileSync(root+'metrics.json',JSON.stringify(report,null,2));
