// Runs before the unchanged distribution bundle. Only reads draw calls,
// frame timing and public room packets, and steers one synthetic pointer.
export function instrument({index,hero,light,short}) {
  const qa=window.trial={
    index,hero,light,first:0,entered:0,frames:[],samples:[],seen:new Set(),
    moved:0,inputs:0,pointers:0,missedPointer:0,codes:[],shots:[],gl:null,
    buffer:[],lastFrame:-1,serverFrames:0,measure:true,art:false,latest:null
  };
  const now=performance.now.bind(performance);
  qa.coldLinks=[];
  const nativeRAF=window.requestAnimationFrame.bind(window);
  const nativeListener=EventTarget.prototype.addEventListener;
  qa.idle=[];qa.menus=[];
  const idle=window.requestIdleCallback.bind(window);
  window.requestIdleCallback=(cb,opts)=>idle(deadline=>{
    const record={at:now(),calls:0,depthCalls:0,tris:0,depthTris:0,bones:0,links:0,compile:0,reflect:0,timeout:deadline.didTimeout,available:deadline.timeRemaining()};
    current=record;
    try{return cb(deadline);}
    finally{record.cpu=now()-record.at;qa.idle.push(record);current=null;}
  },opts);
  const set=new Set();
  let target=null, nextShot=0, current=null, pressed=false, lastRAF=0, frameBuffer=null;
  EventTarget.prototype.addEventListener=function(name,fn,opts){
    if(name==='pointerdown' && this instanceof HTMLCanvasElement)target=this;
    return nativeListener.call(this,name,fn,opts);
  };
  // A fresh browser context at an ephemeral origin. The guest fixture is
  // deliberately read-only, and only supplied when the key does not exist.
  if(hero>0){
    const original=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){
      const stored=original.call(this,key);
      if(stored!==null)return stored;
      if(key==='tennis.island-tour.1')return JSON.stringify({cleared:[10,10]});
      if(key==='tennis.selectedHero.v1')return String(hero);
      return null;
    };
  }
  const {prototype:ctx}=CanvasRenderingContext2D;
  const stroke=ctx.stroke;
  ctx.stroke=function(...args){
    if(current&&this.lineWidth===3&&String(this.strokeStyle).includes('214, 248, 255'))current.baseAlpha=this.globalAlpha;
    if(current&&this.lineWidth===7&&String(this.strokeStyle)==='#7ffff0')current.directionAlpha=this.globalAlpha;
    return stroke.apply(this,args);
  };
  const oldText=ctx.fillText;
  ctx.fillText=function(...args){
    if(!qa.latest){
      if(this.canvas.width>=640)qa.seen.add(String(args[0]));
    }else if(current){
      const label=String(args[0]);
      if(/我方必杀|对方必杀|双星合拍/.test(label))current.banner=label;
      if(label===qa.latest.ball?.special)current.title=label;
    }
    return oldText.apply(this,args);
  };
  const oldImage=ctx.drawImage;
  ctx.drawImage=function(...args){
    if(!light && current && args.length===9 && [415,373.5,394,354.6].some(d=>Math.abs(d-args[7])<.001)
       && args[7]===args[8] && args[3]===args[4] && args[5]===-args[7]*.5){
      const m=this.getTransform();
      current.aspect=Math.hypot(m.a,m.b)/Math.hypot(m.c,m.d);
      current.span=args[7];
      current.source=[args[1],args[2],args[3]];
      current.faceAt=now()-current.at;
    }
    return oldImage.apply(this,args);
  };
  const oldContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    const gl=oldContext.call(this,kind,...args);
    if(!gl||!/^webgl/.test(kind)||set.has(gl))return gl;
    set.add(gl);
    const ext=gl.getExtension('WEBGL_debug_renderer_info');
    qa.gl={kind,khr:!!gl.getExtension('KHR_parallel_shader_compile'),renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'private',
      samples:gl.getParameter(gl.SAMPLES),isolated:crossOriginIsolated};
    if(light)return gl;
    for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      if(!gl[name])continue;
      const invoke=gl[name].bind(gl);
      gl[name]=(...a)=>{
        const r=current;
        if(!r)return invoke(...a);
        if(!r.calls)r.firstDraw=now()-r.at;
        const n=name.startsWith('drawElements')?a[1]:a[2];
        if(a[0]===gl.TRIANGLES){
          const count=n/3*(name.endsWith('Instanced')?a.at(-1):1);
          if(frameBuffer)r.depthTris+=count;
          else r.tris+=count;
        }
        r.calls++;
        if(frameBuffer)r.depthCalls++;
        const out=invoke(...a);
        r.lastDraw=now()-r.at;
        return out;
      };
    }
    const bind=gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer=(kind,fb)=>{if(kind===gl.FRAMEBUFFER||kind===gl.DRAW_FRAMEBUFFER)frameBuffer=fb;return bind(kind,fb);};
    const push=gl.texSubImage2D.bind(gl);
    gl.texSubImage2D=(...a)=>{
      if(current && a[7]===gl.FLOAT && a[8] instanceof Float32Array && a[4]===a[5] && [4,8,12].includes(a[4]))current.bones++;
      return push(...a);
    };
    for(const name of ['getProgramParameter','getProgramInfoLog','getShaderInfoLog','linkProgram']){
      const invoke=gl[name].bind(gl);
      gl[name]=(...a)=>{
        if(!current)return invoke(...a);
        const t=now(),res=invoke(...a);
        current.compile+=now()-t;
        if(name==='linkProgram'){
          current.links++;
          if(qa.latest){
            const vertex=gl.getAttachedShaders(a[0])?.find(sh=>gl.getShaderParameter(sh,gl.SHADER_TYPE)===gl.VERTEX_SHADER);
            if(vertex)qa.coldLinks.push(gl.getShaderSource(vertex).match(/^#define (?:SHADER_TYPE|USE_SKINNING|USE_INSTANCING|DOUBLE_SIDED|FLIP_SIDED|USE_SHADOWMAP|USE_COLOR|USE_MAP).*$/gm));
          }
        }
        if(name==='getProgramInfoLog')current.reflect=(current.reflect||0)+1;
        return res;
      };
    }
    return gl;
  };
  function drive(q){
    const canvas=target;
    if(!canvas){qa.missedPointer++;return;}
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(rect.width/900,rect.height/1600);
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2+475*scale;
    const send=(op,dx=0,dy=0)=>{
      const e=new PointerEvent(op,{pointerId:81,isPrimary:true,pointerType:'touch',button:0,buttons:1,bubbles:true,cancelable:true,clientX:x+dx*scale,clientY:y+dy*scale});
      canvas.dispatchEvent(e);
    };
    if(!pressed){pressed=true;send('pointerdown');}
    const b=q.ball;
    // Independent QA control for short points. Score, physics, timing and
    // server state are unchanged. The receiver simply steers the wrong way.
    const miss=short&&!b.to&&q.turns>=2+(q.round%3);
    const dx=(b.to?0:miss?(b.tx>0?-5:5):b.tx)-q.x;
    const dz=(b.to?9:miss?(b.tz>7?2:13):b.tz)-q.z;
    if(!Number.isFinite(dx+dz))return;
    const gain=93/Math.max(.66,Math.hypot(dx,dz));
    send('pointermove',dx*gain,dz*gain);
    qa.pointers++;
  }
  const NativeSocket=window.WebSocket;
  window.WebSocket=class extends NativeSocket {
    constructor(...args){
      super(...args);
      this.addEventListener('message',e=>{
        let q;try{q=JSON.parse(e.data)}catch{return;}
        if(q.code&&!qa.codes.includes(q.code))qa.codes.push(q.code);
        if(q.msg)qa.message=q.msg;
        if(!Number.isInteger(q.frame)||!q.ball)return;
        if(!qa.first)qa.first=now();
        qa.latest=q;
        qa.serverFrames++;
        if(q.frame<=qa.lastFrame)return;
        qa.lastFrame=q.frame;
        if(q.phase==='live'&&!qa.entered)qa.entered=now();
        if(q.phase==='live'&&!q.done){
          queueMicrotask(()=>drive(q));
        }
        if(qa.measure)qa.samples.push([q.frame,q.phase,q.hero,q.rival,q.score.join('-'),q.turns,q.ball.to,q.x,q.z,q.ball.x,q.ball.z]);
      });
    }
    send(content){
      try{
        const msg=JSON.parse(content);
        if(msg.op==='input'){qa.inputs++;if(msg.move?.some(Boolean))qa.moved++;}
      }catch{}
      return super.send(content);
    }
  };
  const requested=new Set();
  qa.requested=requested;
  function capture(row){
    if(!qa.art||now()<nextShot)return;
    const id=row.banner?(row.banner.includes('我方')?'own':row.banner.includes('对方')?'other':'pair'):row.finisher>=0&&!row.banner&&row.age>.12?'skill':row.turn>=3&&!row.special?'rally':'';
    if(!id||requested.has(id)||row.phase!=='live')return;
    if(row.banner&&row.ratio!=null&&(row.ratio<.17||row.ratio>.62))return;
    requested.add(id);
    nextShot=now()+520;
    const item={id,at:now(),frame:row.frame,special:row.special,banner:row.banner,ratio:row.ratio,hero:row.hero,turn:row.turn};
    qa.shots.push(item);
    window.saveTrialFrame(item).catch(()=>{});
  }
  window.requestAnimationFrame=cb=>nativeRAF(function(ts){
    const q=qa.latest;
    if(!q){const n=now();try{return cb.call(this,ts);}finally{qa.menus.push([n,now()-n]);}}
    if(!qa.measure&&!qa.art)return cb.call(this,ts);
    if(lastRAF===ts)return cb.call(this,ts);
    lastRAF=ts;
    const p=q.ball,f=q.focus;
    const row=current={
      at:now(),ts,gameTime:q.time,phase:q.done?"end":q.phase,frame:q.frame,score:q.score.join('-'),hero:q.hero,turn:q.turns,
      round:q.round,age:p.age,hit:q.hitstop,finisher:p.finisher,combo:p.combo,special:p.special,element:p.element,
      owner:f?.who,character:f?.id,ratio:f?.banner?f.elapsed/f.banner:null,
      cut:!!p.cutIn,ult:!!f?.ult,ready:q.phase==='ready',to:p.to,visible:document.visibilityState,
      calls:0,tris:0,depthCalls:0,depthTris:0,bones:0,links:0,compile:0
    };
    try{return cb.call(this,ts);}
    finally{
      row.cpu=now()-row.at;
      current=null;
      if(qa.measure)qa.frames.push(row);
      if(qa.art)capture(row);
    }
  });
}
