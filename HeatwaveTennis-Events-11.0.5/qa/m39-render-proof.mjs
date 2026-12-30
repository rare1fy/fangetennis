// Seeded solo replays. Only the test copy disables the new pre-read.
// node qa/m39-render-proof.mjs ctrlHD --baseline
// node qa/m39-render-proof.mjs finalHD ctrlHD
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const folder=resolve('qa-output/m3/night7/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
process.argv.push('--solo-only');
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night7/render')");
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/court.ts')){
    if(process.argv.includes('--baseline'))code=code.replace('const programs = shareLayers ?', 'const programs = false ?');
    code=code.replace('weather(clock,','weather(window.rainQA ? 21.5 : clock,');
    inject('program.getUniforms();','','window.readQA=(window.readQA||0)+1;');
    inject('drawCourt(scene, camera);','','if(window.wantProof) {window.wantProof=false;const active=partners.find(c=>c.active?.visible)?.active;if(!active)throw Error("No visible partner");window.proof={image:renderer.domElement.toDataURL(),state:{reads:window.readQA||0,opacity:[...active.tones][0].opacity,guest:state.ball.guest,hero:state.hero,rain:stage.rain.value,night:stage.night.value,age:state.ball.age,time:state.time,samples:renderer.getContext().getParameter(renderer.getContext().SAMPLES)}};}');
  }
  if (id.endsWith('/src/main.ts')) {`);
patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (true) {
  const sharp=(await import('sharp')).default;
  const results={};
  const baseline=process.argv.includes('--baseline');
  if(!baseline)assert.match(process.argv[3],/^[a-z0-9_-]+$/i);
  const originals=baseline?{}:JSON.parse(await (await import('node:fs/promises')).readFile(resolve(folder,process.argv[3],'pixels.json'),'utf8'));
  for(const h of [640,800]){
   await a.setViewportSize({width:360,height:h});
   for(const [pair,age,rain] of [[43,.01,false],[10,.12,true],[21,.05,false],[32,.19,true],[54,.18,false],[45,.04,true]]) {
    const key=h+'-'+pair;
    const phase=await a.evaluate(({pair,rain})=>{
      const {game:g}=window.renderQA();
      window.origFrame??=g.frame.bind(g);
      g.frame=()=>{};
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      g.home();g.hero=pair%10;g.courtId=rain?2:0;
      if(!g.startFusionPractice(pair))throw new Error('bad pair');
      window.rainQA=rain;
      return g.phase;
    },{pair,rain});
    assert.equal(phase,'ready');
    await sleep(Object.keys(results).length ? 260 : 1900);
    await a.evaluate((age)=>{
      const {game:g}=window.renderQA();
      for(let j=0;j<900;j++){
        window.qaDrive();
        window.origFrame(1/120,g.joy[2],g.joy[3]);
        if(g.phase==='live'&&g.ball.combo&&g.ball.age>=age)break;
      }
      window.proof=null;window.wantProof=true;
    },age);
    await a.waitForFunction(()=>!!window.proof,null,{timeout:8000});
    const proof=await a.evaluate(()=>window.proof);
    const name=key+'.png';
    assert.equal(proof.state.samples,4);
    assert(proof.state.opacity>0 && proof.state.opacity<1);
    const bytes=Buffer.from(proof.image.split(',')[1],'base64');
    await writeFile(resolve(out,name),bytes);
    let change;
    if(!baseline){
      const original=originals[key];
      for(const field of ['time','guest','hero','opacity','rain','night','age','samples'])assert.equal(proof.state[field],original[field],key+' '+field);
      const before=await sharp(resolve(folder,process.argv[3],name)).ensureAlpha().raw().toBuffer();
      const current=await sharp(bytes).ensureAlpha().raw().toBuffer();
      assert.equal(before.length,current.length);
      let count=0,max=0,sum=0;
      for(let i=0;i<before.length;i+=4){
        let d=0;
        for(let j=i;j<i+4;j++){const e=Math.abs(current[j]-before[j]);d=Math.max(d,e);sum+=e;}
        if(d)count++;
        max=Math.max(d,max);
      }
      change={count,max,pixels:before.length/4,mae:sum/before.length};
    }
    results[key]={...proof.state,change};
    console.log(key,proof.state.reads,change||'reference');
    await writeFile(resolve(out,'pixels.json'),JSON.stringify(results,null,2));
   }
  }
  if(!baseline)assert(Object.values(results).some(v=>v.reads>0));
} else if (process.argv.includes('--art')) {
    await a.evaluate`);
if(process.argv.includes('--low'))patch("g.qualityMode = software ? '自动' : '高清';","g.qualityMode = '流畅';");
const file=resolve(folder,'night7-art-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
