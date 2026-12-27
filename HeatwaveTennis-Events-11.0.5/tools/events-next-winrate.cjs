/**
 * Run from project root with node tools/events-winrate.cjs baseline|final [repetitions] [seed]
 * The baseline uses the unmodified source in review-next/balance/winrate-baseline-core.
 * Each worker is local. No changes to the game tree, settings or saves.
 */
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {isMainThread,Worker,workerData,parentPort}=require('node:worker_threads');
const {createHash}=require('node:crypto');
process.chdir && isMainThread && process.chdir(path.resolve(__dirname,'..'));
const output='review-next/balance/winrate-',events=[0,1,2,3,5,6,7,8,9,10,11,12],fps=30;
function random(seed){
  let v=seed>>>0;
  return function(){
    v=(v+0x6D2B79F5)>>>0;let t=Math.imul(v^(v>>>15),v|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
function match(Match,task,swap){
  const {i,j,seed,serve,style,event,delay,phase}=task;
  Math.random=random(seed);
  const g=new Match();
  g.home();g.versus=true;g.hero=swap?j:i;g.rival=swap?i:j;g.firstServe=i===j?Number(swap):serve;
  // Select from a singleton pool BEFORE play: first-point event setup also runs.
  // The in-game late-stage event (4) can still supersede it.
  g.eventPool=()=>[event];
  g.play();
  assert.equal(g.eventId,event);assert.equal(g.target,11);assert(g.versus);
  function input(k){
    const side=k?-1:1,px=k?-g.ai:g.x,pz=k?g.aiZ:g.z,b=g.ball;
    let tx=0,tz=style===2?6:8;
    if(g.phase==='live'&&b.to===k&&!b.hidden&&b.age>delay){
      let err=Math.sin(19*g.round+g.hits[k]*7+phase)*(.58+.36*style);
      tx=(b.split?(style===1&&!task.readBranch?0:Math.sign(err)*(b.dest?5:Math.abs(b.tx))):side*(b.forecast??b.tx))+err;
      tz=Math.abs(b.tz)+.53+.73*Math.cos(7*g.round+g.hits[k]*2+phase);
      if(style===2&&!b.lift&&!b.split&&g.turns%3===1)tz=Math.min(tz,4.85);
    }
    const dx=tx-px,dz=tz-pz,L=Math.max(.43,Math.hypot(dx,dz));
    return [dx/L,dz/L];
  }
  let frames=0,points=[];
  while(g.mode!=='end'&&frames++<216000){
    let prev=g.phase,dt=1/fps;
    g.secondInput=input(1);
    const left=input(0);
    g.time+=dt;g.advance(dt,...left);
    if(g.phase==='point'&&prev!=='point')points.push([g.eventId,g.lastWin,g.turns]);
  }
  assert.equal(g.mode,'end',JSON.stringify({task,swap,score:g.score,phase:g.phase}));
  assert.equal(points.length,g.score[0]+g.score[1]);
  assert.equal(g.score[0],points.filter(p=>p[1]===0).length);
  assert(Math.abs(g.score[0]-g.score[1])>=2&&Math.max(...g.score)>=11);
  return {left:g.hero,right:g.rival,winner:g.score[0]>g.score[1]?g.hero:g.rival,score:g.score,frames,points};
}
if(!isMainThread){
  const box={exports:{}};
  Function('module','exports','require',workerData.bundle)(box,box.exports,require);
  const {Match}=box.exports;
  parentPort.postMessage(workerData.tasks.map(q=>({...q,games:[match(Match,q,false),match(Match,q,true)]})));
} else main().catch(e=>{console.error(e);process.exitCode=1});
async function main(){
  let [version='final',n='4',seed='7432']=process.argv.slice(2);
  n=Number(n); seed=Number(seed);
  assert(/^[a-z0-9-]+$/i.test(version)&&Number.isInteger(n)&&n>0&&Number.isInteger(seed));
  const dir=process.argv[5]||'src/core';
  const coreHash=createHash('sha256');
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.ts')).sort())coreHash.update(f).update(fs.readFileSync(path.join(dir,f)));
  const hash=coreHash.digest('hex');
  const bundle=require('esbuild').buildSync({entryPoints:[dir+'/match.ts'],bundle:true,write:false,format:'cjs',platform:'node'}).outputFiles[0].text;
  const box={exports:{}};Function('module','exports','require',bundle)(box,box.exports,require);
  const g=new box.exports.Match(),names=g.names;
  const mirror=version.includes('mirror'),tasks=[],rng=random(seed),start=Date.now();
  for(let i=0;i<6;i++)for(let j=mirror?i:i+1;j<(mirror?i+1:6);j++)for(let rep=0;rep<n;rep++)for(let e=0;e<events.length;e++)for(let style=0;style<3;style++){
    let event=events[e],serve=(rep+e+style)%2,delay=[.14,.18,.22,.25,.28][Math.floor(5*rng())],phase=rng()*Math.PI*2;
    const readBranch=version.startsWith('branch');
    const q={key:tasks.length,i,j,rep,event,style,serve,delay,phase,seed:Math.floor(rng()*4294967296)};
    if(readBranch){if(style!==1||i!==4&&j!==4)continue;q.readBranch=true}
    if(version.startsWith('test')&&i!==4&&j!==4)continue;tasks.push(q);
  }
  const threads=Number(process.env.WORKERS)||6;
  let runs=(await Promise.all(Array.from({length:threads},(_,tid)=>new Promise((ok,fail)=>{
    let w=new Worker(__filename,{workerData:{bundle,tasks:tasks.filter((q,i)=>i%threads===tid)}});
    w.once('message',ok);w.once('error',fail);w.once('exit',code=>{if(code)fail(new Error('worker '+code))});
  })))).flat().sort((a,b)=>a.key-b.key);
  const result={version,hash,fps,n,seed,names,events:g.events.map(e=>e[0]),matches:runs.length*2,runs};
  fs.mkdirSync('review-next/balance',{recursive:true});fs.writeFileSync(output+version+'.json',JSON.stringify(result));
  console.log(version,hash,runs.length*2,Math.round((Date.now()-start)/100)/10+' s');
  if(!mirror&&!version.startsWith('branch'))console.log(names.map((name,i)=>name+' '+(100*runs.flatMap(q=>q.games).filter(x=>x.winner===i).length/(n*360)).toFixed(2)+'%'));
}
