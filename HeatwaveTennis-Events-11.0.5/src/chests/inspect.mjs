// Standalone deterministic reward-screen proof. No gameplay or save writes.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const folder = resolve(process.argv[2] || '../output/Human11-Events/海岛验收/宝箱/');
const icons = resolve(process.argv[3] || '../output/Human11-Events/模型/宝箱/');
for (const f of [folder, icons]) await mkdir(f, { recursive: true });
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import {ChestScreen,drawChest,drawChestEntry,drawEarned} from './src/chests/index.ts';
import {Paint} from './src/ui/paint.ts';
import {gearIcon,gradeColors} from './src/equipment/art.ts';
import {gearName} from './src/equipment/gear.ts';
import img from './src/assets/island.png';
import gear from './src/assets/gear.png';
import chestEntry from './src/assets/chestEntry.png';
const ctx=document.querySelector("canvas").getContext("2d");
const screen=new ChestScreen();
const art={};
const load=async (key,url)=>{const i=new Image();i.src=url;await i.decode();art[key]=i};
const slots=[1,2,3];
window.commits=[];
window.closes=0;
const page={slot:2,tier:3,slots,open:index=>{
 window.commits.push(index);
 const n=index<0?3:slots.splice(index,1)[0];
 return [72,40,14].slice(0,n).map((id,i)=>({name:gearName(id),color:gradeColors[2-i],icon:(p,x,y,w)=>gearIcon(p,id,x,y,w)}))
},close:()=>{window.closes++}};
const draw=(ms,motion=true)=>{const p=new Paint(ctx,art,null,ms,motion,ms);
screen.draw(p,page);
window.buttons=p.targets;
};
window.demo=async()=>{await load("island",img);await load("gear",gear);await load("chestEntry",chestEntry);draw(0)};
window.icon=(tier,size=512)=>{
 const c=document.createElement('canvas');
 c.width=c.height=size;
 const p=new Paint(c.getContext('2d'),art,null,0,false,0);
 const margin=Math.round(size*.0332); drawChest(p,tier,margin,margin,size-2*margin,0,-.36);
 return c.toDataURL().split(',')[1];
};
window.earn=()=>{
 const p=new Paint(ctx,art,null,0,true,0);
 p.backplate();
 p.fillScreen('#00267977');
 for(let j=0;j<3;j++){
   const y=300+500*j;
   const t=[85,250,530][j];
   p.ink(t+' ms',450,y-170,55,'#fff',440);
   for(let i=1;i<=3;i++) drawEarned(p,i,450+(i-2)*290,y+20,236,t);
 }
};
window.entry=()=>{
 const p=new Paint(ctx,art,null,0,true,0);
 p.backplate();
 for(let i=1;i<=3;i++) {
   drawEarned(p,i,460,450*i-128,362,633);
   drawChestEntry(p,128,450*i-128,134,i);
   drawChestEntry(p,748,450*i-128,113,i===1?0:4);
 }
};
window.draw=draw;
window.page=page;
window.reset=()=>screen.reset();
window.locked=(ms)=>screen.blockBack(ms);
window.tap=(x,y)=>{
 const target=window.buttons.slice().reverse().find(b=>b.x<=x&&b.y<=y&&b.x+b.w>=x&&b.y+b.h>=y);
 if(target)target.tap();
 return !!target;
};
`,
  },
  loader: { '.png': 'dataurl' },
  bundle: true,
  write: false,
});
const b = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
try {
  const p = await b.newPage({ viewport: { width: 900, height: 1600 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 500));
  });
  await p.setContent('<body style="margin:0"><canvas width=900 height=1600></canvas></body>');
  await p.addScriptTag({ content: bundle.outputFiles[0].text });
  await p.evaluate(() => window.demo());
  const snap = async (ms, f) => {
    await p.evaluate((t) => window.draw(t), ms);
    await p.screenshot({ path: resolve(folder, f + '.png') });
  };
  await snap(1623, '01-黄金宝箱');
  await p.evaluate(() => {
    window.draw(1700);
    window.tap(652, 1498);
    window.tap(652, 1498);
  });
  assert.deepEqual(await p.evaluate(() => [window.commits, window.locked(2000), window.locked(3500)]), [
    [2],
    true,
    false,
  ]);
  await snap(1910, '09-落地挤压');
  await snap(2144, '10-锁扣跳动');
  await snap(2544, '11-缝隙发光');
  await snap(2690, '02-铰链开启');
  await snap(3195, '03-奖励飞出');
  await snap(4250, '04-获得奖励');
  await p.evaluate(() => {
    window.tap(452, 1510);

    window.page.slot = 0;
    window.draw(0);
    window.tap(376, 1285);
    window.draw(16);
  });
  await snap(1208, '05-宝箱栏选中白银');
  await p.evaluate(() => {
    window.tap(600, 1510);
    window.draw(3210);
    window.tap(500, 1490);
    window.draw(0);
  });
  assert.deepEqual(await p.evaluate(() => [window.commits, window.page.slots]), [[2, 1], [1]]);
  await snap(1208, '06-木质宝箱');
  await p.evaluate(() => {
    window.draw(1600, false);
    window.tap(622, 1480);
    window.draw(1610, false);
    window.tap(520, 1490);
    window.page.tier = 0;
    window.draw(0);
  });
  assert.deepEqual(await p.evaluate(() => [window.commits, window.page.slots, window.locked(1611)]), [
    [2, 1, 0],
    [],
    false,
  ]);
  await snap(1208, '07-空宝箱栏');
  await p.evaluate(() => {
    window.page.slots.push(1, 2, 1, 3);
    window.page.slot = -1;
    window.page.tier = 3;

    window.draw(0);
  });
  await snap(1208, '08-满栏即时开启');
  await p.evaluate(() => {
    window.tap(460, 1492);
    window.draw(3500);
    window.tap(446, 1493);
  });
  assert.deepEqual(await p.evaluate(() => [window.commits, window.page.slots, window.closes]), [
    [2, 1, 0, -1],
    [1, 2, 1, 3],
    4,
  ]);
  await p.evaluate(() => window.earn());
  await p.screenshot({ path: resolve(folder, '01-胜利宝箱.png') });
  await p.evaluate(() => window.entry());
  await p.screenshot({ path: resolve(folder, '12-入口与奖励.png') });
  for (let tier = 1; tier <= 3; tier++) {
    const data = await p.evaluate((i) => window.icon(i), tier);
    const {info} = await sharp(Buffer.from(data, 'base64')).trim().toBuffer({resolveWithObject:true});
    const ratio = info.width / info.height;
    assert(ratio >= 1.1 && ratio <= 1.2, 'Unexpected chest aspect ratio ' + ratio);
    console.log('Chest', tier, info.width, info.height, ratio.toFixed(3));
    if (process.env.WRITE_CHEST_ICONS === '1') {
      const small = await p.evaluate((i) => window.icon(i, 192), tier);
      await writeFile(
        resolve('src/chests', ['', 'wood', 'silver', 'gold'][tier] + '.png'),
        Buffer.from(small, 'base64'),
      );
    }
    await writeFile(
      resolve(icons, ['', '木质宝箱', '白银宝箱', '黄金宝箱'][tier] + '.png'),
      Buffer.from(data, 'base64'),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS 3 models, 13 chest states, second-slot claim, duplicate tap, back protection, reduced motion, empty and full tray',
  );
} finally {
  await b.close();
}
