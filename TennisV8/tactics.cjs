const fs=require('fs'),a=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={};
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync('source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+`
for(let style of ['net','base','land']){
 let sum={style,w:0,l:0,lobs:0,perfect:0,total:0,ult:0,fu:0}
 for(let trial=0;trial<18;trial++){
 let seed=trial+123;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 hero=trial%6;home();play()
 let tx=0,tz=9
 for(let f=0;f<54000&&mode!=='end';f++){
 a.notEqual(mode,'cards')
 let p=ball
 if(phase==='live'&&!p.to&&!p.hidden&&p.age>.24){
 tx=p.split?0:p.tx+.22*p.spin;tz=style==='net'?2.6:style==='base'?9:Math.min(10.6,Math.abs(p.tz)+.88)
 }else if(p.to){tx=0;tz=style==='net'?2.6:style==='base'?9:8}
 let dx=tx-x,dz=tz-z,n=Math.max(1,Math.hypot(dx,dz));time+=.033;movingX=dx/n;advance(.033,dx/n,dz/n)
 }
 a.equal(mode,'end');sum.w+=score[0];sum.l+=score[1];sum.total+=hits[0];sum.perfect+=stat.perfect;sum.lobs+=stat.lobs;sum.ult+=stat.ult;sum.fu+=stat.fused
 }console.log(sum)
}
for(hero=0;hero<6;hero++){home();play();energy[0]=4;growth[0].perfect=2;fire(0,2,0);a.equal(ball.finisher,hero);a.equal(ball.special,ult[hero][0]);a.ok(calls[0].some(e=>e.ultimate&&e.name===ball.special))}
for(hero=0;hero<6;hero++)for(let slot=0;slot<3;slot++){
 home();play();phase='live';ball.z=slot===1?4:9;hits[0]=slot===0?2:0
 fire(0,slot===2?2:1,0)
 a.equal(ball.skill,kit[hero][slot]);a.equal(ball.element,hero);a.ok(calls[0].some(e=>e.name===upgrades[ball.skill][0]))
}
console.log('18 moves and six ultimates passed')
{
let seed=8302;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
for(hero=0;hero<6;hero++){
 let wins=0
 for(let i=0;i<300;i++){
 home();play();phase='live';ball.x=(i%5-2)*1.65;ball.z=6+i%6;ai=(i%7-3)*.76;aiZ=6+i%5;energy[0]=4;growth[0].perfect=2;fire(0,2,0)
 for(let f=0;f<210&&ball.to&&phase==='live';f++){time+=.016;advance(.016,0,0)}
 wins+=Number(score[0]>0)
 }
 console.log(names[hero],wins,'direct points / 300');a.ok(wins>=90&&wins<=250)
}
}
`)


if(process.argv.includes('--league'))eval(src+`
versus=true
const n=Number(process.env.ROUNDS||96),table=names.map(()=>names.map(()=>0)),diff=names.map(()=>0)
for(let i=0;i<6;i++)for(let j=i+1;j<6;j++)for(let q=0;q<n;q++){
 const pair=q>>1;let seed=(+process.env.SEED||7432)+pair*103+i*7901+j*1337
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 hero=q%2?j:i;rival=q%2?i:j;firstServe=(pair>>1)%2;home();play();eventId=pair%4
 const delayIn=[.14,.22,.28,.18,.25][pair%5],style=pair%3
 const input=k=>{
 const sg=k?-1:1,px=k?-ai:x,pz=k?aiZ:z
 let tx=0,tz=style===2?6:8
 if(phase==='live'&&ball.to===k&&!ball.hidden&&ball.age>delayIn){
  const err=Math.sin(19*round+hits[k]*7+pair)*(.58+.36*style)
  tx=(ball.split?(style===1?0:Math.sign(err)*(ball.dest?5:Math.abs(ball.tx))):sg*(ball.forecast??ball.tx))+err
  tz=Math.abs(ball.tz)+.53+.73*Math.cos(7*round+hits[k]*2+pair)
  if(style===2&&!ball.lift&&!ball.split&&turns%3===1)tz=Math.min(tz,4.85)
 }
 const dx=tx-px,dz=tz-pz,L=Math.max(.43,Math.hypot(dx,dz));return [dx/L,dz/L]
 }
 for(let f=0;f<54000&&mode!=='end';f++){
 const dt=1/30;secondInput=input(1);time+=dt;advance(dt,...input(0))
 }
 a.equal(mode,'end')
 table[hero][rival]+=Number(score[0]>score[1]);table[rival][hero]+=Number(score[0]<score[1])
 diff[hero]+=score[0]-score[1];diff[rival]+=score[1]-score[0]
}
table.forEach((r,i)=>console.log(names[i],r.join(' '), (r.reduce((a,b)=>a+b,0)*20/n).toFixed(1)+'%',(diff[i]/(n*5)).toFixed(2)))`)