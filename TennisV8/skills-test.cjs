const fs=require('node:fs'),assert=require('node:assert/strict'),stub=()=>{},div={style:{},getContext:()=>({})}
global.document={addEventListener:stub,querySelector:()=>div,querySelectorAll:()=>[]};global.requestAnimationFrame=stub;global.setTimeout=f=>f()
const code=fs.readFileSync(process.argv[2]||'source.html','utf8').split('<script>')[1].split('</script>')[0]
const courtText=fs.readFileSync(process.argv[3]||'court.js','utf8')
const clock=courtText.slice(courtText.indexOf('function strokeAge('),courtText.indexOf('const partners=['))
const tools=process.argv[4]||'.'
global.THREE=require(tools+'/tools/three.min.js')
global.clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const rig=require(tools+'/athletes.js')
new Function('assert','rig',code+'\n'+clock+'\n;('+suite.toString()+')()')(assert,rig)
function suite(){
 let seed=79055
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const models=names.map((n,id)=>rig.athlete(id))
 let poses=0,cases=0,flights=0
 versus=true
 for(const pair of Object.keys(pairs))for(const u of [0,1])for(const side of [0,1]){
  const [id,mix]=pair.split('').map(Number)
  for(const hz of [30,60,120]){
   hero=side?mix:id;rival=side?id:mix;home();play();phase='live';time=4
   Object.assign(growth[side],{level:u+1,perks:[mix],meter:2,perfect:1,united:hz===60})
   energy[side]=u?4:0
   const front=!u&&hz===30;netRush=front
   x=-1;ai=1;z=aiZ=front?3:8
   ball={x:side?ai:x,z:side?-aiZ:z,h:1.2,speed:17,finisher:u&&hz===120?2:-1,element:-1,to:side}
   fire(side,2,.2)
   assert.equal(ball.combo,pair);assert.equal(+ball.united,u,pair+' '+side+' '+hz)
   const shot=swings[side],m=models[id]
   assert.equal(shot.hold,hitstop)
   if(u)assert.equal(shot.hold,hz===30?.62:hz===60?.32:.15)
   let prev=-1,release=false
   for(let f=0;f<=Math.ceil((shot.hold+.60)*hz);f++){
    const real=f/hz,remaining=Math.max(0,shot.hold-real),elapsed=Math.max(0,real-shot.hold)
    const age=strokeAge(shot,shot.t+elapsed,remaining)
    assert(age>=prev-1e-9);prev=age
    if(!remaining&&!release){assert(Math.abs(age-(u?.17:0))<1/hz+1e-9);release=true}
    const hit=u?(age<.17?.10+.40*easeFlight(age/.17):.5+.5*easeFlight((age-.17)/.35)):clamp(.5+age/.6,0,1)
    m.position.set(0,.025,0);m.rotation.set(0,0,0)
    rig.pose(m,time+elapsed,0,hit,true,forms[side],0,0)
    rig.netStroke(m,shot,age);rig.finishStroke(m,shot,age,0,0)
    m.parts.Racket.updateWorldMatrix(true,false)
    assert(m.parts.Racket.matrixWorld.elements.every(Number.isFinite))
    poses++
   }
   if(pair==='24'&&u)assert(Number.isFinite(ball.fakeDepth))
   for(const fast of [false,true]){
    if(ball.iceCut){ball.iceCut=fast?.34:.58;ball.iceFast=fast}
    const net=Math.abs(ball.sz)/(Math.abs(ball.sz)+Math.abs(ball.tz))
    let prev=0,speed=0
    for(let i=1;i<=500;i++){
     const r=flightRatio(ball,i/500,net),v=(r-prev)*500
     assert(v>=speed-1e-7&&v>.5,pair+': '+v+' vs '+speed)
     prev=r;speed=v;if(r>=1)break
    }
    assert(prev>.9999);flights++
   }
   cases++
  }
 }
 for(const side of [0,1])for(const hz of [30,60,120]){
  hero=1;rival=2;play();phase='live';eventId=2;time=4
  ball.z=side?9:-9;ball.to=1-side;wards[side]=true;fire(1-side,1,0,true)
  const p=ball;assert(p.frozen);let n=0
  while(phase==='live'&&p===ball&&n<4*hz){
   time+=1/hz;advance(1/hz,0,0);n++
   assert(Math.abs(p.age-n/hz)<1e-6)
  }
  assert(p.chill)
 }
 console.log({cases,poses,flights,iceClocks:6})
}


