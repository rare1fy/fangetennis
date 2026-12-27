import { buildSync } from 'esbuild';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const js = buildSync({
  stdin: {
    contents: `
import {Match} from './src/core/match'
import {athlete,play} from './src/present/vinyl'
import {createRallyPose} from './src/present/eventsPose'
import {Vector3} from 'three'
window.audit=()=>{
 let seed=4; Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296; let hits=0,maxError=0,checks=0,problems=[],maxHold=0,maxStep=0,detail=[],used=new Set()
 for(let id=0;id<6;id++){
  const m=athlete(id)
  for(let k=1;k<=42;k++){
   const c=m.userData.vinyl.clips[k]
   play(m,k,c.hit??c.duration*.53)
   m.updateMatrixWorld(true)
   m.traverse(o=>{if(o.isMesh && !o.matrixWorld.elements.every(Number.isFinite))throw Error([id,k,o.name].join('/'))})
   checks++
  }
  for(let side of [0,1]){
   for(let [kind,z,tx,h] of [['serve',9,0,0],['back',9,-.5,1.8],['drive',9,.5,1.8],['block',4.5,1.46,.85],['smash',4.5,1.4,1.8],['dive',9,-2.3,1.8]]){
    let g=new Match();g.versus=true;g.hero=g.rival=id;g.firstServe=side;g.play();g.time=3;g.eventId=-1;g.delay=.68
    const pose=createRallyPose(),s=side?-1:1
    if(kind!=='serve'){
      g.phase='live'; if(side)g.aiZ=z;else g.z=z
      g.rescueChance=()=>1
      g.ball={x:0,z:-9*s,h,to:side,tx:0,tz:0}
      g.fire(1-side,1,0,true)
      Object.assign(g.ball,{tx:tx*s,tz:9*s,duration:1,spin:0})
    }
    const incoming=g.ball
    let last=null
    for(let i=0;i<90;i++){
      const q=pose(m,g,side,id)
      used.add(m.userData.clip);
      if(kind==='serve'&&g.delay>=.56){
        const hand=m.getObjectByName('Hand_L').getWorldPosition(new Vector3())
        maxHold=Math.max(maxHold,hand.distanceTo(new Vector3(g.ball.x,g.ball.h-2.24*.0424,g.ball.z)))
      }
      if(last && last.distanceTo(m.position)>maxStep){maxStep=last.distanceTo(m.position);detail=[id,side,kind,q.action,m.userData.clip,i,last.toArray(),m.position.toArray(),g.x,g.ai,g.ball.x,g.ball.z]}
      last=m.position.clone()
      if(g.ball!==incoming&&g.ball.age===0){
        let err=m.parts.Racket.localToWorld(new Vector3(0,.31,0)).distanceTo(new Vector3(g.ball.sx,g.ball.sh,g.ball.sz))
        hits++;maxError=Math.max(maxError,err)
        if(!(err<.001)) problems.push([id,side,kind,q.action,m.userData.clip,err])
        break
      }
      g.time+=1/60;g.advance(1/60,0,0)
    }
   }
  }
  m.userData.vinyl.dispose()
 }
 return {checks,hits,problems,maxError,maxHold,maxStep,detail,used:Array.from(used)}
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
}).outputFiles[0].text;
const b = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const p = await b.newPage();
  await p.addScriptTag({ content: js });
  const result = await p.evaluate(() => window.audit());
  console.log(JSON.stringify(result));
  assert.equal(result.checks, 252);
  assert.equal(result.hits, 72);
  assert.ok(result.maxError < 0.001 && result.maxHold < 0.001);
} finally {
  await b.close();
}
