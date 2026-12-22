function athlete(id,pack=true){
const T=THREE,pi=Math.PI,V=T.Vector3,ink=0x20172a,white=0xfffaf2,gold=0xffbd09,
C=[0xef1838,0xffce05,0x145dfb,0x12b653,0x9331ce,0xffb200][id],
D=[0x212142,0x272138,0x132fa2,0xb9ee03,0x361752,0xffffff][id],
H=[0xb40b27,0x391f28,0x76bcff,0x039354,0x511075,0xf99a04][id],
S=[0xff9a5b,0x9c4c2a,0xffb27f,0xf69b5a,0xff9a68,0x9f4c27][id],
f=[2,3,5].includes(id),bulk=[1.28,.87,.94,.83,.9,1.05][id],tall=[1,1.06,.97,.89,1.1,1.03][id],jersey=id===1||id===4?D:id===5?white:C,accent=id===1||id===4||id===5?C:white
let mats={},root=new T.Group(),parts={},n=0
root.name=['Ember','Volt','Frost','Mint','Vesper','Nova'][id];root.scale.setScalar(tall)
function group(p,key,x,y,z){let a=new T.Group();a.name=key;a.position.set(x,y,z);p.add(a);parts[key]=a;return a}
function shape(p,geo,c,x=0,y=0,z=0){
 let mat=mats[c]??=new T.MeshStandardMaterial({color:c,roughness:c===gold?.28:c===H?.39:c===S?.67:.51,metalness:c===gold?.42:.018})
 if(!mat.userData.rim){
 mat.userData.rim=true
 mat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`float edgeLight=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
 vec3 N=normalize(normal);
 float bandLight=smoothstep(-.22,.09,dot(N,normalize(vec3(-.42,.83,.35))));
 vec3 fill=mix(vec3(.67,.68,.84),vec3(1.07,1.02,.97),bandLight);
 outgoingLight=outgoingLight*fill+diffuseColor.rgb*.095;
 outgoingLight+=edgeLight*mix(vec3(.09,.08,.19),vec3(.48,.36,.22),smoothstep(-.1,.7,N.y));
 outgoingLight*=1.-.32*smoothstep(.5,.96,edgeLight);
 #include <opaque_fragment>`)}
 }
 let a=new T.Mesh(geo,mat);a.name=root.name+'_'+(++n);a.position.set(x,y,z);p.add(a);return a}
const spheres=[8,12,20].map(k=>new T.SphereGeometry(1,k,k*.75))
function egg(p,c,x,y,z,w,h,d,r=0){let a=shape(p,spheres[Math.max(w,h,d)>.45?2:Math.max(w,h,d)>.145?1:0],c,x,y,z);a.scale.set(w,h,d);a.rotation.z=r;return a}
function pipe(p,c,r,...v){return shape(p,new T.TubeGeometry(new T.CatmullRomCurve3(v.map(t=>new V(...t))),v.length===2?1:v.length*2,r,r<.01?4:6,false),c)}
function band(p,c,x,y,z,top,base,h,d=1){let a=shape(p,new T.CylinderGeometry(top,base,h,14),c,x,y,z);a.scale.z=d;return a}
function profile(p,c,rows,x=0,y=0,z=0){
 let a=shape(p,new T.LatheGeometry(rows.map(([h,r])=>new T.Vector2(r,h)),24),c,x,y,z);a.scale.z=.78;return a}
function crest(p,c,x,y,z,r){let s=new T.Shape();for(let j=0;j<10;j++){let a=j*pi/5,b=j%2?r*.51:r;s[j?'lineTo':'moveTo'](Math.sin(a)*b,Math.cos(a)*b)}
shape(p,new T.ExtrudeGeometry(s,{depth:.022,bevelEnabled:false}),c,x,y,z)}
function lock(p,c,points,r){
 let curve=new T.CatmullRomCurve3(points.map(v=>new V(...v))),geo=new T.TubeGeometry(curve,9,r,8,false),pos=geo.attributes.position
 for(let j=0;j<=9;j++){let a=curve.getPointAt(j/9),k=Math.sin(.46+j/9*2.66)**.78;for(let t=0;t<=8;t++){let i=j*9+t,b=new V().fromBufferAttribute(pos,i).sub(a).multiplyScalar(k).add(a);pos.setXYZ(i,b.x,b.y,b.z)}}geo.computeVertexNormals();return shape(p,geo,c)}
// Faceted team graphics with a solid edge, also readable from the back court.
const shine=[0xff963e,0xffed62,0xcbfbff,0xbaff54,0xeb9dff,0xffef83][id]
function badge(p,c,xy,x,y,z,scale=1){
 const path=new T.Shape(xy.map(([u,v])=>new T.Vector2(u*scale,v*scale)))
 return shape(p,new T.ExtrudeGeometry(path,{depth:.017,bevelEnabled:false}),c,x,y,z)
}
const bolt=[[-.02,.22],[.15,.22],[.018,.042],[.138,.042],[-.119,-.23],[-.038,-.029],[-.154,-.029]]
function emblem(p,x,y,z,size){
 const a=group(p,'Emblem'+(z<0?'Rear':'Front'),x,y,z)
 a.scale.setScalar(size);if(z<0)a.rotation.y=pi
 const col=id===1?gold:id===4?0xd976ff:id===5?0xffa510:white
 if(id===0)badge(a,col,[[-.17,.09],[-.08,.023],[-.04,.24],[.08,.096],[.11,.155],[.17,-.06],[.095,-.18],[0,-.21],[-.12,-.15],[-.17,-.04]],0,0,0)
 if(id===1)badge(a,col,bolt,0,0,0)
 if(id===2)for(let k=0;k<3;k++)badge(a,col,[[0,.23],[.032,.07],[.032,-.07],[0,-.23],[-.032,-.07],[-.032,.07]],0,0,.002*k).rotation.z=pi*k/3
 if(id===3)for(let j=0;j<3;j++)badge(a,col,[[-.19,.05],[.2,.095],[.103,.007],[-.117,-.015]],.025*j,.055-j*.09,0,1-j*.18)
 if(id===4){badge(a,col,[[-.24,.09],[0,.055],[.24,.09],[.11,-.079],[0,-.14],[-.11,-.079]],0,0,0);badge(a,D,[[0,.08],[.053,-.02],[0,-.119],[-.053,-.02]],0,0,.018)}
 if(id===5)crest(a,col,0,0,0,.22)
}
let core=group(root,'Spine',0,1.59,0),chest=group(core,'Jersey',0,0,0);chest.scale.x=bulk
profile(chest,jersey,[[0,.33],[.08,.34],[.25,.3],[.47,.36],[.64,.43],[.78,.39],[.85,.21],[.86,0]])
band(chest,S,0,.87,0,.17,.18,.29)
band(chest,accent,0,.805,0,.23,.24,.075)
emblem(chest,0,.54,.316,.71)
for(const side of [-1,1]){
 pipe(chest,accent,.023,[side*.35,.69,.18],[side*.245,.715,.26],[side*.126,.759,.287],[0,.694,.328])
 pipe(chest,accent,.023,[side*.33,.693,-.209],[side*.205,.727,-.268],[0,.752,-.296])
}
if(id===3||id===5)band(chest,S,0,.22,0,.317,.32,.17,.82)
if(id===0||id===1||id===4){
 for(let j of [-1,1])pipe(chest,id===4?0x9b47e0:accent,.028,[.298*j,.721,.217],[.317*j,.549,.173],[.243*j,.285,.157],[.274*j,.101,.162])
 }
 band(chest,id===5||id===3?gold:accent,0,.107,0,.348,.36,.095,.8)
emblem(chest,0,.523,-.311,.92)
for(let j of [-1,1]){
 pipe(chest,accent,.026,[j*.31,.62,-.213],[j*.26,.427,-.18],[j*.119,.237,-.223])
 pipe(chest,shine,.016,[j*.285,.397,-.125],[j*.211,.238,-.185],[j*.21,.146,-.204])
}
egg(core,D,0,-.033,0,.368*bulk,.132,.232)
if(f){
 let skirt=group(root,'Pleats',0,1.59,0);skirt.scale.x=bulk
 band(skirt,id===5?gold:C,0,.056,0,.347,.376,.107,.82)
 for(let k=0;k<18;k++){let a=k*pi/9
 let panel=shape(skirt,new T.CylinderGeometry(.358,.649,.428,3,1,true,a,.362),id===5?(k%3?white:gold):k%2?C:id===2?0x52deff:D,0,-.127,0);panel.scale.z=.84}
 band(skirt,id===5?gold:C,0,-.344,0,.649,.659,.042,.84)
}
let head=group(core,'Head',0,1.356,0);head.scale.setScalar(1.068)
// A slimmer chin below the cheekbones. Keep the eye plane broad.
const face=spheres[2].clone(),fp=face.attributes.position
for(let i=0;i<fp.count;i++){
 const y=fp.getY(i),jaw=Math.max(0,-y-.22)
 fp.setXYZ(i,fp.getX(i)*(.512-.115*jaw),y*.525,fp.getZ(i)*.483+.047*jaw)
}
face.computeVertexNormals();shape(head,face,S)
egg(head,H,0,.161,-.087,.539,.504,.493)
for(let j of [-1,1]){
 egg(head,S,j*.488,-.063,-.01,.107,.138,.084)
 if(f||id===1)egg(head,gold,j*.533,-.195,.039,.042,.057,.04)
 if(id===3)crest(head,gold,j*.539,-.24,.06,.107)
 parts["White"+j]=egg(head,white,j*.196,-.008,.426,.123,.155,.054,-j*.16)
 parts["Iris"+j]=egg(head,[0x80412d,0x71392a,0x1970dc,0x16964b,0x6749cd,0x91492d][id],j*.18,-.018,.47,.082,.119,.041)
 parts["Pupil"+j]=egg(head,ink,j*.18,.001,.497,.054,.09,.019)
 parts['Spark'+j]=egg(head,shine,j*.202,-.074,.505,.029,.018,.009)
 parts["Glimmer"+j]=egg(head,white,j*.159,.034,.516,.028,.035,.011)
 parts["Brow"+j]=egg(head,id===2?D:H,j*.201,.14,.442,.169,.039,.037,j*.32)
}
for(let j of [-1,1]){
 egg(head,id===2?0xfb8a7a:S,j*.3,-.14,.36,.058,.022,.027,j*.1)
 if(id===0)lock(head,j<0?0xe31f39:0xad0823,[[0,.43,.1],[j*.29,.53,-.18],[j*.37,.68,-.43],[j*.41,.77,-.62]],.155)
 if(id===2||id===3)pipe(head,ink,.015,[j*.22,.085,.443],[j*.306,.082,.424],[j*.346,.135,.385])
 if(id===3)band(head,gold,j*.425,.311,-.18,.259,.245,.045)
 if(id===5)egg(head,0xffc439,j*.441,.27,.016,.126,.118,.224)
 if(id===1)pipe(head,gold,.023,[j*.164,.32,-.541],[j*.321,.25,-.47],[j*.232,.25,-.524],[j*.44,.05,-.35])
 if(id===4)pipe(head,0xba5fff,.025,[j*.421,.142,-.363],[j*.21,.18,-.544],[0,.244,-.568])
 }
for(let j of [-1,1]){
 parts['Lid'+j]=egg(head,ink,j*.198,.091,.451,.134,.025,.032,j*.24)
 if(f)egg(head,0xff8870,j*.307,-.133,.374,.07,.018,.014,j*.17)
}
egg(head,S,0,-.091,.46,.055,.043,.05)
parts.Mouth=egg(head,0x5c1721,0,-.224,.422,.152,id===4?.051:.098,.029)
parts.Teeth=egg(head,white,0,-.189,.448,.123,.034,.015);if(id!==4)parts.Tongue=egg(head,0xe64365,0,-.28,.435,.068,.022,.013)
if(id===0){
 for(let k=-3;k<=3;k++){let j=k/3
 lock(head,k%2?H:C,[[.31*j,.25,-.18],[.45*j,.48,.03],[.51*j,.73-.16*Math.abs(j),.065],[.61*j-.24,.997-.28*Math.abs(j),-.13]],.17)}
 for(let j of [-1,1])for(let h of [.12,.35])lock(head,H,[[0,h,-.16],[.35*j,h,-.24],[.66*j,h+.22,-.34]],.19)
}
if(id===0||id===5||id===2)band(head,id===2?C:white,0,.241,-.035,.554,.562,.138,1.01)
if(id===0){
 for(let j of [-1,1]){
  lock(head,0xf53729,[[.45*j,.32,-.13],[.58*j,.5,-.26],[.57*j,.69,-.43],[.44*j,.77,-.54]],.158)
  pipe(head,0xfe6050,.025,[.26*j,.44,.297],[.32*j,.57,.27],[.29*j,.67,.22])
 }
}
if(id===1){for(let j of [1]){
 pipe(head,gold,.043,[.21,.56,.226],[.437,.414,.245],[.365,.391,.392],[.524,.212,.18])
 pipe(head,gold,.033,[j*.36,.47,.225],[j*.506,.26,.102],[j*.508,.35,-.126],[j*.537,.133,-.212])
 }}
if(id===2){
 for(let k=-3;k<=3;k++)egg(head,H,k*.104,.194,.423-Math.abs(k)*.027,.077,.107,.08)
 for(let k=-5;k<=5;k++){let a=k*.36;lock(head,k%2?H:0x5096fa,[[0,.57,0],[.39*Math.sin(a),.34,-.39*Math.cos(a)],[.526*Math.sin(a),-.27,-.525*Math.cos(a)],[.61*Math.sin(a),-.42,-.61*Math.cos(a)]],.145)}
 egg(head,0x23d8ff,0,.186,.405,.548,.053,.319)
}
if(id===3){
 for(let j of [-1,1]){
 for(let k=-1;k<=1;k++)lock(head,k===0?0x52ed9a:0x0fac68,[[j*.49,.369,-.39],[j*(.49+k*.118),.72,-.28],[j*(.51+k*.129),.766,-.075],[j*(.49+k*.12),.613,.118]],.059)
 egg(head,H,j*.436,.477,-.179,.308,.343,.316);egg(head,0x16ba61,j*.47,.526,-.091,.27,.284,.247)
 lock(head,H,[[0,.51,.1],[.24*j,.389,.297],[.448*j,.2,.187],[.455*j,-.199,.186]],.123)}
}
if(id===4){for(let j of [-1,1]){egg(head,0x351564,j*.2,-.012,.465,.255,.121,.061,j*.16);egg(head,0x9b48fe,j*.218,.024,.515,.178,.025,.017,j*.16);pipe(head,C,.031,[j*.38,.023,.443],[j*.513,.05,0]);}
 for(let k=0;k<5;k++)lock(head,k%2?H:C,[[.42,.2,-.28+k*.125],[.11,.63,-.3+k*.15],[-.384,.43,-.28+k*.18],[-.729,.47-k*.06,-.3+k*.19]],.178)
 lock(head,H,[[.3,.51,.25],[0,.52,.5],[-.27,.2,.55],[-.58,.09,.39]],.175)
}
const tail=group(head,'Follow',0,.42,-.44)
if(id===5){egg(head,H,0,.59,-.25,.267,.24,.273)
 for(let j=0;j<7;j++){let r=.236-j*.014;egg(tail,j%2?gold:H,.135*j,.056-.269*j,-.09-.19*Math.sin(j*.43),r,r*1.38,r);egg(tail,0xffdd54,.135*j+.096,.106-.269*j,-.17-.19*Math.sin(j*.43),r*.64,r*.72,r*.71);if(j===5)band(tail,white,.135*j,.002-.269*j,-.09-.19*Math.sin(j*.43),r*1.02,r*1.02,.07)}
}
if(id===1)band(head,0xffc620,0,.207,-.032,.548,.549,.071)
for(let j of [-1,1]){
 // Give each silhouette an element-specific accent on both camera angles.
 if(id===0){
  lock(head,j>0?shine:0xff5532,[[.26*j,.35,.29],[.21*j,.54,.244],[.165*j-.078,.842,.111],[.17*j-.195,.993,-.072]],.059)
  lock(tail,j>0?white:0xffc046,[[0,-.16,-.09],[j*.15,-.24,-.25],[j*.246,-.38,-.42],[j*.37,-.33,-.64]],.075)
 }
 if(id===1){
  for(let k=0;k<3;k++){
   let x=j*(.092+.125*k)
   lock(head,k===0?0x633038:H,[[x,.27,.284],[x,.51,.198],[x-.15,.721-.063*k,-.05],[x-.22,.79-.079*k,-.44]],.136)
  }
  lock(head,gold,[[.273*j,.318,.376],[.218*j,.563,.363],[.131*j-.111,.823,-.024],[.101*j-.215,.848,-.363]],.05)
  lock(tail,gold,[[0,-.111,-.098],[j*.086,-.228,-.183],[j*.13,-.36,-.141]],.056)
 }
 if(id===2){
  lock(head,shine,[[j*.125,.51,.002],[j*.312,.493,.13],[j*.446,.281,.095],[j*.499,-.14,.178]],.093)
  badge(head,white,[[0,.14],[.072,0],[0,-.119],[-.072,0]],j*.451,.233,.317)
  lock(tail,j>0?0x85dfff:shine,[[j*.27,-.097,-.016],[j*.36,-.39,-.098],[j*.415,-.713,-.06],[j*.456,-.95,-.143]],.097)
 }
 if(id===3){
  lock(head,shine,[[.386*j,.56,-.08],[j*.61,.781,-.126],[j*.79,.808,-.14]],.083)
  lock(tail,0xabee30,[[.32*j,-.05,.02],[.49*j,-.16,-.033],[.63*j,-.34,-.028]],.079)
 }
 if(id===4){
  lock(head,shine,[[.278,.442,.23],[.075,.612,.357],[-.351,.456,.506],[-.658,.22,.408]],.054)
  badge(head,shine,[[0,.02],[.149*j,.112],[.075*j,-.064],[0,-.089]],.391*j,.028,.454)
  lock(tail,j>0?C:0x7031b9,[[.189*j,-.264,-.069],[.213*j,-.465,-.195],[j*.345,-.662,-.31],[j*.591,-.725,-.513]],.134)
 }
 if(id===5){
  lock(head,0xffcd2a,[[.016,.566,.195],[.281*j,.465,.284],[.441*j,.317,.249],[.509*j,.024,.189]],.09)
  crest(head,white,.415*j,.246,.361,.097)
 }
 let suffix=j<0?'R':'L',a=group(core,'Arm'+suffix,j*.386*bulk,.672,0);a.rotation.z=j*.46
 let r=.145*bulk
 egg(a,id===0||id===4?jersey:S,0,-.049,0,r*1.26,r*1.42,r*1.19)
 if(id===0||id===4)band(a,accent,0,-.151,0,r*1.15,r*1.12,.045);egg(a,S,0,-.26,0,r,.286,r)
 let b=group(a,'Elbow'+suffix,0,-.48,0)
 egg(b,S,0,-.169,0,r*.946,.257,r*.962)
 band(b,C,0,-.319,0,r*1.07,r*.93,.164)
 band(b,accent,0,-.326,0,r*1.037,r*.99,.049)
 egg(b,S,0,-.5,0,r*.99,.155,r*1.03)
 egg(b,S,-j*r*.76,-.45,.072,.058,.092,.064);for(let l=-1;l<=1;l++)egg(b,S,j*l*r*.55,-.566,.055,r*.378,.102,.096)
 if(j<0){
 let bat=group(b,'Racket',0,-.503,0);bat.rotation.z=-1.23
 band(bat,white,0,-.094,0,.052,.052,.54);for(let o of [-.34,-.26,-.19,.16])band(bat,D,0,o,0,.055,.056,.026)
 for(let k of [-1,1])pipe(bat,C,.027,[0,-.32,0],[k*.047,-.45,0],[k*.188,-.65,0])
 for(const a of [.35,pi+.35]){
 let cap=shape(bat,new T.TorusGeometry(.375,.044,6,8,.713),shine,0,-1,0)
 // Oval rim inserts share the same profile as the frame.
 const attr=cap.geometry.attributes.position
 for(let h=0;h<attr.count;h++){const x=attr.getX(h),y=attr.getY(h);attr.setXY(h,x*Math.cos(a)-y*Math.sin(a),(x*Math.sin(a)+y*Math.cos(a))*1.19)}
 cap.geometry.computeVertexNormals()
 }
 let rim=shape(bat,new T.TorusGeometry(.375,.04,8,36),C,0,-1,0);rim.scale.y=1.19
 for(let k=-4;k<=4;k++){let d=k*.076,l=Math.sqrt(.373**2-d*d)
 pipe(bat,white,.007,[-l,d*1.19-1,0],[l,d*1.19-1,0]);pipe(bat,white,.007,[d,-1-l*1.19,0],[d,-1+l*1.19,0])}
 }
 let leg=group(root,'Hip'+suffix,j*.195*bulk,1.515,0);leg.rotation.z=j*.115
 let w=.188*(.6+.4*bulk)
 egg(leg,S,0,-.312,0,w*1.045,.381,w*1.08)
 if(!f){band(leg,D,0,-.135,0,w*1.087,w*1.192,.42);band(leg,accent,0,-.332,0,w*1.2,w*1.2,.045)}
 let knee=group(leg,'Knee'+suffix,0,-.631,0)
 egg(knee,S,0,-.182,0,w*.822,.31,w*.89)
 band(knee,white,0,-.418,0,w*.882,w*.698,.357)
 band(knee,C,0,-.312,0,w*.87,w*.837,.088)
 let shoe=group(knee,'Shoe'+suffix,0,-.627,0);shoe.rotation.z=-j*.115
 const sole=profile(shoe,white,[[-.233,0],[-.233,.189],[-.203,.221],[-.128,.225],[-.103,.191],[-.103,0]],0,0,.087)
 sole.scale.z=1.67
 const tread=band(shoe,D,0,-.217,.087,.212,.19,.043,1.68)
 pipe(shoe,shine,.022,[j*.17,-.088,.296],[j*.219,-.062,.114],[j*.204,-.006,-.049],[j*.127,.034,-.179])
 egg(shoe,C,0,-.029,.088,.22,.174,.354);egg(shoe,accent,0,.017,-.18,.104,.053,.04)
 for(let side of [-1,1])pipe(shoe,accent,.025,[side*.163,.045,.213],[side*.199,-.039,.097],[side*.153,.005,-.083])
 egg(shoe,D,0,.025,-.02,.181,.161,.176)
 for(let t=0;t<3;t++)egg(shoe,white,0,.124-.026*t,.125+.061*t,.115,.022,.021)
}
root.userData.number=id
root.parts=parts
// Batch rigid details once per joint. Facial controls and the articulated rig stay live.
if(pack){
 const controls=new Set(Object.values(parts))
 for(const joint of [root,...controls]){
  if(!joint.isGroup)continue
  const buckets=new Map()
  for(const mesh of joint.children){
   if(!mesh.isMesh||controls.has(mesh))continue
   const key=mesh.material
   if(!buckets.has(key))buckets.set(key,[])
   buckets.get(key).push(mesh)
  }
  for(const [mat,list] of buckets){
   if(list.length<2)continue
   const positions=[],normals=[],idx=[],point=new V(),normalMat=new T.Matrix3()
   for(const obj of list){
    obj.updateMatrix();normalMat.getNormalMatrix(obj.matrix)
    const g=obj.geometry,offset=positions.length/3,attr=g.attributes
    for(let i=0;i<attr.position.count;i++){
     point.fromBufferAttribute(attr.position,i).applyMatrix4(obj.matrix).toArray(positions,positions.length)
     point.fromBufferAttribute(attr.normal,i).applyNormalMatrix(normalMat).toArray(normals,normals.length)
    }
    for(let i=0;i<(g.index||attr.position).count;i++)idx.push(offset+(g.index?g.index.getX(i):i))
    joint.remove(obj)
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(idx)
   joint.add(new T.Mesh(g,mat))
  }
 }
}
return root
}
function pose(m,t,run=0,hit=0,withBat=true,stroke='Drive',step=t*Math.PI*3.125,lateral=0){
 const p=m.parts,h=withBat?Math.min(1,Math.max(0,hit)):0
 p.Mouth.scale.y=m.userData.number===4?.051:.098;p.Teeth.visible=true;if(p.Tongue)p.Tongue.visible=true
 const smooth=v=>{v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)}
 // Fixed contact at h=.5 (the simulation's strike), then decelerate into recovery.
 const wind=smooth(h/.32)*(1-smooth((h-.32)/.18))
 const strike=smooth((h-.32)/.18)*(1-smooth((h-.50)/.21))
 const trail=smooth((h-.50)/.21)*(1-smooth((h-.71)/.29))
 const beat=wind+strike+trail,coil=wind-trail
 const serve=stroke==='Serve',back=stroke==='Backhand',sign=back?-1:1
 const stride=run*(1-beat)**2,u=Math.sin(step)*stride
 const blink=Math.max(.08,Math.min(1,Math.abs((t+m.userData.number*.28)%3.4-2.85)*14))
 for(let j of [-1,1]){
 p['Pupil'+j].scale.y=.09*blink;p['Iris'+j].scale.y=.119*blink;p['White'+j].scale.y=.155*blink;p['Glimmer'+j].visible=p['Spark'+j].visible=blink>.65;p['Lid'+j].position.y=.105*blink-.014
 }
 const ready=withBat?1:0
 p.Racket.visible=withBat
 const id=m.userData.number,breath=Math.sin(3.2*t+id*.74)*(1-stride)*(1-beat)
 const style=[1.13,1.04,.84,1.09,.95,.98][id]
 const twist=(serve?-.6*coil:sign*(-.78*wind+.085*strike+.93*trail)*style)+.16*u
 const lag=Math.sin(step-.85)*stride
 p.Follow.rotation.set(.36*stride+.14*lag+.064*breath+.23*strike,-twist*.35-.23*lag,.15*lag+.38*coil*sign-.05*breath)
 p.Spine.rotation.set(.13*ready+.24*stride-(serve?.22:0)*beat,twist,beat*(back?.17:-.14),'YXZ')
 if(p.Pleats)p.Pleats.rotation.set(-.09-stride*.14,.08*u+.12*twist,.035*beat*sign)
 p.Head.rotation.set(-.1*ready-.17*stride-(serve?.45*beat:0),-.72*twist+.032*breath,.06*coil,'YXZ')
 for(let j of [-1,1]){
 let k=j<0?'R':'L',leg=j*u
 p['Hip'+k].rotation.set(-ready*.22+leg*(.7-.36*Math.abs(lateral))-.24*stride-.2*beat*j*sign,0,j*(.115+ready*.095+.16*beat)+leg*lateral*.51,'ZXY')
 p['Knee'+k].rotation.x=.38*ready+.8*Math.max(0,-leg)
 p['Shoe'+k].rotation.set(-.16*ready-.3*leg,0,-p['Hip'+k].rotation.z)
 let arm=p['Arm'+k],elbow=p['Elbow'+k]
 arm.rotation.set(-j*u*.65-ready*.29,0,j*(.46+.13*stride),'YXZ')
 elbow.rotation.set(-.55*ready-.32*stride,0,0)
 }
 p.Spine.position.y=1.59+.021*breath-.069*wind-.022*strike+.033*trail
 p.Spine.position.x=sign*(-.056*wind+.052*trail)*(p.Pleats?.42:1)
 p.Spine.rotation.z+=.028*breath+.09*wind*sign
 p.HipR.rotation.x-=.21*wind;p.KneeR.rotation.x+=.39*wind
 p.HipL.rotation.x-=.19*strike;p.KneeL.rotation.x+=.28*strike
 p.ArmL.rotation.x-=.055*breath;p.ElbowR.rotation.x-=.058*breath
 let r=p.ArmR,l=p.ArmL
 if(serve){
 r.rotation.z-=1.75*wind+2.48*strike+1.21*trail
 r.rotation.y+=.45*coil;r.rotation.x+=-.87*wind+.73*strike+1.68*trail
 l.rotation.z+=1.85*Math.max(0,coil)+.4*beat
 p.ElbowR.rotation.x+=.17*wind+.59*strike+.34*trail
 p.Racket.rotation.set(0,.42*beat,-1.22+beat*.99)
 }else{
 // Free hand leads the coil. Forearm opens at contact and folds on the finish.
 r.rotation.z+=back?.49*wind+1.08*strike-.13*trail:-.95*wind-.36*strike+.9*trail
 r.rotation.x+=(back?-1.11:.35)*wind-.59*strike-(back?.94:1.28)*trail
 r.rotation.y+=sign*(-.34*wind+.13*strike+.12*trail)
 p.ElbowR.rotation.x+=-.27*wind+.47*strike-.63*trail
 l.rotation.z+=.27*wind+.58*strike+.24*trail
 l.rotation.x+=-.86*wind+(back?1.04:.43)*strike+.61*trail
 p.ElbowL.rotation.x-=.26*wind+.4*trail
 p.Racket.rotation.set(-.34*wind-.13*strike-.56*trail,sign*(-.51*wind+.16*strike+.82*trail),
  -1.23+(back?2.09*wind+2.37*strike+.89*trail:-.53*wind+.24*strike+.57*trail))
 }
}
// Body weight, hips and wrist follow the shot on staggered timing.
// Blend from anticipation and backpedalling to the open sprint without restarting a cycle.
function courtStride(m,c,side,run,hit){
 const p=m.parts,weight=(1-Math.sin(Math.PI*hit))**2
 const stride=Math.min(1,run)*weight,brake=c.brake*weight
 if(stride<.005&&brake<.005)return
 const left=c.lean*(side?1:-1),rush=c.sprint,shuffle=c.shuffle,back=c.back
 const direction=c.forward, speed=Math.min(1,run)
 const phase=c.step, swing=Math.sin(phase), rise=Math.cos(phase)
 const bend=.16+.075*shuffle+.085*back+.075*brake
 // Solve two rigid links to an ankle target. Rotate the travel vector into hip space.
 const heading=left*(.31+(.06+.53*rush)*stride)
 const along=left*Math.sin(heading)+direction*Math.cos(heading)
 const across=left*Math.cos(heading)-direction*Math.sin(heading)
 const carry=Math.sin(c.step),turn=left*(.06+.53*rush)*stride
 m.rotation.y+=turn
 p.Spine.rotation.x+=stride*(rush*.19+c.launch*.29-back*.53)-brake*.31
 p.Spine.rotation.z-=left*(.19*stride+.29*brake)
 p.Spine.rotation.y+=carry*stride*(.15-.26*shuffle)
 p.Head.rotation.x-=stride*(.16*rush-.36*back)
 p.Head.rotation.y-=turn*.79
 p.Follow.rotation.z+=left*(.26*stride+.35*brake)
 p.Spine.rotation.z+=.064*carry*stride
 const depth=1.258-bend+.061*Math.abs(swing)**2-.047*rise*rise-.075*brake
 
 for(const j of [-1,1]){
  const k=j<0?'R':'L',hip=p['Hip'+k],knee=p['Knee'+k],shoe=p['Shoe'+k]
  const wave=j*swing,lift=Math.max(0,j*rise),push=1-lift
  const travel=(.37+.13*speed+.113*rush)*wave
  const x=j*(.215+.108*shuffle+.096*brake)+across*travel*(1-.24*shuffle)
  const z=along*travel-.075*brake
  const y=depth-lift*lift*(.17+.23*rush+.05*back)
  const dist=Math.min(1.255,Math.hypot(x,y,z))
  const kneeAngle=Math.acos((dist*dist-.631**2-.627**2)/(2*.631*.627))
  const hipAngle=-Math.atan2(z,Math.hypot(x,y))-Math.atan2(.627*Math.sin(kneeAngle),.631+.627*Math.cos(kneeAngle))
  const blend=Math.min(1,stride+brake)
  hip.rotation.set(hip.rotation.x+(hipAngle-hip.rotation.x)*blend,0,
   hip.rotation.z+(Math.atan2(x,y)-hip.rotation.z)*blend,'ZXY')
  knee.rotation.x+=(kneeAngle-knee.rotation.x)*blend
  shoe.rotation.set(-hip.rotation.x-knee.rotation.x+lift*(.4+.36*rush)*blend,.094*j*blend,-hip.rotation.z,'XYZ')
  const arm=p['Arm'+k],elbow=p['Elbow'+k]
  arm.rotation.x+=(-.29+wave*(.38+.51*rush-.24*shuffle)*(along+.26*shuffle)-arm.rotation.x)*stride
  arm.rotation.z+=j*(.21*shuffle+.09*push)*stride+j*brake*.22
  elbow.rotation.x-=stride*(.2+.34*rush-.13*wave)

 }
 // Ground the support shoe; leave a short flight phase only in a fast run.
 const flight=rush*.06*Math.pow(Math.abs(carry),5)
 m.position.y+=m.scale.y*flight*stride
 p.Spine.position.y-=stride*(.02*shuffle+.026*back)+brake*.035
}
// Support of the elliptical outsole along world Y, excluding intentional launch height.
function groundFeet(m){
 if(m.parts.Pleats){
  const p=m.parts
  // Carry the hem with the leading thigh, independently of the shoulders.
  p.Pleats.rotation.x=.49*Math.min(0,p.HipL.rotation.x,p.HipR.rotation.x)
  p.Pleats.rotation.z=.34*(p.HipL.rotation.z+p.HipR.rotation.z)
 }
 const foot=m.footMatrix??=new THREE.Matrix4()
 const base=m.baseMatrix??=new THREE.Matrix4()
 base.makeRotationFromQuaternion(m.quaternion)
 let floor=Infinity
 for(const side of ['R','L']){
  const hip=m.parts['Hip'+side],knee=m.parts['Knee'+side],shoe=m.parts['Shoe'+side]
  hip.updateMatrix();knee.updateMatrix();shoe.updateMatrix()
  const e=foot.copy(base).multiply(hip.matrix).multiply(knee.matrix).multiply(shoe.matrix).elements
  const sole=e[13]-.2385*e[5]+.087*e[9]-.19*Math.hypot(e[1],1.68*e[9])
  floor=Math.min(floor,sole)
 }
 m.position.y-=m.scale.y*floor
}
// Body drop, axial turn, striking shoulder, wrist roll, free arm, trailing knee, hop.
const volleyPoses=[
 [.14,.84,-1.56, .68,.74, .59,.07],
 [.16,1.34,-1.11,-1.13,1.13,.84,.09],
 [.23,-.37,-.55, .83,.37,.13,0],
 [.04,1.74,-1.72,-.78,1.24,1.01,.22],
 [.1,-1.04,-.97, 1.24,.92,.52,.04],
 [.06,.68,-1.95, .27,.58,.64,.14]
]
function netStroke(m,shot,age){
 const id=shot.volleyId
 if(!(id>=0)||age<0||age>.42)return
 const p=m.parts,[dip,yaw,shoulder,wrist,spread,knee,hop]=volleyPoses[id]
 const u=age/.42,attack=Math.min(1,u/.13)
 const recover=attack*attack*(3-2*attack)*(1-u*u*(3-2*u)),snap=Math.sin(Math.PI*Math.sqrt(u))*recover
 const turn=(.22*recover+.51*snap)*yaw
 const fake=id===4?Math.sin(2*Math.PI*u)*recover:0
 p.Spine.rotation.y+=turn-1.1*fake;p.Head.rotation.y-=turn*.56
 p.Spine.rotation.x+=dip*recover
 p.ArmR.rotation.x+=(shoulder-p.ArmR.rotation.x)*recover
 p.ArmR.rotation.y+=snap*yaw*.52
 p.ArmR.rotation.z-=recover*(id===2?.12:.48)
 p.ArmL.rotation.z+=spread*recover;p.ArmL.rotation.x-=fake
 p.ElbowR.rotation.x+=.41*recover-.29*snap
 p.Racket.rotation.y+=wrist*recover+snap
 p.Racket.rotation.z+=wrist*snap
 p.HipL.rotation.x-=dip*1.8*recover;p.KneeL.rotation.x+=dip*2.9*recover
 p.HipR.rotation.x+=.35*snap;p.KneeR.rotation.x+=knee*snap
 m.position.y+=hop*Math.sin(Math.PI*u)
 m.rotation.z+=([-.06,.32,-.19,.28,-.28,.12][id])*snap
}

function finishStroke(m,shot,t,leap,down){
 const p=m.parts
 if(shot&&t>=0&&!shot.serve&&leap<.04&&down<.04){
  const id=shot.kind
  const end=shot.ult?.52:shot.front?.21:.32
  const u=Math.min(1,t/end),e=1-u*u*(3-2*u)
  const turn=Math.sin(Math.PI*u)*e
  if(shot.ult&&t<end){
   // Each row sets the launch height, axial turn, torso lean, shoulder, wrist and trailing knee.
   let [lift,yaw,lean,arm,wrist,knee]=[[.98,1.08,.39,-2.44,-.31,1.12],[.22,1.38,.68,-1.22,-.91,.66],[.04,-.92,.48,-.78,-1.36,.24],[.57,2.14,.18,-1.46,-.54,1.31],[.33,-1.72,.25,-1.17,1.36,.71],[.77,.86,-.21,-2.06,-.66,.95]][id]
   const prep=clamp(1-t/.17,0,1),load=prep*prep*(3-2*prep),snap=1-load
   const flight=Math.sin(Math.PI*clamp((t-.065)/.41,0,1))
   m.position.y=.025+lift*flight
   m.rotation.y+=yaw*(turn-.32*load)
   p.Spine.rotation.y+=yaw*(.48-load)*e
   p.Spine.rotation.x+=(lean*snap-.21*load)*e
   p.Spine.rotation.z+=([.17,-.42,.38,-.32,.36,-.17][id])*e
   p.Head.rotation.y-=yaw*.32*e
   p.ArmR.rotation.z+=(arm-p.ArmR.rotation.z)*e
   p.ArmR.rotation.x+=e*(1.15*load-.9*snap)
   p.ArmL.rotation.z+=e*(.85+.64*load)
   p.ElbowR.rotation.x-=load*.91
   p.Racket.rotation.z+=(wrist-p.Racket.rotation.z)*e
   p.Racket.rotation.y+=turn*1.57
   p.HipR.rotation.x+=.52*flight
   p.KneeR.rotation.x+=knee*flight+.44*load
   p.HipL.rotation.x-=.46*flight
   p.KneeL.rotation.x+=.4*load
   p.Spine.position.y-=.18*load
  }else if(!shot.ult&&!(shot.volleyId>=0)&&t<end){
   p.Spine.rotation.y+=turn*(shot.front?.56:.26)
   p.ArmR.rotation.x-=turn*.29;p.ElbowR.rotation.x-=turn*.32
   p.Racket.rotation.y+=turn*1.24;p.ArmL.rotation.z+=turn*.5
   p.HipR.rotation.x+=turn*.51;p.KneeR.rotation.x+=turn*.53
  }
 }
 if(leap>0){
  p.ArmR.rotation.z-=leap*.48;p.ElbowR.rotation.x*=1-leap
  p.HipL.rotation.x-=leap*.49;p.KneeR.rotation.x+=leap*.97;p.ArmL.rotation.z+=leap*.66
 }
 if(down>0){p.HipL.rotation.x-=down*.8;p.KneeR.rotation.x+=down*.71;p.ArmL.rotation.z+=down}
}
function expression(m,mode,t,look=0){
 const p=m.parts,joy=mode==='joy',hurt=mode==='hurt',power=mode==='power'
 for(let j of [-1,1]){
  let dx=look*.025
  p['Pupil'+j].position.x=p['Iris'+j].position.x=.18*j+dx
  p['Glimmer'+j].position.x=.159*j+dx
  let b=p['Brow'+j]
  b.rotation.z=j*(hurt?-.42:power?.55:joy?.11:.27)
  b.position.y=.146+(joy?.029:power?-.026:0)
  if(joy||hurt||power){
   const close=hurt?.16:joy?.78:power?.71:1
   for(let part of ['White','Pupil','Iris'])p[part+j].scale.y*=close
   p['Lid'+j].position.y=(p['Lid'+j].position.y+.014)*close-.014
   if(hurt)p['Glimmer'+j].visible=p['Spark'+j].visible=false
  }
 }
 p.Mouth.scale.x=joy?.179:power?.132:hurt?.093:.126
 p.Mouth.scale.y=joy?.11:power?.094:hurt?.028:.044
 p.Mouth.rotation.z=hurt?-.18:0
 p.Teeth.visible=joy||power
 if(p.Tongue)p.Tongue.visible=joy||power
}
// The simulation supplies world travel. Only local weight shifts and hops are baked.
const clipspec=[['Sprint',18],['Shuffle',22],['Retreat',22],['Drive',18],['Backhand',18],['Serve',24],['Volley',18]]
function sampleAthlete(m,name,u,sec){
 const run=['Sprint','Shuffle','Retreat'].includes(name), side=name==='Shuffle',dash=name==='Sprint'
 const step=u*Math.PI*2,hit=run?0:name==='Volley'?(u<.3?u/.6:.5+(u-.3)/1.4):u,pace=run?(dash?1:.82):0
 m.position.set(0,0,0);m.rotation.set(0,0,0)
 pose(m,run?0:sec,pace,hit,true,name,step,side?1:0)
 if(run) courtStride(m,{step,brake:0,launch:0,lean:+side,sprint:+dash,shuffle:+side,back:+(name==='Retreat'),forward:dash?1:side?0:-1},1,pace,0)
 if(name==='Serve')m.position.y+=.43*Math.sin(u*Math.PI)
 if(name==='Volley'){
  const age=sec-.18,shot={volleyId:m.userData.number,front:true}
  netStroke(m,shot,age);finishStroke(m,shot,age,0,0)
 }
 groundFeet(m)
}
if(typeof module!=='undefined')module.exports={athlete,pose,courtStride,netStroke,finishStroke,sampleAthlete,clipspec}