const fs=require('fs'),a=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={}
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync(process.argv[2]||'source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+`
const eventsToTry=(process.env.EVENTS||'2').split(',').map(Number)
for(const ev of eventsToTry){
const stats=()=>({n:0,turn:0,short:0,hot:0,first:0,miss:0,players:0,aces:0,ult:0,um:0,why:{},skill:{}})
let all=stats(),by=[stats(),stats(),stats()]
const dt=1/60
for(let style=0;style<3;style++)for(let trial=0;trial<(+process.env.REPS||1);trial++)for(hero=0;hero<6;hero++)for(let cpu=0;cpu<6;cpu++){
 if(cpu===hero)continue
 let seed=(+process.env.SEED||982)+hero*491+cpu*101+style*17+trial*7023
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 home();play();eventId=ev;soloRival=cpu
 let cause={},near=false,high=false,firstShot=null
 for(let f=0;f<175000&&mode!=='end';f++){
 const p=ball
 let tx=0,tz=8
 if(phase==='live'&&!p.to&&!p.hidden&&p.age>[.16,.24,.29][style]){
  tx=p.split?0:p.forecast??p.tx;tz=Math.abs(p.tz)+[.42,.85,.68][style]
  if(style===2){tx+=Math.sin(round*11+turns)*.7;if(!p.lift&&!p.split&&turns%4===0)tz=Math.min(4.55,tz)}
 }
 let dx=tx-x,dz=tz-z,n=Math.max(.45,Math.hypot(dx,dz))
 const step=matchDelta(dt);if(step<=0)continue
 const was=phase
 time+=step;movingX=dx/n;advance(step,dx/n,dz/n)
 if(p.to&&was==='live'&&Math.abs(-p.z-aiZ)<.85){near=true;if(Math.abs(ai-p.x)<1.4&&p.h>2.42)high=true}
 if(was==='live'&&(ball!==p||phase==='point')){
 const end=phase==='point'
 if(p.to&&p.force!==0){
 for(const r of [all,by[style]]){
  if(p.finisher>=0){r.ult++;r.um+=+end}
  if(firstShot===p){
   r.first++;if(end){r.miss++
    const reason=high?'high':!near?'depth':Math.abs(p.x-ai)>1.4?'width':'timing'
    r.why[reason]=(r.why[reason]||0)+1
    const sk=p.special||'basic';r.skill[sk]=(r.skill[sk]||0)+1
   }
  }
 }
 }
 if(end)for(const r of [all,by[style]]){
  r.n++;r.turn+=turns;r.short+=+(turns<=2);r.hot+=+(turns>=4);r.players+=+(lastWin===0);r.aces+=+(turns===0)
 }
 if(!end&&ball.to&&turns<=2)firstShot=ball
 near=high=false
 }
 }
 a.equal(mode,'end')
}
for(const [idx,r] of [all,...by].entries()){
 const pct=(n,d=r.n)=>(n*100/d).toFixed(1)
 console.log(ev,idx,r.n,'avg', (r.turn/r.n).toFixed(2),'<=2',pct(r.short),'hot',pct(r.hot),'firstMiss',r.miss,r.first,pct(r.miss,r.first),'points',pct(r.players),'ace',pct(r.aces),'ult',pct(r.um,r.ult))
 if(!idx)console.log(r.why,JSON.stringify(r.skill))
}
}
`)
