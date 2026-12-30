import { upperPose } from './VinylSwing.mjs';
/* Vinyl 42 • shared head shell, replaceable hair + procedural expression ink.
   Meshes in metres; design coordinates in mm. +Z forward, +Y upward. */
function makeHead(T,id,court) {
  const root = new T.Group(), V=T.Vector3, pi=Math.PI, tau=2*pi, sin=Math.sin, cos=Math.cos;
  root.name='Head_'+id;
  const skin=SKIN[id], hair=['#e91129','#241b22','#79baff','#19c94a','#820dc2','#ffbd06'][id];
  const cache={};
  function mtl(color,rough=.59,metal=0) {
    const key=color+':'+rough+':'+metal;
    if(!cache[key]) {
      cache[key]=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal});
      cache[key].name='H'+id+'_'+color;
    }
    return cache[key];
  }
  const gold=mtl('#ffc31a',.32,.24),locks=mtl(hair,.48), white=mtl('#fffafe'), plum=mtl('#39094e'), ear=mtl(skin);
  function add(name,g,m) {
    let o=new T.Mesh(g,typeof m==='string'?mtl(m):m);
    o.name=name; root.add(o);return o;
  }
  function oval(name,x,y,z,a,b,c,m,n=20,h=14) {
    let g=new T.SphereGeometry(1,n,h);
    g.scale(a/1000,b/1000,c/1000);
    let o=add(name,g,m);o.position.set(x/1000,y/1000,z/1000);return o;
  }
  function grid(name,nu,nv,sample,m,wrap=true) {
    let p=[],idx=[],uv=[],stride=nu+(wrap?0:1);
    for(let j=0;j<=nv;j++)for(let i=0;i<stride;i++){
      let u=i/nu,v=j/nv,[x,y,z,a=u,b=v]=sample(u,v,j,i);
      p.push(x*.001,y*.001,z*.001);uv.push(a,b);
      if(j<nv&&i<nu){
        let f=j*stride+i,g=j*stride+(i+1)%stride;
        idx.push(f,g,f+stride,g,g+stride,f+stride);
      }
    }
    let geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geom.setIndex(idx);geom.computeVertexNormals();return add(name,geom,m);
  }
  function signPow(t,k){return Math.sign(t)*Math.pow(Math.abs(t),k)}
  // Keep the original design coordinates and UVs. In the match view a
  // face occupies a fraction of the preview size, even on a high-DPI phone.
  const scale = court ? 0.5 : 1;
  const cv=document.createElement('canvas');cv.width=cv.height=320*scale;
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.name='Face_'+id;
  const faceM=new T.MeshStandardMaterial({map:tex,roughness:.75});faceM.name='FaceInk_'+id;
  const skull=[[-152,.1,.1,11],[-150,28,34,11],[-146,49,56,11],[-139,69,76,10],[-128,87,96,8],[-114,101,108,6],[-95,111,117,4],[-72,116,122,2],[-38,119,125,0],[-8,119,126,-2],[25,115,122,-2],[52,105,115,-2],[84,84,95,-3],[110,50,53,-4],[119,.1,.1,-4]];
  grid('Face',40,skull.length-1,(u,v,j)=>{
    let [y,rx,rz,z]=skull[j],t=u*tau,x=rx*signPow(sin(t),.84),f=cos(t);
    // Behind the ears, pull UVs outward before moving off the canvas.
    let k=Math.min(1,Math.max(0,-f*5));
    return [x,y,z+rz*signPow(f,.84),.5+(x*(1-k)+Math.sign(x)*156*k)/320,f>-.42?.5+y/320:.999];
  },faceM);
  for(let side of [-1,1]){
    let s=side>0?'L':'R';
    oval('Ear_'+s,side*119,-78,7,26,33,20,ear).rotation.z=-.32*side;
    if(id===1||id===4)oval('Stud_'+s,side*108,-110,13,15,15,14,id===1?gold:mtl('#deccef',.28,.42));
    if(id===3) {
      let h=new T.Shape();for(let i=0;i<10;i++){
        let a=tau*i/10,r=i%2?13:22;h[i?'lineTo':'moveTo'](sin(a)*r,cos(a)*r)
      }h.closePath();
      let g=new T.ExtrudeGeometry(h,{depth:6,bevelSize:3,bevelThickness:4,bevelSegments:3});
      g.scale(.001,.001,.001); g.center();
      let o=add('Star_'+s,g,gold);o.position.set(side*.113,-.111,.016);o.rotation.z=side*.14;
    }
    if(id===5) {
      let o=add('Hoop_'+s,new T.TorusGeometry(.019,.007,10,28),gold);
      o.position.set(side*.114,-.108,.015);o.rotation.y=side*.52;o.scale.y=1.3;
    }
  }
  function cap(name,m,top,width,depth,hline,back=0) {
    // Ring radius is a function of elevation, not distance from the
    // hairline. The low nape therefore wraps under the skull.
    grid(name,48,21,(u,v,j)=>{
      let a=tau*u,k=cos(a),b=hline(k),t=Math.max(0,(j-3)/18)*1.569;
      let y=b+(top-b)*sin(t)+(j===0?12:j===1?3:j===2?.4:0);
      let r=y<0?1:Math.sqrt(Math.max(.000001,1-Math.max(0,(y-31)/(top-31))**2));
      if(y<0) r=Math.sqrt(Math.max(.000001,1-(-y/165)**3.2));
      r*=[.76,.915,.98,1][j]||1;
      return [width*r*signPow(sin(a),.89),y,depth*r*signPow(k,.89)+back];
    },m);
  }
  function band(name,m,w,d,bottom,height) {
    const loop=[[-13,7],[-9,2],[-5,.2],[-2,1],[0,5],[.8,height*.5],[0,height-5],[-2,height-1],[-5,height],[-11,height-2],[-15,height-8],[-13,7]];
    grid(name,44,loop.length-1,(u,v,j)=>{
      let t=tau*u,f=cos(t),[r,y]=loop[j];
      return [(w+r)*signPow(sin(t),.93),bottom(f)+y,(d+r)*signPow(f,.93)-5]
    },m);
  }
  // Swept, tapered hair tufts. Interior ring orientation follows the curve.
  function tuft(name,pts,radii,m,aspect=1) {
    let path=new T.CatmullRomCurve3(pts.map(p=>new V(...p))),rows=[];
    // shorten the final point slightly so the tufts end in a soft bevel
    radii[radii.length-2]+=3;
    for(let j=0;j<=20;j++){
      let t=(j<19?j/20:j===19?.962:1),p=path.getPoint(t),q=path.getTangent(t),x=new V().crossVectors(q,new V(0,0,1)).normalize(),z=new V().crossVectors(x,q).normalize();
      let n=t*(radii.length-1),i=Math.min(Math.floor(n),radii.length-2),f=n-i;
      let r=radii[i]*(1-f)+radii[i+1]*f;if(j===19)r=Math.max(r,5.5);
      rows.push([p,x.multiplyScalar(r),z.multiplyScalar(r*aspect)])
    }
    grid(name,18,20,(u,v,j)=>{
      let [p,x,z]=rows[j];return p.clone().addScaledVector(x,sin(u*tau)).addScaledVector(z,cos(u*tau)).toArray()
    },m)
  }
  if(id===0||id===5) {
    cap('HairCap',locks,id===0?133:161,132,143,k=>-43+51*k-26*(1-Math.max(0,k)),-7);
    band('Headband',white,139,149,k=>-34+49*k, id===0?47:57);
    if(id===0) {
      tuft('Flare_Main',[[22,47,6],[42,88,8],[22,130,-8],[-12,153,-20],[-42,171,-32]],[21,61,64,57,44,32,18,7,.4],locks,1.62);
      tuft('Flare_Left',[[-26,57,29],[-52,100,27],[-90,134,16],[-116,148,0]],[40,63,57,46,31,13,.3],locks,1.52);
      tuft('Flare_Side',[[-66,30,13],[-100,68,18],[-134,82,6],[-165,91,1]],[39,50,47,36,24,11,.4],locks,1.7);
      tuft('Flare_Low',[[-75,-1,-18],[-118,12,-24],[-150,15,-29],[-183,14,-31]],[30,41,39,31,18,8,.3],locks,1.65);
      tuft('Flare_Right',[[78,31,-24],[109,42,-18],[131,64,-21],[144,82,-26]],[34,45,41,32,21,11,.4],locks,1.71);
    } else {
      oval('Pony_A',134,54,-86,66,70,69,locks);
      oval('Pony_B',158,-45,-95,48,49,48,locks);
      oval('Pony_C',160,-117,-101,33,33,33,locks);
    }
  }
  if(id===1||id===3||id===4){
    let cut=k=>k<0?-69+56*k:-69+106*Math.min(1,k/.59)**1.15;

    cap('HairShell',id===4?plum:locks,id===3?137:145,137,143,cut,-5);
    if(id===1){
      const points=[[54,6],[74,54],[55,54],[92,105],[108,93],[98,73],[114,69]];
      let shape=new T.Shape();
      points.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](x,y));shape.closePath();
      let g=new T.ExtrudeGeometry(shape,{depth:4,bevelThickness:1.6,bevelSize:1.5,bevelSegments:2});
      let a=g.attributes.position;
      for(let i=0;i<a.count;i++){
        let x=a.getX(i),y=a.getY(i),z=a.getZ(i),phi=Math.asin(Math.min(x/137,.99));
        let q=Math.max(0,(y-31)/114),r=Math.sqrt(1-q*q);
        phi+=(1-r)*.38;
        a.setXYZ(i,(137*r+z+2)*signPow(sin(phi),.89)/1000,y/1000,((143*r+z+2)*signPow(cos(phi),.89)-5)/1000)
      }
      a.needsUpdate=true;g.computeVertexNormals();add('Lightning',g,'#ffd306');
    }
    if(id===3)for(let d of [-1,1])oval('Bun_'+(d>0?'L':'R'),d*116,87,-60,76,76,76,locks,28,18);
  }
  if(id===2) {
    // Single continuous bell bob. Rolled edge returns inside the 
    // hairline at the front and along the exposed lower rim.
    const profile=[[-145,163],[-133,172],[-96,171],[-42,166],[21,156],[51,149],[79,139],[104,124],[127,105],[144,84],[157,59],[165,36],[169,3],[169.1,.15]];
    function radius(y){
      for(let i=1;i<profile.length;i++){
        let [a,r]=profile[i-1],[b,s]=profile[i];if(y<=b)return r+(s-r)*(y-a)/(b-a)
      }return .15
    }
    let angles=[0,.16,.32,.48,.60,.66,.675,.68,.686,.692,.698,.704,.71,.73,.77,.86,1.0,1.14,1.28,1.42,1.56,1.70,1.84,1.98,2.12,2.26,2.4,2.54,2.68,2.82,2.96,pi];
    angles.push(...angles.slice(1,-1).reverse().map(a=>tau-a));
    const edges=[[.04,53],[.53,45],[.81,30],[.88,16],[.967,6],[.992,2],[1,0],[1.012,0],[1.02,1],[1.025,4],[1.028,8]];
    grid('Bob',angles.length,edges.length+20,(u,v,j,i)=>{
      let t=angles[i],k=cos(t),l=Math.min(t,tau-t),y0=l<.68?27:l<.71?26-161*(l-.68)/.03:-121-18*k;
      let [scale,dy]=edges[j]||[1.028,8+(169.05-y0-8)*sin((j-edges.length+1)/21*pi/2)];
      let y=y0+dy,rx=radius(y)*scale;
      let f=Math.min(1,Math.max(0,(30-y)/58)),z=rx*k-10-Math.max(0,k)*f*52;
      return [rx*sin(t),y,z]
    },locks);
    band('VisorBand','#0461ee',163,172,k=>35+13*k,36);
    const loop=[[-.05,3],[0,0],[.94,0],[1,.9],[1.03,3.3],[1,6],[.92,8],[0,11],[-.05,3]];
    grid('Visor',34,loop.length-1,(u,v,j)=>{
      let t=2*u-1,[r,w]=loop[j],d=1-t*t;
      return [t*(126+15*r),6+d*(39-43*r)+w,97+46*d+70*r*d]
    },mtl('#24d6fa',.33),false);
  }
  if(id===4) {
    tuft('Quiff_Back',[[47,55,-52],[46,103,-60],[21,113,-65],[-61,101,-78],[-112,137,-76]],[39,72,74,71,64,50,42,26,13,.2],locks,1.45);
    tuft('Quiff_Wave',[[-71,38,-65],[-58,85,-90],[-1,72,-98],[69,53,-100],[133,81,-75]],[12,44,60,62,60,60,50,38,19,.2],locks,1.18);
    tuft('Quiff_Side',[[52,68,2],[98,79,9],[127,53,6],[140,14,0],[145,-8,-9]],[46,55,52,40,28,14,.2],locks,1.65);
    tuft('Quiff_Sweep',[[67,37,57],[36,110,70],[-24,102,80],[-105,38,74],[-160,37,69],[-182,72,66]],[17,44,61,63,64,63,62,59,56,51,46,34,19,9,.2],locks,1.36);
    tuft('Quiff_Tip',[[-55,61,85],[-99,16,90],[-128,-4,90],[-158,0,85]],[14,32,33,28,20,11,.2],locks,1.11);
    const glass=document.createElement('canvas');glass.width=256;glass.height=96;
    const ctx=glass.getContext('2d'),gg=ctx.createLinearGradient(0,0,256,35);
    gg.addColorStop(0,'#470570');gg.addColorStop(.5,'#990dea');gg.addColorStop(1,'#510889');
    ctx.fillStyle=gg;ctx.fillRect(0,0,256,96);ctx.fillStyle='#db8eff60';
    for(let i of [61,73]){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+(i===61?4:20),0);ctx.lineTo(i-42+(i===61?4:20),96);ctx.lineTo(i-42,96);ctx.fill()}
    let glassMap=new T.CanvasTexture(glass);glassMap.colorSpace=T.SRGBColorSpace;
    const shade=new T.MeshStandardMaterial({map:glassMap,roughness:.29,metalness:.13});shade.name='TintedLens';
    const loop=[[-4,.22],[0,.04],[4,0],[6,.08],[6,.92],[4,1],[0,.98],[-4,.76],[-4,.22]];
    grid('Shades',46,loop.length-1,(u,v,j)=>{
      let d=(u-.5)*2,f=Math.abs(d),[z,k]=loop[j],w=68-Math.max(0,1-f*4)*14-22*f**9;
      return [d*(110+k*10),-11-w*(1-k),140+z-78*f*f,u,k];
    },shade,false);
    for(let d of [-1,1]){
      oval('Frame_'+(d>0?'L':'R'),d*119,-23,26,7,11,64,shade);
    }
  }
  const c=cv.getContext('2d'),ink='#30151b';
  const shadeBrow=['#21171d','#241920','#138cdf','#0ca14b','#4a106e','#281a20'][id];
  function path(d,fill,stroke,w=1){
    let p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p)}
    return p
  }
  function oval2(x,y,rx,ry,fill){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=fill;c.fill()
  }
  function grad(x,y,X,Y,colors){
    let g=c.createLinearGradient(x,y,X,Y);colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));return g;
  }
  const irisColors=[
    ['#1c0d10','#2c1614','#54220c','#873c13','#af6225'],
    ['#230f14','#52200b','#a3470c','#ec8d16','#ffe07b'],
    ['#102355','#043a98','#007ed8','#10dbff','#bffeff'],
    ['#112d36','#034931','#008d53','#38e894','#e1ff8e'],
    ['#33064c','#590e93','#9617ce','#c257ff','#ffbaf7'],
    ['#250f0b','#55220b','#92410f','#e59219','#ffdd68']
  ][id];
  function glow(x,y,w,h,color,alpha=1){
    c.save();c.translate(x,y);c.scale(w,h);
    let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,color+'00');
    c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  function drawIris(side,dx,dy,focus) {
    const r=[14,16,17,19,16,18][id],h=[21,23,24,27,24,24][id];
    c.save();c.translate([39,42,42,45,41,43][id]+dx,[66,66,66,65,66,66][id]+dy);c.scale(focus,focus);
    oval2(0,0,r+1,h+1,irisColors[0]);
    oval2(0,0,r,h,grad(0,-h,0,h,irisColors));
    let light=side*10;
    glow(light,8,10,13,id===3?'#bcff4c':id===2?'#6171ff':'#ffbf36',id===0?.2:.48);
    let rx=id===0?7:r*.51;
    oval2(0,-4,rx,h*.57,grad(0,-10,0,14,['#180f1a','#1b0d1b',irisColors[1]]));
    glow(0,h*.73,r*.75,h*.25,'#fff5cb',id===0?.09:.32);
    if(id===0)oval2(-side*4,-9,2.1,2.7,'#fff7ec');
    else {
      c.save();c.translate(-side*5,-9);
      glow(0,0,9,10,'#fffafe',.45);
      if(id===3||id===5)path('M0 -8 Q1 -1 6 0 Q1 1 0 8 Q-1 1 -6 0 Q-1 -1 0 -8Z','#fff');
      else oval2(0,0,3.4,4.6,'#fffeff');
      c.restore();oval2(side*7,7,1.55,2,'#fffdfaee')
    }
    c.restore()
  }
  // Half width, aperture, smile lift, corner skew, tooth show, jaw tension, lateral offset.
  // Each column belongs to one player. Blending happens before drawing, never by layering images.
  const lips=[
    [[18,0,-1,0],[16,0,.5,-1],[12,0,-1,0],[12,0,1,0],[17,0,1,-1],[15,0,.7,0]],
    [[30,13,-1,-2,.86,.91],[26,9,7,-7,.76,.18,4],[11,0,-1,0],[19,24,9,0,0],[23,7,6,-7,.72,.15,6],[26,17,9,0,.69]],
    [[31,25,-2,-2,.26,.56],[22,12,1,-5,.8,.86,3],[12,13,-2,-1],[16,23,4,-1,.21],[20,2,3,-4,.55,.3,4],[19,18,0,-2,.34,.32]],
    [[33,30,10,-2,.22],[27,19,11,-6,.46,.1,3],[20,17,6,1,.21],[24,29,10,1,.1],[24,10,9,-8,.66,.12,6],[29,22,8,0,.6]],
    [[19,0,-5,-2],[15,0,-4,-3,0,0,-4],[10,0,-3,0],[11,2,-4,0],[17,0,-2,-3,0,0,5],[13,0,-4,1]],
    [[21,8,6,-2,.72],[19,0,6,-4,0,0,2],[13,0,5,0],[15,14,6,0],[16,0,4,-5,0,0,4],[20,0,7,-1]],
    [[12,22,1,0],[10,17,-1,-1],[8,13,0,0],[10,21,1,0],[10,12,0,-1],[10,20,-1,0]],
    [[13,10,-3,-1,.2],[10,8,-2,-2,0,0,-3],[7,8,0,0],[10,12,-2,1],[14,4,0,-2,0,0,5],[12,11,-3,0]],
    [[25,9,5,-4,.86,.26,3],[24,11,6,-7,.57,.07,5],[15,0,3,-3,0,0,1],[19,19,7,-1],[21,6,5,-7,.63,.08,6],[26,14,8,0,.8]],
    [[22,0,-4,-1],[17,0,2,-4,0,0,4],[10,0,-2,0],[9,3,0,0],[16,0,.5,-2,0,0,6],[16,0,-3,0]],
    [[15,7,-2,0,.22],[15,5,2,-3,.26,0,3],[8,7,0,0],[12,13,3,1],[13,2,-1,-3,0,0,2],[14,6,-2,0,.25]],
    [[34,18,-1,-3,1,1],[21,10,0,-5,.97,.78,4],[16,8,-4,0,.94,.7],[17,10,-4,1,.83,.49],[19,7,0,-4,.96,.76,6],[25,11,-3,0,1,.69]],
    [[22,28,-5,0,.22,.48],[14,20,-4,-2,.13],[9,22,0,0],[15,26,-3,0],[15,15,-3,-1,.22,0,-3],[16,21,-4,0,.16]],
    [[14,5,2,-2,0,0,3],[10,5,1,-1,0,0,6],[10,0,3,0],[9,10,1,0],[15,0,2,-2,0,0,4],[12,6,1,0]],
    [[27,11,7,-5,.76,.29,3],[22,6,7,-8,.68,.15,7],[15,0,5,-3,0,0,3],[19,6,8,-3,.45],[25,9,8,-9,.74,.17,7],[20,4,8,0,.66]]
  ].map(v=>v[id]);
  // Brow tension, lift, asymmetry, aperture, roundness, focus, gaze XY, joy, blush, sweat.
  const performance=[
    [0,0,0,1,0,1,0,0,0,.19,0],
    [.74,0,0,.97,0,1,0,0,.12,.18,0],
    [1,1,0,.81,0,.94,0,-1,0,.35,0],
    [-.04,-4,1,.98,.21,1.05,0,-1,.94,.81,0],
    [-1,3,1,.81,.08,.94,-3,7,-.6,.16,0],
    [-.12,-1,1,.92,.07,1.02,0,0,.74,.59,0],
    [-.23,-4,1,1,.91,.89,0,-2,0,.25,0],
    [-.86,5,-1,.57,.06,1,2,4,-.28,.54,.78],
    [.28,-1,5,.91,.02,1,3,-1,.52,.22,0],
    [.93,3,1,.72,0,.97,-2,2,-.15,.26,0],
    [.14,-3,2,1,.44,.9,9,-7,.06,.23,0],
    [1,4,2,.65,0,.96,0,1,-.34,.44,.38],
    [-.6,-6,-4,1.02,1,.58,-2,-1,-.22,.16,1],
    [-.44,1,-1,.55,.15,1,1,3,.31,.44,.28],
    [.05,-2,6,.83,.02,1,6,-2,.78,.56,0]
  ];
  function expression(m,side){
    let [tension,lift,asym,open,round,focus,px,py,joy,flush,sweat]=performance[m];
    if(m===1){
      open*=[.84,1,.98,1,.9,1][id];asym=[0,5,1,0,4,0][id];
      tension=[.93,.69,.84,.07,.32,.8][id];
    }
    if(m===2){open*=[.97,.95,1.13,1.15,.94,1][id];asym=[0,4,1,3,5,0][id]}
    if(m===3||m===5||m===14){
      if(m===3&&id===2&&side<0||m===14&&id===1&&side>0||m===14&&id===3&&side<0)open=0;
      if(id===3)round+=.17;
      if(id===1||id===4)asym+=2;
    }
    if(m===10){px*=[1,-1,.87,-.85,1,-.74][id];py*=[.56,1,.94,.86,.6,1][id]}
    if(m===12){focus*=[.9,1.03,.95,1.12,1,.88][id];asym*=[1,-1,.5,0,-1,.7][id]}
    if(m===13)open*=[.84,.8,.62,.71,.6,.78][id];
    if(m===4)px*=[.4,1.44,.4,1,-2,-1][id];
    let adjust=side*asym;
    if(id===4)lift+=2*joy;
    return [tension,lift-adjust,Math.min(1.04,open*(1+adjust*.022)),round,focus,px*side,py,joy,flush,sweat]
  }
  const profiles=performance.map((_,m)=>[expression(m,-1),expression(m,1)]);
  function interpolate(A,B,k){return Array.from({length:Math.max(A.length,B.length)},(_,i)=>(A[i]||0)*(1-k)+(B[i]||0)*k)}
  function mouth(data,t){
    let [w,gap,curve,skew,teeth=0,press=0,x=0]=data;
    gap+=(28-gap)*t*.91;
    w+=t*(18-w)*.67;teeth*=1-t*.83;press*=1-t;
    c.save();c.translate(x,[116,114,117,115,115,114][id]);
    glow(0,7,19,9,'#fa542d',.16);
    // Top and bottom rims share corners under all combinations. The pressure
    // coefficient changes a rounded "o" into the firmer clamped shape.
    let y0=-curve-skew,y1=-curve+skew;
    let radius=Math.min(w*.28,gap*.42)*press,edgeX=w-radius;
    function rim(v,bulge=0){
      let mid=gap*(v-.5),ctrl=(4*mid+curve)/3,dy=mid*press;
      return 'M'+(-edgeX-bulge)+' '+(y0+dy)+' C'+(-edgeX*(.62+.14*press))+' '+(ctrl-skew-dy/3)+' '+edgeX*(.62+.14*press)+' '+(ctrl+skew-dy/3)+' '+(edgeX+bulge)+' '+(y1+dy)
    }
    let edge='#4c1921';
    let ctrl=(2*gap+curve)/3,dy=gap*.5*press,bx=edgeX*(.62+.14*press);
    let lower='C'+w+' '+(y1-dy)+' '+w+' '+(y1+dy)+' '+edgeX+' '+(y1+dy)+
      ' C'+bx+' '+(ctrl+skew-dy/3)+' '+(-bx)+' '+(ctrl-skew-dy/3)+' '+(-edgeX)+' '+(y0+dy)+
      ' C'+(-w)+' '+(y0+dy)+' '+(-w)+' '+(y0-dy)+' '+(-edgeX)+' '+(y0-dy)+' Z';
    let mask=rim(0)+lower;
    if(gap>.1){
      c.save();c.clip(new Path2D(mask));
      c.fillStyle=grad(0,-16,0,14,['#340e1b','#741327','#b72240']);c.fillRect(-40,-40,80,80);
      oval2(1,gap*.59,w*.76,gap*.4,grad(0,2,0,17,['#e83c50','#ff9996']));
      if(teeth>0){
        path(rim(teeth,radius)+' L45 -40 L-45 -40Z',grad(0,-8,0,11,['#e6d6cf','#fffef9','#fffefa']));
        c.globalAlpha=Math.max(0,(teeth-.65)/.35)*press;
        path(rim(.47,radius),null,'#ad8377',1.25)
      }
      c.restore()
    }
    path(mask,null,edge,id===0?2.95:2.5);c.restore()
  }
  // Brow half-profiles use absolute bridge clearances. Pupil position, brow,
  // lids, lashes, cheeks and mouth are all sampled at one continuous phase.
  function halfFace(q,side,b){
    let [strain,lift,open,round,focus,dx,dy,joy,flush,sweat]=q;
    const lash=id===2||id===3||id===5, sweet=id===3, hidden=id===4;
    c.save();c.scale(side,1);
    glow(74,91,42,26,'#ff4e48',id===0?.12:id===3||id===2?.36:.21);
    glow(68,91,27,13,'#ff5067',.055+.3*flush);
    c.save();c.globalAlpha=Math.min(1,(sweet?.42:0)+flush*(lash?.94:.4));
    for(let i=0;i<3;i++)path('M'+(61+i*7)+' 103 l4 -5',null,'#e556578c',1.8);
    c.restore();
    if(joy>.63&&side===(id%2?-1:1)){
      c.save();c.translate(id===0?65:79,hidden?92:88);
      c.globalAlpha=(joy-.63)*2.8;
      glow(0,0,10,10,'#fffed2',.34*c.globalAlpha);
      path('M0 -8 Q1 -1 6 0 Q1 1 0 8 Q-1 1 -6 0 Q-1 -1 0 -8Z','#fffdeb');c.restore();
    }
    if(side===(id%2?-1:1)&&sweat>0){
      c.save();c.globalAlpha=sweat*.92;c.translate(id===2?82:94,hidden?84:60);
      path('M0 0 C3 7 10 13 5 18 C2 21 -6 20 -6 14 Q-6 8 0 0Z',
           grad(0,0,0,19,['#e1f7ff','#7ed4f4']),'#4390ba',1);
      oval2(-2,11,1.3,2.6,'#fff');c.restore()
    }
    let l=[16,22,22,24,20,20][id],r=[84,80,79,72,74,79][id];
    let depth=[12,8,9,6,10,9][id];
    let inside=[38,35,34,26,32,34][id]+Math.min(strain,0)*19+Math.max(strain,0)*[10,7,6,5,7,6][id]+lift;
    let outside=[17,14,14,21,12,17][id]-Math.min(strain,0)*15+lift*.61;
    if(hidden){inside-=23;outside-=22}
    let arch=[1,.7,2,21,5,13][id]+Math.max(0,round)*5;
    let center=(inside+outside)*.5-arch,mid=(l+r)*.5, bevel=sweet?2:7+Math.min(0,strain)*4;
    let ht=[22,10,10,7,13,11][id];
    c.save();c.shadowColor='#78171655';c.shadowOffsetY=2*scale;c.shadowBlur=4*scale;
    path('M'+l+' '+(inside-depth*.5)+' Q'+mid+' '+(center-depth*.79)+' '+(r-bevel)+' '+(outside-ht*.5)+
      ' Q'+(r-bevel*.25)+' '+(outside-ht*.51)+' '+r+' '+(outside+ht*.41)+
      ' Q'+mid+' '+(center+depth*.65)+' '+(l+3)+' '+(inside+depth*.5)+
      ' Q'+(l-2)+' '+(inside+depth*.52)+' '+l+' '+(inside-depth*.5)+'Z',shadeBrow);
    c.restore();
    if(hidden){c.translate(0,6);c.scale(.96,.56)}
    let amount=open*(1-b), dome=sweet?1:round;
    const closed=65-13*joy;
    let x0=[15,22,20,20,22,19][id],x1=[84,85,81,80,81,82][id];
    let y0=65+amount*(([56,55,56,65,55,53][id]-65)*(1-dome)-2*dome);
    let y1=63+amount*(([40,32,37,47,37,38][id]-63)*(1-dome)-15*dome);
    let p=closed+(45-24*dome-closed)*amount;
    let x2=38-16*dome,x3=56+13*dome,cl=closed+amount*(102-closed);
    let top='M'+x0+' '+y0+' C'+x2+' '+(p+(1-dome)*6*amount)+' '+x3+' '+(p-3*amount)+' '+x1+' '+y1;
    let mask=top+' C'+(x3+(89-x3)*amount)+' '+(cl-4*amount)+' '+(x2+(7-x2)*amount)+' '+(cl+7*amount)+' '+x0+' '+y0+'Z';
    if(amount>.025){
      c.save();c.clip(new Path2D(mask));c.fillStyle=grad(0,37,0,86,['#c9a6ae','#f6e7e9','#fffdfb','#fffdfd']);
      c.fillRect(10,0,88,112);drawIris(side,dx,dy,focus);c.restore();
      path(mask,null,'#4d2225de',1.42)
    }
    path(top,null,'#30151f',lash?6.1:id===1?4.4:3.3);
    if(lash){
      c.save();c.translate(x1,y1);c.scale(.86+.14*amount,.59+.41*amount);
      path('M-12 -2 Q2 0 11 -12 Q11 -1 0 8Z M-17 -4 Q-8 -5 -5 -13 Q-1 -4 -8 2Z','#30151f');c.restore()
    }
    c.restore();
  }
  let oldKey='';
  root.userData.face=function(mood=0,blink=0,talk=0,blend=1,from=0) {
    const clamp=v=>Math.max(0,Math.min(1,v)),clip=v=>Math.min(14,Math.max(0,Math.round(v)));
    let a=clip(mood),f=clip(from),k=a===f?1:clamp(blend),b=clamp(blink),t=clamp(talk);
    if(court){
      k=Math.round(k*8)/8;
      b=Math.round(b*6)/6;
    }
    if(k===0){a=f;k=1} if(k===1)f=a;
    const key=[a,Math.round(b*12),t,Math.round(k*20),f].join('/');
    if(key===oldKey)return;
    c.setTransform(scale,0,0,scale,160*scale,160*scale);
    c.fillStyle=skin;c.fillRect(-160,-160,320,320);c.lineJoin='round';c.lineCap='round';
    let fy=[-12,-38,-35,-38,-38,-12][id];
    c.fillStyle=grad(0,fy,0,fy+41,['#7f170e35','#9e1b0b0f','#96260a00']);c.fillRect(-120,fy,240,43);
    for(let i=0;i<2;i++){
      halfFace(interpolate(profiles[f][i],profiles[a][i],k),i*2-1,b);
      if(id===0){
        c.save();c.scale(i*2-1,1);
        path('M68 104 L86 82 Q88 80 90 82 L103 94 Q104 96 102 98 L85 119 Q83 121 81 119 L68 108 Q66 106 68 104Z',grad(69,84,90,116,['#fff','#ffede6']),'#d97a5a',1);
        c.restore()
      }
    }
    if(id!==4){
      glow(0,91,12,8,'#e8594d',.28);glow(-1,88,6,3,'#fff9e3',.32)
    }
    mouth(interpolate(lips[f],lips[a],k),t);tex.needsUpdate=true;oldKey=key;
  };
  root.userData.face();
  return root;
}
const SKIN=['#ffab79','#c87641','#ffbd96','#ffb783','#ffb486','#dc8448'];
const kits=['ed142e fffafa 231f44 ec1328','201e26 ffcf05 201e26 23212a','0659ed 16cfff 0a59e8 0561ff','0db73c d1f00b 079538 0bbb40','461263 bc34ef 2e0d45 7515b6','fffaf4 ffbd05 292637 ffbb03'].map(x=>x.split(' ').map(v=>'#'+v));
// All six outfits use the same palm cage. Keep only two CPU templates,
// never a live skeleton, material, texture, canvas or WebGL resource.
const palmTemplates = [null, null], courtPalms = [null, null];
function makePlayer(T,id,court){
 const V=(...v)=>new T.Vector3(...v),Y=V(0,1,0),pi=Math.PI,white='#fffafa',skin=SKIN[id],[main,trim,dark,shoe]=kits[id],skirt=[2,3,5].includes(id),cache={};
 function group(p,n,x=0,y=0,z=0){let a=new T.Group();a.name=n;a.position.set(x,y,z);if(p)p.add(a);return a}
 function mesh(p,n,g,c,r=.61){let m=typeof c=='string'?(cache[c+r]??=new T.MeshStandardMaterial({color:c,roughness:r})):c;
 let a=new T.Mesh(g,m);a.name=n;p.add(a);return a}
 const spheres=[new T.SphereGeometry(1,20,14),new T.SphereGeometry(1,12,8)];
 function egg(p,n,c,x,y,z,a,b,d,l=0){let o=mesh(p,n,spheres[l],c);o.position.set(x,y,z);o.scale.set(a,b,d);return o}
 function form(p,n,c,rows,N=24,e=1){
 let a=[],u=[],ix=[],g=new T.BufferGeometry(),pow=x=>Math.sign(x)*Math.abs(x)**e;
 rows.forEach(([y,w,d=w,z=0,x=0],j)=>{for(let i=0;i<=N;i++){
 let ang=(i/N-.5)*2*pi,h=a.length/3;
 a.push((x+w*pow(Math.sin(ang)))/1000,y/1000,(z+d*pow(Math.cos(ang)))/1000);u.push(i/N,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]));
 if(i&&j)ix.push(h-N-2,h-N-1,h,h-N-2,h,h-1)
 }});
 let end=a.length/3-1;
 for(let k=1;k<N-1;k++)ix.push(0,k+1,k,end,end-k-1,end-k);
 g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.computeVertexNormals();
 let norm=g.attributes.normal;
 for(let i=0;i<norm.count;i+=N+1){let v=V().fromBufferAttribute(norm,i).add(V().fromBufferAttribute(norm,i+N)).normalize();norm.setXYZ(i,...v);norm.setXYZ(i+N,...v)}
 return mesh(p,n,g,c)}
 function band(p,n,c,y,h,w,d=w){return form(p,n,c,[[y,w-2,d-2],[y+2,w,d],[y+h-2,w,d],[y+h,w-2,d-2]],22)}
 function textile(short=false){
 let cv=document.createElement('canvas');cv.width=1024;cv.height=512;let ctx=cv.getContext('2d');ctx.fillStyle=short?dark:main;ctx.fillRect(0,0,1024,512);
 function poly(c,...pts){ctx.beginPath();for(let j=0;j<pts.length;j+=2)ctx.lineTo(pts[j],pts[j+1]);ctx.closePath();ctx.fillStyle=c;ctx.fill()}
 if(short){ctx.fillStyle=trim;ctx.fillRect(short===1?855:95,0,74,512)}
 else{
 if(id===0){for(let s of [-1,1])poly(white,...[[-208,0],[-150,0],[-122,210],[-162,520],[-220,520],[-176,210]].flatMap(([x,y])=>[512+x*s,y]))}
 if([0,2,3].includes(id)){let y=[126,0,246,132][id];poly(white,256,y-247,512,y,768,y-247,768,y-164,512,y+83,256,y-164)}
 if(id===1)poly(trim,616,64,389,285,504,285,417,485,643,223,529,223);
 if(id===4)poly(trim,312,286,691,101,557,294,688,260,367,485,505,350,423,362,548,227);
 if(id===5)poly(trim,...Array.from({length:10},(_,k)=>{let a=k*pi/5,r=k%2?.49:1;return[512+128*r*Math.sin(a),244-149*r*Math.cos(a)]}).flat());
 }
 let tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map:tx,roughness:.8})}
 const root=group(null,'Actor'),hip=group(root,'Hip'),spine=group(hip,'Spine'),head=group(spine,'HeadPivot',0,.205,0),face=makeHead(T,id,court);
 face.position.y=.13;head.add(face);
 egg(spine,'Neck',skin,0,.184,0,.041,.048,.04);
 form(spine,'Jersey',textile(),[[27,74,51],[29,79,54],[34,80,55],[66,75,52],[104,70,51],[144,71,50],[158,67,48],[171,55,42],[178,34,33]]);
 band(spine,'Collar',id==4||id==1||id==5?trim:white,169,11,45,41);
 if(id==4)for(let s of [-1,1]){let c=egg(spine,'Lapel'+s,trim,.023*s,.163,.042,.024,.013,.009);c.rotation.z=-s*.53}
 const drape=group(hip,'SkirtPivot',0,.048,0);
 if(!skirt)form(hip,'Seat',dark,[[-43,30,29],[-30,61,42],[-15,81,46],[6,85,49],[33,79,51]],32,.74);
 if(skirt){
 egg(hip,'UnderSkirt',id===2?trim:main,0,.004,0,.092,.054,.072);
 form(drape,'CourtSkirt',id===2?trim:main,[[-102,119,94],[-100,121,96],[-94,121,96],[-16,84,65],[2,77,58]],40);
 form(drape,'Hem',id===2?white:trim,[[-90,120,95],[-78,114.3,90.1]],40);
 band(hip,'Belt',id==2?'#d9f5ff':trim,33,27,88,66)}
 const sides=[],pants=textile(true);
 for(let s of [-1,1]){
 const suffix=s<0?'_R':'_L',bone=n=>group(root,n+suffix);
 let a=bone('UpperArm'),b=bone('Forearm'),h=bone('Hand'),f=bone('Thigh'),l=bone('Shin'),shoeP=bone('Foot');
 let shape=(p,n,c,r)=>form(p,n+suffix,c,r,20);
 if(id===0||id===4){shape(a,'Sleeve',main,[[-22,10],[-16,26],[-5,33],[12,34],[35,32],[37,30]]);if(id===4)band(a,'Cuff'+suffix,trim,23,15,33)}
 band(b,'Wrist'+suffix,id===1||id===4?dark:white,24,49,30);
 band(b,'Piping'+suffix,[0,2,3].includes(id)?main:trim,40,17,30.7);
 if(!skirt)shape(f,'Shorts',textile(s),[[-29,32,34,0,-s*6],[-17,43,46,0,-s*6],[4,48,54,0,-s*6],[51,52,54,0,-s*3],[55,50,51,0,-s*3]]);
 shape(l,'Sock',white,[[12,37],[15,39],[55,37],[94,35]]);
 band(l,'SockLine'+suffix,id==5?dark:id===1?dark:shoe,29,21,39);
 if(id===1)band(l,'Gold'+suffix,trim,49,8,38.5);
 form(shoeP,'Sole'+suffix,white,[[-75,56,79,19],[-73,63,88,19],[-68,67,92,19],[-48,68,92,19],[-44,65,90,19]],28,.74);
 form(shoeP,'Trainer'+suffix,shoe,[[-47,66,90,19],[-32,66,89,19],[-19,62,84,17],[-6,56,73,12],[10,51,58,1],[21,48,48,-4],[24,43,43,-4]],28,.8);
 let strap=egg(shoeP,'Strap'+suffix,[1,4].includes(id)?trim:white,0,.003,.063,.044,.009,.022);strap.rotation.x=.59;
 sides.push({a,b,h,f,l,shoeP,s,fingers:makeFingers(h,s,suffix)})}
 function makeFingers(h,s,suffix){
 const palm=group(h,'Palm'+suffix),digits=[],bones=[palm];
 for(let i=0;i<5;i++){
  let chain=[],thumb=i===4,p=h;
  for(let j=0;j<3;j++){
   let d=(thumb?[.018,.017,.015]:[.019,.019,.018])[j];
   let finger=group(p,'Finger'+i+'_'+j+suffix,j?chain[j-1].d:thumb?-.022:.006,j?0:thumb?.021:.024-i*.016,0);
   chain.push({finger,d});p=finger;bones.push(p);
  }digits.push(chain)
 }
 h.userData.build=()=>{
  const templates=court?courtPalms:palmTemplates;
  const side=s<0?0:1,template=templates[side];
  if(template && h.matrixWorld.equals(template.rest)){
   const g=new T.BufferGeometry();
   g.setIndex(new T.BufferAttribute(template.index.slice(),1));
   g.setAttribute('position',new T.BufferAttribute(template.position.slice(),3));
   g.setAttribute('normal',new T.BufferAttribute(template.normal.slice(),3));
   const m=mesh(root,'Glove'+suffix,g,skin,.76);
   m.frustumCulled=false;
   m.userData.skin={bones,weights:template.weights.slice(),joints:template.joints.slice()};
   return;
  }
  // Shared quad cage: a closed wrist, palm patches, shared webs, five extrusions.
  let P=[],F=[];
  function vertex(x,y,z,b=0){
   let pt=V(x*.001,y*.001,z*s*.001).applyMatrix4(h.matrixWorld);
   let a=[...pt,...bones.map((_,i)=>+(i===b))];P.push(a);return P.length-1
  }
  const rows=[[-61,20,17],[-44,23,18],[-34,32,18],[-9,36,16],[6,34,12]];
  let G=rows.map(([x,w,r])=>[-1,1].map(z=>[-1,-.5,0,.5,1].map(y=>vertex(x,w*y,z*r*(1-.19*y*y)))));
  function bridge(a,b){for(let i=0;i<a.length;i++){let j=(i+1)%a.length;F.push([a[i],a[j],b[j],b[i]])}}
  for(let k=1;k<G.length;k++){
   let a=G[k-1],b=G[k];
   for(let j=0;j<4;j++)F.push([a[0][j],a[0][j+1],b[0][j+1],b[0][j]],[a[1][j],b[1][j],b[1][j+1],a[1][j+1]]);
   F.push([a[1][0],a[0][0],b[0][0],b[1][0]]);
   if(k!==3)F.push([a[0][4],a[1][4],b[1][4],b[0][4]])
  }
  let end=G[0];for(let j=0;j<4;j++)F.push([end[0][j+1],end[0][j],end[1][j],end[1][j+1]]);
  for(let i=0;i<5;i++){
   let j=3-i,a=G.at(-1),thumb=i===4;
   let loop=thumb?[G[2][0][4],G[2][1][4],G[3][1][4],G[3][0][4]]:[a[0][j],a[0][j+1],a[1][j+1],a[1][j]];
   let stations=thumb?[[17,12,0],[25,11.7,0],[29,11.5,1],[38,11,1],[42,10.8,2],[48,9.5,2],[51,4.5,2]]:
   [[7,10.6,0],[15,10.1,0],[22,10.1,1],[32,10,1],[40,9.9,2],[51,9.4,2],[55,7.1,2],[57,3,2]];
   for(let [d,r,b] of stations){
    let next=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
     if(thumb)return vertex(-22+.62*d+v*r*.79,21+.784*d-v*r*.62,u*r,13+b);
     let L=d-[2,0,1,6][i]*Math.max(0,(d-31)/26);
     return vertex(6+L,24-i*16+(1.5-i)*d*.069+u*r*(i===3?.93:1),v*r,1+3*i+b)
    });
    bridge(loop,next);loop=next
   }
   F.push(loop)
  }
  // Catmull-Clark on attributes and positions with uninterrupted edge circulation.
  const mean=ar=>ar[0].map((v,i)=>ar.reduce((s,a)=>s+a[i],0)/ar.length);
  // In the wide match view a finger spans only a few pixels. Keep the full
  // five chains and weights but skip the second 4x subdivision there.
  for(let l=0;l<(court?1:2);l++){
   let E=new Map(),neighbors=P.map(()=>[]),faces=P.map(()=>[]),C=F.map(f=>mean(f.map(i=>P[i]))),Q=[],ix=P.length+C.length;
   const key=(a,b)=>Math.min(a,b)*100000+Math.max(a,b);
   F.forEach((f,k)=>f.forEach((x,j)=>{
    let y=f[(j+1)%4],id=key(x,y);
    if(!E.has(id))E.set(id,{idx:ix++,pts:[P[x],P[y]]});
    E.get(id).pts.push(C[k]);faces[x].push(C[k]);neighbors[x].push(P[y])
   }));
   let tmp=P.map((p,k)=>{let a=mean(faces[k]),b=mean(neighbors[k]),n=faces[k].length;return p.map((x,i)=>((n-2)*x+a[i]+b[i])/n)});
   F.forEach((f,k)=>f.forEach((x,j)=>Q.push([x,E.get(key(x,f[(j+1)%4])).idx,k+P.length,E.get(key(f[(j+3)%4],x)).idx])));
   P=tmp.concat(C,[...E.values()].map(e=>mean(e.pts)));F=Q;
  }
  let pos=[],idx=[],weights=[],joints=[];
  for(let v of P){
   pos.push(...v.slice(0,3));let mix=v.slice(3).map((w,i)=>[w,i]).sort((a,b)=>b[0]-a[0]).slice(0,4),sum=mix.reduce((n,a)=>n+a[0],0);
   for(let [w,i] of mix){joints.push(i);weights.push(w/sum)}
  }
  for(let [a,b,c,d] of F)if(s>0)idx.push(a,b,c,a,c,d);else idx.push(a,c,b,a,d,c);
  let g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  let m=mesh(root,'Glove'+suffix,g,skin,.76);m.frustumCulled=false;
  m.userData.skin={bones,weights:new Float32Array(weights),joints:new Uint16Array(joints)}
  templates[side]={
   rest:h.matrixWorld.clone(),index:g.index.array.slice(),
   position:g.attributes.position.array.slice(),normal:g.attributes.normal.array.slice(),
   weights:m.userData.skin.weights.slice(),joints:m.userData.skin.joints.slice()
  };
 };
 return h.userData.shape=(type,press,cup=0)=>{
  let closed=type==='grip'||type==='fist';
  palm.position.z=s*(closed?-.0268:.003*cup);
  digits.forEach((chain,i)=>{
   let curl=closed?1:type==='peace'?(i<2?0: i===4?.32:.89):cup>0?.08+.14*cup:type==='open'?.16:0;
   chain.forEach(({finger:o},j)=>{
    if(!j&&i===4)o.position.x=closed?-.0265:-.022;
    if(!j)o.position.z=closed?s*(i===4?-.020:-.024):0;
    if(i===4)o.rotation.set(0,-s*curl*[1.54,-.27,-.40][j],j===0?.9-curl*.55:j===1?-.18*curl:-.47*curl,'ZYX');
    else o.rotation.set(0,-s*curl*([.64,.79,.79][j]+(press-.5)*.017),!j?(1.5-i)*(type==='peace'?.22:.06)*(1-curl):0,'ZYX')
   })
  })
 }
 }
 // Keep the bind pose and weights identical to the source rig. Deform in the vertex shader.
 function bindSkin(o){
   const {bones,weights,joints}=o.userData.skin,geometry=o.geometry;
   geometry.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
   geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
   const skinned=new T.SkinnedMesh(geometry,o.material);
   skinned.name=o.name;skinned.frustumCulled=false;
   skinned.bind(new T.Skeleton(bones),o.matrixWorld);
   root.remove(o);root.add(skinned);
 }
 const racket=group(root,'Racket'),ball=egg(root,'TennisBall','#d6f624',0,0,0,.025,.025,.025);
 band(racket,'Grip','#293048',-57,163,12.9);band(racket,'Butt',shoe,-58,10,16);band(racket,'Tape',white,84,13,14);
 let hoop=mesh(racket,'Hoop',new T.TorusGeometry(.098,.006,10,60),shoe,.33);hoop.scale.y=.129/.098;hoop.position.y=.31;
 function rod(p,n,a,b,r,c){let d=b.clone().sub(a),o=mesh(p,n,new T.CylinderGeometry(r,r,d.length(),10),c);o.position.lerpVectors(a,b,.5);o.quaternion.setFromUnitVectors(Y,d.normalize());return o}
 for(let s of [-1,1])rod(racket,'Throat'+s,V(0,.102,0),V(s*.048,.199,0),.0065,dark)
 let net=new T.BufferGeometry(),verts=[],ind=[];
 for(let j=-10;j<=10;j++){
 let a=j/11,b=Math.sqrt(1-a*a),u=.098,v=.129;
 for(let i of [-1,1]){let k=verts.length/3;
 verts.push(u*a+i*.00065,.31-v*b,0,u*a+i*.00065,.31+v*b,0,-u*b,.31+v*a+i*.00065,0,u*b,.31+v*a+i*.00065,0);
 if(i===1)ind.push(k-4,k-3,k,k,k-3,k+1,k-2,k-1,k+2,k+2,k-1,k+3)}}
 net.setIndex(ind);net.setAttribute('position',new T.Float32BufferAttribute(verts,3));net.computeVertexNormals();mesh(racket,'Strings',net,new T.MeshBasicMaterial({color:0xd4dae3,side:T.DoubleSide}));
 // Per-actor scratch. IK and drape samples are copied into the rig before
 // returning, so no intermediate vector needs to outlive this call.
 const basis=new T.Matrix4(),cloth=new T.Vector3(),vectors=[],rotations=[];
 let iv=0,iq=0;
 function vec(x=0,y=0,z=0){return (vectors[iv++]??=new T.Vector3()).set(x,y,z)}
 function quat(){return (rotations[iq++]??=new T.Quaternion()).identity()}
 function orient(o,x,y,z){o.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,z))}
 function link(o,a,b,len){let d=vec().copy(b).sub(a);o.position.copy(a);o.scale.y=d.length()/len;o.quaternion.setFromUnitVectors(Y,d.normalize())}
 function ik(a,b,A,B,bend,len){
 let d=vec().copy(B).sub(A),q=d.length()*.5,mid=vec().copy(A).addScaledVector(d,.5);d.normalize();
 let joint=mid.addScaledVector(bend.addScaledVector(d,-bend.dot(d)).normalize(),Math.sqrt(Math.max(0,len*len-q*q)));
 link(a,A,joint,len);link(b,joint,B,len);return joint}
 const world=(x,y,z)=>vec(x,y,z).applyQuaternion(hip.quaternion).add(hip.position);
 let updateGuides;
 root.userData.apply=(P,manual=-1,blink=0,talk=0,deferWorld=false)=>{
 iv=iq=0;
 let rest=!P;
 hip.position.fromArray(P?.hip||[0,.265,0]);hip.rotation.set(...(P?.body||[0,0,0]));head.rotation.set(...(P?.head||[0,0,0]));
 spine.rotation.set(...(P?.spine||[0,0,0]));
 spine.position.set(0,-.039,0).applyQuaternion(spine.quaternion);spine.position.y+=.039;
 const upper=P?.spine?quat().copy(hip.quaternion).multiply(spine.quaternion):hip.quaternion;
 face.userData.face(manual>=0?manual:P?.faceTarget??P?.mood??0,blink||P?.blink||0,talk,manual>=0?1:P?.blend??1,P?.from??0);
 racket.visible=!rest;ball.visible=false;if(ball.visible)ball.position.fromArray(P.ball);
 let axis=vec(...(P?.axis||[0,1,0])).normalize(),normal=vec(...(P?.normal||[0,0,1])).normalize(),across=vec().copy(axis).cross(normal).normalize();normal.crossVectors(across,axis);
 racket.position.fromArray(P?.grip||[-.24,.412,0]);orient(racket,across,axis,normal);
 for(let [i,{a,b,h,f,l,shoeP,s,fingers}] of sides.entries()){
 let A=world(s*.055,0,0),B=vec(...(P?.foot[i]||[s*.08,.075,0]));
 shoeP.position.copy(B);shoeP.rotation.set(...(P?.footRot?.[i]||[0,0,0]));
 ik(f,l,A,B,world(s*.18,0,1).sub(hip.position),rest?.09582:.098);
 let ly=vec().copy(l.position).sub(A).normalize(),lz=vec(1,0,0).applyQuaternion(hip.quaternion).cross(ly).normalize();
 orient(f,vec().copy(ly).cross(lz),ly,lz);
 if(i){
 let knees=sides.map(({l})=>vec().copy(l.position).sub(hip.position).applyQuaternion(quat().copy(hip.quaternion).invert()));
 let av=vec().copy(knees[0]).lerp(knees[1],.5);
 let kick=Math.min(1,Math.max(0,(Math.max(knees[0].y,knees[1].y)+.085)*10));
 drape.rotation.x=-Math.atan2(av.z,Math.max(.058,.039-av.y))*.86;
 drape.rotation.z=Math.atan2(av.x,Math.max(.087,.048-av.y))*.71;
 let sep=vec().copy(knees[0]).sub(knees[1]);
 drape.scale.set(1+Math.max(0,Math.abs(sep.x)-.14)*1.32+.07*kick,1-.38*kick,1+Math.abs(sep.z)*2.2+.13*kick);
 if(skirt){
 // Fit a cone around both bent thighs. The lower falloff avoids a jump at hem exit.
 let toSkirt=quat().copy(drape.quaternion).invert(),extra=0;
 for(let j=0;j<2;j++){
 let start=vec(j?.055:-.055,0,0);
 for(let u of [.35,.56,.72,.86,1]){
 let pt=cloth.copy(start).lerp(knees[j],u).sub(drape.position).applyQuaternion(toSkirt),r=u<.5?.030:.038;
 for(let h of [-.027,-.014,0,.014,.027,.035]){
 let y=(pt.y+h)/drape.scale.y,weight=T.MathUtils.smoothstep(y,-.126,-.094)*(1-T.MathUtils.smoothstep(y,-.017,.028));
 if(!weight)continue;
 let a=(.076-y*.47)*drape.scale.x,b=(.058-y*.39)*drape.scale.z;
 extra=Math.max(extra,(Math.hypot(pt.x/a,pt.z/b)+Math.sqrt(Math.max(0,r*r-h*h))/Math.min(a,b)-.969)*weight)
 }}}
 drape.scale.x*=1+Math.min(.36,extra);drape.scale.z*=1+Math.min(.38,extra)
 }
 }
 let sh=vec(s*.064,.108,0).applyQuaternion(upper).add(world(0,.039,0)),hand=rest?'flat':i?P.hand||'open':'grip',p=vec(...(rest?[s*.239,.412,0]:i?P.off:P.grip)),dx=vec().copy(p).sub(sh).normalize(),dy,dz;
 if(hand==='grip'){
 dy=vec().copy(axis);dz=vec().copy(dx).cross(dy);if(dz.lengthSq()<.00001)dz.copy(normal);dz.normalize();dx.crossVectors(dy,dz).normalize();
 dx.addScaledVector(dz,.12).normalize();dz.crossVectors(dx,dy);
 }else{
 dz=rest?vec(0,-s,0):vec(0,-.88,.48).applyQuaternion(upper).applyQuaternion(quat().setFromUnitVectors(vec(1,0,0).applyQuaternion(upper),dx));
 if(P?.cup){dx.y*=1-P.cup;dx.normalize();dz.applyAxisAngle(dx,-2.6*P.cup);dz.lerp(Y,P.cup)}dx.normalize();dy=vec().copy(dz).cross(dx).normalize();dz.crossVectors(dx,dy).normalize()
 }
 orient(h,dx,dy,dz);h.position.copy(p);fingers(hand,P?.press??.5,i?P?.cup:0);
 let wrist=vec().copy(p).addScaledVector(dx,hand==='grip'?-.042:-.036).addScaledVector(dz,hand==='grip'?-s*.0256:0);
 let bend=vec(s*.56,-.74,-.94).applyQuaternion(upper);
 if(!rest&&!i){
 let u=vec().copy(wrist).sub(sh).normalize(),side=vec().copy(dx).addScaledVector(u,-u.dot(dx));
 bend.addScaledVector(side,-1.38);bend.x-=.35;
 }
 let elbow=ik(a,b,sh,wrist,vec().copy(bend),rest?.0695:.074);
 if(!i&&!rest){
   let dir=vec().copy(p).sub(elbow),side=dir.dot(dz)+.0256,ahead=dir.dot(dx);
   let roll=Math.max(-.68,Math.min(.68,Math.atan2(side,Math.max(.038,ahead))))*.77;
   dx.applyAxisAngle(axis,-roll);dz.crossVectors(dx,dy);orient(h,dx,dy,dz);
   wrist.copy(p).addScaledVector(dx,-.042).addScaledVector(dz,.0256);
   elbow=ik(a,b,sh,wrist,bend,.074)
 }
 if(i&&!rest){
 let forward=vec().copy(wrist).sub(elbow).normalize(),q=quat().setFromUnitVectors(dx,forward);
 h.quaternion.premultiply(quat().slerp(q,.57*(1-(P.cup||0))));
 if(hand==='fist')h.position.add(vec(0,0,.0268).applyQuaternion(h.quaternion));
 }
 }
 updateGuides?.();if(!deferWorld)root.updateMatrixWorld(true)
 };
 root.userData.apply(null);
 for(let {h} of sides)h.userData.build();
 updateGuides=buildLimbs(T,root,sides,id,skin);updateGuides();root.updateMatrixWorld(true);
 root.children.filter(o=>o.userData.skin).forEach(bindSkin);
 root.userData.apply(null);return root
}










// Vinyl42: four watertight limb meshes. All bind vertices use actor coordinates.
// Guides are siblings of the existing segments so fabric and footwear retain their local axes.
function buildLimbs(T, root, sides, id, skin) {
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Y=V(0,1,0), Q=()=>new T.Quaternion()
 const mat=new T.MeshStandardMaterial({color:skin,roughness:.61}), drivers=[]
 const short=id===0||id===4, skirt=id===2||id===3||id===5
 for(const {a,b,f,l,s} of sides)for(const arm of [true,false]){
  const first=arm?a:f,last=arm?b:l,prefix=arm?'Arm':'Leg',suffix=s<0?'_R':'_L'
  function helper(name){let o=new T.Object3D();o.name=prefix+name+'Guide'+suffix;root.add(o);return o}
  const upper=helper('Upper'),middle=helper('Joint'),lower=helper('Lower')
  const rest=arm?V(s,0,0):V(0,-1,0),base=arm?Q().setFromUnitVectors(Y,rest):Q().setFromAxisAngle(V(1,0,0),Math.PI)
  const delta=Q(),u=V(),v=V()
  function update(){
   u.copy(Y).applyQuaternion(first.quaternion)
   v.copy(Y).applyQuaternion(last.quaternion)
   upper.position.copy(first.position);lower.position.copy(last.position)
   // Transport the same frame down the chain to remove axial IK flips.
   upper.quaternion.setFromUnitVectors(rest,u).multiply(base)
   lower.quaternion.copy(delta.setFromUnitVectors(u,v)).multiply(upper.quaternion)
   middle.quaternion.slerpQuaternions(upper.quaternion,lower.quaternion,.5)
   upper.scale.y=first.scale.y;lower.scale.y=last.scale.y
   const fold=(1-u.dot(v))*.5
   middle.position.copy(last.position).addScaledVector(u,(arm?.003:.004)*fold).addScaledVector(v,-(arm?.003:.004)*fold)
  }
  drivers.push(update);update()
  const L=1000*last.position.distanceTo(first.position),N=20
  // Offset (mm) from elbow/knee, radius (mm), smooth corrective influence.
  const rings=arm?[
   ...(short?[[12-L,8],[20-L,24],[30-L,27]]:[[-27-L,4],[-23-L,14],[-16-L,23],[-7-L,28],[4-L,29.5],[18-L,29],[31-L,28]]),
   [-31,27.5],[-23,27,.08],[-16,26.6,.27],[-9,26.3,.61],[-4,26.1,.91],[0,26,1],
   [5,26.1,.87],[11,26.4,.50],[17,26.5,.21],[23,26.2,.05],[30,25.8],[40,24.5],[49,16],[53,5]
  ]:[
   ...(skirt?[[9-L,14],[16-L,24],[35-L,29],[48-L,34]]:[[20-L,12],[32-L,30],[48-L,36]]),
   [-40,36.6],[-33,37,.05],[-25,37.2,.2],[-17,37.2,.46],[-10,36.9,.72],[-5,36.6,.94],[0,36.4,1],
   [6,36.5,.9],[12,36.5,.61],[18,36.6,.33],[25,36.4,.12],[33,35,.025],[41,31],[48,17],[51,4]
  ]
  let indices=[],points=[],joints=[],weights=[],uv=[]
  function point(d,r,blend,angle){
   const start=d<0, bone=start?upper:lower,deltaY=(d+(start?L:0))*.001
   const p=V(Math.sin(angle)*r*.001,deltaY,Math.cos(angle)*r*.001).applyQuaternion(bone.quaternion).add(bone.position)
   points.push(...p);uv.push(.5+.465*Math.sin(angle),(d-rings[0][0]+1)/(rings.at(-1)[0]-rings[0][0]+2))
   joints.push(start?0:2,1,0,0);weights.push(1-blend,blend,0,0)
  }
  rings.forEach(([d,r,blend=0],j)=>{
   for(let i=0;i<N;i++){
    point(d,r,blend,i*2*Math.PI/N)
    let x=i+N*j,y=(i+1)%N+N*j
    if(j)indices.push(x-N,y-N,y,x-N,y,x)
   }
  })
  let start=rings.length*N,end=start+1
  point(rings[0][0]-1,0,0,0);point(rings.at(-1)[0]+1,0,0,0)
  for(let i=0;i<N;i++){
   let j=(i+1)%N;indices.push(start,j,i,end,start-N+i,start-N+j)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat); mesh.name=prefix+'Skin'+suffix;mesh.frustumCulled=false
  mesh.userData.skin={bones:[upper,middle,lower],joints:new Uint16Array(joints),weights:new Float32Array(weights)}
  root.add(mesh)
 }
 return ()=>{for(const run of drivers)run()}
}











// Vinyl42 · right-handed shared rig. Timing snapshot from CharacterPipeline/kit/clocks.json.
// Distances authored in mm, public positions in metres. XYZ rotations in radians.
const [vinylClips,vinylPose]=(()=>{
 const names='标准 T|准备碎步|向左侧跑|向右侧跑|快速前冲|后退跑|正手抽击|反手回击|原地跳跃|急跳|急向前跳|急向后跳|高压扣杀|低位救球|发球|网前截击|分腿垫步|剪刀腿跳杀|胜利欢呼|失利沮丧|左急停反蹬|右急停反蹬|正手挑高|反手挑高|正手削球|反手削球|向左飞扑救球|向右飞扑救球|倒地起身|受击踉跄|大厅亮相|向左滑步救球|向右滑步救球|向左转身追球|向右转身追球|跑动正手|跑动反手|向左极限伸拍|向右极限伸拍|受击震退|滑倒失衡|飞扑落空|疲劳喘气'.split('|')
 const periods=[[.37597415,.34291438,.32018578],[.34693523,.32161917,.30421438],[.35785431,.32962649,.31021987],[.33084321,.30981835,.2962963],[.36519905,.33501264,.31425948],[.36053344,.33159119,.31169339]]
 const clips=periods.map(([s,r,f])=>{
  const times=[1,59/30,s,s,f,r,.53,.53,28/30,.72,1.38,1.36,.60,.53,1.7,.35,.48,.60,1.45,1.45,19/30,19/30,.53,.53,.53,.53,.71,.71,.82,.43,2.45,.53,.53,2*r,2*r,.53,.53,.53,.53,.43,.32,.71,2.4]
  return names.map((name,k)=>({name,duration:times[k],hit:times[k]===.53?.21:times[k]===.60?.24:k===14?1.35:k===15?.14:k===26||k===27?.12:null,loop:k<6||k===30||k===42}))
 })
 const {sin,cos,hypot,max,min,sqrt,PI}=Math, tau=2*PI
 const sat=x=>max(0,min(1,x)), smooth=x=>(x=sat(x),x*x*(3-2*x))
 const add=([a,b,c],[x,y,z])=>[a+x,b+y,c+z],mul=([a,b,c],m)=>[a*m,b*m,c*m],sub=(u,v)=>add(u,mul(v,-1))
 const dot=([a,b,c],[x,y,z])=>a*x+b*y+c*z,dist=v=>hypot(...v),unit=v=>mul(v,1/(dist(v)||1)),mix=(a,b,q)=>add(mul(a,1-q),mul(b,q)),cap=(v,l)=>dist(v)>l?mul(v,l/dist(v)):v
 function rot([x,y,z],[a,b,c]){
  ;[x,y]=[x*cos(c)-y*sin(c),x*sin(c)+y*cos(c)]
  ;[x,z]=[x*cos(b)+z*sin(b),z*cos(b)-x*sin(b)]
  return [x,y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)]
 }
 const styles=[
  // crouch, anticipation, shoulder twist, offset, gaze
  [9,.91,1.08,1.0,.94],[1,.80,.93,1.28,1.14],[8,.99,1,1.12,1.08],[3,1.07,1.12,1.15,1.05],[4,1.04,1.06,.94,1.2],[2,1.12,.92,.82,.85]
 ]
 function sample(id,k,time){
  const meta=clips[id][k],t=max(0,min(meta.duration,time)),u=t/meta.duration,ph=u*tau,
   [crouch,speed,turn,spring,gaze]=styles[id],dir=[2,7,20,23,25,26,31,33,36,37].includes(k)?1:-1,back=dir>0,
   s=(a,b)=>smooth((u-a)/(b-a)),cue=(a,b,c,d)=>s(a,b)-s(c,d),bump=(a,b)=>sin(PI*sat((u-a)/(b-a)))**2,
   W=(a,b)=>smooth((t-a)/(b-a)),hold=(a,b,c,d)=>W(a,b)-W(c,d),on=(...ids)=>ids.includes(k)
  let hip=[0,251-crouch,0],body=[.11,.02,0],head=[-.09,0,0],foot=[[-86,75,0],[86,75,0]],footRot=[[0,-.10,0],[0,.10,0]],
   R=[-39,-64,144],B=[54,-62,129],axis=[-.69,.58,.46],mood=1,press=.3,hand='open',ball=null,tilt=0,
   curl=.60,blink=bump(.71,.775),pose=(r,b,a,q)=>{R=mix(R,r,q);B=mix(B,b,q);axis=mix(axis,a,q)}
  const feet=f=>[-1,1].forEach((d,i)=>f(d,foot[i],footRot[i],i))
  if(!k){
    hip=[0,265,0];body=head=[0,0,0];R=[188*-1,0,0];B=[188,0,0];mood=0;blink=0
  } else if(k===1){
    const step=sin(ph*3),pulse=sin(ph*6)
    hip=[14*step*spring,hip[1]+6*pulse*spring,3*sin(ph)]
    body=[.11+.035*cos(2*ph),.09*step*turn,.036*step];head=[-.1,-.06*step,.018*sin(ph)]
    R[1]+=8*pulse;B[1]-=10*step;axis[0]+=.12*step;press+=.12*step
    feet((d,f,a)=>{f[1]+=10*max(0,-step*d)**2;a[0]=.07*max(0,-step*d)})
  } else if(on(2,3,4,5,33,34)){
    const turnRun=k>=33,shuffle=k<4,sprint=k===4,rev=k===5?-1:1,
     spin=turnRun?cue(0,.35,.71,1):0,fade=turnRun?cue(0,.17,.82,1):1,
     spinY=dir*1.27*spin,ang=turnRun?ph*2:ph,w=sin(ang)*fade,v=cos(ang)*fade,amp=shuffle?37:rev<0?62:83
    hip=[shuffle?dir*10*v:0,hip[1]+fade*(shuffle?-12:4)+spring*fade*(shuffle?8:14)*cos(2*ang),0]
    body=[.11+fade*(shuffle?.05:sprint?.22:rev<0?-.19:.09),spinY-.22*w*turn,-dir*(shuffle?.18*fade:.11*spin)+.06*w]
    head=[-.71*body[0],.18*w+dir*.36*(cue(.0,.19,.48,.89))*spin,-.4*body[2]]
    feet((d,f,a,i)=>{
      const q=(ang/tau+i*.5+1.25)%1,contact=shuffle?.48:.38,flight=sin(PI*sat((q-contact)/(1-contact)))**2,
       stride=q<contact?1-2*q/contact:2*smooth((q-contact)/(1-contact))-1
      a[0]=flight*(shuffle?.05:sprint?.56:.31)*fade;a[1]+=spinY
      foot[i]=rot([d*(shuffle?111:86-14*fade)+(shuffle?dir*amp*stride:0),75+fade*flight*(shuffle?31:sprint?88:57),shuffle?d*12:rev*stride*amp*fade],[0,spinY,0])
    })
    pose([-118,-57+33*w,57+98*w*rev],[99,-92-43*w,40-106*w*rev],rot([-.93,.29+.29*w,.34+.32*w],[0,.87*spinY,0]),fade)
    if(rev<0)curl=.17-.24*max(0,w)
    hand=shuffle?'open':'fist';blink=0;press+=.14*fade
  } else if(on(6,7,13,15,22,23,24,25,31,32,35,36,37,38)){
    const h=meta.hit,e=meta.duration-h,p=t<h?t/h:1+(t-h)/e,
     A=(a,b)=>smooth((p-a)/(b-a)),cut=on(24,25),lob=on(22,23),low=k===13,volley=k===15,slide=on(31,32),wide=on(37,38),run=on(35,36),
     wind=A(0,.56*speed)-A(.59,1.02),drive=A(.38*speed,1.04)-A(1.02,1.54),out=A(1.02,1.48)-A(1.43,2),
     load=A(0,.79)-A(1.10,1.96),plant=A(.02,.72)-A(1.21,1.98),impulse=A(.19,1.03)-A(1.04,1.8),power=wide||slide,
     reach=slide?91:wide?73:run?49:low?47:volley?12:27
    hip=[dir*(reach*impulse+13*wind-8*out),hip[1]-21*wind-(slide?57:low?62:wide?36:cut?28:13)*impulse+(lob?18:0)*out,27*impulse-11*wind]
    body=[.11+wind*(cut?.14:.22)+impulse*(low?.43:power?.20:volley?.03:.11)-.11*out,
     dir*((volley?.36:back?1.11:.91)*wind*turn+(back?1.07:volley?.07:.15)*drive-(power?.11:volley?.16:.52)*out)+.18*(id===4?wind:0),
     -dir*((wide?.48:slide?.33:low?.24:.1)*impulse+.07*wind)]
    head=[-.54*body[0]+(cut||low?.12:lob?-.24:0)*impulse-.21*out*Number(lob),-.7*body[1]+dir*.20*gaze*load,-.62*body[2]]
    pose(back?[22,cut?-6:-29,153]:[-83,cut?-14:low?-33:-66,123],back?[123,-72,-33]:[volley?77:51,-43,143],[dir,cut?.56:lob?-.18:.23,back?.93:-.56],wind)
    pose(back?[11,low?-104:cut?-74:-50,159]:[-120,low?-49:cut?-81:volley?-28:-58,113],[130,wide?-92:-71,volley?-31:wide?-45:-74],[dir,cut?-.25:lob?-.15:low?-.14:power?-.18:.12,volley?.58:.28],drive)
    pose([back?-115:low?6:24,lob?-14:cut?-78:-35,back?100:152],[114,-91,-64],[back?-.84:power?-.3:.32,cut?-.27:lob?.88:power?.26:.43,.86],out)
    if(!back)curl-=.39*(A(0,.18)-A(.65,.93))
    if(back)axis[2]+=.55*wind*(1-wind)*4*(1-drive)+.16*drive*(1-drive)*4
    tilt=impulse*(cut?.41:lob?.37:-.09);mood=p>.79&&p<1.35 ? 2 : 1
    press+=.7*(A(.53,.95)-A(1.06,1.57));blink=0
    feet((d,f,a,i)=>{
      const lead=d===dir,lift=lead?bump(.012,.28)+bump(.61,.98):bump(.19,.49)+bump(.63,.92)
      f[0]+=dir*(lead?reach+19:power?reach-31:0)*plant; f[2]+=(lead?34:-36)*plant;f[1]+=lift*(lead?19:power?16:4)
      a[1]+=dir*(lead?.23:.34)*plant
      if(run){const q=t/periods[id][2]*tau+i*PI;f[1]+=61*max(0,sin(q))**2*load;f[2]+=(back?31:53)*cos(q)*load;a[0]=.38*max(0,sin(q))*load}
    })

  } else if(on(12,14,17)){
    const serve=k===14,scissor=k===17,h=meta.hit,release=h-.56,prep=serve?hold(.04,release-.08,release,h-.13):0,
     load=hold(serve?.46:0,h-.109,h-.086,h+.016),extend=hold(h-.124,h+.002,h+.006,h+.165),finish=hold(h+.005,h+.151,h+.158,meta.duration),
     toss=serve?hold(release-.25,release+.045,release+.11,h-.012):load,air=hold(h-.113,h+.012,h+.02,h+.187),land=hold(h+.09,h+.186,h+.19,meta.duration),
     leap=serve?31:scissor?102:61
    hip=[-12*load+19*finish,hip[1]-29*load+leap*air-27*land,25*finish]
    body=[.11-.35*load-.19*extend+.38*finish,-.49*prep-.91*load*turn-.15*extend+.52*finish,.15*load-.22*extend+.16*finish]
    head=[-.12-.29*toss-.38*extend-.17*finish,-.65*body[1],-.5*body[2]]
    pose([-93,-106,54],[94,-87,80],[-.83,-.35,.46],prep)
    pose([-132,-35,74],[86,-18,142],[-.84,.65,-.84],load)
    pose([-137,22,119],[114,-97,-53],[-.205,.933,.28],extend)
    pose([-57,-52,149],[130,-90,-31],[.34,-.35,.89],finish)
    B=mix(B,[134,8,98],toss)
    press+=.7*hold(h-.148,h-.039,h+.045,h+.214);mood=extend>.64?2:1;blink=0
    feet((d,f,a,i)=>{
      let q=scissor?d*(73*load+76*air-161*air*W(h-.08,h+.083)):d*51*load
      f[2]+=q+20*finish;f[1]+=max(0,(leap-11)*air+(scissor?(d<0?43*finish:34*load):0))
      a[0]+=.29*air;a[1]-=.5*load
    })
    if(serve)curl-=.18*prep
    if(serve&&t<release) hand='ball'
  } else if(on(8,9,10,11,16)){
    const split=k===16,j=k===10?1:k===11?-1:0,load=cue(0,.164,.18,.355),hang=cue(.29,.50,.52,.70),land=cue(.58,.75,.77,1),
     arc=sat((u-.235)/.47),rise=4*arc*(1-arc)*(split?26:k===9?79:k===8?128:146),drift=cue(.14,.66,.77,1),step=cue(.1,.42,.75,.99)
    hip=[0,hip[1]+rise-(split?24:48)*(load+land),j*(83*drift-19*load)]
    body=[.11+.31*(load+land)+j*.18*step-.15*hang,.11*j*step,j*.05*hang]
    head=[-.74*body[0],-.04*step,0]
    pose([-111,-48,120],[94,-95,81],[-.78,.21,.41],load+land)
    pose([-145,3,77],[147,-1,56],[-.67,.64,.49],hang)
    feet((d,f,a,i)=>{f[0]+=d*(split?32:6)*step;f[1]+=rise+hang*(split?0:26+d*12);f[2]+=j*85*drift+hang*(d*36-33);a[0]=.31*hang})
    mood=rise>60?2:1
  } else if(on(20,21)){
    const stop=cue(.02,.39,.45,.73),push=cue(.42,.67,.69,1),plant=cue(.01,.32,.56,.98)
    hip=[dir*(65*stop-16*push),hip[1]-42*stop+7*push,19*stop]
    body=[.11+.27*stop,dir*(.49*stop-.61*push),dir*(.31*stop-.18*push)]
    head=[-.65*body[0],-dir*.31*push,-.56*body[2]]
    pose([-129,-42,64],[144,-29,73],[-.91,.34,.31],plant)
    pose([-67,-72,136],[110,-53,-81],[-.61,.48,.65],push)
    feet((d,f,a)=>{let lead=d===dir;f[0]+=dir*(lead?78:21)*plant;f[1]+=(lead?22:16)*(lead?bump(.01,.32)+bump(.56,.98):bump(.18,.42)+bump(.48,.86));f[2]+=(lead?34:-29)*plant;a[1]+=dir*.32*plant})
  } else if(on(26,27,28,41)){
    const fall=k===28,miss=k===41,air=fall?0:hold(.039,.144,.15,.342),load=fall?0:hold(0,.039,.044,.098),
     extend=fall?0:hold(.008,.119,.135,.31),land=fall?cue(.03,.31,.47,.92):hold(.138,.342,.391,.688),
     brace=fall?cue(.03,.245,.55,.79):hold(.147,.306,.475,.62),rise=cue(.58,.76,.78,1)
    hip=[dir*(117*air+78*land-14*load),hip[1]+26*air-33*load-(fall?142:105)*land-32*rise,(fall?-39:28)*land]
    body=[.11+.17*extend+(fall?-.52:.47)*land+.31*rise,dir*((back?.99:.14)*extend-.16*land),-dir*(.82*extend+(fall?-.32:.62)*land)]
    head=[-.07-.26*land,-.60*body[1]+dir*.18*extend,-.25*body[2]]
    pose(back?[5,-34,172]:[-141,-39,107],[136,-78,-54],[dir,-.27,.31],extend)
    pose(back?[-141,-37,65]:fall?[-141,-17,62]:[-137,-10,95],[123,-18,106],fall?[-.47,.79,.79]:[-.86,.06,.68],brace)
    if(back)axis[2]+=.52*extend*(1-extend)*4
    pose([-139,-34,77],[127,-71,69],fall?[-.58,.71,.57]:[-.83,.27,.52],rise)
    feet((d,f,a,i)=>{
      let lead=d===dir
      f[0]+=dir*((lead?88:71)*air+71*land);f[2]+=(lead?18:-59)*air+(fall?99:lead?5:-71)*land
      f[1]+=air*(lead?57:80)+(lead?18:35)*bump(.56,.83)
      a[0]=.37*air-.19*land
    })
    if(fall||miss)mood=land>.33?4:6;else mood=extend>.54?2:1
    blink=land>.96?.62:0;press+=(miss?.37:.7)*extend
  } else if(on(29,39,40)){
    const strong=k===39,slip=k===40,hit=cue(0,.25,.28,.8),ret=cue(.11,.56,.63,1),sink=cue(.41,.65,.69,1)
    hip=[(slip?43:-21)*hit,hip[1]+8*hit-(strong?54:slip?66:32)*sink-21*ret,-(strong?67:27)*ret]
    body=[.11-(strong?.59:.42)*hit+.38*sink,(strong?-.45:.29)*hit,(slip?-.39:.17)*hit]
    head=[-.17*hit+.15*sink,0,-.1*hit]
    pose([-136,-16,92],[156,1,68],[-.77,.55,.44],hit)
    pose([-119,-39,105],[132,-84,slip?-49:86],[-.87,.35,.64],sink)
    feet((d,f,a)=>{f[2]+=slip?(d>0?100:-24)*hit:strong?(d>0?-91:-42)*ret:d*32*hit;f[1]+=slip?(d>0?22:0)*hit:27*(d>0?bump(.1,.5):bump(.39,.78));a[0]=slip&&d>0?-.2*hit:.11*ret})
    mood=hit>.2?6:1;blink=bump(.14,.36)
  } else if(on(18,19,30,42)){
    const win=k===18,show=k===30,lose=k===19,tired=k===42,
     a=cue(.025,[.29,.245,.32,.38,.48,.27][id],.76,.99),b=cue(0,.15,.17,.38),pulse=sin(ph*2),
     hop=win?[49,72,42,51,3,17][id]*bump(.135,.424):0,
     breath=tired?(1-cos(2*ph))*(1+.22*sin(ph)):0
    hip=[a*[-16,21,-21,18,19,-14][id],hip[1]+hop-(lose?19:tired?22:0)*a-16*b+6*breath,0]
    body=[.11+(lose?[.48,.33,.45,.52,.19,.24][id]:tired?.46:-.12)*a+.12*b+.065*breath,
       a*[-.23,.37,-.23,.66,-.42,.16][id]+pulse*.12*a,[-.08,.11,.13,-.06,-.17,.06][id]*a]
    head=[a*(lose?.23:tired?.15:-.07)-.11*breath,.19*pulse*a-.47*body[1],a*[.02,-.11,.19,-.08,.18,-.06][id]]
    if(win||show){
      const wave=sin(ph*4)*a
      pose(win?[-148,id===2?-28:23,69]:[-112,-102,64],
       [[139,27,87],[140,-13,81],[142,33,92],[159,3,31],[137,24,97],[97,-29,115]][id],
       win?[-.46,.85,.35]:[-.68,.36,.59],a)
      B[1]+=wave*(show||id===4?27:10)
      if(a>.32)hand=id===2?'peace':(show||id===3||id===4)?'open':'fist'
      mood=a>.24?(show?[8,8,5,5,8,5][id]:3):0;blink=bump(.38,.47)
    } else {
      pose([-149,-57,47],[127,-112,55],[-.83,-.37,.52],a)
      mood=a>.13?(lose?4:7):1;press-=.11*a;blink=bump(.27,.44)+bump(.66,.75)
      if(lose&&a>.4&&on(19)&&[0,1,5].includes(id))hand='fist'
    }
    feet((d,f,a)=>{f[1]+=hop;f[2]+=d*.23*hop})
  }

  // ACT20 begin. Secondary acting follows the published intervals; no retiming of contacts.
  if(k>=20){
    const ref=[hip,body,head,R,B,axis,foot,footRot].map(v=>Array.isArray(v[0])?v.map(q=>q.slice()):v.slice())
    const power=[1.14,.97,1.04,1.08,.94,.90][id], delay=[-.014,-.023,.004,.014,.03,.019][id]
    const kick=(x,y,z)=>{hip=add(hip,[x,y,z])}
    const angle=(x,y,z)=>{body=add(body,[x,y,z])}
    const look=(x,y,z)=>{head=add(head,[x,y,z])}
    const handPath=(x,y,z)=>{B=add(B,[x,y,z])}
    const steer=(x,y,z)=>{axis=add(axis,[x,y,z])}
    const weight=(a,b,c,d)=>cue(a+delay,b+delay,c+delay,d+delay)
    if(on(20,21)){
      // Opposite lean into the skid; the head finds the next direction before the feet do.
      const rev=bump(0,.29),stop=cue(.08,.31,.44,.58),push=cue(.44,.605,.68,.86),echo=bump(.715,1)
      kick(dir*(-31*rev+15*stop-27*push+10*echo),-15*rev-18*stop+12*push-12*echo,-16*rev+17*push)
      angle(.16*stop-.16*push,dir*(-.27*rev+.18*stop-.19*push+.07*echo),dir*(.22*stop-.13*push-.12*rev))
      look(-.1*stop,dir*(.26*rev-.35*stop-.28*push+.12*echo),-dir*.15*stop)
      handPath(14*stop-21*push,18*stop-22*push,29*rev-18*stop)
      steer(-.08*stop,.28*rev-.21*stop+.22*push,-.17*rev+.2*push)
      feet((d,f,a)=>{if(d===dir){f[0]+=dir*14*stop;f[1]+=19*rev+16*echo}else f[1]+=23*bump(.25,.55)})
    } else if(on(22,23,24,25,31,32,35,36,37,38)){
      // Compress, spring, hold the contact line, then release the shoulders before the tip.
      const lob=on(22,23),cut=on(24,25),slide=on(31,32),run=on(35,36),reach=on(37,38)
      const load=weight(.028,.13,.17,.33),set=cue(.18,.354,.419,.571),
        fire=cue(.27,.392,.445,.62),swing=weight(.43,.606,.653,.823),
        tail=weight(.609,.742,.785,.949),echo=bump(.784,1)
      kick(dir*power*(-31*load+(reach?28:slide?22:14)*fire-15*swing+9*echo),
          power*(-25*load-(slide?15:reach?7:cut?12:3)*set+(lob?22:run?9:2)*swing-11*tail),
          -15*load+(run?24:12)*fire-9*tail)
      angle((lob?.23:.11)*load+(cut?.13:slide?.08:0)*fire-(lob?.24:.09)*swing+.065*echo,
          dir*(.09*load-.09*fire-(reach?.09:.18)*swing+.09*tail),
          dir*(.18*load-(reach?.16:slide?.12:.064)*fire+.145*swing-.07*echo))
      look(-.105*load+(lob?-.23:cut?.075:0)*set,dir*(.22*load+.145*swing-.11*tail),dir*(.12*fire-.12*swing))
      handPath(11*load+19*fire-21*tail,-13*load+12*swing,14*load-18*swing)
      R[1]+=lob?(-12*load+16*swing):cut?(18*load-7*swing):9*swing
      steer(dir*(.08*set-.11*tail),(lob?-.14:cut?.22:.1)*load+(lob?.2:cut?-.15:.08)*swing-.07*echo,.13*tail)
      if(lob)tilt+=.13*fire
      if(cut)tilt+=.18*fire
      feet((d,f,a,i)=>{
        if(d===dir){f[0]+=dir*(slide?28:reach?22:7)*set;f[1]+=21*load+15*tail;f[2]+=9*set}
        else { f[1]+=(reach?34:slide?29:cut?14:21)*swing; a[0]+=.24*swing;f[2]-=17*swing }
        if(run){
          const beat=t*tau/periods[id][2]+i*PI+.26
          f[1]+=21*max(0,sin(beat))**2*cue(0,.22,.67,1)
          f[2]+=10*cos(beat)*set
        }
      })
    } else if(on(33,34)){
      const duck=bump(0,.32),go=cue(.105,.34,.684,.956),check=bump(.73,1),stride=ph*2,
        twist=sin(stride-.42)*go
      kick(dir*(-18*duck+18*go-11*check),-26*duck+9*cos(stride*2+.28)*go-22*check,-12*duck+9*go)
      angle(.21*go+.10*duck-.09*check,dir*(.22*go-.23*duck-.11*check),-dir*.12*go+.085*twist)
      look(-.14*go,dir*(.41*duck-.14*go+.27*check),dir*.12*go)
      R[1]+=19*twist;handPath(5*go,-21*twist,-26*twist)
      steer(-.12*twist,.22*twist,.15*go)
      feet((d,f,a,i)=>{
        const high=max(0,sin(stride+i*PI+.16))
        f[1]+=go*(12+20*high*high)
        f[0]+=dir*13*go
        a[0]+=.25*high*go
      })
    } else if(on(26,27,28,41)){
      const fall=k===28,miss=k===41
      if(fall){
        // Drop to a side seat. Palm and opposite foot load before the head can rise.
        const trip=bump(0,.27),down=cue(.17,.321,.411,.615),brace=cue(.3,.42,.56,.72),lift=cue(.54,.69,.731,.89),settle=bump(.77,1)
        kick(19*trip+21*down,-18*trip-10*down+21*lift-17*settle,-17*down+28*lift)
        angle(-.18*trip-.12*down+.28*lift-.08*settle,.14*trip-.21*down+.09*lift,-.26*down-.15*brace+.131*lift)
        look(.13*trip+.21*down-.24*lift,.23*brace,-.11*trip+.155*down)
        handPath(12*brace,-58*brace,-17*brace+19*lift)
        steer(.08*down,.24*trip-.16*brace,.21*lift)
        feet((d,f,a)=>{f[2]+=d*24*trip;f[1]+=d<0?17*bump(.42,.69):18*bump(.631,.85)})
      } else {
        const gather=hold(.0,.029,.042,.094),flight=hold(.044,.122,.161,.253),crush=hold(.241,.341,.385,.48),
          support=hold(.240,.326,.400,.512),springBack=hold(.399,.492,.515,.639),late=bump(.76,1)
        kick(dir*(-22*gather+(miss?56:34)*flight+17*crush-18*springBack),-22*gather+21*flight-12*crush+16*springBack-11*late,24*flight+14*crush)
        angle(.14*gather+.10*flight+.12*crush-.13*springBack,.06*flight*dir,-dir*((miss?.28:.17)*flight-.23*gather+.1*crush-.07*springBack))
        look(-.12*gather+(miss?.22:.12)*crush,dir*(.16*flight+.18*crush-.1*springBack),dir*.11*flight)
        // Left arm catches the lean; move outboard so the fingers miss the near shoe.
        handPath(21*support,-(back?28:50)*support,16*support-27*flight)
        steer(dir*.11*flight,miss?-.24*flight+.12*crush:-.08*flight,.12*springBack)
        feet((d,f,a)=>{f[0]+=dir*31*flight;f[1]+=flight*(d===dir?16:46);a[0]+=.27*flight;f[2]-=(d===dir?12:38)*flight})
      }
    } else if(on(29,39,40)){
      const slip=k===40,heavy=k===39,pop=cue(.015,.201,.275,.527),lag=cue(.159,.336,.431,.678),catchStep=bump(.405,.896),returning=bump(.697,1)
      kick((slip?27:-22)*pop+15*catchStep,-9*pop-18*catchStep+11*returning,(heavy?-23:slip?11:-9)*lag+10*returning)
      angle(-(heavy?.27:.19)*pop+.18*catchStep-.10*returning,(heavy?-.3:.20)*pop-.16*catchStep,(slip?-.23:.15)*lag-.12*returning)
      look(.13*pop-.28*lag+.14*catchStep,(slip?.27:-.16)*lag,.14*lag)
      handPath(6*lag,23*lag-16*catchStep,16*pop-23*lag)
      steer(-.08*pop,.29*lag-.20*catchStep,.11*pop)
      feet((d,f,a)=>{f[1]+=d<0?22*catchStep:14*pop;f[2]+=(slip&&d>0?26:-10)*lag})
    } else if(k===30){
      const dip=weight(.03,.109,.139,.256),show=weight(.15,.321,.674,.855),late=weight(.34,.48,.575,.812),settle=bump(.74,1)
      const swagger=[-.18,.25,-.2,.48,-.31,.094][id],flick=sin(ph*[2,3,1,3,1,2][id])*show
      kick(-27*swagger*dip+25*swagger*show,-25*dip+11*late-12*settle,8*show)
      angle(.23*dip-.12*show,swagger*(show-dip)-.1*flick,-swagger*.52*late+.06*flick)
      look(-.15*dip+[.07,-.08,.12,-.07,-.16,.07][id]*late,-swagger*late+.11*flick,[.03,-.10,.16,-.12,.13,.01][id]*late)
      handPath(9*show,[21,28,9,-2,7,24][id]*show+13*flick,-11*show)
      steer(-.10*show,.25*flick+.12*late,.18*show)
      feet((d,f,a)=>{if(d===-1){f[1]+=[6,25,17,13,7,4][id]*dip;f[2]+=16*show}})
    } else if(k===42){
      const drop=weight(.028,.211,.702,.94),inhale=bump(.123,.476)+.67*bump(.51,.889),
        exhale=bump(.255,.661)+.61*bump(.73,1),wobble=[-.16,.17,-.11,.15,-.18,.07][id]
      kick(75*wobble*drop,12*inhale-19*exhale-7*drop,-6*drop)
      angle(.14*exhale-.16*inhale,wobble*drop,.07*exhale+wobble*.42*inhale)
      look(.14*exhale-.1*inhale,wobble*exhale,-wobble*drop)
      handPath(-9*drop,7*inhale-10*exhale,19*drop)
      steer(.045*exhale,.21*inhale-.14*exhale,.14*drop)
    }
    // Preserve the joint clearance during the deepest crouch and close exchanges.
    let m=1,n=1,q=1,h=1
    if(on(20,21)){
     m=1-.89*cue(.17,.30,.49,.63);n=m;q=.78;h=m
    } else if(on(22,23,24,25,31,32,35,36,37,38)){
      m=1-.92*cue(0,.095,.26,.34)-.93*cue(.34,.383,.466,.545)
      if(on(36,37,38))m*=1-cue(.11,.30,.475,.61)
      n=m;q=k===35?.035:m;h=m
      B[0]+=22*weight(.608,.741,.79,.95)
      if(k===24){R[1]+=18*cue(.62,.72,.87,.96);R[0]-=13*bump(.55,.86)}
      if(k===35)R[1]+=61*cue(.025,.105,.24,.338)
    } else if(on(26,27,41)){
      m=1-.92*hold(0,.024,.05,.077)-.9*hold(.078,.107,.17,.236)-.94*hold(.245,.309,.389,.463)
      n=m;h=m;q=m
    } else if(k===28){
      m=1-.90*cue(.519,.61,.74,.87);n=m;h=m
    } else if(k===30){
      R[1]+=47*cue(.018,.096,.21,.32)
      h=id===2?.28:1
    } else if(on(33,34)){
      n=.52;R[0]-=(k===34?12:8)*cue(.09,.3,.62,.84);B[1]+=36*bump(0,.34)
    } else if(on(39,40)){
      m=1-.98*cue(.26,.50,.81,.98);n=m;q=m;h=m
    } else if(k===42){
      m=1-.95*cue(.318,.42,.58,.693);h=m;n=m
    }
    hip=mix(ref[0],hip,m);body=mix(ref[1],body,m);head=mix(ref[2],head,h);
    R=mix(ref[3],R,n);B=mix(ref[4],B,n);axis=mix(ref[5],axis,n)
    feet((d,f,a,i)=>{foot[i]=mix(ref[6][i],f,q);footRot[i]=mix(ref[7][i],a,q)})
    if(on(27,41)){
      const push=hold(.20,.339,.407,.549)
      body=mix(body,[1.02,.14,.13],push)
      hip[1]+=(145-hip[1])*push
      B=mix(B,[78,-94,116],push)
      R=mix(R,[-151,-6,47],push)
      head=mix(head,[-.43,-.19,-.14],push)
    }
    if(on(26,27,28,41)){
      if(k===26)hip[1]+=10*hold(.259,.337,.433,.516)
      const brace=k===28?cue(.228,.361,.493,.6):hold(.236,.337,.406,.52)
      if(brace>0){
        const shoulder=add(hip,rot([64,147,0],body))
        const target=sub([shoulder[0]+(k===26?78:k===28?63:104),k===28?60:63,shoulder[2]+47],shoulder)
        const inv=rot(rot(rot(target,[-body[0],0,0]),[0,-body[1],0]),[0,0,-body[2]])
        B=mix(B,inv,brace)
      }
    }
  }
  // ACT20 end.
  // Respect shoulder reach and keep the racket clear of the face and ground.
  // The foot origin is the ankle; pitch rolls around the toe or heel.
  feet((d,f,a,i)=>{
   const r=a[0],y=75*cos(r)+(r>0?107:-69)*sin(r)
   f[1]=max(y,f[1])
   const offset=rot([55*d,0,0],body),dx=hip[0]+offset[0]-f[0],dz=hip[2]+offset[2]-f[2]
   hip[1]=min(hip[1],f[1]-offset[1]+sqrt(max(0,199**2-dx*dx-dz*dz)))
  })
  const world=p=>add(hip,rot(p,body)),shoulder=d=>world([d*64,147,0]),
    grip=add(shoulder(-1),rot(cap(R,k?178:188),body)),
    off=add(shoulder(1),rot(cap(B,k?178:188),body)),
    crown=world(add([0,205,0],rot([0,130,0],head)))
  off[1]=max(off[1],on(26,27,28,41)?71.8:78)
  axis=unit(axis)
  function guard(pt,r){
    const delta=sub(pt,grip),D=dist(delta),e=unit(delta),v=dot(axis,e),allow=sqrt(max(.02,1-(r/D)**2))
    if(v>allow){
      const side=unit(sub(axis,mul(e,v)))
      axis=unit(add(mul(e,allow),mul(side,sqrt(1-allow*allow))))
    }
  }
  // Keep wrist deviation in range while retaining a full follow-through.
  const ray=unit(sub(grip,shoulder(-1))),cosArm=dot(ray,axis)
  curl=min(on(5,7,14,19,26,28,36,39,42)?.20:k===18?.5:on(8,9,10,11,16,15,13)?.38:.33,curl);if(cosArm<-.37)axis=add(mul(ray,-.37),mul(unit(sub(axis,mul(ray,cosArm))),sqrt(1-.37**2)))
  if (cosArm>curl)axis=add(mul(ray,curl),mul(unit(sub(axis,mul(ray,cosArm))),sqrt(1-curl**2)))
  guard(crown,235)
  const floorSlope=max(-.91,min(.80,(122-grip[1])/310))
  if(axis[1]<floorSlope){
     const h=sqrt(1-floorSlope*floorSlope)/max(.001,hypot(axis[0],axis[2]))
     axis=unit([axis[0]*h,floorSlope,axis[2]*h])
  }
  const arm=sub(grip,shoulder(-1)),co=dot(unit(arm),axis),si=sqrt(max(0,1-co*co))
  const reach=42*si+sqrt(149*149-25.6*25.6-42*42*co*co)
  if (k && dist(arm)>reach)grip.splice(0,3,...add(shoulder(-1),mul(unit(arm),reach)))
  let [x,y,z]=axis,normal=unit([-x*z/(1+y),-z+tilt,1-z*z/(1+y)])
  normal=unit(sub(normal,mul(axis,dot(axis,normal))))
  const m=v=>mul(v,.001)
  return {hip:m(hip),body,head,foot:foot.map(m),footRot,grip:m(grip),off:m(off),axis,normal,mood,hand,ball,press:sat(press),blink}
 }
 function filtered(id,k,t){
   let p=sample(id,k,t)
   if(![22,23,25,26,31,37].includes(k))return p
   let sum=[0,0,0]
   for(let i=-4;i<=4;i++)sum=add(sum,mul(sample(id,k,max(0,min(clips[id][k].duration,t+(k===26?.015:.011)*i))).axis,5-Math.abs(i)))
   p.axis=unit(sum);if(k===26)p.axis=unit(add(p.axis,mul([.14,-.11,.05],smooth((t-.088)/.057)*(1-smooth((t-.2)/.08)))));if(k===26){
     const center=add(p.hip,rot(add([0,.205,0],rot([0,.13,0],p.head)),p.body)),delta=sub(center,p.grip),D=dist(delta),axis=unit(delta),v=dot(axis,p.axis),limit=(D*D+.31*.31-.315*.315)/(.62*D);
     if(v>limit)p.axis=add(mul(axis,limit),mul(unit(sub(p.axis,mul(axis,v))),sqrt(1-limit*limit)))
   }
   p.normal=unit(sub(p.normal,mul(p.axis,dot(p.normal,p.axis))))
   return p
 }
 // Pinned action beats. Change spacing without shifting any published impact or end time.
 function spacing(id,k,t){
   if(k<20)return t;
   const {duration:d,hit:h}=clips[id][k],dash=k===26||k===27||k===41;
   const hook=h??(k===41?.12:k===20||k===21?.251:k===28?.355:k===29||k===39||k===40?.28*d:k===42?.48*d:null);
   const before=hook!==null&&t<hook,a=before||hook===null?0:hook,b=before?hook:d;
   let v=(t-a)/(b-a),x=v*tau,coef=[1.07,1.11,.97,.92,1.02,.94][id];
   let gain=before?.42:.48,bias=before?-.24:.21;
   if(dash){gain=before?.13:.31;bias=before?-.29:-.20}
   if(k===33||k===34){gain=.23;bias=-.21}
   if(k===30||k===42){gain=.23;bias=.32}
   if(k===39||k===40||k===29){gain=.21;bias=before?.22:-.21}
   if(k===26&&before){gain=-.12;bias=.08}
   if(k===24&&!before){gain=-.045;bias=.09}
   if(k===40&&before){gain=.055;bias=-.05}
   if(k===36&&!before)bias=.13;
   return a+(b-a)*(v+coef*(-gain*sin(x)+bias*(1-cos(x)))/tau)
 }
 function pose(T,id,k,t){
   const p=filtered(id,k,spacing(id,k,t)),{hit}=clips[id][k]
   if(hit===null)return p
   const dt=t-hit,release=hit-.56
   const at=filtered(id,k,hit),target=add(at.grip,mul(at.axis,.31))
   if(k===14)p.cup=1-smooth((t-release)/.18)
   if(k===14&&t<release)p.ball=add(p.off,[0,.0424,0])
   else if(k===14&&dt<=0){
     const launch=add(sample(id,k,release).off,[0,.0424,0]),q=sat((t-release)/.56)
     p.ball=add(mix(launch,target,q),[0,1.53*q*(1-q),0])
   }else if(dt>=-.14&&dt<.18)p.ball=add(target,[dt*.36*([7,23,25,26,31,36,37].includes(k)?-1:1),dt*(k===12||k===17||k===14?-1.4:k===22||k===23?2.6:dt<0?-.81:.39)-3*dt*dt,Math.abs(dt)*4.4])
   return p
 }
 // Timed facial acting, in seconds. Pose anchors stay independent of frame rate.
 // mood is the closest atlas key, while faceTarget/from/blend drive continuous web curves.
 function perform(T,id,k,t){
  const p=pose(T,id,k,t),clip=clips[id][k],d=clip.duration,u=sat(t/d),hit=clip.hit;
  if(!k)return p
  const role=(...a)=>a[id],ready=role(1,8,1,5,8,1),aim=role(9,10,10,10,1,9),
   power=role(11,2,9,2,11,2),ease=role(1,14,5,5,8,13),start=role(1,8,5,5,8,0),
   delay=role(0,-.011,.005,.009,.014,.004);
  let curve,blink=0;
  function close(q,w=.095,amount=1){
    let v=sat((t-q)/w)
    blink=max(blink,amount*(v<.39?smooth(v/.39):1-smooth((v-.39)/.61)))
  }
  if(hit!==null){
   const slice=k===24||k===25,lob=k===22||k===23,reach=k===26||k===27||k===37||k===38;
   let attack=power,exit=ease
   if(lob)attack=role(2,1,8,9,8,9);
   if(slice)attack=role(9,11,1,1,14,8);
   if(reach)attack=role(2,11,2,11,9,11);
   if(k===14)curve=[[0,ready],[.39,9],[.78,10],[1.08,aim],[1.25,9],[1.34,attack],[1.423,attack],[1.56,13],[d,ready]]
   else {
    const A=hit<.16?10:aim;
    curve=[[0,ready],[hit*.44+delay,A],[hit*.67+delay,A],[hit-.009,attack],[hit+.052,attack],
       [hit+.13,reach?11:exit],[d-.024,reach?13:ready]];
    if(k===26||k===27)curve.splice(-1,1,[.355,role(11,9,12,6,1,11)],[.52,13],[d,ready])
   }
   if(k===14)close(.27+delay*3)
   if(reach||k===14||k===17||k===12)close(hit+.089+delay,.084,role(.55,.75,1,.92,.5,.66))
  }else if(k===30||k===18){
   const win=k===18,a=role(.21,.15,.24,.22,.32,.26);
   curve=[[0,start],[d*(a-.08),win?9:ready],[d*a,role(3,14,5,3,8,8)],
    [d*.43,role(3,3,14,5,14,5)],[d*.56,role(14,14,3,3,14,3)],
    [d*.79,role(8,8,5,14,8,5)],[d*.94,start],[d,start]]
   close(d*(.33+delay*4),.102);if(!win)close(d*(.77-delay*4),.085)
  }else if(k===19){
   curve=[[0,ready],[.11,12],[.31,role(11,4,6,4,1,4)],[.63,4],[1,role(9,11,4,13,13,1)],[1.33,13],[d,ready]]
   close(.44+delay*4,.24)
  }else if(k===42){
   curve=[[0,7],[.24,role(11,1,7,4,9,7)],[.51,7],[.77,13],[1.07,7],[1.29,1],[1.54,7],[1.8,13],[2.02,13],[2.31,7],[d,7]]
   close(.632+delay*8,.19);close(1.67+delay*6,.24,.88)
  }else if(k===41){
   curve=[[0,ready],[.088,10],[.147,2],[.223,12],[.315,12],[.418,role(11,11,4,6,1,4)],[.59,4],[d,13]]
   close(.328,.127)
  }else if(k===28){
   curve=[[0,4],[.181,11],[.35,7],[.49,9],[.625,role(2,11,1,9,8,9)],[.762,13],[d,ready]]
   close(.225+delay,.137)
  }else if([29,39,40].includes(k)){
   curve=[[0,ready],[d*.17,12],[d*.36,12],[d*.51,role(11,2,6,6,11,9)],[d*.77,k===40?4:13],[d,ready]]
   close(.36*d,.32*d)
  }else if(k===20||k===21){
   curve=[[0,ready],[.094,10],[.195,9],[.274,role(11,9,1,2,8,9)],[.39,10],[.55,ready],[d,ready]]
  }else if(k===33||k===34){
   curve=[[0,ready],[.11,10],[d*.42,10],[d*.57,aim],[d*.86,ready],[d,ready]]
  }else if(k===1){
   curve=[[0,ready],[.49,ready],[.68,10],[.98,10],[1.17,ready],[d,ready]];close(1.31+delay*9)
  }else if(k>=8&&k<=11||k===16){
   curve=[[0,ready],[d*.19,9],[d*.37,10],[d*.55,10],[d*.73,11],[d,ready]]
  }else curve=[[0,ready],[d*.41,10],[d*.64,10],[d,ready]]
  let j=1;while(j<curve.length-1&&curve[j][0]<t)j++;
  let [ta,from]=curve[j-1],[tb,to]=curve[j],blend=smooth((t-ta)/Math.max(.001,tb-ta))
  p.from=from;p.faceTarget=to;p.blend=from===to?1:blend;p.mood=blend<.5?from:to;p.blink=blink;
  return p
 }
 return [id=>clips[id],perform]

})()





















// Court ink. The component, not its colour, determines the optical response.
function courtSurface(n){
 if(/^(Face|Ear_|Neck|Glove_|ArmSkin_|LegSkin_)/.test(n))return 'skin'
 if(/^(Hair|Flare_|Pony_|Bun_|Bob|Quiff_|Lock|Tuft|Spike|Crown|Sweep)/.test(n))return 'hair'
 if(/^(Star_|Hoop_|Stud_|Lightning)/.test(n))return 'metal'
 if(/^(Shades|Frame_)/.test(n))return 'glass'
 if(/^(Trainer|Strap|Visor$)/.test(n))return 'leather'
 if(/^(Sole|Grip|Butt|Tape|Hoop$|Throat|Strings)/.test(n))return 'rubber'
 return 'cloth'
}
function aceFinish(T,root,enabled=true,sharedInk=false){
 const seen=new Set(),shared=new Map()
 const pbr={skin:[.72,0],hair:[.68,0],cloth:[.94,0],leather:[.53,0],rubber:[.87,0],glass:[.22,.18],metal:[.29,.62]}
 root.traverse(o=>{
  if(!o.isMesh)return;
  const n=o.name,surface=o.userData.surface=courtSurface(n);
  if(!o.material.isMeshStandardMaterial)return
  const kind=surface==='hair'?(/Flare|Quiff/.test(n)?2:/Pony|Bun/.test(n)?3:/HairShell/.test(n)&&root.getObjectByName('Head_1')?4:1)
   :surface==='skin'?(n==='Face'?5:/Ear/.test(n)?6:7)
   :surface==='cloth'?(/Jersey|Shorts|CourtSkirt/.test(n)?8:/Wrist|Piping|Headband|Sock|Belt|Cuff/.test(n)?9:10)
   :surface==='leather'?11:surface==='metal'?12:surface==='glass'?13:14;
  let m=o.material
  if(!shared.has(m))shared.set(m,new Map())
  let use=shared.get(m)
  if(!use.has(kind))use.set(kind,use.size?m.clone():m)
  m=o.material=use.get(kind)
  if(seen.has(m))return
  seen.add(m);m.userData.surface=surface;
  [m.roughness,m.metalness]=pbr[surface];
  if(!enabled){m.onBeforeCompile=()=>{};m.customProgramCacheKey=()=>'';m.needsUpdate=true;return}
  // Geometry batching still needs the original surface layer even when
  // several materials reuse the same compiled shader.
  if(sharedInk)m.userData.inkLayer=kind;
  m.customProgramCacheKey=()=>sharedInk?'courtInk3_guest':'courtInk3_'+kind;
  m.onBeforeCompile=shader=>{
   const vary='varying vec3 courtCoord; varying vec3 objectPoint; varying vec2 cutUV;\n'
   shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    cutUV=uv;objectPoint=position;
    courtCoord=vec3(cos(6.2831853*uv.x),sin(6.2831853*uv.x),uv.y);
   `);
   if(sharedInk)shader.uniforms.courtLayer={value:kind};
   shader.fragmentShader=(sharedInk?'uniform int courtLayer;\n':'')+vary+shader.fragmentShader.replace('#include <opaque_fragment>',`
   {
    ${sharedInk?'int layer=courtLayer;':'const int layer='+kind+';'}
    vec3 N=normalize(normal),V=normalize(vViewPosition),L=normalize(mat3(viewMatrix)*vec3(-.47,.61,.71));
    float powerScale=1.;
    #if NUM_DIR_LIGHTS > 0
     L=directionalLights[0].direction;
     powerScale=clamp(directionalLights[0].color.r/2.04,.42,1.7);
    #endif
    vec3 H=normalize(L+V),nw=inverseTransformDirection(N,viewMatrix),base=diffuseColor.rgb;
    float nl=dot(N,L),nv=clamp(dot(N,V),0.,1.),nh=max(dot(N,H),0.);
    float rim=pow(1.-nv,3.)*smoothstep(-.5,.9,nw.y-nw.x*.43);
    float wrap=smoothstep(-.67,.87,nl);
    vec3 ink=base;
    float cv=courtCoord.z;
    if(layer<=4){
     // Coordinates follow the actual sweep of the locks. Circular interpolation wraps the UV seam.
     float a=atan(courtCoord.y,courtCoord.x);
     float u=a+.085*sin(4.8*cv+a*2.)+.042*sin(7.6*cv-3.*a);
     float bands=layer==2?8.:layer==1?18.:12.;
     float phase=u*bands+.35*sin(u*3.+cv*6.);
     float w=clamp(1.-length(fwidth(courtCoord.xy))*bands*.36,0.,1.);
     float fin=sin(phase*3.+sin(u*7.+cv*4.))*.55+sin(phase*5.-cos(u*4.))*.45;
     float fibre=w*(.095*sin(phase)+.051*fin-.235*pow(max(0.,cos(phase)),8.));
     float tip=smoothstep(.0,.84,cv);
     float variation=.50+tip*.53+fibre;
     if(layer==3)variation=.89+.13*sin(cv*3.14)+fibre;
     if(layer==4)variation=.74+.32*cv+.13*fibre;
     float falloff=.4*wrap+.37*smoothstep(-.13,.07,nl)+.23*smoothstep(.42,.81,nl);
     vec3 shadow=base*vec3(.38,.23,.48)+vec3(.009,.003,.017);
     vec3 lit=base*vec3(1.22,1.12,1.08)+vec3(.013,.009,.009);
     ink=mix(shadow,lit,falloff)*variation;
     // Broken, elongated reflection ribbons. The silhouette stays solid at distance.
     float cut=.009*w*fin+.022*sin(phase)+.047*sin(3.*u);
     float stripe=cv-(layer==2?.59:layer==3?.63:.46)+.075*(1.-nh)+cut*.67;
     float belt=1.-smoothstep(.012,.052+fwidth(cv),abs(stripe));
     float shard=1.-smoothstep(.002,.014+fwidth(cv),abs(stripe+.076));
     float silk=(.19*belt+.047*shard)*smoothstep(.06,.82,nh)*(.62+.38*cos(phase));
     if(layer==4){
       silk*=.15;
       float grain=sin(127.*a+cv*72.)*sin(61.*a-cv*139.);
       ink*=1.+.13*grain*(1.-smoothstep(.002,.015,fwidth(cutUV.x)));
     }
     ink+=mix(vec3(.88,.88,1.),sqrt(base),.46)*(silk+.06*pow(nh,12.)+.21*rim);
     ink*=mix(.38,1.,smoothstep(.0,.29,nv));
     if(layer==2)ink*=mix(vec3(.70,.43,.67),vec3(1.),smoothstep(.13,.62,cv));
     ink*=1.-.098*pow(max(0.,cos(phase+.5)),18.)*w;
    }else if(layer<8){
     // Warm diffuse roll-off and gentle peach light at thin edges, no white specular dot.
     float sss=.70*smoothstep(-.79,.72,nl)+.19*smoothstep(-.28,.10,nl)+.11*max(0.,nl);
     ink=base*mix(vec3(.63,.33,.38),vec3(1.14,1.075,1.04),sss);
     ink+=vec3(.058,.009,.004)*exp(-abs(nl+.16)*4.)*smoothstep(.04,.45,base.r);
     ink+=vec3(1.,.71,.55)*(.04*pow(nh,9.)+.11*rim);
     if(layer==5){
      float browShade=smoothstep(-.044,.041,objectPoint.y);
      ink*=mix(vec3(1.),vec3(.91,.77,.81),browShade);
      ink*=mix(1.,.88,smoothstep(.091,.126,abs(objectPoint.x)));
     }
     if(layer==6)ink*=vec3(1.,.80,.79);
     ink*=mix(.62,1.,smoothstep(0.,.27,nv));
    }else if(layer<=10){
     // Matte sports jersey, elastic knit and stitching, filtered below the texel footprint.
     float angle=atan(-courtCoord.y,-courtCoord.x)+3.14159265;
     vec2 tile=vec2(angle/6.2831853,cv)*vec2(layer==8?108.:104.,layer==8?63.:36.);
     float yarn=sin(6.2831853*tile.x+.88*cos(tile.y*6.2831853));
     float weave=.053*yarn+.031*cos(tile.y*6.2831853);
     weave*=1.-smoothstep(.19,.64,max(fwidth(tile.x),fwidth(tile.y)));
     float wave=cv+.056*sin(2.*angle+.8)+.027*sin(5.*angle);
     float folds=(sin(wave*35.)*.139+sin(wave*58.+2.)*.054)*pow(abs(sin(angle)),1.45);
     float seam=min(cv,1.-cv);
     float edge=1.-smoothstep(.003,.015+fwidth(cv),abs(seam-.063));
     float thread=smoothstep(-.1,.24,sin(angle*72.))*(1.-smoothstep(.009,.015,fwidth(cutUV.x)));
     float bodyLight=.37*wrap+.41*smoothstep(-.07,.09,nl)+.22*max(0.,nl);
     ink=base*mix(vec3(.42,.39,.58),vec3(1.14,1.105,1.08),bodyLight);
     if(layer==8){
       ink*=1.+folds-.25*edge+.16*edge*thread;
       float seamX=abs(min(angle,6.2831853-angle)-2.18);
       ink*=1.-.28*(1.-smoothstep(.008,.031+fwidth(angle),seamX));
       ink*=mix(.71,1.,smoothstep(.0,.14,seam));
       float panels=sin(angle*18.+.42*sin(angle*6.));
       if(objectPoint.y<-.016)ink*=1.+(.07*panels-.135*pow(max(0.,panels),4.))*smoothstep(.016,.07,-objectPoint.y);
       if(objectPoint.y>.11)ink*=1.-.21*smoothstep(.11,.18,objectPoint.y);
     }
     if(layer==9)ink*=1.+.065*sin(angle*92.)*(1.-smoothstep(.012,.032,fwidth(angle)));
     ink=ink*(1.+weave)+(.033*pow(1.-nv,2.)+.045*rim)*vec3(.87,.92,1.);
     ink*=mix(.46,1.,smoothstep(.01,.32,nv));
    }else{
     ink=base*mix(vec3(.43,.38,.60),vec3(1.18,1.10,1.04),.6*wrap+.4*smoothstep(-.14,.09,nl));
     if(layer==12)ink+=vec3(1.,.95,.73)*(.73*pow(nh,44.)+.32*rim+.095*smoothstep(.45,.56,nw.y));
     if(layer==13)ink+=vec3(.96,.78,1.)*(.13*pow(nh,12.)+.33*rim);
     if(layer==11)ink+=vec3(.99,.98,1.)*(.09*pow(nh,19.)+.12*rim);
     ink*=mix(.57,1.,smoothstep(.03,.25,nv));
    }
    outgoingLight=mix(outgoingLight,ink*powerScale,layer==12?.76:layer==7?.81:.89);
   }
   #include <opaque_fragment>
   `)
  };m.needsUpdate=true
 })
}




// ES module tail. Three.js is injected by the caller.
export {vinylClips,vinylPose};
export function vinylUpper(T,p,hero,k,t,options) {
 return upperPose(T,p,hero,k,t,options,vinylClips(hero)[k]);
}
const states={Hold:14,Toss:14,Serve:14,Ready:1,Charge:1,SplitStep:16,Drive:6,Backhand:7,Block:15,Smash:12,Retreat:5,Sprint:4,Miss:41,Recover:28,Stagger:29,Slip:40,Portrait:30,Victory:18,Defeat:19,Fatigue:42,Jump:8,QuickJump:9,JumpForward:10,JumpBack:11,Scissor:17,Low:13,Knockback:39};
const pairs={Dive:[27,26],Shuffle:[3,2],Brake:[21,20],Lob:[22,23],Slice:[24,25],Slide:[32,31],Reach:[38,37],Turn:[34,33],RunningShot:[35,36]};
export function createVinyl(T,player=0,{light=true,demoBall=false,court=false,sharedInk=false}={}){
 const root=new T.Group();let actor,skin,last=0,fraction=0,ball,racket;
 function dispose(){if(!actor)return;const resources=new Set();actor.traverse(o=>{if(o.isMesh){if(o.skeleton)resources.add(o.skeleton);resources.add(o.geometry);resources.add(o.material);if(o.material.map)resources.add(o.material.map)}});resources.forEach(o=>o.dispose());actor.removeFromParent();actor=null}
 function sample(id,elapsed=0,wallMs=elapsed*1000,expression=-1){
  const meta=vinylClips(skin)[id];if(!meta)throw RangeError('0..42');
  last=id;fraction=Math.max(0,Math.min(1,elapsed/meta.duration));
  let p=id?vinylPose(T,skin,id,meta.duration*fraction):null;actor.userData.apply(p,expression);if(!demoBall)ball.visible=false;
  let center=racket.position.clone().addScaledVector(new T.Vector3(0,1,0).applyQuaternion(racket.quaternion),.31);
  return {id,time:fraction,grip:racket.position.clone(),racketCenter:center,normal:new T.Vector3(0,0,1).applyQuaternion(racket.quaternion),feeling:p?.mood??0,pressure:p?.press??0}
 }
 function change(i){
  if(!Number.isInteger(i)||i<0||i>5)throw RangeError('skin 0..5');
  if(actor&&i===skin)return;
  let newActor=makePlayer(T,i,court);dispose();skin=i;actor=newActor;root.add(actor);
  if(light)aceFinish(T,actor,true,sharedInk);racket=actor.getObjectByName('Racket');ball=actor.getObjectByName('TennisBall');
  sample(last,fraction*vinylClips(i)[last].duration)
 }
 function idFor(action,left=false){return pairs[action]?.[left?1:0]??states[action]??null}
 function sync({action,left=false,variant,elapsed=0,age,step,wallMs}){
  let id=variant??idFor(action,left);if(id==null)return null;
  let c=vinylClips(skin)[id];
  if(age!=null&&c.hit!=null)elapsed=age+c.hit;
  else if([2,3,4,5,33,34].includes(id)&&step!=null){let period=Math.PI*(id>30?4:2);elapsed=((step%period)+period)%period/period*c.duration}
  else if(c.loop)elapsed%=c.duration;
  return sample(id,elapsed,wallMs)
 }
 change(player);return {root,sample,sync,change,idFor,get skin(){return skin},get clips(){return vinylClips(skin)},get racket(){return racket},dispose(){dispose();root.removeFromParent()}}
}

