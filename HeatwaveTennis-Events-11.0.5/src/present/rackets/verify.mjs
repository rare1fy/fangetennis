// From project root: node src/present/rackets/verify.mjs
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
const out = resolve(process.argv[2] ?? '../output/Human11-Events/海岛验收/球拍');
await mkdir(out, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    contents: `
import * as T from 'three';
import { Match } from './src/core/match';
import { createCourt } from './src/present/court';
import { activeRacket,equipRacket } from './src/present/rackets';
import { athlete } from './src/present/vinyl';
import { disposeScenes } from './src/present/dispose';
import { assistSets } from './src/core/tourAI';
const g=new Match();g.play();g.motionOK=true;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(720,1280);document.body.style.margin=0;document.body.append(renderer.domElement);
let scene,camera;
const court=createCourt(renderer,(sc,cam)=>{scene=sc;camera=cam;renderer.render(sc,cam)},g,(w,h)=>{
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
});
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
window.validate=()=>{
 let samples=0;
 for(let id=0;id<6;id++){
   const m=athlete(id),rig=m.userData.vinyl,socket=m.parts.Racket;
   const original=socket.children.slice();
   const reference=[];
   for(let clip=1;clip<=42;clip++)for(const f of [.1,.45,.87]){
       rig.sample(clip,rig.clips[clip].duration*f);m.updateMatrixWorld(true);reference.push(socket.matrixWorld.clone());
   }
   for(let theme=0;theme<10;theme++){
      const r=theme*3;
      for(let grade=0;grade<3;grade++){
         equipRacket(socket,r+30*grade,.45,.08,false,true);
         const frame=socket.getObjectByName('GearRacket_'+theme);
         assert(frame&&frame.visible&&!original.some(o=>o.visible),'old model visible');
         const fx=frame.getObjectByName('RacketVFX');
         assert(fx.visible===(grade>0),'wrong grade');
         if(grade>0)assert(fx.geometry.drawRange.count===(grade===1?24:78),'particle budget');
         equipRacket(socket,r+30*grade,.45,.08,false,false);
         assert(!fx.visible,'reduced motion not respected');
      }
      const frame=socket.getObjectByName('GearRacket_'+theme);
      let j=0;
      for(let clip=1;clip<=42;clip++)for(const f of [.1,.45,.87]){
        rig.sample(clip,rig.clips[clip].duration*f);m.updateMatrixWorld(true);
        assert(reference[j++].equals(frame.matrixWorld),'pose mismatch: '+id+'/'+theme+'/'+clip);
        samples++;
      }
   }
   equipRacket(socket,-1,0,0,false,true);
   assert(socket.children.length===original.length&&original.every(o=>o.visible),'restore failed');
   disposeScenes(m);
 }
 const state={hero:3,gear:{slots:[[-1],[-1],[-1],[27],[-1],[-1]]},islandTrial:false,activitySlot:0};
 assert(activeRacket(state,0)===27&&activeRacket(state,1)===-1,'player binding');
 state.islandTrial=true;
 for(let i=0;i<100;i++){
   state.activitySlot=i;assert(activeRacket(state,0)===60+3*assistSets[Math.floor(i/10)],'trial '+i);
 }
 return samples;
};
window.show=(hero,id,trial=-1,detail=false)=>{
  g.hero=hero;g.soloRival=hero===0?1:0;g.gear.slots[hero][0]=id;
  g.islandTrial=trial>=0;g.activitySlot=Math.max(0,trial);
  g.time=2.2;g.phase='ready';
  court.render(g,16,()=>{});
  const desired=activeRacket(g,0);
  const expected=desired<0?-1:Math.floor((desired%30)/3);
  const player=scene.getObjectByName('Vinyl42_'+hero);
  const socket=player.parts.Racket;
  const bat=socket.children.find(m=>m.name.startsWith('GearRacket_'));
  assert(expected<0?!bat:bat&&bat.name==='GearRacket_'+expected,'court integration failed');
  assert(socket.getObjectByName('Hoop').visible===(expected<0),'old hoop');
  if(detail){
     const focus=new T.Vector3(0,.20,0).applyMatrix4(socket.matrixWorld);
     const cam=new T.PerspectiveCamera(33,720/1280,.005,260);
     const normal=new T.Vector3(.21,.14,1).transformDirection(socket.matrixWorld);
     cam.position.copy(focus).addScaledVector(normal,2.91);
     cam.up.set(0,1,0).transformDirection(socket.matrixWorld);cam.lookAt(focus);
     renderer.render(scene,cam);
  }
  assert(renderer.getContext().getError()===0,'WebGL error');
  return {hero,id,trial,expected};
};
window.done=()=>court.dispose();
`,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  define: { 'import.meta.hot': 'undefined' },
});
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1000));
  });
  await page.setContent('<!DOCTYPE html><html><body></body></html>');
  await page.addScriptTag({ content: outputFiles[0].text });
  if (errors.length) throw Error(errors.join('\n'));
  const rows = [];
  for (const [hero, id, trial, detail, file] of [
    [0, 0, -1, false, '04-精良实战'],
    [0, 60, -1, true, '05-握拍近景'],
    [2, 45, -1, false, '06-稀有实战'],
    [3, 84, -1, false, '07-史诗实战'],
    [4, 18, 78, false, '08-试用黑洞'],
    [4, -1, -1, false, '09-卸装恢复'],
  ]) {
    rows.push(await page.evaluate((p) => window.show(...p), [hero, id, trial, detail]));
    if (errors.length) throw Error(errors.join('\n'));
    await page.screenshot({ path: resolve(out, file + '.png') });
  }
  await page.evaluate(() => window.done());
  const samples = await page.evaluate(() => window.validate());
  if (errors.length) throw Error(errors.join('\n'));
  console.log({ samples, rows });
  await writeFile(
    resolve(out, '球拍验收.json'),
    JSON.stringify(
      {
        checks:
          '6 players x 10 rackets x 42 clips x 3 key times. Each world matrix compared to original. Grade counts tested with VFX on/off. Trials tested for 100 stages.',
        samples,
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
