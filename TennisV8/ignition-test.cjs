const fs=require('fs'),assert=require('node:assert/strict'),noop=()=>{},div={style:{},getContext:()=>({})}
global.document={addEventListener:noop,querySelector:()=>div,querySelectorAll:()=>[]};global.requestAnimationFrame=noop;global.setTimeout=f=>f()
eval(fs.readFileSync('source.html','utf8').split('<script>')[1].split('</script>')[0]+';('+checks.toString()+')()')
function checks(){
 versus=true
 for(hero=0;hero<6;hero++){
  rival=(hero+1)%6;home();play()
  for(const [a,b,t] of [[0,0,0],[6,5,0],[6,6,1],[8,9,1],[9,9,2],[10,9,2],[10,10,3],[11,10,3],[14,14,3]]){
   score=[a,b];energy=[4,0];ready();assert.equal(ignition(),t)
   if(t===3){assert.deepEqual(energy,[1,1]);assert.equal(eventId,4)}
   else assert.ok(eventId>=0&&eventId!==4&&eventId<events.length)
  }
  play();assert.equal(ignition(),0);assert.ok(eventId>=0&&eventId!==4&&eventId<events.length)
  score=[6,6];ready();phase='live';growth[1].scars=.215
  for(let i=1;i<=5;i++){
   energy=[0,0];Object.assign(ball,{x:0,z:9,h:1.2,speed:17,finisher:-1,element:-1,mix:-1,to:0})
   fire(0,2,0);assert.equal(growth[0].links,i)
   if(i===2){
    if(hero===1)assert.ok(ball.flashStep)
    if(hero===2||hero===3)assert.ok(Math.abs(ball.sliceX)>=.65)
    if(hero===5)assert.ok(growth[0].starUntil>time)
   }
   if(hero===0&&i===3)assert.ok(ball.shatter)
   if(i===5)assert.ok(ball.blaze)
  }
  fire(0,1,0);assert.equal(growth[0].links,0)
 }
 for(const flashStep of [false,true])for(const iceCut of [0,.34,.58])for(const apex of [false,true]){
  let lastRatio=0,speed=0
  for(let i=1;i<=1000;i++){
   const r=flightRatio({flashStep,iceCut,iceFast:iceCut===.34,apex,element:1,finisher:-1},i*.001,.5)
   assert.ok(r-lastRatio>=speed-1e-9);speed=r-lastRatio;lastRatio=r
  }
 }
 console.log('Ignition stages, deuce, new match, chain rewards, acceleration curves passed')
}

