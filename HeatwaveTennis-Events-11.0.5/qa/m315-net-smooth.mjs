// Same fixed-step Match and serialized room packets for old/new replay.
// Only controlled socket delay, queueing and omitted snapshots. No live players or storage.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
const root='qa-output/m3/online-final/smooth/';
const tag=process.argv[2]||'after';
assert.match(tag,/^[a-z0-9-]+$/);
await mkdir(root,{recursive:true});
const opts={bundle:true,platform:'node',format:'cjs',logLevel:'silent'};
await build({...opts,stdin:{contents:await readFile(process.argv[3]||root+'before.ts','utf8'),resolveDir:resolve('src/net'),loader:'ts'},outfile:root+'old.cjs'});
await build({...opts,stdin:{contents:"export {Match} from './src/core/match';export {createPrediction} from './src/net/prediction'",resolveDir:process.cwd(),loader:'ts'},outfile:root+'new.cjs'});
const old=(await import('../'+root+'old.cjs')).default;
const {Match,createPrediction}=(await import('../'+root+'new.cjs')).default;
let seed=427171;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const tick=1000/60, clips=[];
for(const players of [[3,5],[2,4],[0,1]]){
  const match=new Match(),room=match.roomEngine(players,1,11),inputs=[],packets=[[],[]];
  for(let i=0;i<3600;i++){
    const axes=[0,1].map(side=>{
      const g=room.state(side),b=g.ball;
      if(g.phase!=='live')return [0,0];
      const incoming=b.to===0&&!b.hidden&&!b.split&&!b.warn&&b.age>.123;
      const dx=(incoming?(b.forecast??b.tx):0)-g.x,dz=(incoming?Math.abs(b.tz):7.7)-g.z;
      const d=Math.hypot(dx,dz),gain=d<.25?0:Math.min(.98/d,1.25);
      return [Math.round(dx*gain*100)/100,Math.round(dz*gain*100)/100];
    });
    inputs.push(axes);
    room.step(axes);
    if(i%2===0)for(const side of [0,1])packets[side].push(JSON.stringify(room.state(side)));
    if(match.mode==='end')break;
  }
  clips.push({players,inputs,packets});
}
const round=n=>Math.round(n*10000)/10000;
function stats(values) {
  values.sort((a,b)=>a-b);
  const at=p=>round(values[Math.floor(p*(values.length-1))]);
  return {mean:round(values.reduce((a,b)=>a+b,0)/values.length),p95:at(.95),p99:at(.99),max:at(1)};
}
function replay(profile,hz){
  const [rtt,noise,burst,loss]=profile;
  const metrics=['before','after'].map(()=>({
    me:{step:[],err:[],jerk:[],spikes:0},opp:{step:[],err:[],jerk:[],spikes:0},
    causes:{},ballDelay:[],mirror:[],sameBall:0,n:0,
  }));
  let changed=0;
  let opposite;
  for(const {inputs,packets} of clips)for(const side of [0,1]){
    if(side===0)opposite=[[],[]];
    const clients=[old.createPrediction(),createPrediction()].map((p)=>({
      g:new Match(),s:{started:false,done:false},p,prev:null,
    }));
    for(const {g} of clients){g.net=true;g.lan.ping=rtt;}
    let until=0,k=0;
    const stream=packets[side].flatMap((data,i)=>{
      if(loss&&i%71>=71-loss)return [];
      const at=2*i*tick+rtt/2+noise*Math.sin(i*1.789)+(i%37===16?burst:0);
      until=Math.max(at,until);
      return [{at:until,data}];
    });
    let sample=-1;
    for(let t=stream[0].at;t<=stream.at(-1).at;t+=1000/hz){
      sample++;
      while(k<stream.length&&stream[k].at<=t+.0001){
        const {data,at}=stream[k++];
        for(const {g,s,p} of clients){const q=JSON.parse(data);g.receiveLan(q,s);p.receive(g,q.frame,at);}
      }
      const [dx,dz]=inputs[Math.min(inputs.length-1,Math.round((t+rtt/2)/tick))][side];
      let base;
      for(const [i,c] of clients.entries()){
        const {g,p,prev}=c, m=metrics[i];
        if(g.mode!=='play')continue;
        const raw=[g.x,g.z,g.ai,g.aiZ,g.time,g.score,g.ball,g.turns];
        const v=p.sample(g,dx,dz,t);
        assert.deepEqual(raw,[g.x,g.z,g.ai,g.aiZ,g.time,g.score,g.ball,g.turns]);
        const {x,z,h,age,to,hidden,bounced}=v.ball;
        const signature=[x,z,h,age,to,hidden,bounced,v.ball.realAge,v.ball.split,v.ball.trimmed,
          v.ball.ghost,v.ball.ghostZ,v.ball.third,v.phase,v.time,v.delay,v.score.join('/'),
          v.lastWin,v.turns,v.hitstop];
        if(!i)base=signature;
        else if(!signature.every((n,j)=>Object.is(n,base[j])))changed++;
        const cur={round:g.round,live:g.phase==='live',turns:g.turns,hit:g.hitstop>0,
          me:[v.x,v.z],opp:[v.ai,v.aiZ],ball:[x,z],bounce:!!bounced,strokes:g.strokes[0],last:k};
        if(cur.live&&prev?.live&&prev.round===cur.round){
          m.n++;
          if(side===0) opposite[i][sample]=cur;
          else {
            const other=opposite[i][sample];
            assert.ok(other);
            // The far player's X changes sign in the opponent's camera.
            m.mirror.push(Math.hypot(cur.me[0]+other.opp[0],cur.me[1]-other.opp[1]),
              Math.hypot(cur.opp[0]+other.me[0],cur.opp[1]-other.me[1]));
          }
          m.ballDelay.push((g.time-v.time)*1000);
          if(prev.ball[0]===x&&prev.ball[1]===z)m.sameBall++;
          for(const who of ['me','opp']){
            const a=m[who],u=cur[who],w=prev[who];
            const ax=u[0]-w[0],az=u[1]-w[1],step=Math.hypot(ax,az);
            const [px,pz]=who==='me'?[g.x,g.z]:[g.ai,g.aiZ];
            const err=Math.hypot(u[0]-px,u[1]-pz);
            a.step.push(step);a.err.push(err);
            const field=who+'step';
            if(prev[field])a.jerk.push(Math.hypot(ax-prev[field][0],az-prev[field][1]));
            cur[field]=[ax,az];
            if(step*hz>20){
              a.spikes++;
              const cause=who+'-'+(cur.hit?'hitstop':cur.turns!==prev.turns?'contact':cur.bounce!==prev.bounce?'bounce':k-prev.last>1?'burst':'other');
              m.causes[cause]=(m.causes[cause]||0)+1;
            }
          }
        }
        c.prev=cur;
      }
    }
  }
  for(const m of metrics){
    m.ballDelay=stats(m.ballDelay);
    m.mirror=stats(m.mirror);
    for(const which of ['me','opp'])for(const k of ['step','err','jerk'])m[which][k]=stats(m[which][k]);
  }
  return {profile,hz,changed,before:metrics[0],after:metrics[1]};
}
const cases=[];
for(const hz of [60,120,30,15])for(const p of [[8,0,0,0],[90,14,78,2],[145,19,155,4],[125,8,260,0]]){
  const result=replay(p,hz);
  cases.push(result);
  const {before:b,after:a}=result;
  const line=m=>[m.me,m.opp].map(x=>[x.spikes,x.step.max,x.err.mean,x.err.max,x.jerk.p99].join('/')).join(' ');
  console.log(hz,p[0],line(b),'->',line(a),'mirror',b.mirror.mean,a.mirror.mean,'ball',result.changed);
  assert.equal(result.changed,0);
  assert.equal(b.n,a.n);
  assert.equal(b.sameBall,a.sameBall);
  assert.deepEqual(b.ballDelay,a.ballDelay);
  assert.ok(a.me.err.max<=.881&&a.opp.err.max<=1.501);
}
await writeFile(root+tag+'.json',JSON.stringify({seed:427171,clips:clips.map(c=>[c.players,c.inputs.length]),cases},null,2));
