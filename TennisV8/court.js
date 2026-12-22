function oceanCourt(){
const T=THREE, V=T.Vector3, scene=new T.Scene(), camera=new T.PerspectiveCamera(51,9/16,.1,260)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(720,1280)
const deck=new T.Group(),cache={},mats={},pools={}
const sky=new T.HemisphereLight(0xfff9ef,0xe3b9bf,1.8)
scene.add(deck,sky)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
let sun=new T.DirectionalLight(0xfff0cd,1.78);sun.position.set(-8,15,4);scene.add(sun)
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-12,right:12,top:16,bottom:-16,near:.1,far:46});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00038;sun.shadow.normalBias=.018
let rim=new T.DirectionalLight(0xa4e9ff,1.1);rim.position.set(4,6,-9);scene.add(rim)
function obj(geometry,c,x,y,z){
 const m=new T.Mesh(geometry,mats[c]??=new T.MeshStandardMaterial({color:c,roughness:.8}))
 m.position.set(x,y,z);deck.add(m);return m
}
function tile(x,y,z,w,h,d,r,c){
 let key=[w,h,d,r].join('/')
 if(!cache[key]){
 let shape=new T.Shape(),a=w/2-r,b=d/2-r
 shape.moveTo(-a,-b);shape.lineTo(a,-b);shape.lineTo(a,b);shape.lineTo(-a,b);shape.closePath()
 let geo=new T.ExtrudeGeometry(shape,{depth:h-r*2,bevelThickness:r,bevelSize:r,bevelSegments:4,steps:1})
 geo.center();geo.rotateX(-Math.PI/2);cache[key]=geo}
 return obj(cache[key],c,x,y,z)
}
const unit=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10)
function box(x,y,z,a,b,c,col){let part=obj(unit,col,x,y,z);part.scale.set(a,b,c);return part}
function oval3(x,y,z,a,b,c,col){let part=obj(sphere,col,x,y,z);part.scale.set(a,b,c);return part}
const sea=new T.Mesh(new T.PlaneGeometry(360,360),new T.ShaderMaterial({
 uniforms:{night:{value:0},clock:{value:0}},
 vertexShader:`varying vec2 pos;void main(){vec4 w=modelMatrix*vec4(position,1.);pos=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform float night,clock;varying vec2 pos;
 void main(){
 vec2 p=pos*.42;float t=clock*.58;
 vec2 wave=p+vec2(.28*sin(p.y+t)+.15*sin(p.x*2.-t),.26*cos(p.x*.87-t));
 float a=sin(wave.x*3.+t)+cos(wave.y*4.-t*.82)+.53*cos(3.3*(wave.x-wave.y)+.7*t);
 float fade=1.-smoothstep(17.,68.,abs(pos.y));
 float b=smoothstep(1.94,2.23,a)*fade;
 vec3 col=mix(vec3(.059,.53,.55),vec3(.27,.77,.67),.51+.12*a*fade);
 col+=vec3(.4,.34,.24)*b*.52;
 float shore=abs(max(abs(pos.x)-9.72,abs(pos.y)-16.2)+.12*sin(wave.x*6.+wave.y*7.+t*3.));
 col=mix(col,vec3(.81,1.,.89),.66*(1.-smoothstep(.03,.32,shore)));
 gl_FragColor=vec4(mix(col,col*vec3(.29,.29,.57),night),1.);}`}))
sea.rotation.x=-Math.PI/2;sea.position.y=-2.32;scene.add(sea)
let seed=137;function rng(){seed=seed*16807%2147483647;return seed/2147483647}
for(let i=0;i<320;i++){
 let a=rng()*48-24,b=rng()*51-34
 if(Math.abs(a)<9&&Math.abs(b)<15)continue
 oval3(a,-2.31,b,.18+rng()*.52,.011,.04+rng()*.09,i%3?0x69c1af:0x339e96)
}
for(let n=0;n<12;n++){
 let x=(n%2?1:-1)*(n<6?5.7+rng()*5:12+rng()*3),z=n<6?-21-rng()*6:-15+(n-6)*4.8
 oval3(x,-2.28,z,3.35,.12,3,0x92e1ce)
 for(let k=0;k<3;k++){
 let a=tile(x+.3*k,-1.95+k*.93,z,5.4-k*.94,1.85,4.6-.84*k,.68,[0x36335b,0x494575,0x655b91][k]);a.rotation.y=.26*k+.4
 }
 for(let j=0;j<5;j++){let leaf=oval3(x+1.9,-.6,z+1.45,.23,1.13,.22,j%2?0xd55c83:0xef8979);leaf.rotation.z=(j-2)*.42}
}
for(let x of [-1,1]){
 for(let z of [-10,6,14]){
 let X=x*11.25
 oval3(X,-2.3,z,2.45,.22,2.2,0xfbc779)
 let trunk=obj(new T.CylinderGeometry(.24,.42,4,9),0xac623d,X,-.25,z)
 for(let i=0;i<9;i++){
 let a=i*.698,leaf=oval3(X+1.16*Math.sin(a),1.9,z+1.16*Math.cos(a),.63,.18,1.86,i%2?0x79bc1c:0x3e9528)
 leaf.rotation.order='YXZ';leaf.rotation.y=a;leaf.rotation.x=.24
 }
 }
}
for(let i=-4;i<=4;i++)for(let j=-7;j<=7;j++){
 if(Math.abs(i)<4&&Math.abs(j)<7)continue
 if(j===7)continue
 tile(i*2.12,-1.34,j*2.16,2.14,1.53,2.18,.23,choiceSeed([0x96654b,0xad775b,0xaa7657,0x95684e]))
}
function choiceSeed(arr){return arr[Math.floor(rng()*arr.length)]}
tile(0,-.59,0,18.9,1,31.2,.28,0x116879)
const stage={rain:{value:0},night:{value:0},clock:{value:0},spot:{value:new T.Vector2()},pulse:{value:0},color:{value:new T.Color()}}
const floor=new T.Mesh(new T.PlaneGeometry(18.68,30.8),new T.ShaderMaterial({
 uniforms:stage,vertexShader:`varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 p;uniform float rain,night,clock,pulse;uniform vec2 spot;uniform vec3 color;
 float hash21(vec2 x){
 vec3 h=fract(vec3(x.xyx)*vec3(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
 }
 float noise2(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec4 h=vec4(hash21(i),hash21(i+vec2(1.,0.)),hash21(i+vec2(0.,1.)),hash21(i+vec2(1.)));
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
 }
 void main(){
 vec2 a=abs(p);
 float inside=step(a.x,6.8)*step(a.y,11.);
 float shade=1.-.12*length(p/vec2(10.,17.));
 vec3 clay=mix(vec3(.91,.35,.21),vec3(1.,.56,.32),.55+.36*cos(p.y*.32)+.09*sin(p.x*.86));
 vec3 day=mix(vec3(.035,.68,.67),clay,inside);
 vec3 dark=mix(vec3(.147,.127,.298),vec3(.12,.27,.45)+.055*cos(.47*p.y),inside);
 vec3 c=mix(day,dark,night)*shade;
 c*=1.-.14*smoothstep(7.5,9.25,a.x);
 c*=1.-.21*(1.-smoothstep(.0,.16,abs(p.y+.53)))*step(a.x,7.2);
 float grit=fract(sin(dot(floor(p*69.),vec2(41.2,83.7)))*3214.67);
 c+=(grit-.5)*.031;
 float strip=step(abs(a.x-7.45),.045)*step(a.y,10.9)*step(.38,fract(p.y*1.43));
 c+=strip*mix(vec3(.15),vec3(.85,.07,.33),night);
 c+=night*vec3(.04,.21,.34)*exp(-abs(a.x-6.8)*3.);
 vec2 wind=mat2(.82,.57,-.57,.82)*p*.134+clock*vec2(.103,-.059)+vec2(5.,3.);
 float cover=noise2(wind)*.62+noise2(wind*2.1)*.27+noise2(wind*4.1)*.11;
 float shadow=smoothstep(.41,.62,cover);
 vec3 lilac=c*vec3(.68,.76,.94)+vec3(.045,.066,.17);
 c=mix(c,lilac,(.36*shadow+.52*smoothstep(.49,.53,cover))*(1.-night*.77));
 c=mix(c,c*vec3(.76,.9,1.03)+.06*noise2(p*.42),rain*.83);
 float d=length(p-spot);
 c+=color*pulse*(.6*exp(-d*1.4)+.36*exp(-abs(d-2.8*(1.-pulse))*13.));
 gl_FragColor=vec4(c,1.);
 }`}))
floor.rotation.x=-Math.PI/2;scene.add(floor)
const shadowGround=new T.Mesh(floor.geometry,new T.ShadowMaterial({color:0x53378b,opacity:.27,depthWrite:false}))
shadowGround.receiveShadow=true;shadowGround.rotation.x=-Math.PI/2;shadowGround.position.y=.006;scene.add(shadowGround)
const drops=new T.InstancedMesh(new T.BoxGeometry(.014,.25,.014),new T.MeshBasicMaterial({color:0xc0efff,transparent:true,depthWrite:false}),320)
drops.frustumCulled=false;scene.add(drops)
function weather(){
 const haze=(Math.sin(time*.32)+1)*.5,rain=clamp((Math.sin(time*.152-1.7)-.58)/.42,0,1)
 stage.rain.value=rain;drops.visible=rain>.01
 if(drops.visible){
 drops.material.opacity=.43*rain
 for(let i=0;i<320;i++){
  let y=10*(1-((i*.618+time*1.55)%1))
  dummy.position.set((i*7.13)%24-12+y*.19,y,(i*11.29)%36-18)
  dummy.rotation.set(.09,0,-.19);dummy.scale.setScalar(1);dummy.updateMatrix();drops.setMatrixAt(i,dummy.matrix)
 }
 drops.instanceMatrix.needsUpdate=true
 }
 sun.position.set(-8+2.6*Math.sin(time*.087),15,4+2*Math.cos(time*.087))
 sun.intensity*=1-.17*haze-.42*rain
 sky.color.setRGB(1-.26*rain,.946-.11*rain,.92+.08*rain)
 shadowGround.material.opacity=(ace?.14:.3)*(1-.67*rain-.19*haze)
}
for(let x of [-6.8,-6.15,6.15,6.8])box(x,.009,0,.094,.016,22.08,0xfffaf0)
for(let z of [-11,-6,6,11])box(0,.01,z,Math.abs(z)>9?13.68:12.31,.018,.098,0xfffaf0)
box(0,.009,0,.086,.016,12,0xfffaf0)
for(let j of [-1,1]){
 tile(j*7.11,.61,0,.28,1.42,.32,.07,0x273250)
 tile(j*7.11,1.32,0,.34,.17,.38,.074,0xf7f0df)
 box(j*7.11,1.15,0,.31,.13,.35,0x55c9cc)
}
for(let i=-47;i<=47;i++)box(i*.149,.64,0,.018,1.11,.017,0x293354)
for(let i=1;i<9;i++)box(0,i*.142,0,14.12,.021,.017,0x262442)
box(0,1.21,0,14.16,.106,.082,0xfffaf1)
box(0,.605,0,.071,1.18,.04,0xfffaf1)
for(let i=0;i<19;i++){
 let a=rng()*22-11,z=(rng()-.5)*29
 if(Math.abs(a)<8)z=(z>0?1:-1)*(16.8+rng()*3)
 const shape=new T.Shape()
 for(let j=0;j<10;j++){let angle=j*.628,r=j%2?.242:.52;shape[j?'lineTo':'moveTo'](r*Math.cos(angle),r*Math.sin(angle))}
 let star=obj(new T.ExtrudeGeometry(shape,{depth:.07,bevelSize:.057,bevelThickness:.05}),i%2?0xff8978:0xffcf37,a,-2.18,z);star.rotation.x=-Math.PI/2
}
// Beach grandstand and harbour
for(let sign of [-1,1]){
 for(let j=0;j<11;j++){
  let z=-13.3+j*2.52
  box(sign*8.12,.37,z,.16,.78,2.53,j%3?0x123452:0xe34c48)
  box(sign*8.12,.79,z,.21,.09,2.52,0xfffbdd)
 }
 for(let j=0;j<4;j++){
  let x=sign*(1.11+j*2.22)
  box(x,.43,-13.65,2.23,.88,.18,j%2?0x113955:0xe64a45)
  box(x,.91,-13.65,2.23,.09,.2,0xfff9dc)
  for(let d of [-1,0,1])box(x+.31*d,.44,-13.53,.119,.38,.045,0xfef5d9).rotation.z=-.46
 }
 let x=sign*6.3
 obj(new T.CylinderGeometry(.078,.087,4,9),0xfffaf3,x,1,-16.7)
 for(let j=0;j<10;j++)obj(new T.CylinderGeometry(.08,1.79,.88,3,1,true,j*.62832,.62832),j%2?0xfff3d9:sign<0?0xf84632:0x0b9bbe,x,3.32,-16.7)
 oval3(x,3.85,-16.7,.14,.17,.14,0xffbd25)
}
for(let sign of [-1,1]){
 let x=sign*9.1,z=-16.1
 for(let k=0;k<10;k++)obj(new T.CylinderGeometry(.26,.34,.65,9),k%2?0xb56a35:0xda894a,x-sign*k*.12,k*.56-.36,z)
 for(let k=0;k<11;k++){
  const angle=k*2.4
  for(let i=0;i<4;i++){
   let r=.5+i*.72,leaf=oval3(x-sign*1.1+r*Math.sin(angle),5.03+.58*Math.sin(i*.96)-i*.22,z+r*Math.cos(angle),.51-i*.058,.15,.78,k%2?0x25a456:0x83cd38)
   leaf.rotation.order='YXZ';leaf.rotation.y=angle;leaf.rotation.x=(i-1)*.42
  }
 }
}
const tower=(y,r,R,h,c)=>obj(new T.CylinderGeometry(r,R,h,12),c,-1.34,y-1.23,-21)
oval3(-1.34,-2,-21,3.2,.49,2.85,0xffce71)
for(let j=0;j<6;j++)tower(-1+j*1.02,1-j*.09,1.09-j*.09,1.04,j%2?0xf44837:0xfff2d4)
tower(4.66,.98,.96,.19,0x133650);tower(5.14,.5,.51,.87,0xffce4c);tower(5.77,.04,.86,.59,0xe94732)
for(let x of [2,5]){let z=x===2?-21:-28
 oval3(x,-1.75,z,1.42,.44,.7,0xff9136)
 box(x,.17,z,.08,4,.08,0x39365b)
 for(let d of [-1,1]){let shape=new T.Shape();shape.moveTo(0,0);shape.lineTo(d*1.35,0);shape.lineTo(0,d>0?3.65:2.9);shape.closePath()
 let sail=obj(new T.ShapeGeometry(shape),d>0?0xff7146:0xfff1ce,x,-1.1,z);sail.material.side=T.DoubleSide}
}
// Batch static scenery by material for the mobile view.
let batches=new Map()
for(let m of deck.children){
 let group=batches.get(m.material)||{v:[],n:[],ix:[]};batches.set(m.material,group)
 m.updateMatrix();let v=new V(),nm=new T.Matrix3().getNormalMatrix(m.matrix),geo=m.geometry,start=group.v.length/3
 for(let i=0;i<geo.attributes.position.count;i++){
 v.fromBufferAttribute(geo.attributes.position,i).applyMatrix4(m.matrix);group.v.push(v.x,v.y,v.z)
 v.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(nm);group.n.push(v.x,v.y,v.z)}
 if(geo.index)for(let t of geo.index.array)group.ix.push(start+t)
 else for(let i=0;i<geo.attributes.position.count;i++)group.ix.push(start+i)
}
deck.clear()
for(let [mat,b] of batches){let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(b.v,3));geo.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));geo.setIndex(b.ix);deck.add(new T.Mesh(geo,mat))}
batches.clear()
const footwork=[0,1].map(()=>({x:0,z:0,t:-1,step:0,run:0,lean:0,wind:0}))
function moveCycle(side,a,b){
 const f=footwork[side],dt=time-f.t
 if(f.t<0||dt<0||dt>.14||phase==='ready'||Math.hypot(a-f.x,b-f.z)>2.1){
  f.run=f.lean=f.wind=f.forward=f.brake=f.launch=f.sprint=f.back=f.shuffle=0
  f.step=0;f.anchorX=a;f.anchorZ=b;f.running=false
 }else if(dt>0){
  const dx=a-f.x,dz=b-f.z,distance=Math.hypot(dx,dz)
  const speed=phase==='live'?clamp(distance/(dt*8.4),0,1.45):0
  const x=dx/Math.max(.001,distance),z=dz*(side?1:-1)/Math.max(.001,distance)
  const reversal=f.lean*x+f.forward*z<-.42
  const ease=h=>1-Math.exp(-dt*h)
  f.brake*=Math.exp(-dt*10);f.launch*=Math.exp(-dt*8)
  if(f.running&&(speed<.15||reversal)){
   f.brake=Math.min(1,f.run);f.running=false;f.anchorX=a;f.anchorZ=b
  }
  if(!f.running&&speed>.24&&Math.hypot(a-f.anchorX,b-f.anchorZ)>.24){
   f.running=true;f.launch=Math.min(1,speed)
  }
  const drive=f.running?Math.min(1.06,speed):0
  f.run+=(drive-f.run)*ease(drive>f.run?19:23)
  if(f.run<.015)f.run=0
  f.lean+=((f.running?x:0)-f.lean)*ease(14)
  f.forward+=((f.running?z:0)-f.forward)*ease(14)
  f.sprint+=(clamp((speed-.84)/.48,0,1)*drive-f.sprint)*ease(11)
  f.shuffle+=(clamp((Math.abs(x)-.45)*2,0,1)*drive-f.shuffle)*ease(15)
  f.back+=(clamp((-z-.25)*1.45,0,1)*drive-f.back)*ease(13)
  // Preserve phase across speed changes. Steps follow distance, not render frames.
  if(f.running)f.step+=Math.min(distance*(3.7-1.44*Math.min(1,speed)+.34*f.shuffle),dt*18.8)
  const wind=!side&&phase==='live'&&!ball.to?clamp((ball.plant||0)/.19,0,1):0
  f.wind+=(wind-f.wind)*ease(22)
 }
 f.t=time;f.x=a;f.z=b
 return f
}
const models=names.map((_,i)=>{let a=athlete(i);a.traverse(m=>{if(m.isMesh&&m.geometry.attributes.position.count>60)m.castShadow=true});scene.add(a);return a})
const shade=(x,z,a,b,opacity)=>{let shadow=new T.Mesh(new T.CircleGeometry(1,40),new T.MeshBasicMaterial({color:0x291c3b,transparent:true,opacity,depthWrite:false}));shadow.rotation.x=-Math.PI*.5;shadow.scale.set(a,b,1);shadow.position.set(x,.035,z);scene.add(shadow);return shadow}

const cast=[0,1].map(()=>[shade(0,0,.38,.91,.17),shade(0,0,.42,.33,.18)])
// Camera-facing tapered ribbons. The same depth buffer hides effects behind the net and players.
// Keep distance along the path independent of the display refresh rate.
function samplePath(fake,points,limit){
 let x=fake===2?5:fake?3:0,length=0
 const end=new V(),start=new V()
 let j=0
 const read=(i,p)=>p.set(trail[i][x],Math.max(.14,trail[i][2]),fake===true?(trail[i][6]??trail[i][1]):trail[i][1])
 for(let i=1;i<trail.length;i++){
  read(i-1,start);read(i,end)
  length+=start.distanceTo(end)
 }
 length=Math.min(limit,length)
 if(length<.045)return 0
 let dist=0
 for(let i=1;i<trail.length&&j<32;i++){
 read(i-1,start);read(i,end)
 const delta=start.distanceTo(end)
 if(delta<.00001)continue
 while(j<32&&j*length/31<=dist+delta+.000001){
 points[j].lerpVectors(start,end,(j*length/31-dist)/delta);j++
 }
 dist+=delta
 }
 return j
}
const dragon=new T.Group();scene.add(dragon)
function scalePart(root,geo,col,x,y,z,sx,sy,sz){
 const part=new T.Mesh(geo,new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.28,roughness:.42}))
 part.position.set(x,y,z);part.scale.set(sx,sy,sz);root.add(part);return part
}
const salt=0xffe071,jade=0x00b78e,crestGeo=new T.ConeGeometry(1,1,7)
scalePart(dragon,sphere,jade,0,0,0,.56,.43,.65)
scalePart(dragon,sphere,0x93fff0,0,-.07,.49,.41,.24,.4)
for(let side of [-1,1]){
 const part=(g,c,x,y,z,a,b,d)=>scalePart(dragon,g,c,x*side,y,z,a,b,d)
 part(sphere,0x11224a,.34,.19,.377,.176,.118,.133)
 part(sphere,0xfff59c,.362,.23,.456,.121,.079,.099)
 part(sphere,0x18e1bd,.31,.336,.275,.31,.081,.17).rotation.z=side*.45
 part(crestGeo,salt,.44,.48,-.39,.14,1.09,.145).rotation.set(-.97,0,-side*.49)
 for(let j=0;j<3;j++)part(crestGeo,j%2?salt:0x33ffc3,.48,.18-j*.17,-.37,.19,1.26,.16).rotation.set(-1.93,0,-side*(.81-j*.15))
 const path=new T.CatmullRomCurve3([new V(.18*side,.02,.75),new V(.82*side,.06,.26),new V(.93*side,.19,-.6),new V(1.22*side,.25,-1.3)])
 dragon.add(new T.Mesh(new T.TubeGeometry(path,20,.026,6,false),new T.MeshBasicMaterial({color:salt})))
}
// Scale opacity falls off along the spine, independent of frame rate.
const spineGeo=sphere.clone(),spineFade=new T.InstancedBufferAttribute(new Float32Array(31),1)
spineGeo.setAttribute('veil',spineFade)
const scales=new T.InstancedMesh(spineGeo,new T.MeshStandardMaterial({roughness:.24,emissive:0x008064,emissiveIntensity:.45,transparent:true,depthWrite:false}),31)
scales.material.onBeforeCompile=shader=>{
 shader.vertexShader='attribute float veil; varying float vVeil;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vVeil=veil;')
 shader.fragmentShader='varying float vVeil;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.a*=vVeil;')
}
scales.frustumCulled=false;scene.add(scales);dragon.visible=scales.visible=false
for(let i=0;i<31;i++)scales.setColorAt(i,new T.Color(i%2?0x06ab88:0x1ad4ac))
const axis=new V(0,0,1)
const ribbon=(fake)=>{
 const echo=fake===true?scales.clone():null
 if(echo){echo.visible=false;echo.frustumCulled=false;scene.add(echo)}
// 31 flame samples x 2 chips + 8 mentor pairs. Bound writes even for future effects.
const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:false}),80)
sparks.frustumCulled=false;scene.add(sparks)
const ember=new T.Color(),point=new V(),axisDir=new V()
const geom=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(32*6),3),uv=new T.BufferAttribute(new Float32Array(32*4),2),indices=[]
geom.setAttribute('position',pos);geom.setAttribute('uv',uv)
for(let k=0;k<31;k++){let j=2*k;indices.push(j,j+1,j+2,j+1,j+3,j+2)}
geom.setIndex(indices)
const mat=new T.ShaderMaterial({depthWrite:false,side:T.DoubleSide,transparent:true,uniforms:{pair:{value:-1},clock:{value:0},dye:{value:new T.Color()},style:{value:0},hot:{value:0}},
vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`varying vec2 v;uniform float clock,style,hot,pair;uniform vec3 dye;
float band(float d,float w){return 1.-smoothstep(w,w+.045,abs(d));}
float randomCell(vec2 p){
 vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
}
float flowing(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(randomCell(i),randomCell(i+vec2(1.,0.)),f.x),mix(randomCell(i+vec2(0.,1.)),randomCell(i+vec2(1.,1.)),f.x),f.y);
}
float zig(float n){return asin(sin(n))*.63662;}
void main(){
 float u=v.x,y=v.y*2.-1.,t=clock*9.;
 vec2 uvFlow=vec2(u*12.-t*.76,y*2.4);
 float turbulence=flowing(uvFlow)*.68+flowing(uvFlow*2.48)*.32;
 float wave=sin(u*15.-t)*.055+.125*(turbulence-.5);
 float white=0.;
 float l=band(y-wave,.074),glow=exp(-4.*abs(y)),edge=0.;
 vec3 c=dye;
 if(style<0.){
  l=band(y,.085);edge=band(abs(y)-.29,.025)*.55;
 }else if(style==0.){
  float f=.19+.38*turbulence+.13*sin(u*18.-t+4.*y);
  float flame=smoothstep(.12,.65,f+.18-abs(y));
  white=flame*flame*.65;
  y+=.14*(turbulence-.5);
  l+=band(abs(y)-f*turbulence,.025)*.43;
  edge=band(abs(y)-f,.049)+.62*band(abs(y)-.68-.13*sin(u*25.-t),.02);
  c=mix(vec3(1.,.12,.018),vec3(1.,.82,.08),1.-smoothstep(.05,.49,abs(y)));
  glow+=.68*(1.-smoothstep(.05,f+.24,abs(y)));
 }else if(style==1.){
  float bolt=.15*zig(47.*u+t)+.056*zig(99.*u-t);
  l=band(y-bolt,.037);
  float k=fract(4.*u-.12*t),dir=sign(sin(3.14159*(4.*u-.12*t)));
  edge=band(y-bolt-dir*(.74*k+.15*zig(k*17.)),.015)*(1.-.48*k);
  edge+=.65*band(y+.23*zig(u*29.-t)+.07*zig(118.*u+t),.009);white=.32*edge;
  glow=exp(-3.6*abs(y-bolt));c=vec3(.035,.49,1.);
 }else if(style==2.){
  white=.45*step(.68,turbulence);
  float shard=abs(fract(u*9.-t*.11)-.5);
  l=band(y,.05)+band(shard+abs(y)*.53-.38,.024);
  edge=band(abs(y)-.18-.64*shard,.035);c=vec3(.11,.76,1.);
 }else if(style==3.){
  l=band(y-.43*sin(18.*u-t),.036);edge=band(y+.48*sin(18.*u-t),.023)+band(abs(y)-.74,.02);
 }else if(style==4.){
  y+=.15*(turbulence-.5);
  float s=.51*sin(u*12.-t);
  l=band(abs(y)-abs(s),.061);edge=band(y+.26*cos(24.*u+t),.019);
  float lens=length(vec2((u-.27)*5.,y*.81));
  edge+=band(lens-.49,.03)+.65*band(lens-.58,.013);
  l+=band(lens-.24,.025)*smoothstep(.2,.6,turbulence);
  c=mix(vec3(.47,.09,1.),vec3(1.,.27,.86),smoothstep(-.32,.32,y));
 }else{
  vec2 star=vec2(fract(5.*u-.09*t)-.5,y-.43*sin(u*19.-t));
  edge=band(abs(y)-.43,.018)+1.-smoothstep(.07,.15,sqrt(abs(star.x*star.y))+.16*length(star));
  edge+=band(y+.55*sin(15.*u-t),.012);c=vec3(1.,.63,.06);
 }
 if(pair>=0.){
   float braid=sin(21.*u-8.*clock+pair)*.58;
   float band2=band(y-braid,.14+.055*sin(pair+u*42.));
   c=mix(c,dye,.85*band2);edge+=band2*.66;
   if(pair==0.)edge+=band(abs(y)-.53-.18*sin(36.*u-17.*clock),.034)*step(.23,fract(8.*u-3.*clock));
   if(pair==5.){
    vec2 ray=vec2(fract(u*7.-clock*1.8)-.5,y-braid);
    edge+=1.-smoothstep(.03,.095,abs(ray.x*ray.y)+.16*length(ray));
   }
   if(pair==1.)edge+=band(y-.45*zig(44.*u-13.*clock),.04);
   if(pair==2.)edge+=step(.66,fract(u*12.))*band(abs(y)-.6,.1);
   if(pair==3.)edge+=band(y+braid,.08);
   if(pair==4.)edge+=band(length(vec2(fract(6.*u)-.5,y))-.32,.04);
   if(pair==5.)edge+=band(abs(y)-.4*abs(zig(32.*u)),.05);
 }
 float a=(glow*.46+l+edge*.83)*(1.-smoothstep(.13,1.,u))*(1.-smoothstep(.84,1.,abs(y)));
 float taper=1.-smoothstep(.52,1.,u);
 float fibers=band(abs(y-wave)-.52-.16*turbulence,.009)*hot*taper;
 vec3 lit=mix(c,vec3(1.),clamp(.93*l+.48*edge+white+.2*fibers,0.,1.));
 gl_FragColor=vec4(lit,clamp(a*(.77+.18*hot)+.34*fibers,0.,.88));
}`})
const mesh=new T.Mesh(geom,mat);mesh.frustumCulled=false;scene.add(mesh)
// Second, wider pass provides a soft light falloff without a full-screen blur.
const spill=new T.Mesh(geom,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:mat.uniforms,
 vertexShader:`varying vec2 st;attribute vec3 spread;void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position+spread,1.);}`,
 fragmentShader:`varying vec2 st;uniform vec3 dye;uniform float hot;void main(){
 float a=1.-st.x,b=abs(st.y*2.-1.);
 gl_FragColor=vec4(dye,(.065+.105*hot)*a*a*exp(-4.7*b*b));
 }`}))
const spread=new T.BufferAttribute(new Float32Array(192),3);geom.setAttribute('spread',spread);spill.frustumCulled=false;scene.add(spill)
const dir=new V(),eye=new V(),edge=new V(),path=Array.from({length:32},()=>new V())
return ()=>{
 if(!fake)dragon.visible=scales.visible=false
 if(echo)echo.visible=false
 spill.visible=sparks.visible=mesh.visible=false
 if(ball.hidden||fake===2&&(!ball.dest||ball.trimmed)||phase!=='live'||(fake&&!ball.split)||trail.length<2)return
 const hot=ball.finisher>=0||ball.mix>=0,kind=ball.element??-1
 const n=samplePath(fake,path,time-ball.flashAt<.15?12:hot?8.8:ball.special?5.6:turns>=4?6.1:3.45)
 if(n<2)return
 spill.visible=mesh.visible=true;mat.uniforms.style.value=kind;mat.uniforms.clock.value=time;mat.uniforms.hot.value=hot?1:0;mat.uniforms.pair.value=ball.mix??-1
 mat.uniforms.dye.value.set(ball.mix>=0?fxColors[ball.mix]:ball.tint||'#ffd534').convertLinearToSRGB()
 const drake=ball.finisher===3&&!fake
 if(drake&&scales.userData.partner!==ball.guest){
  scales.userData.partner=ball.guest
  const edge=ball.guest<0?0x06ab88:palette[ball.guest]
  for(let j=0;j<31;j++)scales.setColorAt(j,new T.Color(j%3?edge:0x12ce9b))
  scales.instanceColor.needsUpdate=true;scales.material.emissive.set(edge);scales.material.emissiveIntensity=.21
  dragon.traverse(o=>{if(!o.material)return;const mat=o.material;mat.userData.base??=mat.color.clone()
   mat.color.copy(mat.userData.base)
   if(ball.guest>=0&&mat.userData.base.g>.45)mat.color.lerp(new T.Color(edge),.62)
  })
 }
 const fade=Math.min(1,Math.max(0,ball.age*6))
 let num=0
 function chip(at,r,h,angle,color){
  if(num>=sparks.instanceMatrix.count)return
  dummy.position.copy(at);dummy.rotation.set(.35,angle*.24,angle);dummy.scale.set(r,h,r*.9);dummy.updateMatrix()
  sparks.setMatrixAt(num,dummy.matrix);sparks.setColorAt(num++,ember.set(color))
 }
 for(let j=0;j<n;j++){
 const p=path[j],u=j/(n-1)
 dir.subVectors(path[Math.max(0,j-1)],path[Math.min(n-1,j+1)])
 eye.subVectors(camera.position,p);edge.crossVectors(dir,eye).normalize()

 if(echo&&ball.finisher===3){
  echo.visible=true;echo.count=n-1;echo.instanceMatrix.needsUpdate=true
  const radius=(.375-.25*u)*fade
  dummy.position.copy(p).addScaledVector(edge,.26*Math.sin(12*u-time*10)*u)
  dummy.quaternion.setFromUnitVectors(axis,axisDir.copy(dir).normalize())
  dummy.scale.set(radius,radius,radius*1.74);dummy.updateMatrix()
  if(j>0)echo.setMatrixAt(j-1,dummy.matrix)
 }
 if(drake){
  dragon.visible=scales.visible=true
  const r=(.375-.29*u)*fade
  dummy.position.copy(p).addScaledVector(edge,.26*Math.sin(12*u-time*10)*u)
  dummy.quaternion.setFromUnitVectors(axis,axisDir.copy(dir).normalize());dummy.scale.set(r,r,Math.max(.27,r*1.7)*fade);dummy.updateMatrix()
  if(j===4){dragon.position.copy(dummy.position);dragon.lookAt(path[0]);dragon.scale.setScalar(1.07*fade)}
  if(j>0){
   scales.setMatrixAt(j-1,dummy.matrix)
   spineFade.setX(j-1,(.55+.1*Math.sin(16*u-time*9))*(1-u*.95)*fade*flightGlow.value)
  }
  if(j%2===0&&j>3){
    point.copy(dummy.position);point.y+=r*.93;chip(point,r*.34,r*.83,-.4,0xffda61)
  }
 }
 if(hot&&!drake&&j>0){
  let theta=time*9+u*20,sign=j%2?1:-1,len=fade*(1-u*.86),wave=Math.sin(theta)
  point.copy(p)
  if(kind===0){
   point.addScaledVector(edge,sign*(.32+.39*Math.sin(u*8+time*4)**2));point.y+=.44*u+.22*Math.cos(theta)
   chip(point,.124*len,.38*len,sign*.46, j%3?0xff7618:0xffdf64)
   point.addScaledVector(edge,sign*.28);point.y+=.36*Math.sin(j*54+time*4)
   chip(point,.054*len,.115*len,sign*.72,0xffcf45)
  }else if(kind===1&&j%4===0){
   point.addScaledVector(edge,.42*wave);chip(point,.052*len,.52*len,theta,0xe4fbff)
   chip(point,.052*len,.32*len,theta+1.57,0x52ccff)
  }else if(kind===2&&j%2===0){
   point.addScaledVector(edge,(j%4?1:-1)*(.58+.26*wave));point.y+=.22*Math.cos(theta)
   chip(point,.14*len,.52*len,theta*.4,j%4?0xb3ffff:0x74d9ff)
  }else if(kind===4&&j%3===0){
   point.addScaledVector(edge,.74*wave);point.y+=.39*Math.cos(theta)
   chip(point,.082*len,.2*len,theta,0xf18bff)
  }else if(kind===5&&j%5===0){
   point.addScaledVector(edge,.81*wave)
   chip(point,.065*len,.43*len,.32,0xfffacc);chip(point,.065*len,.35*len,1.89,0xffc250)
  }
 }
 if(ball.mix>=0&&j%4===1&&num<sparks.instanceMatrix.count-1){
   const a=time*10+u*19,r=(1-u)*fade
   point.copy(p).addScaledVector(edge,.66*Math.cos(a));point.y+=.52*Math.sin(a)
   chip(point,.09*r,(ball.mix===1?.64:.3)*r,a,palette[ball.mix])
   if(ball.mix===5)chip(point,.07*r,.35*r,a+1.57,0xffe676)
 }
 edge.multiplyScalar((time-ball.flashAt<.15?1.42:hot?(drake?1.14:.91):ball.special?.55:.28)*(1.-.54*u))
 for(let side=0;side<=1;side++){let s=side?1:-1;pos.setXYZ(j*2+side,p.x+edge.x*s,p.y+edge.y*s,p.z+edge.z*s);uv.setXY(j*2+side,u,side);spread.setXYZ(j*2+side,edge.x*s*1.1,edge.y*s*1.1,edge.z*s*1.1)}
 }
 if(num){
 sparks.visible=true;sparks.count=num;sparks.instanceMatrix.needsUpdate=true;sparks.instanceColor.needsUpdate=true
 }
 if(drake){spineFade.needsUpdate=true;scales.count=n-1;scales.instanceMatrix.needsUpdate=true}
 geom.setDrawRange(0,(n-1)*6);spread.needsUpdate=pos.needsUpdate=uv.needsUpdate=true
}
}
const ribbons=[ribbon(false),ribbon(true),ribbon(2)]
const strands=[0,1,2].map(()=>{let a=shade(0,0,.235,.17,.46);return a})
function project(x,z,h=0){let p=new V(x,h,z).project(camera),s=800*camera.projectionMatrix.elements[5]/Math.max(1,-new V(x,h,z).applyMatrix4(camera.matrixWorldInverse).z);return [450+p.x*450,800-p.y*800,s]}
// Stencilled court lettering remains in perspective with the baseline.
const mark=document.createElement('canvas');mark.width=1024;mark.height=176
const ink=mark.getContext('2d')
ink.fillStyle='#ffffff';ink.textAlign='center';ink.font='italic 1000 112px Arial Black,Arial';ink.fillText('HEATWAVE',570,134)
ink.save();ink.translate(164,91);ink.rotate(-.65)
ink.beginPath();ink.arc(0,0,54,0,Math.PI*2);ink.fill()
ink.globalCompositeOperation='destination-out';ink.lineWidth=9
for(let j of [-1,1]){ink.beginPath();ink.arc(j*88,0,66,0,Math.PI*2);ink.stroke()}
ink.restore()
const logo=new T.Mesh(new T.PlaneGeometry(6.92,1.36),new T.MeshBasicMaterial({map:new T.CanvasTexture(mark),transparent:true,opacity:.38,depthWrite:false}))
logo.rotation.x=-Math.PI/2;logo.position.set(0,.011,13.37);scene.add(logo)
const fans=[],dummy=new T.Object3D(),crowd=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({roughness:.82}),1300)
scene.add(crowd);crowd.frustumCulled=false
const neon=new T.MeshBasicMaterial({color:0xffebbe})
for(let side of [-1,1]){
 for(let row=0;row<3;row++){
  box(side*(8.78+row*.88),row*.63,-1,.96,.79,26.2,0x233958)
  box(0,row*.63,-14.35-row*.9,16,.82,.96,0x233958)
  for(let j=0;j<27;j++)fans.push([side*(8.78+row*.88),row*.63,-13.6+j*.97,j])
  for(let j=0;j<8;j++)fans.push([side*(.47+j*.96),row*.63,-14.35-row*.9,j])
 }
 for(let j=0;j<6;j++){
 box(side*(4.24+j*.45),.023,13.38,.25,.024,.082,0xffebbe).material=neon
}
 box(side*8.01,.8,-1,.08,.09,26,0xffebbe).material=neon
}
const colorsFan=[0x22bdaa,0xf9584c,0xffbd27,0x3284cf,0x854cbc,0xf7eec7],pigment=new T.Color()
fans.forEach((f,i)=>[choiceSeed(colorsFan),choiceSeed([0xffcc94,0xd98e66,0xffdbb0]),choiceSeed(colorsFan),0x151634,0x151634,0xfffaf7].forEach((c,j)=>crowd.setColorAt(i*6+j,pigment.setHex(c))))
crowd.count=fans.length*6
function animateStand(){
 let n=0
 function part(x,y,z,w,h,d,rot=0){dummy.position.set(x,y,z);dummy.rotation.set(0,rot,0);dummy.scale.set(w,h,d);dummy.updateMatrix();crowd.setMatrixAt(n++,dummy.matrix)}
 for(let [x,y,z,j] of fans){
 let r=Math.atan2(ball.x-x,ball.z-z),a=Math.sin(r),b=Math.cos(r),h=y+1.22+(.074+(ace||hot()||phase==='point'?.32:0))*Math.max(0,Math.sin(time*(ace?10:5)+j*7.2+y))
 part(x,h-.49,z,.36,.43,.35);part(x,h,z,.398,.413,.397);part(x,h+.24,z,.43,.236,.43)
 for(let d of [-1,1])part(x+a*.37+b*d*.13,h+.015,z+b*.37-a*d*.13,.049,.08,.05)
 part(x+a*.29,h+.195,z+b*.29,.36,.053,.25,r)
 }
 crowd.instanceMatrix.needsUpdate=true
}
// Ground decals participate in the court depth test. Opaque shoes occlude the ring.
function decal(size,uniforms,fragmentShader){
 const m=new T.Mesh(new T.PlaneGeometry(size,size),new T.ShaderMaterial({
  uniforms,transparent:true,depthTest:true,depthWrite:false,
  vertexShader:`varying vec2 st;void main(){st=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:'varying vec2 st;uniform float clock;'+fragmentShader}))
 m.rotation.x=-Math.PI/2;scene.add(m);return m
}
const targets=[0,1,2].map(()=>decal(3.2,{clock:{value:0},eta:{value:1},charge:{value:0},ghost:{value:0},standing:{value:0},spin:{value:0}},`
 uniform float eta,charge,ghost,standing,spin;
 float stroke(float x,float d){return 1.-smoothstep(d,d+.022,abs(x));}
 void main(){
 float r=length(st),a=atan(st.y,st.x),rad=.334;
 float tick=step(.974,cos(a*4.));
 float ring=stroke(r-rad,.022);
 float dotLight=1.-smoothstep(.055,.087,r);
 float closing=stroke(r-rad-.14-.21*eta,.019)*step(.942,cos(a*4.+3.14159))*.86;
 float marks=tick*stroke(r-rad-.077,.026);
 float halo=exp(-15.*abs(r-rad));
 float charged=step(fract(.75-a/6.283185),charge)*stroke(r-rad,.051);
 vec3 tone=mix(vec3(1.,.81,.13),vec3(.21,1.,.66),standing);
 tone=mix(tone,vec3(.87,.56,1.),ghost);
 float chevron=step(.5,abs(spin))*stroke(st.x*sign(spin)+abs(st.y)-.57,.017)*(1.-smoothstep(.09,.12,abs(st.y)));
 float k=max(dotLight,ring)+marks+closing+charged+chevron;
 vec3 c=mix(vec3(.26,.12,.025),tone,clamp(k+.24+halo*.36,0.,1.));
 c+=vec3(.32,.3,.54)*(dotLight+charged+ring*.58);
 float alpha=clamp(.27*(1.-smoothstep(.34,.39,r))+.52*halo+k,0.,1.);
 gl_FragColor=vec4(c,alpha);
 }`))
function showTargets(){
 targets.forEach((m,i)=>{
 m.visible=phase==='live'&&!(ball.split&&ball.trimmed&&i===ball.cutLane)&&(!ball.hidden||ball.warn)&&!ball.bounced&&(!i||i===1&&ball.warn&&(ball.combo==='14'||ball.combo==='54')||!!ball.split&&(!!ball.dest||i===1))
 if(!m.visible)return
 const fakeZ=ball.fakeDepth??ball.tz
 m.position.set(ball.warn?(i?-1:1)*ball.fakeX:ball.dest&&ball.split?ball.dest[i]:i?(ball.fakeTarget??-ball.tx):(ball.forecast??ball.tx),.021,i?fakeZ:ball.tz)
 const U=m.material.uniforms
 U.eta.value=Math.max(0,1-ball.age/ball.duration)
 U.charge.value=Math.min(1,(ball.plant||0)/.19);U.standing.value=ball.plant>0?1:0
 U.ghost.value=ball.split||ball.warn?1:0;U.spin.value=ball.split?0:ball.spin
 })
}
const gauge=decal(2.64,{saves:{value:0},clock:{value:0},amount:{value:0}},`
 uniform float saves,amount;float inkDiamond(vec2 p){return 1.-smoothstep(.075,.096,abs(p.x)+abs(p.y));}
 void main(){
 float r=length(st),d=abs(r-.775),theta=fract(.75-atan(st.y,st.x)/6.283185);
 float segment=smoothstep(.008,.036,abs(fract(theta*4.+.5)-.5));
 float filled=step(theta,amount);
 float ready=step(.999,amount);
 float band=1.-smoothstep(.028,.055,d);
 vec3 tint=mix(vec3(.48,.93,1.),vec3(1.,.82,.19),ready);
 float shine=exp(-60.*abs(theta-fract(clock*.61)));
 float soft=exp(-d*12.)*(.14+.15*ready*(1.+sin(clock*6.)));
 vec3 c=mix(vec3(.08,.22,.32),tint+shine*.42,filled);
 float pip=step(.5,saves)*inkDiamond(st-vec2(.81,-.36))+step(1.5,saves)*inkDiamond(st-vec2(.66,-.60));
 gl_FragColor=vec4(mix(c,vec3(.62,1.,.91),pip),max(pip,segment*(band*.89*filled+soft*filled)));
 }`)
const sigil=decal(7.6,{clock:{value:0},age:{value:0},kind:{value:0},tone:{value:new T.Color()}},`
 uniform float age,kind;uniform vec3 tone;
 float ink(float d,float w){return 1.-smoothstep(w,w+.014,abs(d));}
 void main(){
 float r=length(st),a=atan(st.y,st.x),s=age;
 float wave=.14+.78*(1.-pow(1.-s,3.));
 float ring=ink(r-wave,.009)+.65*ink(r-wave+.057,.003)*step(.32,sin(a*26.-s*15.));
 float form=0.;
 if(kind==0.)form=pow(max(0.,sin(12.*a-6.*r+2.*s)),4.)*ink(r-.51*wave-.1*sin(a*12.-6.*r),.09);
 else if(kind==1.)form=ink(r-wave*.69-.095*asin(sin(a*9.+s*9.))-.03*sin(a*43.),.014);
 else if(kind==2.){
  // Fold into six sectors for a branching ice crystal.
  float angle=abs(mod(a+.523599,1.047198)-.523599);
  vec2 q=r*vec2(cos(angle),sin(angle))/wave;
  float branches=max(ink(q.x-q.y-.36,.018),ink(q.x-q.y-.58,.015));
  form=max(ink(q.y,.014)*step(q.x,.93),branches*step(q.y,.19));
  ring=ink(r-wave,.009)*step(.82,cos(6.*a));
 }
 else if(kind==3.)form=ink(sin(a*2.-r*10.+s*12.)*.22,.027)*step(r,wave);
 else if(kind==4.)form=ink(r-.55*wave-.18*sin(a*3.-s*8.),.026)+ink(r-.55*wave+.18*sin(a*3.-s*8.),.012);
 else form=ink(r-wave*.74,.011)+step(.85,cos(a*24.))*ink(r-.58*wave,.045)+ink(sin(a-s*11.)*r,.009)*step(r,wave*.55);
 float light=clamp(ring+form,0.,1.);
 gl_FragColor=vec4(mix(tone,vec3(1.),.62*light),(.92*light+.29*exp(-abs(r-wave)*18.))*(1.-smoothstep(.46,1.,s)));
 }`)
const flecks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending}),48)
flecks.frustumCulled=false;scene.add(flecks)
function powerFX(){
 const overlap=targets.some(m=>m.visible&&Math.hypot(m.position.x-x,m.position.z-z)<1.72)
 gauge.visible=phase!=='point'&&training<0&&!overlap
 gauge.position.set(x,.023,z)
 gauge.material.uniforms.saves.value=rescue[0];gauge.material.uniforms.amount.value=energy[0]/4;gauge.material.uniforms.clock.value=time
 const t=focus?clamp((time-focus.time+.38-hitstop)/.94,0,1):1
 sigil.visible=flecks.visible=t<1
 if(t===1)return 0
 if(Math.hypot(focus.px-x,focus.pz-z)<1.8)gauge.visible=false
 const id=focus.id,col=fxColors[id],U=sigil.material.uniforms
 sigil.position.set(focus.px,.032,focus.pz);U.tone.value.set(col).convertLinearToSRGB();U.age.value=t;U.kind.value=id
 flecks.material.color.set(col);flecks.material.opacity=Math.sin(t*Math.PI)*.86
 for(let j=0;j<48;j++){
  const a=j*2.4+t*[1,0,.4,6,-3,2][id],u=(j%7)/7,f=Math.sin(t*Math.PI)
  let r=(.64+u*2.24)*(.38+.62*f),h=.12+f*(.3+(j%5)*.53)
  if(id===3||id===4)h=3.4*t+u-.45
  dummy.position.set(focus.px+r*Math.cos(a),h,focus.pz+r*Math.sin(a))
  dummy.rotation.set(t*4,a,id===1?-.62:id===3?a:.15*Math.sin(j))
  dummy.scale.set(.047*f,(id===2?.48:id===1?.31:.16)*f,.063*f)
  dummy.updateMatrix();flecks.setMatrixAt(j,dummy.matrix)
 }
 flecks.instanceMatrix.needsUpdate=true
 return Math.sin(Math.PI*t)
}
// Sample the real racket head in world space, joining only adjacent samples of the same stroke.
function sweepMesh(){
 const geo=new T.BufferGeometry(),coords=new T.BufferAttribute(new Float32Array(120),3),uv=new T.BufferAttribute(new Float32Array(80),2),idx=[]
 for(let i=0;i<19;i++){let v=i*2;idx.push(v,v+1,v+2,v+2,v+1,v+3)}
 geo.setAttribute('position',coords);geo.setAttribute('uv',uv);geo.setIndex(idx)
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{dye:{value:new T.Color()}},
 vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 st;uniform vec3 dye;void main(){
 float l=1.-smoothstep(.0,.18,abs(st.y-.8));
 gl_FragColor=vec4(dye+vec3(.74)*l,(.52*sin(3.14159*st.y)+l*.66)*pow(1.-st.x,1.6));}`})
 const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh)
 let history=[],previous
 return (bat,shot,t)=>{
  mesh.visible=false
  if(previous!==shot){history=[];previous=shot}
  if(!shot||phase!=='live'||t<0||t>(shot.ult?.65:.37))return
  bat.updateWorldMatrix(true,false)
  if(t!==history[0]?.t)history.unshift({t,a:new V(0,-.62,0).applyMatrix4(bat.matrixWorld),b:new V(0,-1.55,0).applyMatrix4(bat.matrixWorld)})
  const span=shot.ult?.21:.107
  history=history.slice(0,20).filter(sample=>t-sample.t<span)
  if(history.length<2)return
  mat.uniforms.dye.value.set(fxColors[shot.kind]||'#ffe799').convertLinearToSRGB()
  history.forEach(({a,b,t:start},i)=>{
   coords.setXYZ(2*i,a.x,a.y,a.z);coords.setXYZ(2*i+1,b.x,b.y,b.z)
   uv.setXY(2*i,(t-start)/span,0);uv.setXY(2*i+1,(t-start)/span,1)
  })
  coords.needsUpdate=uv.needsUpdate=true;geo.setDrawRange(0,6*(history.length-1));mesh.visible=true
 }
}
const sweeps=[sweepMesh(),sweepMesh()]
const glow=new T.PointLight(0xff646b,0,32);scene.add(glow)
function emotion(m,win,t){
 const p=m.parts
 expression(m,win?'joy':'hurt',t)
 p.ArmL.rotation.z=win?2.54+.35*Math.sin(t*9):.15
 p.ArmR.rotation.z=win?-2.2:-.22
 p.Spine.rotation.x=win?-.12:.4
 p.Head.rotation.x=win?-.16:.43

 if(win)m.position.y+=.48*Math.max(0,Math.sin(t*7))
}
let prize
function celebrate(t,win){
 if(!prize){prize=new T.Scene();prize.add(new T.HemisphereLight(0xfffafa,0xffceac,2.2),sun.clone(),rim.clone())}
 let m=models[hero];prize.add(m);m.visible=true;m.position.set(0,0,0);m.scale.setScalar(1);m.rotation.set(0,.24*Math.sin(t*3),0)
 for(let j of [-1,1])m.parts['Iris'+j].material.emissive.setHex(0)
 pose(m,t,0,0,true);emotion(m,win,t)
 sun.color.setHex(0xfff0cd);rim.color.setHex(0xa4e9ff);rim.intensity=1.1;camera.position.set(0,1.5,7.65);camera.fov=42;camera.lookAt(0,1.78,0);camera.updateProjectionMatrix()
 renderer.render(prize,camera);scene.add(m);return renderer.domElement
}
// Motion echoes follow actual steps and decay during idle play.
const flowWake=[0,1].map(()=>{
 const m=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0x5dffed,transparent:true,opacity:.78,depthWrite:false,blending:T.AdditiveBlending}),24)
 m.frustumCulled=false;scene.add(m)
 return {m,track:[]}
})
function flowTrail(side,x,z,moving){
 for(let j of [-1,1]){
  const iris=moving.parts['Iris'+j]
  if(!iris.userData.flow){const original=iris.material;iris.material=original.clone();iris.material.onBeforeCompile=original.onBeforeCompile;iris.userData.flow=true}
  iris.material.emissive.setHex(0)
 }
 const {m,track}=flowWake[side],f=growth[side].flow
 m.visible=f>0&&phase==='live'
 if(!m.visible){track.length=0;return}
 const color=side?0xff9949:0x60fff0
 for(let j of [-1,1])moving.parts['Iris'+j].material.emissive.setHex(color).multiplyScalar(.65)
 m.material.color.setHex(color)
 if(!track.length||time-track[0].t>.016)track.unshift({x,z,t:time})
 track.length=Math.min(track.length,24)
 let n=0
 for(let j=0;j<track.length;j++){
 const p=track[j],life=1-(time-p.t)/.44
 if(life<=0)break
 const a=j*2.4+time*8
 dummy.position.set(p.x+Math.sin(a)*.59,.12+.88*(1-life),p.z+.44*Math.cos(a))
 dummy.rotation.set(0,a,.55*Math.sin(a));dummy.scale.set(.055*life,.21*life,.055*life);dummy.updateMatrix();m.setMatrixAt(n++,dummy.matrix)
 }
 m.count=n;m.instanceMatrix.needsUpdate=true
}
let twin=null
// Court-side seats and reusable three-dimensional shot emblems.
const afterImages=[[],[]]
const bench=Array.from({length:2},(_,i)=>{
 const side=i===1,s=side?-1:1,x=s*3.3,z=s*12.65
 box(x,.48,z,1.32,.22,1.1,0x284263)
 box(x,.68,z+s*.49,1.32,.52,.2,0x365477)
 for(const j of [-1,1])box(x+j*.52,.24,z,.13,.48,.85,0x182438)
 return {x,z,s,beam:oval3(x,1,z,.1,.1,.1,0xffffaa)}
})
const fxGroup=()=>{const a=new T.Group();scene.add(a);return a}
const fist=fxGroup(),fork=fxGroup(),ice=fxGroup(),sunstar=fxGroup()
const gem=new T.OctahedronGeometry(1),hoop=new T.TorusGeometry(1,.065,6,44)
// One faceted guard on each side of the athlete, depth-tested with the court.
const iceGuards=[0,1].map(()=>{
 const group=fxGroup()
 for(const dir of [-1,1]){
  const shard=scalePart(group,gem,0x48dfff,dir*.94,.84,0,.155,.44,.18)
  shard.rotation.z=-dir*.23
  scalePart(group,gem,0xe5ffff,dir*1.17,.69,0,.082,.22,.10).rotation.z=-dir*.48
 }
 return group
})
scalePart(fist,sphere,0xc73112,0,0,-.56,.82,.63,.85)
for(let i=0;i<4;i++){
 const x=(i-1.5)*.39
 scalePart(fist,sphere,0xef2b08,x,.11,-.12,.255,.54,.46)
 scalePart(fist,sphere,0xffec81,x,.35,.04,.19,.28,.3)
}
scalePart(fist,sphere,0xff9230,-.54,-.26,.04,.48,.29,.38).rotation.z=.57
for(let i=0;i<10;i++){
 const a=i*.628
 scalePart(fist,crestGeo,i%2?0xffad0b:0xff4926,.58*Math.cos(a),.45*Math.sin(a),-1.14,.33,1.5+i%3*.5,.32).rotation.x=-1.57
}
for(let i=-1;i<=1;i++){
 scalePart(fork,gem,0x75adff,i*.61,.75+Math.abs(i)*.46,0,.23,.88,.22)
 scalePart(fork,unit,0xc2f7ff,i*.61,1.85,0,.105,1.18,.12)
 scalePart(fork,unit,0x9173ff,i*.31,2.36,0,.19,.88,.2).rotation.z=i*.99
}
scalePart(fork,gem,0xeaffff,0,4.1,0,.16,2.22,.16)
for(let i=0;i<9;i++){
 const a=i*2.4
 let m=scalePart(ice,gem,i%2?0x5ccfff:0xc5fcff,Math.sin(a)*.86,.7,Math.cos(a)*.86,.31,1+i%3*.44,.36)
 m.rotation.z=-Math.sin(a)*.48;m.rotation.x=Math.cos(a)*.48
}
scalePart(ice,gem,0x86e7ff,0,1.3,0,.64,2.45,.6)
for(let i=0;i<4;i++)scalePart(sunstar,gem,i%2?0xff953f:0xffed87,0,0,0,.18,i%2?.69:1,.17).rotation.z=i*.785
const voids=[0,1,2].map(()=>{
 let m=fxGroup()
 scalePart(m,sphere,0x280548,0,0,0,.43,.43,.43)
 for(let i=0;i<2;i++)scalePart(m,hoop,i?0xa336ef:0xeea4ff,0,0,0,.74-i*.13,.74-i*.13,.69).rotation.x=i*1.21
 return m
})
const accents=Array.from({length:18},(_,i)=>scalePart(scene,gem,0xffffff,0,0,0,.08,.15,.08))
const tracks9=[0,1].map(()=>Array.from({length:12},()=>{let sole=shade(0,0,.12,.23,.14),heel=shade(0,0,1,1,.14);sole.add(heel);heel.rotation.set(0,0,0);heel.position.set(0,-1.64,0);heel.scale.set(.76,.55,1);return sole}))
// A thin luminous edge preserves the silhouette while the interior shimmers.
const fxTime={value:0},flightGlow={value:1}
function veilParts(root,strength,mode,fade=flightGlow){
 root.children.forEach((o,j)=>{
  const base=o.material
  o.material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{clock:fxTime,life:fade,ink:{value:base.color},alpha:{value:strength(j)},typeId:{value:mode}},
   vertexShader:`
    varying vec3 localP,viewN,viewDir;
    void main(){
     vec4 pos=modelViewMatrix*vec4(position,1.);
     viewDir=-pos.xyz;localP=position;viewN=normalMatrix*normal;
     gl_Position=projectionMatrix*pos;
    }`,
   fragmentShader:`
    varying vec3 localP,viewN,viewDir;
    uniform vec3 ink;uniform float alpha,clock,typeId,life;
    void main(){
     vec3 n=normalize(viewN);
     float rim=pow(1.-abs(clamp(dot(n,normalize(viewDir)),-1.,1.)),2.);
     float flicker=sin(localP.z*10.+clock*14.+sin(localP.x*8.-clock*5.)*1.6);
     float light=.5+.5*dot(n,normalize(vec3(-.4,.8,.5)));
     float glint=smoothstep(.72,.98,flicker);
     vec3 hue=pow(ink,vec3(.455))*(.63+.42*light);
     vec3 shine=vec3(1.);
     if(typeId==0.){
      shine=vec3(1.,.98,.65);
      hue=mix(hue,vec3(1.,.23,.01),.19+.15*flicker);
      hue*=.74+.28*light;
      glint=max(glint,smoothstep(.85,.98,sin(21.*localP.x+flicker*2.)));
      rim=min(1.,rim*1.55);
     }else if(typeId==2.){
      glint=smoothstep(.94,1.,cos(13.*localP.y+5.*localP.x-clock*2.));
      shine=vec3(.8,1.,1.);
     }
     vec3 c=mix(hue,shine,clamp(.58*rim+.38*glint+.11*light,0.,1.));
     gl_FragColor=vec4(c,life*min(.96,alpha*(.83+.13*flicker+.32*rim+.16*glint)));
    }`
  })
  base.dispose()
 })
}
veilParts(fist,j=>j===0?.61:j>9?.30:j%2?.85:.94,0)
veilParts(fork,j=>j%3===1?.91:.52,1)
veilParts(ice,j=>j===9?.6:.49,2,{value:1})
veilParts(sunstar,j=>j%2?.5:.82,5)
voids.forEach(o=>veilParts(o,j=>j?.55:.78,4))
dragon.children.forEach((o,j)=>{
 o.material.transparent=true;o.material.depthWrite=false
 o.material.opacity=j<2?.77:o.geometry===crestGeo?.61:.94
})
const starArc=scalePart(sunstar,hoop,0xffeb93,0,0,0,1.16,.44,.25)
starArc.material.transparent=true;starArc.material.depthWrite=false;starArc.material.opacity=.42
accents.forEach(o=>{o.material.transparent=true;o.material.depthWrite=false})
// Only the current player's hold advances their wind-up. The opponent cannot rewind it.
function strokeAge(shot,now,remaining){
 if(!shot)return 99
 const age=Math.max(0,now-shot.t)
 if(!shot.ult)return age
 const hold=shot.hold||0
 return age+.17*(hold?clamp(1-remaining/hold,0,1):1)
}
const partners=[{},{}],twinFist=fist.clone(),otherDragon=dragon.clone()
const twinIce=ice.clone(),leadIce=ice.clone()
scene.add(twinFist,otherDragon,twinIce,leadIce)
const seals=Array.from({length:3},()=>scalePart(scene,hoop,0xffffff,0,0,0,1,1,1))
seals.forEach(o=>{o.material.transparent=true;o.material.depthWrite=false;o.material.opacity=.42})
// Element-specific geometry follows both the real ball and any surviving illusions.
const emblems=seals.map(()=>{
 const root=fxGroup()
 for(let j=0;j<12;j++){
  const shard=scalePart(root,gem,0xfff0b1,0,0,0,.1,.3,.1)
  shard.material.flatShading=true
 }
 return root
})
function decorate(root,seal,p){
 root.visible=seal.visible
 if(!root.visible)return
 const k=p.guest,s=p.united?1:.65,t=time*9+p.age*4
 root.position.copy(seal.position);root.scale.setScalar(s)
 root.children.forEach((m,j)=>{
  const a=t+j*Math.PI/6,b=Math.sin(a),c=Math.cos(a),odd=j%2
  m.material.color.set(odd?palette[k]:[0xffbc1c,0xfffead,0xc9ffff,0x95ffd6,0xf59aff,0xffee7e][k]);m.material.emissive.copy(m.material.color)
  const r=k===1?.77+.19*odd:k===4?.68:.76+.14*Math.sin(t+j)
  m.position.set(c*r,b*r,.28*Math.sin(a*2))
  m.rotation.set(0,0,a)
  if(k===0){m.rotation.x=1.22;m.position.z+=(p.to?1:-1)*(.32+odd*.15);m.scale.set(.125,.38+.25*odd,.11)}
  if(k===1){m.rotation.z+=odd?.58:-.58;m.scale.set(.057,.39,.063)}
  if(k===2){m.rotation.z-=1.57;m.scale.set(.12,.23+odd*.17,.11)}
  if(k===3){m.rotation.z+=.18;m.scale.set(.06,.36,.06);m.position.z+=.43*b}
  if(k===4){m.position.y*=.46;m.scale.set(.09,.18,.09)}
  if(k===5){m.rotation.z-=1.57;m.scale.set(.055,.13+(j%3===0?.33:0),.05)}
 })
}
function partnerSwing(side,m,shot,hit,style){
 const cache=partners[side]
 if(cache.active)cache.active.visible=false
 if(!shot?.combo||phase!=='live'||ball.to===side)return
 const dur=shot.ult?shot.hold:0
 const age=time-shot.t,limit=shot.ult?.39:.25
 if(age>=limit)return
 const id=shot.guest,projection=cache[id]??=athlete(id)
 if(!projection.parent){
  const colors=new Set()
  projection.traverse(o=>{if(o.isMesh){
   o.material=o.material.clone();o.material.transparent=true;o.material.depthWrite=false
   o.material.color.lerp(new T.Color(palette[id]),.21);colors.add(o.material)
  }})
  projection.tones=colors;scene.add(projection)
 }
 cache.active=projection;projection.visible=true
 const fade=1-age/limit,t=dur?clamp(1-hitstop/dur,0,1):1
 projection.tones.forEach(mat=>mat.opacity=fade*(shot.debut?.78:shot.ult?.58:.36))
 projection.position.copy(m.position);projection.rotation.copy(m.rotation)
 projection.position.x+=shot.partnerSide*(shot.debut?1.7:1.13)*(.65+.35*fade)
 projection.position.z+=(side?-1:1)*.83
 projection.position.y+=.1+.22*Math.sin(t*Math.PI)
 projection.scale.setScalar(shot.debut?.76:.64)
 pose(projection,time+t*.4,0,hit,true,style,0,0)
 projection.parts.Spine.rotation.y+=(1-t)*.54
 // Different follow-through silhouettes, with a common contact frame.
 const accent=Math.sin(Math.PI*clamp(age/limit,0,1))
 projection.parts.Spine.rotation.x+=[.29,.17,-.09,.07,-.13,.13][id]*accent
 projection.parts.Spine.rotation.y+=[.18,-.25,.10,.50,-.46,.28][id]*accent
 projection.parts.ArmL.rotation.z+=[.25,.42,.17,.60,.52,.30][id]*accent
}
function matchFX(){
 const px=x,pz=z,p=ball,on=phase==='live',kind=on&&(!p.united||hitstop<=.07)?p.finisher:-1,pos=new V(p.x,Math.max(.24,p.h),p.z)
 fxTime.value=time
 flightGlow.value=p.bounced?clamp(1-(time-lastDrop)/.24,0,1):.48+.52*clamp((p.age||0)*7,0,1)
 fist.children.forEach((part,j)=>{
  if(j>=10)part.scale.y=1.5+j%3*.46+.38*Math.sin(time*17+j*2)
 })
 starArc.rotation.y=time*4
 iceGuards.forEach((guard,i)=>{
  guard.visible=on&&!!wards[i]
  if(!guard.visible)return
  guard.position.set(i?ai:x,.078*Math.sin(time*5),i?-aiZ:z)
  guard.children.forEach((shard,j)=>{shard.rotation.y=time*2+j})
 })
 bench.forEach((seat,i)=>{
  const k=i,d=growth[k],index=0,id=d.perks[index],{x,z,s,beam}=seat
  beam.visible=false
  if(seat.model)seat.model.visible=false
  if(id==null)return
  if(seat.id!==id){
   if(seat.model)scene.remove(seat.model)
   seat.pool??=[];seat.model=seat.pool[id]??=athlete(id);seat.id=id;scene.add(seat.model)
  }
  let m=seat.model,age=time-d.joined[index],pulse=time-(d.pulse??-9),stand=ace||hot()||pulse<.6||phase==='point'&&lastWin===k
  m.visible=true;m.scale.setScalar(.43);m.rotation.y=s>0?Math.PI:0
  m.position.set(x,(stand?.04:.22)+Math.max(0,.55-age)*1.5+(stand?.12*Math.abs(Math.sin(time*7+i)):0),z)
  const prepare=d.level&&d.meter>=2&&p.to===k&&!p.bounced
  pose(m,time,0,prepare?.27:1,true,'Drive',0,0)
  const b=m.parts
  b.Head.rotation.y=clamp((x-p.x)*s*.1,-.6,.6)
  for(let j of ['L','R']){
   b['Hip'+j].rotation.x=stand?0:-1.45;b['Knee'+j].rotation.x=stand?.16:1.49
   b['Arm'+j].rotation.z=(j==='R'?-1:1)*(stand?2.3+.44*Math.sin(time*10+i):.48+.22*Math.sin(time*6))
  }
  if(age<.8){b.ArmL.rotation.z=2.17+Math.sin(age*11)*.32;m.rotation.y+=.38*Math.sin(age*4)}
  b.Racket.visible=prepare||pulse>=0&&pulse<.51;if(prepare)b.ArmR.rotation.x-=1.3;else if(b.Racket.visible)b.ArmR.rotation.x-=Math.sin(pulse*6)*1.56
  if(pulse>=0&&pulse<.45&&(p.guest===id&&k!==p.to||age<.45)){
   beam.visible=true;beam.material=mats[palette[id]]??=new T.MeshBasicMaterial({color:palette[id]})
   beam.position.set(x,1.4,z).lerp(new V(k?ai:px,1,k?-aiZ:pz),pulse/.45);beam.position.y+=Math.sin(pulse*7)
  }
 })
 fist.visible=kind===0
 twinFist.visible=kind===0&&!!p.split
 if(twinFist.visible){twinFist.position.set(p.ghost,pos.y,p.z);twinFist.lookAt(-p.tx,.2,p.tz)}
 otherDragon.visible=kind===3&&!!p.split
 if(otherDragon.visible){otherDragon.position.set(p.ghost,pos.y,p.z);otherDragon.lookAt(-p.tx,.2,p.tz)}
 seals.forEach((m,i)=>{
  m.visible=on&&(!p.united||hitstop<=.07)&&!!p.combo&&!p.hidden&&!p.bounced&&(!i||!!p.split&&(i===1||!!p.dest&&!p.trimmed))
  if(!m.visible){emblems[i].visible=false;return}
  m.position.set(i===2?p.third:i?p.ghost:p.x,pos.y,i===1?p.ghostZ??p.z:p.z)
  m.material.color.set(palette[p.guest]);m.material.emissive.copy(m.material.color)
  const s=(p.united?.84:.45)+.08*Math.cos(p.age*17)
  m.scale.set(s,s,s);m.rotation.set(.4+p.age*(p.guest+3),p.age*6,.6);decorate(emblems[i],m,p)
 });fork.visible=kind===1&&!p.hidden&&!p.bounced;ice.visible=lastMark?.kind===2&&time-lastDrop<.52;sunstar.visible=kind===5
 fist.position.copy(pos);fist.lookAt(p.tx,.2,p.tz+(p.to?-2:2))
 fist.scale.setScalar(1.13+.065*Math.sin(p.age*16||0))
 twinFist.scale.copy(fist.scale)
 fork.position.copy(pos)
 for(const [j,pillar] of [leadIce,twinIce].entries()){
  pillar.visible=p.combo==='24'&&!!p.split
  if(pillar.visible){
   pillar.position.set(j?p.fakeTarget:p.tx,-.15,p.tz+(j?Math.sign(p.tz)*Math.min(3.8,11-Math.abs(p.tz)):0))
   pillar.scale.set(.41,.48*Math.min(1,p.age*3),.41)
  }
 }
 if(ice.visible){
  // Open the view of a close receiver before the second bounce.
  const gap=Math.hypot(lastMark.x-(lastMark.z>0?x:ai),lastMark.z-(lastMark.z>0?z:-aiZ))
  let dt=time-lastDrop,rise=Math.min(1,dt/.083),melt=1-clamp((dt-.16)/.36,0,1)
  rise*=.58+.42*clamp((gap-1.6)/1.25,0,1)
  ice.position.set(lastMark.x,-.16,lastMark.z);ice.scale.set(.87*melt,.84*rise*melt,.87*melt)
 }
 fork.scale.set(1.2,1.8,1.2)
 sunstar.position.copy(pos);sunstar.rotation.z=time*6;sunstar.scale.setScalar(1.19+.17*Math.cos(time*10))
 voids.forEach((m,i)=>{
  m.visible=kind===4&&(!i||!!p.split&&!(i===2&&p.trimmed))
  if(!m.visible)return
  m.position.copy(pos);if(i){m.position.x=i===1?p.ghost:p.third;if(i===1&&p.ghostZ!=null)m.position.z=p.ghostZ}
  m.rotation.set(.28,time*2+i,time*3)
 })
 const code=hitstop>.07?'':p.combo||'',impact=time-lastDrop<.25&&p.bounced
 accents.forEach((m,i)=>{
  const a=i*2.4+(impact?0:time*9),u=i/18
  m.visible=on&&!p.hidden&&(!!code||impact||kind>=0&&!p.bounced)
  if(!m.visible)return
  const e=code?Number(code[i%2]):p.element
  m.material.opacity=impact?.85*(1-(time-lastDrop)/.25):.8-.58*u
  m.material.color.set(e===1?(i%2?0x7cbaff:0xc9ecff):palette[e]||'#ffeaa2');m.material.emissive.copy(m.material.color)
  m.scale.set(.06,.21,.065);m.rotation.set(0,0,a)
  if(impact){
   let r=.45+(time-lastDrop)*6
   m.position.set(p.tx+Math.sin(a)*r,.1+Math.sin(u*3)*.5,p.tz+Math.cos(a)*r)
   if(kind===0){m.material.color.set(0x60211a);m.position.y=.055;m.scale.y=.44;m.rotation.set(1.57,a,0)}
  }else if(kind===1){
   m.position.set(p.x+Math.sin(i*8)*.38,pos.y+u*6,p.z);m.rotation.z=Math.cos(i*8)*.84;m.scale.y=.49
  }else{
   const path=trail[Math.min(trail.length-1,i)]
   if(!path){m.visible=false;return}
   const r=[.54,.32,.65,.9,.63,.38][e]
   m.position.set(path[0]+r*Math.cos(a),path[2]+r*Math.sin(a),path[1])
   m.scale.y=[.34,.51,.21,.29,.14,.38][e]
  }
 })
}

function stepFX(m,side,a,b,run,leap,shot,t){
 const ghosts=afterImages[side]
 const echoCut=shot&&[1,4].includes(shot.volleyId)&&t>=0&&t<.28
 if((leap>.08||echoCut)&&time-(ghosts[0]?.stamp??-5)>.07){
  let image=ghosts.length<3?null:ghosts.pop()
  if(!image){image=fxGroup();image.mat=new T.MeshBasicMaterial({color:0x98eaff,transparent:true,depthWrite:false})}
  m.updateMatrixWorld(true)
  let idx=0
  m.traverse(part=>{
   if(!part.isMesh||!part.visible||part.geometry.attributes.position.count<55)return
   let echo=image.children[idx++]
   if(!echo){echo=new T.Mesh(part.geometry,image.mat);echo.matrixAutoUpdate=false;image.add(echo)}
   echo.geometry=part.geometry;echo.matrix.copy(part.matrixWorld);echo.visible=true
  })
  for(;idx<image.children.length;idx++)image.children[idx].visible=false
  image.stamp=time;ghosts.unshift(image)
 }
 ghosts.forEach((ghost,j)=>{
  const dt=time-ghost.stamp;ghost.visible=dt>=0&&dt<.31&&(time-dive[side]<.83||echoCut)
  ghost.mat.color.set(echoCut?(shot.volleyId===1?0xffe252:0xb790ff):0x98eaff)
  ghost.mat.opacity=.25*Math.max(0,1-dt/.31);ghost.position.x=(j+1)*.45*(m.rotation.z>0?1:-1)
  if(dt<0)ghost.stamp=-5
 })
 const swift=time<growth[side].phantomUntil
 let marks=tracks9[side]
 const plant=Math.floor((footwork[side].step+Math.PI*.5)/Math.PI)
 if(run>.35&&plant!==marks.plant||leap>.1&&time-(marks.atTime??-3)>.07){
  marks.plant=plant
  let mark=marks.pop();marks.unshift(mark);marks.atTime=time
  const foot=(plant%2?1:-1)*(side?1:-1)
  mark.rotation.z=Math.atan2(a-(marks.px??a),b-(marks.pz??b))+foot*.16
  marks.px=a;marks.pz=b
  mark.position.set(a+.19*foot,.045,b)
  mark.born=time;mark.scale.set(swift?.21:leap>.1?.19:.13,swift?.36:leap>.1?.23:.16,1)
  mark.material.color.set(swift?0xbd61ff:leap>.1?0xa7faff:0x5e386d);mark.children[0].material.color.copy(mark.material.color)
 }
 if(time<marks.atTime)marks.atTime=-3
 marks.forEach(o=>{let dt=time-o.born;o.visible=dt>=0&&dt<.84;o.children[0].material.opacity=o.material.opacity=o.visible?.39*(1-dt/.84):0})
 if(shot&&t>=0&&t<.48){
  let beat=Math.sin(Math.PI*t/.48)
  m.parts.Spine.rotation.x+=beat*(shot.impact?-.64:shot.low?.67:shot.front?.23:0)
  m.parts.KneeL.rotation.x+=beat*(shot.low?.73:shot.impact?.54:0)
  if(shot.impact)m.position.z+=(side?-1:1)*.42*beat
  if(shot.ult)m.parts.ArmL.rotation.z+=beat*[.58,1.33,-.48,1.05,.83,-.74][side?opponent():hero]
 }
}
let compact=false,slowFrames=0,fastFrames=0,lastCrowd=-1
function render(dx,dz,ms){
 // Use hysteresis and switch between points to avoid visible resizing during play.
 if(ms>0&&ms<180&&qualityMode==='自动'){
  slowFrames=Math.max(0,slowFrames+(ms>24?1:-1))
  fastFrames=ms<18?fastFrames+1:0
 }
 const low=qualityMode==='自动'?(phase==='live'?compact:compact?fastFrames<150:slowFrames>=16):qualityMode==='流畅'
 if(low!==compact){
  compact=low;fastFrames=slowFrames=0
  renderer.setSize(low?540:720,low?960:1280,false)
 }
 renderer.shadowMap.autoUpdate=!compact
 if(compact)renderer.shadowMap.needsUpdate=renderer.info.render.frame%2===0
 if(twin)twin.visible=false
 if(opponent()===hero&&(!twin||twin.userData.number!==hero)){
 if(twin)scene.remove(twin)
 twin=athlete(hero);twin.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(twin)
 }
 showTargets()
 const surge=powerFX()
 glow.position.set(ball.x,3,ball.z);glow.color.set(ball.tint||'#ffbf57');glow.intensity=ball.finisher>=0?6:ace?4:0
 sun.intensity=(ace?1.12+.19*Math.sin(time*8):ball.hidden?.81:hot()?1.58:1.78)*(1-.37*surge);rim.intensity=ace?2.7:hot()?1.8:1.1
 if(!compact||time<lastCrowd||time-lastCrowd>=.067){animateStand();lastCrowd=time}
 weather();stage.night.value=ace?1:0;stage.clock.value=time
 stage.spot.value.set(lastMark?.x||0,lastMark?.z||0);stage.pulse.value=Math.max(0,1-(time-lastDrop)*2.7)
 stage.color.value.set(lastMark?.color||'#ffe277')
 neon.color.set(ace?0x4afcff:hot()?(Math.sin(time*14)>0?0xff763b:0xffce61):0xffebbe);logo.material.opacity=ace?.16:.35;crowd.material.color.set(ace?0x9494ce:0xede9e2)
 sea.material.uniforms.night.value=ace?1:0
  camera.fov=(follow?38:43)-surge*1.48+(ignition()&&motionOK&&phase==='ready'&&[12,18,20].includes(round)?2.5*Math.sin(Math.PI*delay/1.35):0)
 camera.position.set(cx,21.6+cz*.16,34+cz)
 camera.lookAt(cx,0,2.44+cz*.68);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 models.forEach(m=>m.visible=false)
 for(let side of [0,1]){
 const front=side===1,a=front?ai:x,b=front?-aiZ:z,i=front?opponent():hero,cycle=moveCycle(side,a,b),run=time-(growth[side].recoil?.at??-10)<.22?0:cycle.run
 let style=forms[side],hit=clamp(.5+(time-strokes[side])/(style==='Serve'?.8:.6),0,1)
 if(phase==='ready'&&side!==ball.to){style='Serve';hit=clamp(.5-delay/.8,0,.5)}
 else if(phase==='live'&&side===ball.to&&hit===1&&!ball.split){
 let gap=ball.x-a,remaining=(Math.abs(b)-Math.abs(ball.z)-.55)/ball.speed
 if(ball.z*(front?-1:1)>0&&remaining>=0&&remaining<.24&&Math.abs(gap)<2.5){style=gap*(front?1:-1)>.08?'Backhand':'Drive';hit=.46*(1-remaining/.24)}}
 const shot=swings[side],swingTime=strokeAge(shot,time,side!==ball.to?hitstop:0)
 if(shot?.ult&&swingTime<.52&&phase==='live'){
  // Contact is .5 in the base pose and .17 seconds into the power stroke.
  hit=swingTime<.17?.10+.40*easeFlight(swingTime/.17):.5+.5*easeFlight((swingTime-.17)/.35)
 }
 let m=front&&hero===i?twin:models[i];m.visible=true;pose(m,time,run,hit,true,style,cycle.step,cycle.lean*(front?1:-1))
 for(let j of [-1,1])m.parts['Brow'+j].rotation.z=j*.32
 m.rotation.set(0,0,0)
 m.position.set(a,.025,b);m.scale.setScalar([.64,.66,.62,.58,.68,.66][i])
 m.rotation.y=(front?0:Math.PI)+clamp((front?x-ai:ai-x)*.052*(front?1:-1),-.4,.4)+(front?1:-1)*cycle.lean*.31
 const leap=Math.sin(Math.PI*clamp((time-dive[side])/.59,0,1)),down=Math.sin(Math.PI*clamp((time-fall[side])/.82,0,1))
 m.rotation.z=leap*(style==='Backhand'?1:-1)*1.25;m.rotation.x=-down*1.31
 m.position.y+=leap*.41+down*.26+(style==='Serve'&&phase==='live'?.43*Math.sin(hit*Math.PI):0)
 if(growth[side].slide10>time&&phase==='live'){
 const slip=Math.sin(Math.PI*(growth[side].slide10-time)/.32)
 m.rotation.z+=slip*(front?-1:1)*growth[side].dir10*.38
 m.parts.KneeL.rotation.x+=slip*.88;m.parts.ArmL.rotation.z+=slip*1.4
 m.parts.Spine.rotation.x-=slip*.44
 }
 if(leap>.05)m.parts.ArmR.rotation.z=-1.66
 m.parts.Spine.rotation.z+=(front?1:-1)*cycle.lean*.19
 m.parts.Spine.rotation.x+=.025*Math.sin(time*4+side)*(1-Math.min(run,1))
  if(phase==='live'&&side===ball.to&&hit===1){
  let anticipate=clamp(1-Math.abs(ball.z-b)/8,0,1)
  m.parts.Head.rotation.y+=clamp((ball.x-a)*(front?1:-1)*.12,-.54,.54)
  m.parts.Spine.rotation.y+=anticipate*(ball.x>a?1:-1)*.35
  m.parts.ArmR.rotation.x-=anticipate*.54
  if(!front&&cycle.wind>.01){
   let wind=cycle.wind
   m.parts.Spine.rotation.y+=wind*.46;m.parts.ArmR.rotation.z-=wind*.65
   m.parts.KneeL.rotation.x+=wind*.23;m.parts.KneeR.rotation.x+=wind*.23
  }
 }
 if(i===4&&hit>.21&&hit<.49)m.parts.Spine.rotation.y+=.72*Math.sin(Math.PI*(hit-.21)/.28)**2
 if(phase==='live'){
  if(leap<.04&&down<.04&&time-(growth[side].recoil?.at??-10)>.24){
   courtStride(m,cycle,front,run,hit)
   if(shot&&side!==ball.to)netStroke(m,shot,swingTime)
  }
  finishStroke(m,shot,swingTime,leap,down)
 }
 if(stagger[side]>time){const recoil=clamp((stagger[side]-time)/.3,0,1);m.parts.Spine.rotation.x-=.47*recoil;m.parts.KneeL.rotation.x+=.32*recoil;m.parts.KneeR.rotation.x+=.32*recoil}
 const slide=growth[side].recoil
 if(slide&&time-slide.at<.43){
  const f=clamp((time-slide.at)/.43,0,1)
  const kick=Math.sin(Math.PI*Math.sqrt(f))*Math.min(1,.28+slide.power)
  m.parts.Spine.rotation.x-=kick*.35
  m.parts.KneeR.rotation.x+=kick*.42
  m.parts.HipR.rotation.x-=kick*.25
  m.parts.HipL.rotation.x+=kick*.25
  m.position.y-=kick*.085
 }
 stepFX(m,side,a,b,run,leap,shot,swingTime)
 if(phase==='point'&&growth[side].level===1&&time-growth[side].promoted<.85){
  const wave=Math.sin((time-growth[side].promoted)*3.7)
  m.rotation.y+=wave*1.31;m.parts.ArmL.rotation.z+=wave*2.16
 }
 if(leap<.04&&down<.04&&!(shot?.ult&&swingTime<.52)&&phase!=='point'&&!(slide&&time-slide.at<.43))groundFeet(m)
 if(phase!=='point')expression(m,down>.13?'hurt':shot?.ult&&swingTime<.5?'power':'focus',time,clamp((ball.x-a)*.24,-1,1)*(front?1:-1))
 partnerSwing(side,m,shot,hit,style)
 flowTrail(side,a,b,m);sweeps[side](m.parts.Racket,shot,swingTime)
 if(phase==='point')emotion(m,lastWin===side,time)
 const [body,head]=cast[side]
 body.rotation.z=-.92;body.position.set(a+.63,.024,b-.43)
 head.position.set(a+1.28,.024,b-.94)
 body.visible=head.visible=false


 }
 strands.forEach((shadow,i)=>{
  shadow.visible=(!ball.hidden||ball.age<.29)&&phase!=='point'&&(!i||!!ball.split&&(i===1||!!ball.dest&&!ball.trimmed))
  if(shadow.visible)shadow.position.set(i===2?ball.third:i?ball.ghost:ball.x,.041,i===1?ball.ghostZ??ball.z:ball.z)
 })
 const ignitionLight=ignition()
 sun.color.setHex(ignitionLight?ignitionLight>=2?0xffbc88:0xffd4a4:0xfff0cd)
 rim.color.setHex(ignitionLight?0xff8548:0xa4e9ff);rim.intensity=ignitionLight?1.65:1.1
 matchFX(); sea.material.uniforms.clock.value=time;ribbons.forEach(fn=>fn());renderer.render(scene,camera);return renderer.domElement
}
return {render,project,celebrate}
}