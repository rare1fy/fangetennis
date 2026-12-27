// node tests/verifyCourtEvents.mjs [output-directory]
import { chromium } from "playwright";
import { build } from "esbuild";
import { resolve } from "node:path";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const out = resolve(
  process.argv[2] ?? "../output/Human11-Events/海岛验收/球场事件",
);
await mkdir(out, { recursive: true });
const { outputFiles } = await build({
  stdin: {
    contents: `
import * as T from 'three';
import { Match } from './src/core/match';
import { events } from './src/core/data';
import { createCourt } from './src/present/court';
import { createEffects } from './src/effects';
import { eventCue } from './src/effects/eventCue';
import { matchBar } from './src/ui/match';
import { Paint } from './src/ui/paint';
let current;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(540,960);
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const canvas=make(540,960),ctx=canvas.getContext('2d');
const sheet=make(1350,1920),sc=sheet.getContext('2d'); sc.fillStyle='#051c3d';sc.fillRect(0,0,1350,1920);
let scene;
const court=createCourt(renderer,(s,c)=>{scene=s;renderer.render(s,c)},new Match(),make);
const art={};
window.start=async(images)=>{for(const [k,v] of Object.entries(images)){const i=new Image();i.src=v;await i.decode();art[k]=i;}};
window.show=(index)=>{
 const id=index===13?7:index===14?11:index;
 const g=new Match();g.versus=true;g.hero=0;g.rival=1;g.play();g.motionOK=true;
 g.eventId=id;g.time=index===13?6:1;g.score=id===4?[10,10]:[2,1];g.ready();g.phase='live';g.turns=index===14?3:id===11?7:0;
 g.x=id===7?5:0;g.z=8;g.ai=-4;g.aiZ=10;
 g.ball={x:g.x,z:8,tx:0,tz:8,to:0,h:1.2,speed:16,element:-1,finisher:-1,mix:-1};
 g.fire(0,1,0,id!==0&&id!==11);
 Object.assign(g.ball,{sx:g.x,tx:id===10?g.growth[1].target10:1.6,sz:8,tz:-8,element:-1,finisher:-1,mix:-1,spin:0,duration:.8,skill:-1});
 if(id===5){g.growth[0].peel={x:2,z:6.8,at:1.3};g.growth[1].peel={x:-1,z:7,at:1.8}}
 const frames=[34,108,116,49,52,51,44,45,57,29,111,64,47][id];
 for(let j=0;j<frames;j++){g.time+=1/120;g.advance(1/120,0,0)}
 const fx=createEffects(g,ctx,art,court.project);
 court.render(g,16,()=>{});
 ctx.drawImage(renderer.domElement,0,0);ctx.save();ctx.scale(.6,.6);fx(0,0);
 matchBar(new Paint(ctx,art,null,g.time*1000),g,()=>{},()=>{},()=>{});ctx.restore();
 const mesh=scene.getObjectByName('Court event');
 if(!mesh.visible||mesh.geometry.drawRange.count>1800||renderer.getContext().getError()!==0)throw Error('render '+id);
 sc.drawImage(canvas,index%5*270,Math.floor(index/5)*480,270,480);
 // Print a legible full-resolution detail of each in-game badge in the last row.
 const dx=index%5*270,dy=1440+Math.floor(index/5)*140;
 sc.drawImage(canvas,8,101,164,42,dx+4,dy+39,262,67);
 return {id,name:events[id][0],status:eventCue(g),vertices:mesh.geometry.drawRange.count,shot:canvas.toDataURL()};
};
window.finish=()=>{court.dispose();return sheet.toDataURL()};
`,
    loader: "ts",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  define: { "import.meta.hot": "undefined" },
  loader: { ".png": "dataurl", ".webp": "dataurl", ".jpg": "dataurl" },
});
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.setContent("<!DOCTYPE html><html><body></body></html>");
  await page.addScriptTag({ content: outputFiles[0].text });
  if (errors.length) throw Error(errors.join("\n"));
  const art = {};
  for (const k of ["vinylHeads", "book"])
    art[k] =
      "data:image/png;base64," +
      (await readFile("src/assets/" + k + ".png")).toString("base64");
  await page.evaluate((img) => window.start(img), art);
  const rows = [];
  const save = (name, png) =>
    writeFile(
      resolve(out, name + ".png"),
      Buffer.from(png.slice(png.indexOf(",") + 1), "base64"),
    );
  for (let i = 0; i < 15; i++) {
    const { shot, ...info } = await page.evaluate((id) => window.show(id), i);
    rows.push(info);
    await save(
      String(i + 1).padStart(2, "0") +
        "-" +
        info.name +
        (i > 12 ? "触发前" : ""),
      shot,
    );
  }
  await save("00-球场事件总览", await page.evaluate(() => window.finish()));
  if (errors.length) throw Error(errors.join("\n"));
  await writeFile(
    resolve(out, "球场事件验收.json"),
    JSON.stringify(rows, null, 2),
  );
  console.log(rows);
} finally {
  await browser.close();
}
