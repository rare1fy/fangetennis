const fs=require('fs'),assert=require('node:assert/strict'),noop=()=>{},div={style:{},getContext:()=>({})};
global.document={addEventListener:noop,querySelector:()=>div,querySelectorAll:()=>[]};global.requestAnimationFrame=noop;global.setTimeout=f=>f()
let src=fs.readFileSync(process.argv[2]||'source.html','utf8').split('<script>')[1].split('</script>')[0]
eval(src+';('+checks.toString()+')()')
function checks(){
 versus=true;hero=1;rival=0;home();play()
 const heat={element:0,finisher:-1,mix:-1},ult={...heat,finisher:0},mentor={element:1,finisher:-1,mix:0},team={...mentor,united:true}
 for(const side of [0,1]){
  play();let d=growth[side]
  for(const p of [heat,ult,mentor,team])takeHeat(d,p,2,true)
  takeHeat(d,{...heat,emberServe:true},0,false)
  assert.equal(d.scars,0)
  takeHeat(d,ult,1,true);assert.equal(d.scars,.015)
  takeHeat(d,{heat:true,element:-1,finisher:-1,mix:-1},1,false);assert.equal(d.scars,.022)
  takeHeat(d,heat,1,false);assert.equal(d.scars,.0225)
  ready();assert.equal(d.scars,.0225);assert.equal(d.addedHeat,0)
  for(let i=0;i<20;i++){takeHeat(d,ult,1,false);ready()}
  assert.equal(d.scars,.25)
  play();d=growth[side];takeHeat(d,mentor,1,false);assert.equal(d.scars,.015)
  for(let i=0;i<10;i++){takeHeat(d,team,1,false);ready()}
  assert.equal(d.scars,.125)
  play();assert.equal(growth[side].scars,0)
 }
 const stride=loss=>{hero=2;versus=true;play();time=3;phase='live';fire(1,1,0,true);growth[0].scars=loss;advance(1/60,1,0);return x}
 const base=stride(0)
 for(const loss of [.125,.25])assert(Math.abs(stride(loss)/base-(1-loss))<1e-6)
 assert.equal(rallyLoad(5),0);assert.equal(rallyLoad(20),1);assert(rallyLoad(10)<rallyLoad(15))
 const room=roomEngine([0,1],0);for(let i=0;i<30;i++)room.step([[0,0],[0,0]])
 assert.deepEqual(room.state(0).growth.map(d=>d.scars),room.state(1).growth.map(d=>d.scars).reverse())
 console.log("Heat caps, match reset, measured run speed, guard, perfect, serve, rally load and mirrored state OK")
}
