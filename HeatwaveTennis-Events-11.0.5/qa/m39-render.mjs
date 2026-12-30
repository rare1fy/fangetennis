// Standalone WebSocket server and two independent browsers. All probes are
// injected into the local test build. Neither saves nor matchmaking are shared.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const folder=resolve('qa-output/m3/night7/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
const patch=(from,to)=>{
  assert(code.includes(from),'stale benchmark hook '+from);
  code=code.replace(from,to);
};
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night7/render')");
patch("if (id.endsWith('/src/main.ts')) {",`
        if(id.endsWith('/src/main.ts')){
          inject('platform.raf(frame);','const beginReport=performance.now();');
          inject('game.frame(elapsed / 1000, moveX, moveZ, displayed);','window.simAt=performance.now();');
        }
        if(id.endsWith('/src/present/court.ts')){
          if(process.argv.includes('--fx')){
            inject('for (let i = count; i < programs.length; i++) partnerPrograms.push(programs[i]);','','if(count!==programs.length){for(const p of programs.filter(p=>[8,20,22,23,24,27,28].includes(p.id)))partnerPrograms.push(p);}');
          }
          if(process.argv.includes('--baseline')) code=code.replace('const programs = shareLayers ?', 'const programs = false ?');
          if(process.argv.includes('--trial')){
            code=code.replace('if (partnerPrograms.length) readPartnerProgram();', '');
            inject('if (!wasReady || !readyDrawn || software) return;', '', 'if(partnerPrograms.length){readPartnerProgram();return;}');
          }
          if(process.argv.includes('--blend')){
            code=code.replace('=> athlete(id, opaque, software, shareLayers);',
              '=> {const model=athlete(id,opaque,software,shareLayers); if(opaque&&shareLayers)model.traverse(o=>{const m=o.material;if(m?.isMeshStandardMaterial && m.userData.inkLayer!=null && !m.transparent && m.opacity===1 && !m.map && !m.alphaMap && !m.vertexColors && !m.alphaToCoverage)m.blending=T.NoBlending;});return model;}');
          }
          if(process.argv.includes('--keys')){
            inject('warmPartner();','','if(!window.keysQA && window.stat && queuedShaders){window.keysQA=window.stat.owners={};scene.traverse(o=>{if(!o.material)return;const p=renderer.properties.get(o.material)?.currentProgram;if(!p||window.keysQA[p.id])return;window.keysQA[p.id]=[o.name,o.parent.name,o.geometry.type,o.geometry.parameters?.radius,o.material.type,o.material.uniforms?Object.keys(o.material.uniforms):o.material.color?.getHexString()];});}');
          }
          inject('crowd.update(state, compact, lens);','if(window.stat)window.stat.crowdAt=performance.now();',
            'if(window.stat)window.stat.crowdEnd=performance.now();');
          inject('cullDeck?.(lens);','','if(window.stat)window.stat.cullEnd=performance.now();');
          inject('warmPartner();','','if(window.stat){const p=renderer.info.programs;window.stat.linked=p.length; for(const op of window.stat.ops||[]){const r=p.find(v=>v.program===op.obj||v.vertexShader===op.obj||v.fragmentShader===op.obj);op.id=r?.id;op.key=r?.cacheKey.slice(-38);op.start=r?.cacheKey.slice(0,18);delete op.obj;}if(p.length!==window.lastPrograms){window.stat.shaders=p.slice(window.lastPrograms||0).map(s=>[s.name,s.cacheKey.slice(0,8),s.cacheKey.slice(-20)]);window.lastPrograms=p.length;}}');
          inject('partnerSwing(side, m, shot, swingTime);','const p0=performance.now();',
            'if(window.stat)window.stat.partner=(window.stat.partner||0)+performance.now()-p0;');
        }
        if (id.endsWith('/src/main.ts')) {`);
patch('ts:performance.now(),gap:elapsed','beginReport,simAt:window.simAt,ts:performance.now(),gap:elapsed,time:game.time,net:!!game.net,score:game.score.join("-"),to:game.ball.to,round:game.round,combo:game.ball.combo,fin:game.ball.finisher,mix:game.ball.mix,el:game.ball.element,age:game.ball.age,hit:game.hitstop,focus:!!game.focus,l0:game.growth[0]?.level,l1:game.growth[1]?.level,p0:game.growth[0]?.perks?.[0],p1:game.growth[1]?.perks?.[0]');
patch('const ext = gl.getExtension',`
    for(const name of ['getProgramInfoLog','getShaderInfoLog','getProgramParameter','linkProgram']){
      const call=gl[name].bind(gl);
      gl[name]=(...args)=>{
        const t=performance.now(),result=call(...args);
        if(window.stat){const ms=performance.now()-t; if(name!=='linkProgram')window.stat.sync=(window.stat.sync||0)+ms; if(ms>.1||name==='linkProgram'||name==='getProgramInfoLog')(window.stat.ops??=[]).push({name,ms,obj:args[0]});}
        return result;
      }
    }
    const ext = gl.getExtension`);
patch('const b = await client(1);','const b = await client(1); await Promise.all([a,b].map(p=>p.evaluate(()=>{window.framesQA=[];})));');
patch("if (!(name === 'solo' && cold))","if (name !== 'dual' && !(name === 'solo' && cold))");
patch('await sleep(1250);','await sleep(5);');
patch("await measure([a, b], 'dual', trace ? 7 : 11);","await measure([a, b], 'dual', Number(process.env.QA_SPAN||70));");
if(process.argv.includes('--solo-hits')) {
  process.argv.push('--solo-only');
  patch("if (process.argv.includes('--art')) {\n    await a.evaluate", `if (process.argv.includes('--solo-hits')) {
    await a.evaluate(()=>{
      window.framesQA=[];
      let seed=3003;
      Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
      const {game:g}=window.renderQA();
      g.home();g.hero=3;
      if(!g.startFusionPractice(3))throw Error("No active combo");
    });
    await a.waitForFunction(()=>window.framesQA.some(x=>x.combo),null,{timeout:15000});
    await measure([a], 'hits', .8);
  } else if (process.argv.includes('--art')) {
    await a.evaluate`);
  patch("if (name !== 'dual' &&", "if (name !== 'dual' && name !== 'hits' &&");
} else {
  patch("assert.equal(s.hidden, 0);","assert.equal(s.hidden, 0);assert(data.every(x=>x.net));");
}
if(!process.argv.includes('--dual-only')&&!process.argv.includes('--art'))process.argv.push('--dual-only');
if(process.argv.includes('--growth')){
  // Force the receiving bot to take the wrong lane in each of the first
  // six points. No editing scores, clocks, mentor draws or room messages.
  patch('g.joy = [438, 1295, x / d, z / d, 8];',`
    if(g.round<6 && p.to===0) g.joy=[438,1295,p.tx>0?-1:1,0,8];
    else g.joy = [438, 1295, x / d, z / d, 8];`);
}
const file=resolve(folder,'night7-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
