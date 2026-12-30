import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';


const folder=resolve('qa-output/m3/night5/render');
await mkdir(folder,{recursive:true});
let code=await readFile('qa/m3-render.mjs','utf8');
function patch(from,to) {
  assert.ok(code.includes(from), 'Update QA hook '+from);
  code=code.replace(from,to);
}
patch("'./m3-long.mjs'",JSON.stringify(pathToFileURL(resolve('qa/m3-long.mjs')).href));
patch("resolve('qa-output/m3/render')","resolve('qa-output/m3/night5/render')");
patch('ts:performance.now(),gap:elapsed','ts:performance.now(),time:game.time,h:game.hitstop,age:game.ball.age,mix:game.ball.mix,gap:elapsed');
patch("name === 'solo' && cold","pages.length === 1 && cold");
patch("if (id.endsWith('/src/main.ts')) {",`
        if(id.endsWith('/src/ui/index.ts')) {
          return code.replace('get controls() {', "qaRoad(){select('road',0)},get controls() {");
        }
        if(id.endsWith('/src/main.ts')){
          inject('warmed = renderer.prepare(game);','const t=performance.now();','window.selectStats?.push({at:t,ms:performance.now()-t,warmed});');
          inject('platform.raf(frame);','','if(window.menuFrames && game.mode==="home")window.menuFrames.push(performance.now());');
        }
        if(id.endsWith('/src/present/court.ts')){
          if(label.startsWith('ctrl')){
            assert(code.includes('batchScenery(software)'));
            code=code.replace('batchScenery(software)','batchScenery(false)').replace('sun.castShadow = state.qualityMode ===','sun.castShadow = state.qualityMode !==');
          }
          if(process.argv.includes('--proof')){
            inject('drawCourt(scene, camera);','', 'if(window.wantProof){window.wantProof=false;window.snapQA={data:renderer.domElement.toDataURL(),phase:state.phase,time:state.time,tris:renderer.info.render.triangles};}');
          }
        }
        if (id.endsWith('/src/main.ts')) {`);
const start=code.indexOf('    await a.evaluate((cold) => {');
const end=code.indexOf('    await a.evaluate(() => window.renderQA().game.home());',start);
assert(start>0&&end>start);
code=code.slice(0,start)+`
    if(!process.argv.includes('--instant')){
      await a.evaluate(()=>{
        const {game:g,ui}=window.renderQA();
        g.hero=0;
        window.selectStats=[];window.menuFrames=[];
        ui.qaRoad();
      });
      await sleep(Number(process.env.QA_WAIT||2500));
    }
    if(process.argv.includes('--leave')) {
      const before=await a.evaluate(()=>{
        const {game:g,ui}=window.renderQA();
        const t=performance.now();
        ui.key('Escape');
        return {page:ui.page,ms:performance.now()-t,count:window.selectStats.length};
      });
      await sleep(850);
      const after=await a.evaluate(()=>({page:window.renderQA().ui.page,stats:window.selectStats}));
      await writeFile(resolve(out,'back.json'),JSON.stringify({before,after},null,2));
      console.log(before,after.page,after.stats.length);
      assert.equal(before.count,after.stats.length);
      assert.equal(after.page,'base');
      await a.screenshot({path:resolve(out,'lobby.png')});
    } else {
    const pick=await a.evaluate(({instant,proof})=>{
      const {game:g,ui}=window.renderQA();
      let seed=3003;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const page=ui.page;
      window.framesQA=[];
      const at=performance.now();
      if(instant){
        g.hero=0;g.demo10=2;g.training=-1;g.play();
      } else ui.key('Enter');
      if(proof){window.step=g.frame.bind(g);g.frame=()=>{};}
      return {page,at,mode:g.mode,activity:g.activity,stats:window.selectStats,menu:window.menuFrames};
    },{instant:process.argv.includes('--instant'),proof:process.argv.includes('--proof')});
    console.log('pick',pick.mode,pick.activity,pick.stats);
    assert.equal(pick.mode,'play');
    if(process.argv.includes('--proof')){
      const shots={};
      for(const [age,steps] of [['ready',35],['live',640],['return',138]]){
        await a.evaluate(steps=>{
          const {game:g}=window.renderQA();
          for(let i=0;i<steps;i++){window.qaDrive();window.step(1/120,g.joy[2],g.joy[3]);}
        },steps);
        for(const h of [640,800]){
          await a.setViewportSize({width:360,height:h});
          await sleep(320);
          await a.evaluate(()=>{window.wantProof=true;window.snapQA=null;});
          await a.waitForFunction(()=>window.snapQA);
          const {data,...meta}=await a.evaluate(()=>window.snapQA);
          const key=h+'-'+age;
          shots[key]=meta;
          await writeFile(resolve(out,key+'.png'),Buffer.from(data.split(',')[1],'base64'));
        }
      }
      await writeFile(resolve(out,'shots.json'),JSON.stringify(shots,null,2));
    }else{
    await measure([a], 'solo', Number(process.env.QA_SPAN||9));
    const geo=await a.evaluate(()=>window.geo);
    await writeFile(resolve(out,'pick.json'),JSON.stringify({...pick,geo},null,2));
    }}
`+code.slice(end);
if(process.argv.includes('--hd'))patch("g.qualityMode = software ? '自动' : '高清';","g.qualityMode = '高清'; g.follow = !g.follow;");
const file=resolve(folder,'night5-probe.mjs');
await writeFile(file,code);
await import(pathToFileURL(file).href);
