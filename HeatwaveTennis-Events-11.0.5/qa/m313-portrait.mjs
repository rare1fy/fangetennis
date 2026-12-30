// Isolated art review. Render the production overlay in isolation.
// No game instance, storage or WebSocket match is opened. No player data is read.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const name=process.argv[2]??'before';
assert.match(name,/^[a-z0-9-]+$/);
const dir='qa-output/m3/night11/portrait/'+name;
await mkdir(dir,{recursive:true});
const url='http://127.0.0.1:5174';
const browser=await chromium.launch({channel:'msedge'});
let metrics=[],errors=[];
try{
 for(const height of [640,800]){
  const p=await browser.newPage({viewport:{width:360,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/portrait-review.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"></body>'}));
  await p.goto(url+'/portrait-review.html');
  const result=await p.evaluate(async({height})=>{
    const {ultimateCard}=await import('/src/effects/presentation.ts');
    const {screenFrame}=await import('/src/ui/backdrop.ts');
    const {tempo}=await import('/src/core/tempo.ts');
    const view=screenFrame(360,height,0,0), k=360/view.width;
    async function bitmap(src){
      const m=new Image();m.src=src;await m.decode();return m;
    }
    const vinylHeads=await bitmap('/src/assets/vinylHeads.png');
    const rows=[], pictures={};
    function surface(h){const c=document.createElement('canvas');c.width=360;c.height=h;return c.getContext('2d');}
    function paint(who,id,t,motionOK=true,size=tempo.banner){
      const g=surface(height), shown=[];
      g.scale(k,k);g.translate(-view.left,-view.top);
      const old=g.drawImage;
      g.drawImage=function(...args){
        if(args[0]===vinylHeads){
          const m=g.getTransform();
          const sx=Math.hypot(m.a,m.b)*args[7], sy=Math.hypot(m.c,m.d)*args[8];
          shown.push({source:args.slice(1,5),aspect:+(sx/sy).toFixed(3),width:+sx.toFixed(1),height:+sy.toFixed(1)});
        }
        return old.apply(this,args);
      };
      const base=g.getTransform().toString();
      ultimateCard({phase:'live',motionOK,focus:{who,id,elapsed:t*size,banner:size,ult:true},ball:{cutIn:true}},g,{vinylHeads},view);
      if(base!==g.getTransform().toString()||g.globalAlpha!==1)throw Error('context leaked');
      const pixels=g.getImageData(0,0,360,height).data;
      let count=0,minY=height,maxY=-1;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>0){
        const y=Math.floor(i/1440);
        count++;minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
      rows.push({height,who,id,t,size,motionOK,shown,minY,maxY,count});
      return g.canvas;
    }
    for(const who of [0,1]){
      const center=(who?1205:320)-view.top;
      const strip=surface(6*124), time=surface(5*124);
      for(let id=0;id<6;id++){
        const hold=paint(who,id,.46);
        strip.drawImage(hold,0,Math.round(center*k)-62,360,124,0,id*124,360,124);
        if(id===3){
          const physical=surface(height);physical.fillStyle='#334564';physical.fillRect(0,0,360,height);physical.drawImage(hold,0,0);
          pictures['hold'+who]=physical.canvas.toDataURL();
        }
      }
      for(const [j,t] of [.016,.048,.14,.885,.94].entries()){
        const frame=paint(who,3,t,true,tempo.replyBanner);
        time.drawImage(frame,0,Math.round(center*k)-62,360,124,0,j*124,360,124);
      }
      pictures['atlas'+who]=strip.canvas.toDataURL();
      pictures['timing'+who]=time.canvas.toDataURL();
      paint(who,0,.43,false);
      paint(who,0,1);
    }
    return {rows,pictures};
  },{height});
  metrics.push(...result.rows);
  for(const [label,src] of Object.entries(result.pictures)){
    await writeFile(dir+'/'+height+'-'+label+'.png',Buffer.from(src.split(',')[1],'base64'));
  }
  await p.close();
 }
}finally{await browser.close();}
await writeFile(dir+'/metrics.json',JSON.stringify({metrics,errors},null,2));
assert.deepEqual(errors,[]);
if(name!=='before'){
  const base=JSON.parse(await readFile('qa-output/m3/night11/portrait/before/metrics.json','utf8')).metrics;
  const areas=rows=>rows.map(({count,minY,maxY})=>[count,minY,maxY]);
  assert.deepEqual(areas(metrics),areas(base));
}
for(const row of metrics){
  const {shown,id,motionOK,t,count,minY,maxY,height}=row;
  if(t===1){assert.equal(count,0);continue;}
  assert.ok(minY>0&&maxY<height-1&&count>0);
  if(!motionOK){assert.equal(shown.length,0);continue;}
  assert.equal(shown.length,1);
  assert.deepEqual(shown[0].source,[id*320,0,320,320]);
  if(name!=='before')assert.ok(Math.abs(shown[0].aspect-1)<.012,JSON.stringify(row));
}
console.table(metrics.filter(r=>r.height===640&&r.id===3).map(({who,t,shown,count})=>({who,t,aspect:shown[0]?.aspect,count})));
