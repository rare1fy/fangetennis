const fs=require('fs'),a=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={};
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync('source.html','utf8').split('<script>')[1].split('</script>')[0]

eval(src+`
let seed=197;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(let key of Object.keys(pairs).sort())for(let u=0;u<=1;u++){
 home();versus=true;hero=+key[0];rival=+key[1];play();eventId=3
 phase='live';let d=growth[0];d.level=u+1;d.perks=[rival];d.meter=1;d.perfect=2;energy[0]=4*u
 ball.z=9;ball.h=1;ball.x=0;fire(0,2,.2);const p=ball
 a.equal(p.combo,key)
 const path=[]
 for(let j=0;j<540&&ball===p&&phase==='live';j++){
  ai=p.tx>=0?-7:7;aiZ=11.4;time+=1/180;advance(1/180,0,0)
  if(!p.bounced)path.push([p.age,p.z,p.x,p.h,p.zap,p.split,p.dash,p.ghostZ])
  a.ok(Number.isFinite(p.z+p.x+p.h))
 }
 const f=path.findIndex(q=>q[4]),sp=j=>j<1||j>=path.length?null:+((path[j-1][1]-path[j][1])*180).toFixed(2)
 console.log(key+u,p.touchAge?.toFixed(3),sp(f-1),sp(f+2),path.filter(q=>q[5]).length,path.at(-1)?.[6]||0)
}
`)
