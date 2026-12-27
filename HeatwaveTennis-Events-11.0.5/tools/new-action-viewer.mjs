import {buildSync} from 'esbuild'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dir=resolve(root,'review-next')
const html=String.raw`<!doctype html>
<html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>网球动作室 · 融合、防守与步法</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:'Microsoft YaHei','PingFang SC',sans-serif;color:#152638;background:#f4f7fb;font-size:14px}button,select,input{font:inherit}button,select{border:1px solid #d7e0e8;color:inherit;background:white;border-radius:8px;cursor:pointer;padding:9px 13px}button:hover,select:hover{border-color:#18a79d}button.on,#toggle{background:#12394a;color:#fff;border-color:#12394a}button:disabled{opacity:.44;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #15c4b7}header{display:flex;padding:0 26px;height:64px;align-items:center;background:#0c2435;color:white;gap:13px}header b{font-size:20px}header span{color:#90b1c4;letter-spacing:.12em;font-size:12px}header i{margin-left:auto;font-style:normal;color:#8ceed9}main{display:grid;grid-template-columns:284px 1fr;min-height:calc(100vh - 64px)}aside{max-height:calc(100vh - 64px);overflow:auto;scrollbar-color:#bfd3df transparent;background:white;border-right:1px solid #dbe5ee;padding:18px 19px}h3{margin:0 0 9px;color:#547181;font-size:13px}#list{display:grid;gap:3px}#list button{text-align:left;display:flex;gap:12px;align-items:center;background:transparent;border:1px solid transparent;border-radius:8px;padding:9px}#list .on{background:#daf6ef;color:#0d615d;font-weight:bold}#list button:hover{border-color:#9cded0}#list small{font:600 12px monospace;opacity:.58}#list i{width:9px;height:9px;border-radius:50%}#list h3{margin-top:13px}aside p{font-size:12px;line-height:1.8;color:#547181;margin:16px 4px 0}section{padding:16px 22px;display:flex;flex-direction:column;min-width:0;gap:14px}.tools,.bar,.views{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.tools label{display:flex;align-items:center;gap:7px;font-size:13px;color:#546c7d}select{max-width:166px;color:#132e40;padding:8px}#base{margin-left:auto}#stage{position:relative;border-radius:16px;border:1px solid #d2dfeb;overflow:hidden;flex:1;min-height:400px;background:radial-gradient(ellipse at 48% 38%,#fff 5%,#ecf5fa 58%,#dceaf2)}#stage canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}#stage canvas:active{cursor:grabbing}.label,.legend,.badge{position:absolute;pointer-events:none;z-index:1}.label{top:18px;left:20px;max-width:48%}.label b{font-size:clamp(17px,1.6vw,24px)}.label p,.legend{margin:6px 0;font-size:12px;color:#466576;line-height:1.65}.legend{bottom:7px;left:20px}.badge{right:18px;top:18px;border-radius:20px;background:#fffD;padding:7px 12px;font-size:12px;color:#13766d}.views{position:absolute;bottom:13px;right:14px;justify-content:flex-end;gap:4px}.views button{padding:7px 10px;font-size:13px}.bar{justify-content:space-between}.cluster{display:flex;gap:6px;align-items:center}.clock{font:600 14px monospace;font-variant-numeric:tabular-nums}.timeline{position:relative;margin:3px 0 8px}input[type=range]{width:100%;margin:0;cursor:pointer;accent-color:#078e82;height:21px}#pin{position:absolute;top:-3px;width:2px;height:26px;background:#fb7741;pointer-events:none}#toggle{min-width:82px}footer{padding:15px;background:white;border-radius:12px;border:1px solid #dae4ec}#error{color:#b02329;position:absolute;top:48%;left:16%;max-width:70%;z-index:2}svg{width:29px;height:29px}#cue{font-size:12px;color:#637b89}
@media(max-width:1000px){main{grid-template-columns:224px 1fr}section{padding:12px}aside{padding:14px 10px}.legend{display:none}#list button{gap:7px;padding:8px 5px}.views button{padding:7px}#base{margin-left:0}.label p{display:none}}
@media(max-width:750px){header{height:52px;padding:0 14px}header span,.badge,aside p{display:none}header b{font-size:17px}main{display:flex;flex-direction:column}aside{order:2;max-height:none}section{order:1}#stage{min-height:420px}.label{max-width:92%;left:12px;top:12px}.tools{gap:6px}.tools select{max-width:118px}.views{right:8px;left:8px;justify-content:center;bottom:8px}.views button{font-size:12px;padding:6px}.bar button{padding:7px}.bar{gap:11px}#list{grid-template-columns:repeat(2,1fr)}#list h3{grid-column:1/-1}.clock{font-size:13px}footer{padding:12px}#toggle{min-width:66px}#cue{display:none}}
</style>
<header><svg viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="15" fill="#bff357"/><path d="M2 11Q19 14 11 30M21 2Q13 18 30 21" stroke="#12394a" stroke-width="2.1"/></svg><b>网球动作室</b><span>VINYL 42　/　MOTION REVIEW</span><i>融合 · 防守 · 步法　22 招</i></header>
<main><aside><h3>主角融合挥拍</h3><div id="list"></div><p>空格播放或暂停，方向键逐帧。<br>拖动角色转动镜头，滚轮缩放。<br>橙线标出样片触球时刻。<br>导师单独展示，防守没有击球判定。</p></aside>
<section><div class="tools"><label>主角<select id="hero"></select></label><label>导师<select id="guest"></select></label><label>底层动作<select id="clip"></select></label><label>强度<select id="level"><option value="1">联合大招</option><option value="0">普通融合</option></select></label><button id="base">对照基础动作</button></div>
<div id="stage"><div id="error"></div><div class="label"><b id="title"></b><p id="note"></p></div><span class="badge" id="tag"></span><div class="legend">拖动旋转　·　滚轮缩放</div><div class="views" id="views"></div></div>
<footer><div class="bar"><span class="clock" id="clock"></span><span id="cue"></span></div><div class="timeline"><input type="range" id="track" min="0" max="10000" step="1" aria-label="动作进度"><i id="pin"></i></div>
<div class="bar"><div class="cluster"><button id="prev" title="上一帧">−1 帧</button><button id="toggle">暂停</button><button id="next" title="下一帧">+1 帧</button></div><div class="cluster"><button id="reset">回到开头</button><button id="hit">到触球帧</button></div><div class="cluster"><select id="speed" aria-label="播放速度"><option value=".1">0.1×</option><option value=".25" selected>0.25×</option><option value=".5">0.5×</option><option value="1">1×</option></select><button class="on" id="loop">循环</button></div></div></footer></section></main>
<script>window.onerror=function(msg){document.getElementById('error').textContent='载入失败，请使用已启用 WebGL 的 Edge 或 Chrome 浏览器。 '+msg}</script>`
function main(){
 const $=s=>document.getElementById(s), names=['赤焰','雷影','霜月','风铃','夜瞳','星璃'],tones=['#e22e38','#433631','#4382ea','#0fbd72','#9138ce','#f4b118']
 const titles=['沉肩压拍','短引快甩','停顿切拍','绕肩卷拍','假挥变向','卸力反抽','侧后引拍','交叉收势','误判反蹬','举拍挡压','高速左扑','高速右扑','左急停反蹬','右急停反蹬','常速左移','常速右移','常速前跑','常速后退','高速左移','高速右移','高速前冲','高速后退']
 const notes=['沉肩蓄力，向下重压后回弹','短引收肘，快速甩拍后制动','托住拍面短停，再向下切送','绕肩蓄力，上提卷拍','先亮出假方向，再逆向急收','横拍卸力，延迟反抽','侧后方引拍，空手展开后送拍','跨身蓄力，斜向挥出后收稳','先反看，再急停向另一侧蹬出','举拍外摆护住身体，后撤恢复']
 notes.push('压低左肩，跨身伸拍，触球后卸力','右侧蹬出，拍头贴近地面，空手迎地','左脚外侧承重，向右弹回','右脚外侧承重，向左弹回',...Array(4).fill('常速步态 · 原地循环，观察左右脚交换'),...Array(4).fill('高速步态 · 原地循环，观察蹬伸和收腿'))
 const direction=()=>['left','right','forward','back'][(idx-14)%4]
 const h=$('hero'),g=$('guest'),c=$('clip'),stage=$('stage'),track=$('track'),level=$('level')
 const act=[],views=[],meta=vinylClips(0)
 let idx=0,view=0,playing=true,loop=true,base=false,elapsed=0,duration=.53,hit=.21,zoom=1,yaw=.26,pitch=.11,last=0
 for(let i=0;i<6;i++){h.add(new Option(names[i],i));g.add(new Option(names[i],i))}
 g.value='1'
 const button=(host,text,click)=>{const b=document.createElement('button');b.innerHTML=text;b.onclick=click;$(host).append(b);return b}
 titles.forEach((v,i)=>{
   if([6,8,10,14,18].includes(i)){let t=document.createElement('h3');t.textContent=({6:'导师助攻',8:'防守反馈',10:'高速救球与急停',14:'常速移动',18:'高速移动'})[i];$('list').append(t)}
   act.push(button('list','<small>'+String(i+1).padStart(2,'0')+'</small><i style="background:'+(tones[i]|| (i<8?'#1b9a98':i<14?'#ed7c3e':i<18?'#829ea9':'#4382ea'))+'"></i>'+(i<6?names[i]+' · ':'')+v,()=>{idx=i;if(i<6)h.value=String(i);update(true)}))
 })
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));stage.prepend(renderer.domElement)
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,12),V=T.Vector3
 const key=new T.DirectionalLight(0xfff4ea,2.04);key.position.set(-2,4,3)
 const rim=new T.DirectionalLight(0xdbe8ff,1.03);rim.position.set(1,1,-2)
 scene.add(key,rim,new T.HemisphereLight(0xfffafe,0xd2dfeb,1.6))
 const grid=new T.GridHelper(20,100,0xa0b9c8,0xb0c4d1);grid.material.transparent=true;grid.material.opacity=.21;scene.add(grid)
 const cn=document.createElement('canvas');cn.width=cn.height=128;const ctx=cn.getContext('2d'),grad=ctx.createRadialGradient(64,64,1,64,64,64)
 grad.addColorStop(0,'#12334570');grad.addColorStop(1,'#12334500');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const shadow=new T.Mesh(new T.PlaneGeometry(.88,.43),new T.MeshBasicMaterial({map:new T.CanvasTexture(cn),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.0005;scene.add(shadow)
 const rig=createVinyl(T,0,{light:true});scene.add(rig.root)
 const ball=new T.Mesh(new T.SphereGeometry(.024,24,16),new T.MeshStandardMaterial({color:0xdafe35,roughness:.76}));scene.add(ball)
 const cameras=[[.26,.11],[0,0],[-Math.PI*.5,0],[Math.PI,0],[0,0],[0,.01]]
 ;['斜前','正面','侧面','背面','握拍手','沿柄轴'].forEach((v,i)=>views.push(button('views',v,()=>setView(i))))
 function setView(i){view=i;[yaw,pitch]=cameras[i];zoom=1;views.forEach((b,n)=>b.classList.toggle('on',n===i));paint()}
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 function paint(){
   const k=+c.value,hero=+h.value,guest=+g.value,mentor=idx===6||idx===7,id=mentor?guest:hero
   const t=mentor?.05+1.2*elapsed:idx===8?elapsed*1.5:elapsed
   const opt=idx<6?{fusion:hero,guest,united:level.value==='1',weight:1}:mentor?{mentor:idx===6?'windup':'cross',age:elapsed}:{defense:idx===8?'wrong':'brace',age:elapsed}
   const run=idx>=14,fast=idx>=10&&idx<14
   const p=run&&!base?sampleRun(T,id,direction(),idx>=18,elapsed/duration):vinylPose(T,id,k,run?elapsed/duration*vinylClips(id)[k].duration:t)
   if(!base&&!run){if(fast)vinylFast(T,p,id,k,t,1);else vinylUpper(T,p,id,k,t,opt)}
   rig.root.children[0].userData.apply(p)
   ball.visible=hit!=null&&!!p.ball
   if(ball.visible)ball.position.fromArray(p.ball)
   const close=view>=4,aspect=stage.clientWidth/stage.clientHeight
   const half=(close?.111:Math.max(.56,.69/aspect))/zoom
   const target=close?rig.racket.position.clone():new V(0,.403,0)
   let radial=new V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
   cam.up.set(0,1,0)
   if(close){
     if(view===5){radial.applyAxisAngle(new V(1,0,0),-Math.PI/2);cam.up.set(0,0,-1)}
     radial.applyQuaternion(rig.racket.quaternion);cam.up.applyQuaternion(rig.racket.quaternion)
   }
   cam.near=close?1.894:.01;cam.left=-half*aspect;cam.right=half*aspect;cam.top=half;cam.bottom=-half
   cam.position.copy(target).addScaledVector(radial,2);cam.lookAt(target);cam.updateProjectionMatrix()
   grid.visible=shadow.visible=!close
   renderer.render(scene,cam)
   track.value=Math.round(elapsed/duration*10000)
   $('clock').textContent=elapsed.toFixed(3)+' / '+duration.toFixed(3)+' s　·　'+Math.round(elapsed*60)+' 帧'
   $('cue').textContent=hit==null?(run?'完整步态周期　·　原地演示':'非击球动作　·　无触球'):('样片触球 '+hit.toFixed(3)+' s　·　'+(Math.abs(elapsed-hit)<.0001?'触球':elapsed<hit?'引拍':'随挥'))
   $('tag').textContent=(base?'基础动作':idx<6?level.selectedOptions[0].text:mentor?'导师单人展示':run?(idx>=18?'高速移动':'常速移动'):fast?'高速动作':'防守动作')+'　/　'+names[id]
 }
 function update(reset){
   const hero=+h.value
   if(+g.value===hero)g.value=String((hero+1)%6)
   Array.from(g.options).forEach((v,i)=>v.disabled=i===hero)
   const old=+c.value,ids=idx<6?meta.map((v,i)=>v.hit!==null&&i!==14?i:0).filter(Boolean):[[6],[7],[20,21],[29,39],[26],[27],[20],[21],[2],[3],[4],[5],[2],[3],[4],[5]][idx-6]
   c.replaceChildren();for(const i of ids)c.add(new Option(String(i).padStart(2,'0')+' '+meta[i].name,i))
   if(ids.includes(old))c.value=String(old)
   c.disabled=ids.length===1;level.disabled=idx>=6;g.disabled=idx>=8
   const mentor=idx===6||idx===7
   rig.change(mentor?+g.value:hero)
   duration=idx>=14?runDuration(direction(),idx>=18):idx<6||idx>=10?meta[+c.value].duration:idx===8?.42:idx===9?.43:.4
   hit=idx<6||idx===10||idx===11?meta[+c.value].hit:null
   if(reset)elapsed=0
   $('hit').disabled=hit==null;$('pin').hidden=hit==null;$('pin').style.left=100*hit/duration+'%'
   $('title').textContent=names[mentor?+g.value:hero]+' · '+titles[idx];$('note').textContent=notes[idx]
   act.forEach((b,i)=>b.classList.toggle('on',i===idx));paint()
 }
 function play(v){playing=v;$('toggle').textContent=playing?'暂停':'播放';last=performance.now()}
 function seek(v){play(false);elapsed=clamp(v,0,duration);paint()}
 const step=n=>seek(elapsed+n/60)
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
 $('toggle').onclick=()=>{if(elapsed>=duration)elapsed=0;play(!playing)}
 $('loop').onclick=()=>{$('loop').classList.toggle('on',loop=!loop)}
 $('base').onclick=()=>{base=!base;$('base').classList.toggle('on',base);$('base').textContent=base?'返回新动作':'对照基础动作';paint()}
 $('reset').onclick=()=>seek(0);$('hit').onclick=()=>seek(hit)
 track.oninput=()=>seek(+track.value/10000*duration)
 h.onchange=()=>{if(idx<6)idx=+h.value;update(true)};g.onchange=()=>update(false);c.onchange=()=>update(true);level.onchange=paint
 window.addEventListener('keydown',e=>{if(e.target.tagName==='SELECT'||e.target===track)return
 if(e.code==='Space'||e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(e.code==='Space')$('toggle').click();else step(e.key==='ArrowLeft'?-1:1)}})
 const can=renderer.domElement;let drag
 can.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,pitch];can.setPointerCapture(e.pointerId)}
 can.onpointermove=e=>{if(!drag)return;yaw=drag[2]-(e.clientX-drag[0])*.011;pitch=clamp(drag[3]+(e.clientY-drag[1])*.009,-1.45,1.45);paint()}
 can.onlostpointercapture=()=>drag=null
 can.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.45,4);paint()}
 function size(){renderer.setSize(stage.clientWidth,stage.clientHeight,false);paint()}
 update(true);size();setView(0);new ResizeObserver(size).observe(stage)
 function animate(now){
   if(playing){elapsed+=Math.min(.1,Math.max(0,now-last)*.001)*+ $('speed').value
     if(elapsed>=duration){if(loop)elapsed%=duration;else{elapsed=duration;play(false)}}
     paint()
   }
   last=now;requestAnimationFrame(animate)
 }
 requestAnimationFrame(animate)
}
const script=buildSync({stdin:{resolveDir:root,contents:"import * as T from 'three';import {vinylPose,vinylClips,vinylUpper,createVinyl} from './src/present/Vinyl42.mjs';import {vinylFast} from './src/present/VinylFast.mjs';import {sampleRun,runDuration} from './src/present/VinylRun.mjs';("+main.toString()+")()"},bundle:true,minify:true,write:false,legalComments:'inline',target:'es2020'}).outputFiles[0].text
mkdirSync(dir,{recursive:true})
const target=resolve(dir,'新动作查看器.html')
writeFileSync(target,html+'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></html>')
console.log(target)
if(process.argv.includes('--test')){
 const {chromium}=await import('playwright'),{default:assert}=await import('node:assert/strict')
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']})
 try{
   const p=await browser.newPage({viewport:{width:1280,height:800},offline:true}),errors=[],external=[]
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
   p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))external.push(r.url())})
   await p.goto(pathToFileURL(target).href)
   if(errors.length)throw Error(errors.join(' '))
   await p.click('#reset')
   const results=await p.evaluate(()=>{
     const q=s=>document.querySelector(s),tap=s=>q(s).click(),text=s=>q(s).textContent
     const out=[],can=q('canvas'),gl=can.getContext('webgl2')||can.getContext('webgl')
     const change=(s,v)=>{q(s).value=''+v;q(s).dispatchEvent(new Event('change'))}
     const inspect=()=>{
       let buf=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
       gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buf)
       let solid=0
       for(let i=3;i<buf.length;i+=40)if(buf[i]>220)solid++
       if(solid<50)throw Error('empty frame '+text('#title')+' '+solid)
       return solid
     }
     for(const b of document.querySelectorAll('#list button')){
       b.click();tap('#next');if(!text('#clock').startsWith('0.017'))throw Error('step')
       tap('#prev');if(!text('#clock').startsWith('0.000'))throw Error('back')
       if(!q('#hit').disabled){tap('#hit');if(!text('#cue').endsWith('触球'))throw Error('contact')}
       q('#track').value=3100;q('#track').dispatchEvent(new Event('input'))
       tap('#base');tap('#base')
       out.push([text('#title'),text('#clock'),inspect()])
     }
     tap('#list button');change('#hero',5);change('#guest',4);change('#level',0);change('#clip',27);tap('#hit')
     if(!text('#clock').startsWith('0.120')||!text('#title').startsWith('星璃'))throw Error('hero/clip')
     for(const b of document.querySelectorAll('#views button')){b.click();out.push([b.textContent,inspect()])}
     tap('#views button');change('#clip',6);change('#hero',2);tap('#hit');tap('#next');tap('#next');tap('#next')
     return out
   })
   assert.equal(results.length,28)
   await p.screenshot({path:resolve(dir,'assist','viewer.png')})
   await p.setViewportSize({width:390,height:844})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
   await p.click('#reset');await p.selectOption('#speed','1');await p.click('#loop');await p.click('#toggle')
   await p.waitForFunction(()=>document.getElementById('toggle').textContent==='播放',null,{timeout:8000})
   assert.ok((await p.textContent('#clock')).startsWith('0.530'))
   assert.deepEqual(external,[]);assert.deepEqual(errors,[])
   writeFileSync(resolve(dir,'assist','viewer-test.json'),JSON.stringify({external,errors,results},null,2));console.log('offline checks OK')
 }finally{await browser.close()}
}
