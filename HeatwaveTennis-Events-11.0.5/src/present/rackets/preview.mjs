// From project root: node src/present/rackets/preview.mjs
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const out = resolve(process.argv[2] ?? '../output/Human11-Events/海岛验收/球拍');
await mkdir(out, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    contents: `
import * as T from 'three';
import {gearSets} from './src/equipment/gear';
import {enchant,updateEnchant} from './src/present/rackets/glints';
import {racketModel} from './src/present/rackets/design';
const W=1750,H=1130;
const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
gl.setSize(W,H);document.body.style.margin=0;
document.body.append(gl.domElement);
const scene=new T.Scene(),camera=new T.OrthographicCamera(0,W,0,-H,1,4000);
camera.position.z=1800;scene.background=new T.Color(0x132c50);
const labels=document.createElement('canvas');labels.width=W;labels.height=H;
labels.style.position='fixed';labels.style.inset='0';document.body.append(labels);
const g=labels.getContext('2d');
g.textAlign='center';g.textBaseline='middle';
for(let i=0;i<10;i++){
 const x=175+(i%5)*350,y=256+Math.floor(i/5)*558;
 const group=new T.Group(),mesh=racketModel(i);
 const fx=enchant(i);updateEnchant(fx,0,0,0,false,true);mesh.add(fx); mesh.position.y=-.203;group.add(mesh);group.scale.setScalar(905);
 group.rotation.set(-.22,.31,-.37);group.position.set(x,-y,0);scene.add(group);
 g.font='italic 1000 27px "Microsoft YaHei"';g.fillStyle='#ffffff';
 g.fillText(gearSets[i],x+22,y+251);
 g.font='italic 1000 24px Arial';g.fillStyle='#ffdb55';
 g.fillText(String(i+1).padStart(2,'0'),x-65,y+251);
}
gl.render(scene,camera);
window.quality=(grade)=>{
 scene.children.forEach(group=>{
   group.scale.setScalar(766); group.position.y-=grade===1?26:0;
   updateEnchant(group.children[0].children[0],grade,2.75,.85,false,true)
 });
 gl.render(scene,camera);
};
`,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
});
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1750, height: 1130 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setContent('<!DOCTYPE html><html><body></body></html>');
  await page.addScriptTag({ content: outputFiles[0].text });
  if (errors.length) throw Error(errors.join('\n'));
  await page.screenshot({ path: resolve(out, '01-十套球拍.png') });
  for (const [grade, title] of [
    [1, '02-稀有微光'],
    [2, '03-史诗主题'],
  ]) {
    await page.evaluate((q) => window.quality(q), grade);
    await page.screenshot({ path: resolve(out, title + '.png') });
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
