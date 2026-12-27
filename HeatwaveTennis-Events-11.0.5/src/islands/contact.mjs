// Produce the model inspection sheet from the real Three.js geometry and shaders.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const out = resolve(process.argv[2] ?? '../output/Human11-Events/海岛验收/');
await mkdir(out, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    contents: `
import {makeIsland} from './src/islands/landmarks';
import {Parts,toyMaterial} from './src/islands/model';
import {localWeather} from './src/islands/weather';
import {surf,boat,cay,ocean,coastWave} from './src/islands/sea';
import * as T from 'three';
const S=.585, W=1620,H=1120;
const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
gl.setSize(W,H); document.body.style.margin=0;document.body.append(gl.domElement);
const cam = new T.OrthographicCamera(0,W,0,-H,1,36000), scene=new T.Scene();
cam.position.set(0,S*16000,Math.sqrt(1-S*S)*16000);cam.lookAt(0,0,0);
const sea=ocean(),mat=toyMaterial(),line=surf();scene.add(sea.plane);
const label=document.createElement('canvas');label.width=W;label.height=H;
const g=label.getContext('2d');
for(let i=0;i<6;i++){
  const x=270+(i%3)*540,y=318+Math.floor(i/3)*556;
  const node=makeIsland(i,mat);
  localWeather(node.group,i,node.updates);for(const f of node.updates)f(.26);
  node.group.position.set(x,0,y/S);scene.add(node.group);
  const rim=coastWave(i,line);rim.scale.setScalar(237);rim.position.set(x,.1,y/S);scene.add(rim);
  g.fillStyle='#0a2050';g.beginPath();g.roundRect(x-121,y+156,242,61,31);g.fill();
  g.lineWidth=3;g.strokeStyle='#9beeff';g.stroke();
  g.textAlign='center';g.textBaseline='middle';g.font='italic 1000 32px "Microsoft YaHei",sans-serif';
  g.fillStyle='#fff';
  g.fillText(['熔岩岛','雷霆岛','冰晶岛','风铃岛','幻影岛','星辉岛'][i],x+28,y+188);
  g.fillStyle='#ffde4d';g.fillText('0'+(i+1),x-66,y+188);
}
for(const [x,y,object,r] of [[537,250,boat(mat,true),-.8],[1096,428,boat(mat),1],[580,882,boat(mat),-.9],[1101,748,cay(mat),0],[70,480,cay(mat),0],[1557,973,boat(mat,true),.73]]){
  object.position.set(x,0,y/S);object.rotation.y=r;object.scale.setScalar(.85);
  scene.add(object);
}
const b=new Parts();
for (const [x,y] of [[40,96],[1040,86],[1450,202],[891,485],[406,699],[42,1008],[960,922],[1483,610]]){
  b.line(0xdfffff,[[x,2,y/S],[x+17,2,y/S-5],[x+40,2,y/S+1],[x+58,2,y/S-4]],2.35,14,.7);
}
scene.add(b.mesh(mat));
gl.render(scene,cam);label.style.position='fixed';label.style.inset='0';document.body.append(label);
`,
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  format: 'iife',
  bundle: true,
  write: false,
});
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1620, height: 1120 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<!DOCTYPE html><html><body></body></html>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.screenshot({ path: resolve(out, '六岛模型.png') });
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
