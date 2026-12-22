const fs=require('fs'),assert=require('assert'),stub=()=>{},can={style:{},getContext:()=>({})},div={}
global.document={addEventListener:stub,querySelector:s=>s==='canvas'?can:div,querySelectorAll:()=>[]}
global.setTimeout=f=>f();global.requestAnimationFrame=stub;global.localStorage={getItem:()=>null,setItem:stub}
let src=fs.readFileSync(process.argv[2]||'source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+'\n;('+suite.toString()+')()')
function suite(){
 const N=Number(process.env.N||240),out={}
 let seed
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 versus=true;hero=0;rival=1;home();play()
 const launch=fire
 fire=function(...args){ball.reception=args[1];launch(...args)}
 for(const pair in pairs)for(let ult=0;ult<2;ult++){
  const [id,mix]=pair.split('').map(Number)
  if(process.argv[4]!=null&&id!==Number(process.argv[4]))continue
  const row=out[pair+ult]=[]
  for(let fused=0;fused<=1;fused++){
   const m=row[fused]={n:N,ace:0,perfect:0,won:0,lost:0,knock:0,load:0}
   for(let i=0;i<N;i++){
    const key=Math.imul(i+1,1274126177)^(+process.env.SEED||77343)^id*873
    seed=key;hero=id;rival=i%6;startGrowth();ready();phase='live';time=2;eventId=(i>>1)%4;turns=1+i%10
    x=(Math.random()-.5)*10;z=3+Math.random()*7;ai=(Math.random()-.5)*8;aiZ=3+Math.random()*7
    Object.assign(growth[0],{level:ult&&fused?2:1,perks:[mix],meter:fused?2:0,joined:[1],perfect:1})
    growth[1].vx=(Math.random()-.5)*12
    energy=[ult?4:0,i%5];ball={x,z,h:1.2,speed:17,finisher:-1,element:-1,to:0}
    launch(0,ult||i%2?2:1,Math.random()*2-1,false)
    const p=ball
    assert.equal(!!p.combo,!!fused);assert.equal(p.finisher>=0,!!ult)
    growth[0].level=ult+1;growth[0].meter=0
    function input(k,n){
     let tx=0,tz=7.65,sg=k?-1:1
     if(ball.to===k&&!ball.hidden&&ball.age>.115+.041*((i+n)%5)){
      const err=Math.sin(3.79*i+7*n+.8)*(.61+.29*(i%3))
      tx=sg*(ball.forecast??ball.tx)+err
      if(ball.split)tx=i%3===0?0:Math.sign(err)*(ball.dest?5:Math.abs(ball.tx))+err
      tz=Math.abs(ball.tz)+.5+.77*Math.cos(13.2*i+n)
     }
     const a=tx-(k?-ai:x),b=tz-(k?aiZ:z),len=Math.max(.45,Math.hypot(a,b))
     return [a/len,b/len]
    }
    for(let n=0;n<3&&phase==='live';n++){
     seed=key+n*119;const shot=ball
     for(let j=0;j<250&&phase==='live'&&ball===shot;j++){
      secondInput=input(1,n);time+=1/30;advance(1/30,...input(0,n))
     }
     assert(ball!==shot||phase==='point')
     if(!n){m.ace+=+(phase==='point');m.perfect+=+(p.reception===2);m.knock+=growth[1].push||0;m.load+=+!!p.loaded}
    }
    if(phase==='point')m[lastWin?'lost':'won']++
   }
  }
 }
 fs.writeFileSync(process.argv[3]||'paired.json',JSON.stringify(out))
}
