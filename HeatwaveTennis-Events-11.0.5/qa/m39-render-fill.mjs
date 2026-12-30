// Diagnostic-only exclusions, one repeatable still 3D frame, normal HUD.
// node qa/m39-render-fill.mjs fill --software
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
patch('viewport: { width: 360, height: i ? 800 : 640 }','viewport: { width: 360, height: 640 }');
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/arena.ts')){
    inject('scene.add(deck, sky);','','window.deckQA=deck;');
    return code;
  }
  if(id.endsWith('/src/present/grandstand.ts')){
    inject('if (compact !== coarse) {', 'bodies.visible=features.visible=window.hideQA!=="crowd";');
    return code;
  }
  if(id.endsWith('/src/present/index.ts')){
    return code.replaceAll('? resolution.software', '? {width:window.hideQA==="quarter"?216:432,pixels:640*1024}');
  }
  if(id.endsWith('/src/present/court.ts')){
    inject('drawCourt(scene, camera);',
      'scene.visible=window.hideQA!=="none";window.deckQA.visible=window.hideQA!=="deck";if(["players","clipped"].includes(window.hideQA))models.forEach(m=>m.visible=false);if(["scissor","clipped"].includes(window.hideQA))renderer.setScissor(0,0,1,1);');
  }
  if (id.endsWith('/src/main.ts')) {`);
patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (true) {
  const duration=Number(process.env.QA_FILL_MS||3600);
  const setup=async p=>{
    const state=await p.evaluate(()=>{
      const {game:g,renderer}=window.renderQA();
      const frame=g.frame.bind(g);
      g.frame=()=>{};
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      g.hero=0;g.demo10=2;g.training=-1;g.play();
      for(let i=0;i<1800;i++){
        window.qaDrive();
        frame(1/120,g.joy[2],g.joy[3]);
        if(g.phase==='live' && g.turns===0 && g.ball.age>=.44)break;
      }
      const gl=[...document.querySelectorAll('canvas')].map(c=>c.getContext('webgl2')||c.getContext('webgl')).find(Boolean);
      return {time:g.time,hero:g.hero,ball:[g.ball.x,g.ball.z,g.ball.age],phase:g.phase,software:renderer.software,samples:gl.getParameter(gl.SAMPLES)};
    });
    console.log(state);
    assert(state.phase==='live' && state.samples===4 && state.software===software);
    await sleep(2600);
    return state;
  };
  const scene=await setup(a);
  const sample=async(pages,name)=>{
    for(const mode of ['full','quarter','players','crowd','deck','scissor','clipped','none','repeat']){
      await Promise.all(pages.map(p=>p.evaluate(m=>{window.hideQA=m;},mode)));
      await sleep(650);
      await Promise.all(pages.map(p=>p.evaluate(()=>{window.framesQA=[];})));
      await sleep(duration);
      const samples=await Promise.all(pages.map(p=>p.evaluate(()=>{
        const data=window.framesQA;delete window.framesQA;return data;
      })));
      for(const i of pages.keys()){
        const key=name+(i+1)+'-'+mode;
        const data=samples[i].slice(1);
        assert(data.length>6 && data.every(x=>x.phase==='live' && x.visible==='visible'));
        if(software)assert(data.every(x=>x.w===(mode==='quarter'?216:432)));
        const stat=report.tests[key]=summary(data);
        assert(mode==='none'?stat.triangles.p50===0:stat.triangles.p50>100);
        if(['crowd','players','deck'].includes(mode))assert(stat.triangles.p50<report.tests[name+(i+1)+'-full'].triangles.p50);
        if(['scissor','clipped'].includes(mode)){
          const control=report.tests[name+(i+1)+(mode==='scissor'?'-full':'-players')];
          assert.equal(stat.triangles.p50,control.triangles.p50);
          assert.equal(stat.calls.p50,control.calls.p50);
        }
        console.log(key,stat.fps,stat.gap.p95,stat.triangles.p50,stat.calls.p50,stat.total.p50);
        await writeFile(resolve(out,key+'.json'),JSON.stringify(data));
      }
      await writeFile(resolve(out,'summary.json'),JSON.stringify({...report,scene},null,2));
    }
    await Promise.all(pages.map((p,i)=>p.screenshot({path:resolve(out,name+(i+1)+'.png')})));
  };
  await sample([a],'single');
  if(!process.argv.includes('--single')){
    const b=await client(1);
    assert.deepEqual(await setup(b),scene);
    await sample([a,b],'dual');
  }
} else if (process.argv.includes('--art')) {
    await a.evaluate`);
const file=resolve(folder,'night7-fill-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
