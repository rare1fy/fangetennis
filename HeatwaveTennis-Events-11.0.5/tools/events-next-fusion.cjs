/* Run from game root: node tools/events-fusion.cjs [label] [blocks] [workers] [source directory].
   Deterministic, isolated 3-way point trials derived from tools/fusion-audit.cjs.
   No external services, gameplay overrides, save stores or changes to the match implementation. */
'use strict'
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib')
const file=__filename,root=path.resolve(__dirname,'..'),events=[-1,0,1,2,3,5,6,7,8,9,10,11,12], names=['赤焰','雷影','霜月','风铃','夜瞳','星璃']
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const load=code=>new Function('let module={exports:{}};'+code+';return module.exports')()
const columns=['i','opponent','event','style','quality','late','base','held','fused']
const fields=['win','direct','replyPerfect','thirdWin','shots','visibleFrames','flightFrames','force','speed','push','scars','splitFrames','front','zap','ice','ward','dive','fault']
const trial=(code,id,blocks,solo)=>{
 let seed=42
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const {Match}=load(code),pairs=new Match().pairs,result=[]
 function run(i,mentor,mode,stage,opp,ev,style,q,late){
  const key=(Math.imul(i+71321,1274126177)^((id+11)*7949)^673531)>>>0
  seed=key
  const g=new Match()
  g.versus=!solo;g.hero=id;g.rival=opp;g.target=11;g.difficulty=1;g.play();g.soloRival=opp
  g.time=8;g.score=late?[8,7]:[5,4];g.eventId=ev;g.nextEvent=Infinity;g.ready()
  g.phase='live';g.time=8;g.turns=2+Math.floor((key>>>18)%14)
  if(g.eventId!==ev||g.opponent()!==opp||g.hero!==id)throw Error('setup mismatch')
  seed=(key^128754)>>>0
  g.x=Math.random()*10-5;g.z=3.5+Math.random()*6.8
  g.ai=Math.random()*9-4.5;g.aiZ=3.8+Math.random()*6.6
  const lv=mode===0?1:2
  Object.assign(g.growth[0],{level:stage===0?0:stage===1?1:lv,perks:stage?[mentor]:[],meter:stage===2&&!mode?2:0,joined:stage?[1]:[],perfect:1,united:true})
  const defender=(opp+1+Math.floor(Math.random()*5))%6
  Object.assign(g.growth[1],{level:late?2:1,perks:[defender],meter:Math.floor(Math.random()*3),joined:[1],perfect:1,united:true,vx:Math.random()*12-6,vz:Math.random()*10-5})
  g.energy=[mode?4:0,Math.floor(5*Math.random())]
  g.ball={x:g.x,z:g.z,h:1.2,speed:14+Math.random()*8,finisher:mode===2?opp:-1,element:mode===2?opp:-1,to:0,tx:g.x,tz:g.z}
  let reply=-1,replied=false
  const fire=g.fire.bind(g)
  g.fire=(who,quality,...args)=>{if(who===1&&!replied){replied=true;reply=quality}return fire(who,quality,...args)}
  fire(0,q,Math.random()*1.6-.8,false)
  const p=g.ball,expected=stage===2?String(id)+mentor:''
  if((p.combo||'')!==expected||!!mode!==(p.finisher>=0))throw Error(JSON.stringify({i,id,mentor,mode,stage,combo:p.combo,expected,finisher:p.finisher}))
  // Restore the same follow-up build for all arms. Effects actually caused by this shot survive.
  Object.assign(g.growth[0],{level:lv,meter:0,perks:[mentor],joined:[1],united:true})
  function input(k,j){
   const b=g.ball,sg=k?-1:1
   let tx=0,tz=7.65
   if(b.to===k&&!b.hidden&&b.age>[.135,.195,.26][style]){
    const e=Math.sin(i*7.171+j*5.83)*[.5,.83,1.18][style]
    tx=sg*(b.forecast??b.tx)+e
    if(b.split)tx=style===1?0:Math.sign(e)*(b.dest?5:Math.abs(b.tx))+e
    tz=Math.abs(b.tz)+.5+.67*Math.cos(13.23*i+j)
   }
   const a=tx-(k?-g.ai:g.x),d=tz-(k?g.aiZ:g.z),len=Math.max(.45,Math.hypot(a,d))
   return [a/len,d/len]
  }
  let direct=0,thirdWin=0,shots=0,visible=0,flight=0,push=0,scars=0,split=0,dive=0,fault=0
  const front=+(g.z<5.4),force=p.force||0,rate=p.speed||0
  for(let j=0;j<80&&g.phase==='live';j++){
   seed=(key+j*137)>>>0
   const b=g.ball;shots++
   for(let f=0;f<240&&g.phase==='live'&&g.ball===b;f++){
    if(!j){flight++;if(!b.hidden&&!b.bounced){visible++;if(b.split&&Math.abs(b.x-b.ghost)>.85)split++}}
    g.secondInput=input(1,j);g.frame(1/30,...input(0,j))
   }
   if(g.phase==='live'&&g.ball===b)throw Error('shot timeout')
   if(!j){
    direct=+(g.phase==='point'&&g.lastWin===0);fault=+(g.phase==='point'&&g.lastWin===1)
    push=g.growth[1].push||0;scars=g.growth[1].scars||0;dive=+(g.dive[1]>=8)
   }
   if(j<3&&g.phase==='point'&&g.lastWin===0)thirdWin=1
  }
  if(g.phase!=='point'&&g.phase!=='live')throw Error(JSON.stringify({i,mentor,mode,stage,opp,ev,style,q,late,phase:g.phase,shots}))
  return [g.phase==='live'?-1:+(g.lastWin===0),direct,+(reply===2),thirdWin,shots,visible,flight,force,+rate.toFixed(4),+push.toFixed(4),+scars.toFixed(4),split,front,+!!p.zap,+!!p.iceCut,+!!p.frozen,dive,fault]
 }
 for(const pair of Object.keys(pairs).sort().filter(k=>+k[0]===id)){
  if(process.env.ICE&&pair!=='21')continue;const mentor=+pair[1]
  for(let mode=0;mode<=(id===5?2:1);mode++){
   const rows=[]
   for(let i=0;i<blocks*936;i++){
    const opp=i%6,ev=events[Math.floor(i/6)%13],style=Math.floor(i/78)%3,q=(id===5&&mode>0)?2:1+Math.floor(i/234)%2,late=Math.floor(i/468)%2
    rows.push([i,opp,ev,style,q,late,...[0,1,2].map(stage=>run(i,mentor,mode,stage,opp,ev,style,q,late))])
   }
   result.push({pair,mode,solo,name:pairs[pair][+!!mode],description:pairs[pair][2+ +!!mode],rows})
  }
 }
 return result
}
if(!isMainThread){
 const {code,id,blocks,solo}=workerData
 parentPort.postMessage(trial(code,id,blocks,solo))
}else{
 const label=process.argv[2]||'current',blocks=Number(process.argv[3]||1),workers=Number(process.argv[4]||6)
 if(!/^[a-zA-Z0-9_-]+$/.test(label)||!Number.isInteger(blocks)||blocks<=0||!(workers>=1))throw Error('invalid arguments')
 const core=path.resolve(root,process.argv[5]||'src/core')
 const out=path.join(root,'review-next/balance','fusion-'+label);fs.mkdirSync(out,{recursive:true})
 const code=require('esbuild').buildSync({entryPoints:[path.join(core,'match.ts')],bundle:true,write:false,platform:'node',format:'cjs'}).outputFiles[0].text
 const files=Object.fromEntries(fs.readdirSync(core).filter(n=>n.endsWith('.ts')).map(n=>[n,hash(fs.readFileSync(path.join(core,n)))]))
 const {Match}=load(code),g=new Match()
 const manifest={blocks,source:path.relative(root,core),files,names,events:events.map(id=>[id,id<0?'无事件':g.events[id][0]]),columns,fields,node:process.version,esbuild:require('esbuild').version,auditHash:hash(fs.readFileSync(file))}
 const tasks=process.env.ICE?[{solo:0,id:2}]:[0,1].flatMap(solo=>[0,1,2,3,4,5].map(id=>({solo,id})))
 const start=Date.now()
 async function work(){
  while(tasks.length){
   const {id,solo}=tasks.shift()
   await new Promise((resolve,reject)=>{
    const w=new Worker(file,{workerData:{id,solo,code,blocks}})
    w.on('error',reject);w.on('message',r=>{
     fs.writeFileSync(path.join(out,'rows-'+solo+'-'+id+'.json.gz'),zlib.gzipSync(JSON.stringify(r),{level:5}))
     console.log({solo,id,s:(Date.now()-start)/1000});resolve()
    })
   })
  }
 }
 Promise.all(Array.from({length:Math.min(workers,12)},work)).then(()=>{
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2))
  console.log('complete',out)
 }).catch(e=>{console.error(e);process.exit(1)})
}
