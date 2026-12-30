import {withBatches} from "./m312-render-patch.mjs";
// Standalone WebSocket server and two independent browsers. All probes are
// injected into the local test build. Neither saves nor matchmaking are shared.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const folder=resolve('qa-output/m3/night10/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
const patch=(from,to)=>{
  assert(code.includes(from),'stale benchmark hook '+from);
  code=code.replace(from,()=>to);
};
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night10/render')");
patch("if (id.endsWith('/src/main.ts')) {",`
        if(id.endsWith('/src/main.ts')){
          inject('platform.raf(frame);','const beginReport=performance.now();');
          inject('game.frame(elapsed / 1000, moveX, moveZ, displayed);','window.simAt=performance.now();');
        }
        if(id.endsWith('/src/present/court.ts')){
          if(process.argv.includes('--no-read')){
            code=code.replace('const programs = shareLayers ?', 'const programs = false ?');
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
patch("assert.equal(s.hidden, 0);","assert.equal(s.hidden, 0);assert(data.every(x=>x.net));");
if(!process.argv.includes('--dual-only')&&!process.argv.includes('--art'))process.argv.push('--dual-only');
if(process.argv.includes('--growth')){
  // Force the receiving bot to take the wrong lane in each of the first
  // six points. No editing scores, clocks, mentor draws or room messages.
  patch('g.joy = [438, 1295, x / d, z / d, 8];',`
    if(g.round<6 && p.to===0) g.joy=[438,1295,p.tx>0?-1:1,0,8];
    else g.joy = [438, 1295, x / d, z / d, 8];`);
}
// The QA room keeps its ordinary random code, but the opening server,
// in-game random events and mentor draws use the same test seed each run.
patch('g.hero = 1;', 'g.hero = 3;');
patch('score:game.score.join','hero:game.hero,rival:game.opponent(),x:game.x,z:game.z,score:game.score.join');
patch("const http = roomServer();", `
  const seed=Number(process.env.QA_SEED||3108);
  assert(Number.isSafeInteger(seed));
  const room=await (await import('node:fs/promises')).readFile(file,'utf8');
  const opening='(0, import_node_crypto2.randomInt)(2),';
  assert(room.includes(opening));
  await writeFile(file,'let qaSeed='+seed+';function qaRandom(){return (qaSeed=(Math.imul(qaSeed,1664525)+1013904223)>>>0)/4294967296;}\\n'+
    room.replace(opening,'0,').replaceAll('Math.random()', 'qaRandom()'));
  console.log('room seed',seed);
  const http = roomServer();
`);

const glCounter=`
    const originalTex=gl.texSubImage2D.bind(gl);
    gl.texSubImage2D=(...args)=>{
      const [target,lod,x,y,w,h,format,type,data]=args;
      const frame=window.stat;
      if(frame&&type===gl.FLOAT&&data instanceof Float32Array&&w===h&&[4,8,12].includes(w)){
        frame.skinUploads=(frame.skinUploads||0)+1;
        frame.skinFloats=(frame.skinFloats||0)+data.length;
      }
      return originalTex(...args);
    };
    const clock=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    window.timerOK=!!clock;
    if(clock&&!software){
      let pending=[],current=null,frame=0;
      window.startTimer=()=>{
        if(++frame%4!==0)return;
        while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
          const {query,data}=pending.shift();
          const disjoint=gl.getParameter(clock.GPU_DISJOINT_EXT);
          if(!disjoint)data.gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
          gl.deleteQuery(query);
          if(disjoint){
            for(const p of pending)gl.deleteQuery(p.query);
            pending=[];
          }
        }
        if(pending.length>=10)return;
        current=gl.createQuery();
        gl.beginQuery(clock.TIME_ELAPSED_EXT,current);
      };
      window.stopTimer=()=>{
        if(!current)return;
        gl.endQuery(clock.TIME_ELAPSED_EXT);
        pending.push({query:current,data:window.stat});
        current=null;
      };
    }
`;
patch('const ext = gl.getExtension',glCounter+'const ext = gl.getExtension');
patch("renderer: ext ? gl.getParameter","timer:window.timerOK,renderer: ext ? gl.getParameter");
patch("if (id.endsWith('/src/main.ts')) {",`
  if(id.endsWith('/src/present/court.ts')){
    inject('drawCourt(scene, camera);','window.startTimer?.();','window.stopTimer?.();');
  }
  if (id.endsWith('/src/main.ts')) {`);
code=withBatches(code);
const file=resolve(folder,'night10-probe.mjs');
await writeFile(file,code);
if(!process.argv.includes('--build-only'))await import(pathToFileURL(file).href);
