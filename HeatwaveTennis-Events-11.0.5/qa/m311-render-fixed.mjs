import {useTrial} from "./m311-render-attempt.mjs";
// One fixed frame at normal resolution. Alternate existing vs filtered indices.
// node qa/m311-render-fixed.mjs fixed --software
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const folder=resolve('qa-output/m3/night9/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
process.argv.push('--solo-only');
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night9/render')");
patch('viewport: { width: 360, height: i ? 800 : 640 }','viewport: { width: 360, height: 640 }');
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/court.ts')){
    code=code.replace('if (faces && compact) faces.select(lens, activePlayers);','const facesStart=performance.now();if (window.maskQA && faces && compact)faces.select(lens, activePlayers);if(window.stat)window.stat.cull=performance.now()-facesStart;');
  }
  if (id.endsWith('/src/main.ts')) {`);
patch("if (process.argv.includes('--art')) {\n    await a.evaluate",`if (true) {
  const duration=Number(process.env.QA_FILL_MS||6200);
  const setup=async p=>{
    const state=await p.evaluate(()=>{
      const {game:g,renderer}=window.renderQA();
      const frame=g.frame.bind(g);
      g.frame=()=>{};
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      g.hero=0;g.demo10=2;g.training=-1;g.play();g.soloRival=3;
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
  assert(software,'Requires --software'); const scene=await setup(a);
  const sample=async(pages,name)=>{
    for(const mode of ((pages.length===1)!==process.argv.includes('--reverse')?['base1','mask1','mask2','base2']:['mask1','base1','base2','mask2'])){
      await Promise.all(pages.map(p=>p.evaluate(m=>{window.maskQA=m.startsWith("mask");},mode)));
      await sleep(780);
      await Promise.all(pages.map(p=>p.evaluate(()=>{window.framesQA=[];})));
      await sleep(duration);
      const samples=await Promise.all(pages.map(p=>p.evaluate(()=>{
        const data=window.framesQA;delete window.framesQA;return data;
      })));
      for(const i of pages.keys()){
        const key=name+(i+1)+'-'+mode;
        const data=samples[i].slice(1);
        assert(data.length>6 && data.every(x=>x.phase==='live' && x.visible==='visible'));
        if(software)assert(data.every(x=>x.w===432 && x.h===768));
        const stat=report.tests[key]=summary(data);
        const cull=data.map(x=>x.cull).sort((a,b)=>a-b);
        stat.cull={avg:cull.reduce((s,v)=>s+v,0)/cull.length,p95:cull[Math.floor(cull.length*.95)]};
        assert.equal(stat.triangles.p50<86100,mode.startsWith('mask'));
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
code=useTrial(code);
const file=resolve(folder,'night9-fill-probe.mjs');
await writeFile(file,code);
if(!process.argv.includes('--build-only'))await import(pathToFileURL(file).href);
