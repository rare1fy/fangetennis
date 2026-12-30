// Run: node qa/m316-trails.mjs final. Isolated Vite fixture, no user save access.
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const run=process.argv[2]??'latest';
assert.match(run,/^[a-z0-9-]+$/);
const out='qa-output/m3/trails/'+run;
await mkdir(out,{recursive:true});
const server=await createServer({
  cacheDir:'qa-output/m3/trails/cache',optimizeDeps:{entries:['index.html']},
  server:{host:'127.0.0.1',port:5728,strictPort:true,watch:null,hmr:false},
  plugins:[{name:'trail-qa',enforce:'pre',transform(source,id){
    if(id.endsWith('/src/main.ts')) return source+'\nwindow.trailQA=()=>ui && reveal<0 && {game,ui,view,project:renderer.project};';
  }}],logLevel:'error'
});
let b;
try{
  await server.listen();
  b=await chromium.launch({channel:'msedge'});
  const errors=[],rows=[];
  for(const h of [640,800]){
    const p=await b.newPage({viewport:{width:360,height:h},deviceScaleFactor:2,isMobile:true,hasTouch:true});
    p.on('pageerror',e=>errors.push(e.message));
    const step=async(n=2)=>p.evaluate(n=>new Promise(done=>{function next(){if(--n<=0)done();else requestAnimationFrame(next)}requestAnimationFrame(next)}),n);
    const tap=async(x,y,wait=570)=>{await p.touchscreen.tap(.4*x,.4*y+(h-640)/2);await p.waitForTimeout(wait)};
    const snap=async key=>{await p.screenshot({path:out+'/'+h+'-'+key+'.png'});assert.deepEqual(errors,[])};
    await p.goto(server.resolvedUrls.local[0]);await p.waitForFunction(()=>!!window.trailQA?.(),null,{timeout:60000});
    const looks=await p.evaluate(async()=>{
      const {game:g}=window.trailQA(), {surfTrail,shopGoods,exclusiveGoods}=await import('/src/core/m1Cosmetics.ts');
      g.sound=g.music=false;g.islands.cleared[0]=3;g.selectHero(1);g.gear.slots[g.hero][0]=-1;
      return [surfTrail,...shopGoods,...exclusiveGoods].filter(item=>item.slot==='trail').map(({id,name})=>({id,name}));
    });
    assert.equal(looks.length,17);
    await tap(85,500-(h===800?70:0),920);
    assert.equal(await p.evaluate(()=>window.trailQA().ui.page),'collection');
    for(let i=0;i<(h===640?looks.length:1);i++){
      if(i&&i%8===0)await tap(750,925+(h===800?66:0),120);
      await tap(163+(i%4)*191,1045+(i%8>=4?192:0)+(h===800?66:0));
      await snap('preview-'+looks[i].id);
    }
    await p.keyboard.press('Escape');await p.waitForTimeout(650);
    const status=await p.evaluate(async()=>{
      const {game:g,project}=window.trailQA();
      const {cosmeticTrail}=await import('/src/effects/m1Skins.ts');
      const frame=g.frame.bind(g);g.frame=()=>{};
      const random=Math.random;let seed=124;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      try{
        g.beginActivity('island',1);
        g.islands.m1.wear.trail='trail-surf';
        window.trailStep=()=>frame(1/60,0,0);
        window.look=id=>{g.islands.m1.wear.trail=id;g.islands.m1.party=+(id==='party');return cosmeticTrail(g)};
        window.shot=()=>({id:cosmeticTrail(g),phase:g.phase,age:g.ball.age,projected:project(g.ball.x,g.ball.z,g.ball.h),samples:g.trail.length,bounced:g.ball.bounced});
        for(let i=0;i<480&&!(cosmeticTrail(g)&&g.ball.age>=.24);i++)window.trailStep();
        return window.shot();
      }finally{Math.random=random}
    });
    console.log(h,status);assert.equal(status.id,'trail-surf');
    await p.waitForTimeout(200);
    for(const {id,name} of [...looks,{id:'party',name:'彩虹庆典'}]){
      assert.equal(await p.evaluate(id=>window.look(id),id),id);
      await step(3);await snap('match-'+id);rows.push({h,name,...status,id});
    }
    await p.evaluate(()=>window.look('trail-surf'));
    for(const [key,age] of [['mid',.43],['far',.59],['late',.87]]){
      const frame=await p.evaluate(age=>{for(let i=0;i<60&&window.shot().age<age&&window.shot().id;i++)window.trailStep();return window.shot()},age);
      console.log(h,key,frame);await step(3);await snap(key);rows.push({h,key,...frame});
    }
    const impact=await p.evaluate(()=>{
      for(let i=0;i<60&&window.shot().id&&!window.shot().bounced;i++)window.trailStep();
      return window.shot();
    });
    if(impact.bounced&&impact.id){
      await step(3);await snap('impact');rows.push({h,key:'impact',...impact});
      const lift=await p.evaluate(()=>{for(let j=0;j<5;j++)window.trailStep();return window.shot()});
      await step(3);await snap('lift');rows.push({h,key:'lift',...lift});
    }
    console.log(h,'bounce',impact);
    await p.close();
  }
  await writeFile(out+'/report.json',JSON.stringify({errors,rows},null,2));
}finally{await b?.close();await server.close()}
