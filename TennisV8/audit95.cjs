const fs=require('fs'),a=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={};
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync('source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+`
versus=true
const agg={},burn=[],rawFire=fire,pending=[]
fire=function(k,quality,offset,serve){
 const incoming=ball
 rawFire(k,quality,offset,serve)
 if(!serve&&incoming.combo)incoming.returnQuality=quality
 if(!serve&&(incoming.element===0||incoming.mix===0)){
 const d=growth[k];burn.push([incoming.finisher===0,quality,d.push||0,d.slow&&d.burn>time?d.slow:0,Math.abs(incoming.z),d.burn>time?d.burn-time:0,incoming.combo,ball.finisher>=0])
 }
}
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
 const dt=1/30;secondInput=input(1);const old=ball
 time+=dt;advance(dt,...input(0))
 if(old.combo&&old!==ball&&phase==='live'||old.combo&&phase==='point'&&!old.counted){
 old.counted=true
 const key=old.combo+Number(old.united)
 const r=agg[key]??=[0,0,0,0,0,0,0,0,0,0]
 pending.push([r,1-old.to])
 r[8]+=Number(old.returnQuality===2)
 r[0]++;r[1]+=Number(phase==='point');r[2]+=old.age;r[3]+=Number(!!old.zap);r[4]+=Number(!!old.dash);r[5]+=Number(!!old.bounced);r[6]+=Number(!!old.reflected);r[7]+=Number(!!old.locked)
 }
 if(phase==='point'&&pending.length){
  for(const [row,side] of pending)row[9]+=Number(lastWin===side)
  pending.length=0
 }
 }
 a.equal(mode,'end')
 a.equal(pending.length,0)
 table[hero][rival]+=Number(score[0]>score[1]);table[rival][hero]+=Number(score[0]<score[1])
 diff[hero]+=score[0]-score[1];diff[rival]+=score[1]-score[0]
}
fs.writeFileSync('v95-'+(process.env.SEED||7432)+'.json',JSON.stringify({agg,burn,table}))
table.forEach((r,i)=>console.log(names[i],r.join(' '), (r.reduce((a,b)=>a+b,0)*20/n).toFixed(1)+'%',(diff[i]/(n*5)).toFixed(2)))`)


