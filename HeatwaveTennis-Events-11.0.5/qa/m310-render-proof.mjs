// Three draws of one frozen 3D frame. All toggles live in this Vite instance.
// node qa/m310-render-proof.mjs auto --software
// node qa/m310-render-proof.mjs high --software --hd
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const folder=resolve('qa-output/m3/night8/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
process.argv.push('--solo-only');
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night8/render')");
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/arena.ts')){
    if(process.argv.includes('--thin'))code=code.replace('const farthest = n.dot', 'if(n.lengthSq()<=.000484*Math.max(b.lengthSq(),c.lengthSq(),b.distanceToSquared(c)))continue; const farthest = n.dot');
    if(process.argv.includes('--with-floor')){
      inject('const a = new V(), b = new V(), c = new V(), n = new V();',
        'const covered=p=>p.y<-.04 && Math.abs(p.x)<9.29 && p.z> -15.35 && 18.5*(p.z-15.35)<p.y*(39-15.35);');
      inject('n.crossVectors(b.sub(a), c.sub(a));',
        'if(covered(a)&&covered(b)&&covered(c)){skipped[i/3]=1;continue;}');
    }
    code=code.replace('const rally = !chunk.castShadow', 'const rally = !window.qaLegacy && !chunk.castShadow');
    return code;
  }
  if(id.endsWith('/src/present/court.ts')){
    code=code.replace('weather(clock,','weather(window.rainQA ? 21.5 : clock,');
    inject('drawCourt(scene, camera);',\`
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
        window.wantProof=false;
        const draw=legacy=>{
          window.qaLegacy=legacy;
          renderer.clear();
          renderer.setViewport(previousViewport);
          drawCourt(scene,camera);
          const {calls,triangles}=renderer.info.render;
          return {calls,triangles,image:renderer.domElement.toDataURL()};
        };
        window.proof={
          reference:draw(true),candidate:draw(false),repeat:draw(true),
          meta:{eye:camera.position.toArray(),fov:camera.fov,age:state.ball.age,time:state.time,
            rain:stage.rain.value,night:stage.night.value,sunset:stage.sunset.value,
            samples:renderer.getContext().getParameter(renderer.getContext().SAMPLES)}
        };
        window.qaLegacy=false;
      }
    \`);
  }
  if (id.endsWith('/src/main.ts')) {`);
patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (true) {
  const sharp=(await import('sharp')).default;
  const results={};
  const shots=[
    {name:'rally',court:0},
    {name:'opening',court:0,eye:[-2.6,8.4,17.6],target:[0,.57,6.06],fov:38,off:true},
    {name:'rain',court:2,rain:true,eye:[-1.3,21.5,32],target:[-1.3,0,1.2],fov:38,pair:32},
    {name:'twilight',court:1,eye:[2.5,20.2,31],target:[2.3,0,4],fov:37,pair:45},
    {name:'left',court:2,rain:true,eye:[-4,18.5,29],target:[-4,0,-1],fov:43},
    {name:'right',court:0,eye:[4,24.5,39],target:[4,0,3.5],fov:43},
    {name:'outside',court:1,eye:[5.5,21.6,34],target:[5.5,0,0],fov:43,off:true},
    {name:'restored',court:0,eye:[0,21.6,34],target:[0,0,2.44],fov:43},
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
    if(process.argv.includes('--quick')&&shot.name!=='twilight')continue;
    const key=h+'-'+shot.name;
    await a.evaluate(shot=>{
      const {game:g}=window.renderQA();
      const frame=window.origFrame??=g.frame.bind(g);
      g.frame=()=>{};
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      g.home();g.hero=shot.pair?shot.pair%10:0;g.courtId=shot.court;g.demo10=2;g.training=-1;
      if(shot.pair)g.startFusionPractice(shot.pair);
      else g.play();
      window.rainQA=!!shot.rain;
      for(let j=0;j<1500;j++){
        window.qaDrive();
        frame(1/120,g.joy[2],g.joy[3]);
        if(g.phase==='live'&&(shot.pair?g.ball.combo&&g.ball.age>=.12:g.ball.age>=.44))break;
      }
      window.proof=null;window.wantProof=shot;
    },shot);
    await a.waitForFunction(()=>!!window.proof,null,{timeout:14000});
    const proof=await a.evaluate(()=>window.proof);
    assert.equal(proof.meta.samples,4);
    const buffers=[];
    for(const key2 of ['reference','candidate','repeat']){
      const bytes=Buffer.from(proof[key2].image.split(',')[1],'base64');
      delete proof[key2].image;
      await writeFile(resolve(out,key+'-'+key2+'.png'),bytes);
      buffers.push(await sharp(bytes).ensureAlpha().raw().toBuffer());
    }
    const {reference,candidate,repeat}=proof;
    assert.equal(reference.calls,candidate.calls);
    assert.equal(reference.triangles,repeat.triangles);
    assert.equal(reference.triangles===candidate.triangles,!!shot.off,key);
    const change=compare(buffers[0],buffers[1]),jitter=compare(buffers[0],buffers[2]);
    results[key]={...proof,change,jitter};
    console.log(key,reference.triangles,candidate.triangles,change.count,change.max,jitter.count);
    await writeFile(resolve(out,'pixels.json'),JSON.stringify(results,null,2));
   }
  }
} else if (process.argv.includes('--art')) {
    await a.evaluate`);
if(process.argv.includes('--hd'))patch("g.qualityMode = software ? '自动' : '高清';","g.qualityMode = '高清';");
const file=resolve(folder,'night8-art-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
