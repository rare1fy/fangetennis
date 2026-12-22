const fs=require('fs'),a=require('assert'),stub=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:stub})},{get:(o,k)=>o[k]||stub}),can={style:{},getContext:()=>ctx},div={}
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.requestAnimationFrame=stub;global.setTimeout=f=>f()
let src=fs.readFileSync('source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+`
let seed=1234;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(hero=0;hero<6;hero++){
 home();play();phase='live';ball.z=9;fire(0,1,0);a.equal(ball.element,-1);a.equal(hitstop,0)
 for(let n=0;n<3;n++){
 home();play();phase='live';ball.z=n===1?4:9;hits[0]=2
 fire(0,n===2?2:1,0)
 for(let f=0;f<350&&phase==='live'&&ball.to;f++){
 time+=.01;advance(.01,0,0);a.ok(Number.isFinite(ball.x+ball.z+ball.h))
 }
 a.ok(!ball.to||phase==='point')
 }
}
function distance(delta,point){
 hero=0;home();play();score=point?[10,9]:[0,delta];ready();phase='live';fire(1,1,0,true);advance(.01,1,0);return x
}
a.ok(Math.abs(distance(4)/distance(3)-1.1)<.001)
a.ok(Math.abs(distance(0,true)/distance(0)-1.2*1.06)<.001)
console.log('flight, normal pace, comeback and match point passed')
hero=0;home();play();phase='live';fire(1,1,0,true)
x=ball.tx;z=ball.tz
for(let j=0;j<250&&ball.to===0;j++){time+=.01;advance(.01,0,0)}
a.equal(ball.to,1);a.equal(grade.quality,2);a.equal(grade.gained,2)
hero=4;home();play();phase='live';energy[0]=4;fire(0,1,0)
for(let j=0;j<30;j++){time+=.01;advance(.01,0,0)}
a.ok(ball.split);a.ok(Number.isFinite(ball.read.aim))
console.log('early placement and split prediction passed')
hero=0;home();play()
a.equal(rescueChance(0,0),.1);a.equal(rescueChance(0,2),.18)
score=[0,4];rating=[35,0];a.ok(Math.abs(rescueChance(0,0)-.38)<1e-6)
fire(0,2,0);a.equal(rescue[0],1);fire(0,2,0);a.equal(rescue[0],2)
growth[0].perks=[];a.ok(Math.abs(rescueChance(0,0)-.54)<1e-6);a.equal(rescueChance(0,2),.54);growth[0].perks=[2];a.equal(rescueChance(0,2),.69)
ready();a.equal(rescue[0],0)
phase='live';energy[0]=0;ball.z=-9;fire(1,1,0);rescue[0]=2
x=ball.tx+(ball.tx>0?-2.26:2.26);z=ball.tz;ball.age=ball.duration
const restoreRand=Math.random;Math.random=()=>0;advance(.001,0,0);Math.random=restoreRand
a.equal(rescue[0],0);a.equal(ball.to,1);a.ok(calls[0].some(e=>e.name==='极限扑救'))
console.log('dive chance, cap, reset and successful rescue passed')
for(let who of [0,1])for(let mentor=0;mentor<6;mentor++){
 const character=(mentor+1)%6
 hero=who?(character+4)%6:character;home();play();if(who)soloRival=character
 const d=growth[who]
 for(let r=1;r<=9;r++){ready();won(1-who);a.equal(d.level,r<6?0:r<9?1:2)}
 a.equal(d.perks.length,1);a.notEqual(d.perks[0],character)
 d.perks=[mentor];d.meter=1;ready();phase='live';ball.z=who?-9:9;fire(who,2,.1);a.equal(ball.guest,mentor);a.equal(ball.combo,''+character+mentor)







 let b=ball
 for(let i=0;i<240&&ball===b&&phase==='live';i++){time+=.012;advance(.012,0,0);a.ok(Number.isFinite(b.x+b.z+b.h))}
 a.ok(ball!==b||phase==='point')
}
home();hero=0;play();phase='live';eventId=1
for(let i=0;i<3;i++){ball.z=9;fire(0,2,0)}
a.equal(growth[0].flow,6);const keep=growth[0];pauseGame();play(false);a.equal(keep,growth[0])
ready();advance(.1,0,0);a.equal(keep.flow,6)
phase='live';fire(1,1,0,true);advance(.025,0,0);a.ok(keep.flow<6)
keep.flow=.01;advance(.02,0,0);a.equal(keep.flow,0)
play();a.equal(growth[0].level,0);a.equal(growth[0].flow,0)
for(let side of [0,1]){
 play();eventId=0;fire(side,1,0);a.equal(energy[side],(side?opponent():hero)===5?2*.90:2)
}
a.equal(parseRoom(' １２３-４５６ '),'123456')
a.equal(parseRoom('http://192.168.1.107:8787/?join=654321'),'654321')
hero=5;home();play();a.equal(delay,4.35);score=[1,0];ready();a.equal(delay,1.35)
phase='live';energy[0]=4;ball.finisher=3;ball.z=8;fire(0,1,0);a.ok(!ball.reflected&&energy[0]===4)
home();play();phase='live';energy[0]=4;ball.finisher=2;ball.reflected=true;fire(0,2,0);a.ok(!ball.reflected)
home();play();phase='live';x=-6;z=10;energy[0]=4;ball={...ball,x:5,sx:5,tx:5,sz:-8,tz:8,z:-8,age:.98,duration:1,skill:20,sh:1,spin:0,finisher:0,element:0,to:0,travel:0}
advance(.03,0,0);a.ok(ball.to===0&&x===-6&&energy[0]===4)
console.log('room codes, first countdown, no teleport or automatic reflection passed')
hero=5;home();play();phase='live';energy[0]=4;ball.finisher=3;ball.z=8;ai=3;fire(0,2,0);a.ok(ball.reflected&&ball.tx<0);a.equal(ball.finisher,3)
turns=3;a.ok(!hot());turns++;a.ok(hot());ready();a.ok(!hot())
hero=1;home();play();phase='live';energy[0]=4;fire(0,1,0);advance(.4,0,0);a.ok(ball.hidden)
hero=4;home();play();phase='live';energy[0]=4;fire(0,1,0);advance(.2,0,0);a.ok(ball.split&&Number.isFinite(ball.third))
for(hero of [1,2,3,4,5]){home();play();phase='live';energy[0]=4;ball.finisher=0;ball.element=0;fire(0,2,0);a.equal(growth[0].slow,.16);a.ok(growth[0].burn>time)}
console.log('12 mentor paths, fire counters, mentors, flow, counter, heat, lightning and triple split passed')
versus=true;secondInput=[0,0];rival=0
for(hero=0;hero<6;hero++)for(const hz of [30,60,120]){
 home();versus=true;rival=(hero+1)%6;play();phase='live';ball.z=9;eventId=1;turns=14
 energy[0]=4;growth[0].perfect=2;fire(0,2,0)
 const p=ball,dt=1/hz
 let reveal=-1,stages=new Set()
 for(let i=0;i<hz*5&&phase==='live';i++){
  ai=hero===1?0:p.tx>=0?-7:7;aiZ=11.35
  if(p.finisher===4)stages.add(p.split?p.trimmed?2:3:1)
  time+=dt;advance(dt,0,0)
  if(hero===1&&!p.hidden&&reveal<0){reveal=p.age;a.ok(Math.abs(p.tx)>3.8)}
  a.equal(ball,p);a.ok(Number.isFinite(p.h))
 }
 a.equal(phase,'point');a.ok(p.bounced&&p.age-p.touchAge>=.319)
 if(hero===1)a.ok(Math.abs(p.touchAge-reveal-.3)<=dt+.001)
 if(hero===4)a.equal(stages.size,3)
}
console.log('6 ultimates x 3 tick rates: two bounces, lightning warning and staged illusions passed')
for(hero=0;hero<6;hero++){
 home();versus=true;rival=(hero+1)%6;play();phase='live';ball.z=9;energy[0]=4;growth[0].perfect=2;fire(0,2,0)
 let p=ball
 for(let n=0;n<320&&ball===p&&!p.bounced;n++){
  ai=hero===1?0:p.tx>=0?-7:7;aiZ=11.35;time+=.01;advance(.01,0,0)
 }
 a.ok(p.bounced);a.equal(phase,'live')
 for(let n=0;n<10;n++){time+=.01;advance(.01,0,0)}
 a.equal(ball,p);ai=p.x;aiZ=Math.abs(p.z);time+=.01;advance(.01,0,0)
 a.notEqual(ball,p);a.equal(ball.to,0);a.equal(phase,'live')
}
console.log('late return after first bounce: all six finishers passed')
for(let h=0;h<6;h++)for(let role of ['rival','mentor0','mentor1']){
 let last=-1
 for(let batch=0;batch<50;batch++){
 const seen=new Set()
 for(let n=0;n<5;n++){let i=drawBag('test'+role,h);a.notEqual(i,last);a.notEqual(i,h);seen.add(i);last=i}
 a.equal(seen.size,5)
 }
}
for(let side of [0,1]){
 home();versus=true;hero=2;rival=2;play();phase='live'
 if(side){netTime=1;z=3}else{nearTime=1;aiZ=3}
 ball.z=side?-9:9;energy[side]=4;fire(side,2,0);a.ok(ball.camping&&ball.lift&&!ball.drop&&Math.abs(ball.tz)>10)
}
console.log('4500 draws and both frost lob directions passed')
a.equal(Object.keys(pairs).length,30)
a.equal(new Set(Object.values(pairs).flatMap(row=>row.slice(0,2))).size,60)
for(let r=0;r<2;r++){
 hero=0;home();play()
 for(let i=1;i<=8;i++){ready();growth[0].earned=7;won(0);a.equal(growth[0].level,i<5?0:i<8?1:2)}
}
for(let key of Object.keys(pairs))for(let u=0;u<2;u++)for(let side=0;side<2;side++){
 home();versus=true;hero=side?+key[1]:+key[0];rival=side?+key[0]:+key[1];play()
 phase='live';let d=growth[side];d.level=u+1;d.perks=[+key[1]];d.meter=1;d.perfect=2;energy[side]=4*u
 ball.z=side?-9:9;fire(side,2,.2);const p=ball
 a.equal(p.combo,key);a.equal(p.special,pairs[key][u]);a.equal(p.united,!!u);a.equal(d.meter,u)
 for(let j=0;j<300&&ball===p&&phase==='live';j++){time+=.012;advance(.012,0,0);a.ok(Number.isFinite(p.h+p.x+p.z));if(p.split)a.ok(Number.isFinite(p.ghost))}
 a.ok(ball!==p||phase==='point')
}
console.log('60 fusion moves x both sides and unlock windows passed')
for(let mentor=0;mentor<5;mentor++)for(let ultId=0;ultId<5;ultId++){
 home();versus=true;hero=5;rival=ultId;play();phase='live'
 const d=growth[0];d.perks=[mentor];d.level=2;d.meter=2
 ball.finisher=ultId;ball.z=9;energy[0]=4;fire(0,2,0)
 a.equal(ball.finisher,ultId);a.ok(ball.reflected&&ball.debut);a.equal(d.meter,2)
 let incoming=ball
 for(let f=0;f<220&&phase==='live'&&incoming===ball;f++){time+=.015;advance(.015,0,0);a.ok(Number.isFinite(incoming.x+incoming.z+incoming.h))}
 a.ok(incoming!==ball||phase==='point')
}
home();hero=0;play();phase='live'
const trainingD=growth[0];trainingD.perks=[1];trainingD.level=2
function rallyTest(quality,full=false){
 ball={x:0,z:9,h:1.2,finisher:-1};energy[0]=full?4:0;fire(0,quality,0)
}
rallyTest(1);a.equal(trainingD.meter,1)
rallyTest(2);a.equal(ball.combo,'01');a.equal(trainingD.meter,0)
rallyTest(2);a.equal(trainingD.meter,2)
rallyTest(2,true);a.ok(ball.debut);a.equal(trainingD.meter,2)
rallyTest(1,true);a.ok(ball.united&&!ball.debut)
rallyTest(1);a.equal(ball.combo,'01')
console.log('25 ultimate reflections, charge and debut checks passed')
const engine9=roomEngine([4,5],0)
let finalFrame
for(let i=0;i<54000;i++){
 const input=k=>{
  let s=engine9.state(k),p=s.ball
  let tx=p.to||p.hidden||p.split||p.age<.16?0:p.forecast??p.tx,tz=p.to||p.hidden||p.split||p.age<.16?8:Math.abs(p.tz)+.55
  const dx=tx-s.x,dz=tz-s.z,n=Math.max(1,Math.hypot(dx,dz))
  return [dx/n,dz/n]
 }
 engine9.step([input(0),input(1)])
 const u=engine9.state(0),v=engine9.state(1)
 a.equal(u.x,-v.ai);a.equal(u.z,v.aiZ);a.equal(u.ball.x,-v.ball.x)
 a.equal(u.growth[0],v.growth[1]);a.equal(u.turns,v.turns)
 if(u.done){finalFrame=u;break}
}
a.ok(finalFrame);a.ok(finalFrame.growth.every(d=>d.level===2))
console.log('60Hz mirrored match passed',finalFrame.score,finalFrame.growth.map(d=>d.level))

// A 30 Hz star return used to cross r=1 after the bounce clock check.
home();versus=true;hero=1;rival=5;play();phase='live';x=-6;z=10
ball={...ball,x:5,sx:5,tx:5,sz:-8,tz:8,z:-8,age:0,duration:.7333336558030152,
 skill:35,sh:1,spin:0,finisher:-1,element:5,to:0,travel:0,speed:16,mix:-1}
for(let f=0;f<55&&phase==='live';f++){
 time+=1/30;advance(1/30,0,0)
 a.ok(Number.isFinite(ball.x+ball.z+ball.h))
 if(ball.bounced)a.ok(Number.isFinite(ball.touchAge+ball.airTime))
}
a.equal(phase,'point');a.equal(score[1],1)
for(hero=0;hero<6;hero++)for(const full of [false,true]){
 home();versus=true;rival=(hero+1)%6;play();phase='live';turns=40
 ball.z=3;energy[0]=full?4:0;growth[0].perfect=2;fire(0,2,0)
 a.ok(ball.duration>=(full?.34:.25))
}
console.log('Star return clock and late-rally flight limits passed')

for(const side of [0,1]){
 home();versus=true;hero=side?0:4;rival=side?4:0;play();phase='live'
 eventId=1;secondInput=[0,0];hits[side]=2;ball.z=side?-9:9;fire(side,1,0)
 a.equal(ball.skill,9);a.equal(ball.reveal,.49)
 a.ok(Math.abs(ball.tx)>=2.35&&Math.abs(ball.tx)<=3.1)
 const place=n=>{if(side)x=n;else ai=n}
 place(0);time+=.01;advance(.01,0,0)
 const dir=Math.sign(ball.tx)
 for(const pos of [1.4,-1.18]){
  place(dir*pos);time+=.01;advance(.01,0,0)
  a.equal(growth[side].phantomUntil,0)
 }
 place(-1.3*dir);time+=.01;advance(.01,0,0)
 const end=time+.8
 a.equal(growth[side].phantomUntil,end)
 time+=.01;advance(.01,0,0);a.equal(growth[side].phantomUntil,end)
 ready();a.equal(growth[side].phantomUntil,0)
 home();versus=true;hero=side?0:5;rival=side?5:0;play();phase='live';eventId=1
 for(const [speed,expected] of [[17.9,1.8],[18,2.05],[20,1.8]]){
  energy[side]=0;turns=0;growth[side].perfect=0
  ball.z=side?-9:9;ball.speed=speed;fire(side,2,0)
  a.ok(Math.abs(energy[side]-expected)<.0001)
 }
 ready();a.equal(growth[side].insight,false)
}
console.log('Phantom step, insight, limits and resets passed on both sides')

// Compare the timing of the same stroke at different refresh rates.
for(const hz of [30,60,120]){
 const lengths=[]
 for(const power of [1,3,4]){
  home();versus=false;hero=3;play();phase='live';eventId=1
  ball.z=9;ball.h=1;energy[0]=power===4?4:0
  fire(0,power===1?1:2,0)
  a.equal(ball.force,power)
  const hold=hitstop
  a.equal(matchDelta(.01),power===1?.01:0);if(power===1)ball.age+=.01
  let elapsed=.01
  for(let i=0;i<2*hz&&ball.age<.24;i++){
   const step=matchDelta(1/hz)
   a.ok(step>=0&&step<=1/hz)
   elapsed+=1/hz;ball.age+=step
  }
  a.ok(ball.age>=.24)
  a.equal(hitstop,0);a.equal(matchDelta(1/hz),1/hz)
  const slow=elapsed-hold-ball.age
  if(power===1)a.ok(Math.abs(slow)<.0001)
  if(power===3)a.ok(slow>.009&&slow<.04)
  if(power===4)a.ok(slow>.035&&slow<.1)
  lengths.push(elapsed)
 }
 a.ok(lengths[0]<lengths[1]&&lengths[1]<lengths[2])
}
console.log('Strike hold, slow motion and recovery passed at 30/60/120 Hz')

for(hero=0;hero<6;hero++)for(const gradeTest of [0,1,2]){
 home();play();phase='live';hits[0]=2;ball.z=9;ball.h=1;ball.loaded=true
 fire(0,gradeTest,0)
 a.equal(hitstop,gradeTest===2?.052:0)
 if(gradeTest<2)a.equal(matchDelta(1/60),1/60)
}
const courtSrc=fs.readFileSync('court.js','utf8')
const gait=new Function('time','phase','ball','clamp',courtSrc.slice(courtSrc.indexOf('const footwork='),courtSrc.indexOf('const models=names.map'))+';return (t,x,z)=>{time=t;return moveCycle(0,x,z)}')(0,'live',{},clamp)
for(let i=0;i<60;i++)a.equal(gait(i/60,.035*(i%2),9).run,0)
let cycle
for(let i=0;i<50;i++)cycle=gait(1+i/60,i*.16,9)
a.ok(cycle.run>.9)
const plantedStep=cycle.step
for(let i=50;i<80;i++)cycle=gait(1+i/60,49*.16+.02*(i%2),9)
a.equal(cycle.step,plantedStep);a.equal(cycle.run,0)
console.log('All six contact timings, idle jitter, sprint and planting passed')

for(const side of [0,1])for(let defender=0;defender<6;defender++)for(const hz of [30,60,120]){
 home();versus=true;hero=side?0:defender;rival=side?defender:0;play();phase='live'
 x=ai=0;aiZ=z=8;secondInput=[0,-1]
 ball.z=side?-8:8;ball.finisher=0;ball.element=0;energy[side]=4;eventId=1
 fire(side,2,0)
 a.equal(ball.finisher,defender===5?0:defender)
 const shove=growth[side].recoil
 a.ok(shove.guard);a.equal(shove.power,defender===2?.54:.71)
 a.equal(growth[side].slow,.16)
 for(let k=0;k<Math.floor(hz*.09);k++){time+=1/hz;advance(1/hz,0,-1)}
 a.ok((side?aiZ:z)>8.22)
 ready();a.equal(growth[side].recoil,null)
}
for(const side of [0,1])for(const level of [0,1,2]){
 home();versus=true;hero=side?0:1;rival=side?1:0;play();phase='live'
 ball.z=side?-8:8;ball.element=0;ball.finisher=-1;ball.mix=1
 fire(side,level,0)
 a.equal(growth[side].push,.73*[1.16,1,.39][level])
}
console.log('Fire knockback vs six blocking ultimates, front input and normal returns passed')

a.equal(stats97.length,6)
a.equal(new Set(stats97.map((_,i)=>diveBase(i))).size,6)
for(let id=0;id<6;id++){
 a.equal(stats97[id].reduce((x,y)=>x+y,0),390)
 home();versus=true;hero=id;rival=(id+1)%6;play();phase='live'
 const base=rescueChance(0,id)
 if(id===0)score[1]=2
 if(id===1)ball.dashed=true
 if(id===2)ball.bounced=true
 if(id===3)ball.travel=3
 if(id===4)growth[0].phantomUntil=time+.4
 if(id===5)growth[0].insight=true
 a.ok(Math.abs(rescueChance(0,id)-base-[.14,.16,.04,.15,.21,.18][id])<1e-6)
}
a.ok(wear(2,28)<wear(4,28)&&wear(4,8)===0)
for(const side of [0,1]){
 home();versus=true;hero=side?1:0;rival=side?0:1;play();phase='live'
 ball.z=side?-8:8;ball.element=0;ball.finisher=0;ball.strength=99;energy[side]=4
 fire(side,2,0)
 a.ok(Math.abs(growth[side].push-.71*1.126)<1e-6)
}
home();versus=true;hero=1;rival=3;play();phase='live';ball.z=z=4.4;netRush=true
fire(0,1,.05);a.ok(ball.blade&&calls[0].some(e=>e.name===netArts[1][0]))
a.equal(hitstop,0)
console.log('Five stats, six dive triggers, real power transfer and flash volley passed')

for(const side of [0,1])for(let id=0;id<6;id++){
 home();versus=true;hero=side?(id+1)%6:id;rival=side?id:(id+1)%6;play()
 phase='live';eventId=0;time=1;z=side?9:4.38;aiZ=side?4.38:9;ai=side?0:-5;x=side?5:0
 ball.z=side?-4.32:4.32;ball.h=1.26;ball.speed=22;netRush=true
 fire(side,1,.18)
 const v=ball
 a.equal(v.volleyId,id);a.equal(v.special,netArts[id][0]);a.equal(v.blade,true);a.equal(hitstop,0)
 let seen=false
 for(let j=0;j<180&&!v.bounced;j++){
  if(side)x=7.25;else ai=-7.25
  time+=1/120;advance(1/120,0,0)
  a.ok(Number.isFinite(v.h+v.x+v.z))
  seen=seen||v.split
 }
 a.ok(v.bounced)
 if(id===1)a.ok(v.zap)
 if(id===2)a.ok(v.drop&&Math.abs(v.tz)<3)
 if(id===4)a.ok(seen&&!v.split)
 if(id===3){
  for(let i=0;i<22;i++){time+=1/120;advance(1/120,0,0)}
  a.ok(Math.abs(v.x)<Math.abs(v.tx)-.5)
 }
}
home();versus=true;hero=2;rival=0;play();phase='live'
a.equal(rescueChance(0,2),.18)
ball.bounced=true;a.equal(rescueChance(0,2),.22)
ball.chill=true;a.equal(rescueChance(0,2),.28)
const sampleGait=hz=>{
 const fn=new Function('time','phase','ball','clamp',courtSrc.slice(courtSrc.indexOf('const footwork='),courtSrc.indexOf('const models=names.map'))+';return (t,x,z)=>{time=t;return moveCycle(0,x,z)}')(0,'live',{},clamp)
 let f
 for(let i=0;i<=hz;i++)f=fn(i/hz,10.6*i/hz,6)
 a.ok(f.sprint>.58&&f.shuffle>.8)
 const angle=f.step
 fn(1+1/hz,10.6,6);a.ok(f.brake>.75)
 for(let i=2;i<=hz;i++)fn(1+i/hz,10.6,6+6*i/hz)
 a.ok(f.back>.53&&f.shuffle<.05)
 return angle
}
const phases=[30,60,120].map(sampleGait)
a.ok(Math.max(...phases)-Math.min(...phases)<.75)
console.log('Six signature volleys on both sides, ice rescue and directional steps at 30/60/120 Hz passed')
`)

