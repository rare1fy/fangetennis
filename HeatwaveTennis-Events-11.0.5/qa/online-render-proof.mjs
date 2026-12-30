// Four draws of a frozen 3D frame. All toggles live in this private Vite instance.
// node qa/online-render-proof.mjs baseFrames --quick
// node qa/online-render-proof.mjs idleFrames --quick --idle
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const folder=resolve('qa-output/m3/online-final/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
process.argv.push('--solo-only');
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/online-final/render')");
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/court.ts')){
    inject('const models: Athlete[] = [];','const activePlayers=[];');
    inject('const { shot, swingTime, ground, leap, landing, diveDir, push } = rallyPose','activePlayers[side]=m;');
    code=code.replace('weather(clock,','weather(window.rainQA ? 21.5 : clock,');
    inject('drawCourt(scene, camera);',\`
      if(window.wantProof?.turn)activePlayers.forEach((m,i)=>{m.rotation.y=window.wantProof.turn+(i?0:Math.PI);});
      if(window.wantProof&&window.wantProof.eye){
        const {eye,target,fov}=window.wantProof;
        camera.fov=fov;
        camera.position.set(...eye);
        camera.lookAt(...target);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      }
      const previousViewport=window.wantProof && renderer.getViewport(new T.Vector4());
    \`,\`
      if(window.wantProof){
        const shotQA=window.wantProof;
        window.wantProof=false;
        const draw=legacy=>{

          const after=[];
          if(shotQA.echo){
            for(const [side,actor] of activePlayers.entries()){
              const pool=[];
              updateEchoes(scene,pool,actor,state.time-.11,true,side?1:-1,-1);
              updateEchoes(scene,pool,actor,state.time,true,0,-1);
              after.push(...pool);
            }
          }
          renderer.clear();
          renderer.setViewport(previousViewport);
          drawCourt(scene,camera);
          const {calls,triangles}=renderer.info.render;
          const echoes=after.map(e=>e.geometry.index.count);
          for(const e of after){scene.remove(e);e.geometry.dispose();e.material.dispose();}
          return {calls,triangles,echoes,image:renderer.domElement.toDataURL()};
        };
        window.proof={
          reference:draw(true),candidate:draw(false),repeat:draw(true),again:draw(false),
          meta:{shadows:renderer.shadowMap.autoUpdate,quality:state.qualityMode,hero:state.hero,opponent:state.opponent(),hitstop:state.hitstop,combo:state.ball.combo,phase:state.phase,clips:activePlayers.map(m=>m.userData.clip),eye:camera.position.toArray(),fov:camera.fov,age:state.ball.age,time:state.time,
            rain:stage.rain.value,night:stage.night.value,sunset:stage.sunset.value,
            samples:renderer.getContext().getParameter(renderer.getContext().SAMPLES)}
        };

      }
    \`);
  }
  if (id.endsWith('/src/main.ts')) {`);
patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (true) {
  const sharp=(await import('sharp')).default;
  const results={};
  await a.evaluate(()=>{let seed=771;Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;});
  await a.waitForFunction(()=>{const {renderer,game}=window.renderQA(); return renderer.prepare(game);},null,{polling:16,timeout:12000});
  const shots=process.argv.includes('--turn')?
    Array.from({length:18},(_,i)=>({name:'angle'+i,hero:i%6,rival:(i+1)%6,court:i%3,turn:Math.PI/9*i+.02,tide:i%3===0,echo:i%5===2,
      eye:[-1.8,8.4,17.6],target:[0,.7,6.5],fov:38,age:.03*(i+1)})):
    [
      {name:'serve',hero:0,court:0,age:.07},
      {name:'rally',hero:3,court:2,rain:true,age:.44},
      {name:'contact',hero:0,court:1,contact:true},
      {name:'return',hero:3,court:2,contact:true},
      {name:'dash',hero:3,court:0,age:.54,tide:true},
      {name:'tide',hero:0,court:1,age:.19,tide:true},
      {name:'reset',hero:0,court:2,age:.2},
      {name:'echo',hero:0,court:2,age:.35,echo:true},
      {name:'twin',hero:3,rival:3,court:1,contact:true,echo:true,tide:true},
      {name:'swap',hero:1,rival:4,court:2,age:.46,tide:true},
      {name:'twin5',hero:5,rival:5,court:0,age:.20},
      {name:'back',hero:2,rival:0,court:1,age:.29},
      {name:'combo30',court:0,pair:30},
      {name:'combo03',court:1,pair:3},
      {name:'combo15',court:2,pair:15,rain:true},
      {name:'combo42',court:1,pair:42},
      {name:'combo54',court:0,pair:54},
    ];
  function compare(before,after){
    assert.equal(before.length,after.length);
    let count=0,max=0,sum=0;
    for(let i=0;i<before.length;i+=4){
      let d=0;
      for(let j=i;j<i+4;j++){const e=Math.abs(after[j]-before[j]);d=Math.max(d,e);sum+=e;}
      if(d)count++;
      max=Math.max(d,max);
    }
    return {count,max,pixels:before.length/4,mae:sum/before.length};
  }
  for(const h of [640,800]){
   await a.setViewportSize({width:360,height:h});
   for(const shot of shots) {
    const high=!software||process.argv.includes('--hd')||(process.argv.includes('--switch')&&shots.indexOf(shot)%2===1);
    shot.quality=high?'高清':'自动';
    if(process.argv.includes('--quick')&&!['serve','dash','return','angle1','echo','twin','combo03'].includes(shot.name))continue;
    for(const part of ['']){
    const key=h+'-'+shot.name+part;
    await a.evaluate(p=>{window.qaPart=p},part);
    await a.evaluate(shot=>{
      const {game:g}=window.renderQA();
      const frame=window.origFrame??=g.frame.bind(g);
      g.frame=()=>{};
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      g.home();g.qualityMode=shot.quality;g.hero=shot.pair?shot.pair%10:shot.hero;g.courtId=shot.court;g.demo10=2;g.training=-1;
      if(shot.pair)g.startFusionPractice(shot.pair);
      else g.play();
      if(!shot.pair)g.soloRival=shot.rival??(shot.hero===0?3:0);
      g.islands.m1.wear.racket=shot.tide?'racket-tide':undefined;
      window.rainQA=!!shot.rain;
      for(let j=0;j<1500;j++){
        window.qaDrive();
        frame(1/120,g.joy[2],g.joy[3]);
        if(g.phase==='live'&&(shot.pair?g.ball.combo&&g.ball.age>=.12:shot.contact?g.hitstop>0:g.ball.age>=shot.age))break;
      }
      window.proof=null;window.wantProof=shot;
    },shot);
    await a.waitForFunction(()=>!!window.proof,null,{timeout:14000});
    const proof=await a.evaluate(()=>window.proof);
    assert.equal(proof.meta.samples,4);
    const buffers=[];
    for(const key2 of ['reference','candidate','repeat','again']){
      const bytes=Buffer.from(proof[key2].image.split(',')[1],'base64');
      delete proof[key2].image;
      await writeFile(resolve(out,key+'-'+key2+'.png'),bytes);
      buffers.push(await sharp(bytes).ensureAlpha().raw().toBuffer());
    }
    const {reference,candidate,repeat}=proof;
    assert.equal(reference.calls,candidate.calls,key);
    assert.equal(proof.meta.shadows,high,key);
    assert.deepEqual(reference.echoes,candidate.echoes,key);
    assert.equal(reference.echoes.length,shot.echo?2:0,key);
    if(shot.rival!=null)assert.equal(proof.meta.opponent,shot.rival,key);
    assert.equal(reference.triangles,repeat.triangles);
    assert.equal(reference.triangles,candidate.triangles,key);
    const change=compare(buffers[0],buffers[1]),jitter=compare(buffers[0],buffers[2]);
    const variation=compare(buffers[1],buffers[3]);
    let stable=0,stableMax=0,examples=[];
    const [refA,b,c,d]=buffers;
    for(let i=0;i<refA.length;i+=4){
      let gap=0;
      for(let j=i;j<i+4;j++){
        const lo0=Math.min(refA[j],c[j]),hi0=Math.max(refA[j],c[j]);
        const lo1=Math.min(b[j],d[j]),hi1=Math.max(b[j],d[j]);
        gap=Math.max(gap,lo1-hi0,lo0-hi1);
      }
      if(gap>0){
        stable++;stableMax=Math.max(stableMax,gap);
        if(examples.length<8)examples.push([i/4,gap]);
      }
    }
    results[key]={...proof,change,jitter,variation,stable,stableMax,examples};
    console.log(key,reference.calls,candidate.calls,reference.triangles,change.count,change.max,jitter.count,variation.count,stable,stableMax);
    await writeFile(resolve(out,'pixels.json'),JSON.stringify(results,null,2));
    }
   }
  }
} else if (process.argv.includes('--art')) {
    await a.evaluate`);
if(process.argv.includes('--hd'))patch("g.qualityMode = software ? '自动' : '高清';","g.qualityMode = '高清';");
const path=resolve(folder,process.argv.includes('--idle')?'idle':'base');
const stage=await readFile(resolve(path,'court.ts.txt'),'utf8');
const entry=await readFile(resolve(path,'index.ts.txt'),'utf8');
code=code.replace('transform(code, id) {',()=> 'transform(code, id) { if(id.endsWith("/src/present/court.ts"))code='+JSON.stringify(stage)+';if(id.endsWith("/src/present/index.ts")) return '+JSON.stringify(entry)+';');
const file=resolve(folder,'final-art-probe.mjs');
await writeFile(file,code);
if(!process.argv.includes('--build-only'))await import(pathToFileURL(file).href);
