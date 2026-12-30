// Run the shared browser probe from a private harness. Prefix the label
// with ctrl to disable only the software guest shader sharing.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const folder=resolve('qa-output/m3/night4/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night4/render')");
patch('ts:performance.now(),gap:elapsed','ts:performance.now(),time:game.time,h:game.hitstop,age:game.ball.age,mix:game.ball.mix,gap:elapsed');
patch("name === 'solo' && cold","pages.length === 1 && cold");
patch("cold ? 12 : 7","cold ? 8 : 7");
patch("\n      g.startFusionPractice(43);","\n      window.framesQA=[];g.startFusionPractice(43);");
patch("await sleep(2450);","if(!cold)await sleep(2450);");
patch("await measure([a], 'fusion', 8);","await measure([a], 'fusion', 7);");
patch("const ext = gl.getExtension",`
    if(${process.argv.includes("--gl")}) for (const name of ['getProgramInfoLog','getShaderInfoLog','getProgramParameter','getUniformLocation','getActiveUniform','getAttribLocation','linkProgram','drawElements','drawArrays','texImage2D']) {
      const bound = gl[name].bind(gl);
      gl[name]=(...args)=>{
        const t=performance.now(), output=bound(...args), stat=window.stat;
        if(stat){
          const op=stat.gl??={};
          op[name]=(op[name]||0)+(performance.now()-t);
        }
        return output;
      };
    }
    const ext = gl.getExtension`);
patch("software: renderer.software,","software: renderer.software,khr:!!gl.getExtension('KHR_parallel_shader_compile'),");
patch("if (id.endsWith('/src/main.ts')) {",`
        if(id.endsWith('/src/present/court.ts') && label.startsWith('ctrl')) {
          assert(code.includes('athlete(id, false, software)'));
          code=code.replace('athlete(id, false, software)','athlete(id, false, false)');
        }
        if(process.argv.includes('--proof')){
          if(id.endsWith('/src/present/Vinyl42.mjs')){
            return code.replaceAll('sharedInk?', '(sharedInk && !window.refInk)?')
               .replace('if(sharedInk)', 'if(sharedInk && !window.refInk)');
          }
          if(id.endsWith('/src/present/court.ts')){
            code=code.replace('weather(clock,','weather(window.rainQA ? 21.5 : clock,');
            inject('drawCourt(scene, camera);','const viewQA=renderer.getViewport(new T.Vector4());',\`
             if(window.wantProof) {
               window.wantProof=false;
               const active=partners.find(c=>c.active?.visible)?.active;
               if(!active)throw new Error('no visible partner');
               const mats=[...active.tones].filter(m=>m.customProgramCacheKey()==='courtInk3_guest');
               const names=mats.map(m=>m.customProgramCacheKey());
               const shot=()=>renderer.domElement.toDataURL();
               const redraw=ref=>{
                 window.refInk=ref;
                 // Force a fresh uniform list after QA swaps the material shader in place.
                 mats.forEach(m=>{m.dispose();m.needsUpdate=true;});
                 renderer.clear(); renderer.setViewport(viewQA);
                 drawCourt(scene,camera);
                 return shot();
               };
               const primary=shot(),reference=redraw(true);
               const layers=[...new Set(mats.map(m=>m.customProgramCacheKey()))];
               const repeat=redraw(false);
               window.proof={primary,reference,repeat,state:{opacity:mats[0]?.opacity,guest:state.ball.guest,hero:state.hero,layers,materials:names.length,rain:stage.rain.value,night:stage.night.value,age:state.ball.age,samples:renderer.getContext().getParameter(renderer.getContext().SAMPLES)}};
             }
            \`);
          }
        }
        if (id.endsWith('/src/main.ts')) {`);
if(process.argv.includes('--proof')){
 patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (process.argv.includes('--proof')) {
   const sharp=(await import('sharp')).default;
   const results={};
   for(const h of [640,800]){
    await a.setViewportSize({width:360,height:h});
    for(const [pair,age,rain] of [[43,.01,false],[10,.12,true],[21,.05,false],[32,.19,true],[54,.18,false],[45,.04,true]]) {
     const key=h+'-'+pair;
     await a.evaluate(({pair,age,rain})=>{
       const {game:g}=window.renderQA();
       const frame=window.origFrame??=g.frame.bind(g);
       g.frame=()=>{};
       g.home();g.hero=0;g.courtId=rain?2:0;
       if(!g.startFusionPractice(pair))throw new Error('bad pair');
       window.rainQA=rain;
       for(let j=0;j<900;j++){
         window.qaDrive();
         frame(1/120,g.joy[2],g.joy[3]);
         if(g.phase==='live'&&g.ball.combo&&g.ball.age>=age)break;
       }
       window.proof=null;window.wantProof=true;
     },{pair,age,rain});
     await a.waitForFunction(()=>!!window.proof,null,{timeout:8000});
     const proof=await a.evaluate(()=>window.proof);
     assert(proof.state.materials>0 && proof.state.layers.length>1);
     const buffers=[];
     for(const stage of ['primary','reference','repeat']){
       const data=Buffer.from(proof[stage].split(',')[1],'base64');
       await writeFile(resolve(out,key+'-'+stage+'.png'),data);
       buffers.push(await sharp(data).ensureAlpha().raw().toBuffer());
     }
     const [a1,b1,c1]=buffers;
     function diff(a,b){
       let count=0,max=0;
       for(let i=0;i<a.length;i+=4){
         let d=0;
         for(let j=i;j<i+4;j++)d=Math.max(d,Math.abs(a[j]-b[j]));
         if(d)count++;
         max=Math.max(d,max);
       }
       return {count,max};
     }
     results[key]={...proof.state,change:diff(a1,b1),repeat:diff(a1,c1)};
     console.log(key,results[key].change,results[key].repeat);
     await writeFile(resolve(out,'pixels.json'),JSON.stringify(results,null,2));
     assert.equal(results[key].change.count,0);
     assert.equal(results[key].repeat.count,0);
    }
   }
 } else if (process.argv.includes('--art')) {
    await a.evaluate`);
}
if(process.argv.includes('--hd'))patch("g.qualityMode = software ? '自动' : '高清';","g.qualityMode = '高清';");
const file=resolve(folder,'night4-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
