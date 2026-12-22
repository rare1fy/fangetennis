const fs=require('fs'),assert=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={}
global.document={addEventListener:stub,querySelector:s=>s==='canvas'?can:div,querySelectorAll:()=>[]}
global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync(process.argv[2]||'source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+'\n;('+suite.toString()+')()')
function suite(){
const sample=+(process.env.N||120),out={}
let seed;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
versus=true;hero=0;rival=1;home();play()
const launch=fire
fire=function(...args){ball.reception=args[1];launch(...args)}
for(let id=0;id<6;id++)for(let mix=0;mix<6;mix++)if(mix!==id)for(let ult=0;ult<2;ult++)for(let fused=0;fused<2;fused++){
 const key=''+id+mix+ult+fused
 const row=out[key]={n:0,win:0,perfect:0,stall:0,overlap:0,split:0,age:0,recoil:0,ice:0}
 for(let i=0;i<sample;i++){
  seed=7423+23*i+id*123
  hero=id;rival=i%6;startGrowth();ready();phase='live';time=2;eventId=(i>>1)%4;turns=2+i%9
  x=(Math.random()-.5)*9;z=4+Math.random()*6;ai=(Math.random()-.5)*7;aiZ=4+Math.random()*6
  Object.assign(growth[0],{level:fused?ult+1:0,perks:fused?[mix]:[],meter:fused?2:0,perfect:1})
  energy=[ult?4:0,0];ball={x,z,h:1.2,speed:17,finisher:-1,element:-1,to:0}
  launch(0,ult||i%2?2:1,Math.random()*2-1,false)
  const p=ball
  assert.equal(!!p.combo,!!fused);assert.equal(p.finisher>=0,!!ult)
  let stall=false,overlap=false,split=false
  for(let j=0;j<420&&phase==='live'&&ball===p;j++){
   const dt=1/60,old=p.z
   let tx=p.split?(i%3===0?0:(i%3===1?1:-1)*Math.abs(p.tx)):(p.forecast??p.tx)
   let dx=tx-ai+.68*Math.sin(i*4.65),dz=Math.abs(p.tz)+.55-aiZ+.71*Math.cos(i*1.475),len=Math.max(.5,Math.hypot(dx,dz))
   secondInput=p.age<.12+.043*(i%5)||p.hidden?[0,0]:[-dx/len,dz/len]
   time+=dt;advance(dt,0,0)
   assert(Number.isFinite(p.x+p.z+p.h))
   if(!p.bounced&&p.finisher!==1&&p.age>.05&&Math.abs(p.z-old)<1e-6)stall=true
   if(p.split&&p.age>.115){
    split=true;const d=[p.x,p.ghost];if(p.dest&&!p.trimmed)d.push(p.third)
    assert(d.every(Number.isFinite));d.sort((a,b)=>a-b)
    if(d.some((v,k)=>k&&v-d[k-1]<.54))overlap=true
   }
  }
  assert(ball!==p||phase==='point')
  row.n++;row.win+=+(phase==='point');row.perfect+=+(p.reception===2)
  row.age+=p.age;row.recoil+=growth[1].push||0;row.overlap+=+overlap;row.split+=+split;row.stall+=+stall;row.ice+=+!!p.iceCut
 }
}
fs.writeFileSync(process.argv[3]||'fusion-results.json',JSON.stringify(out))
}

