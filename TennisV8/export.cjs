const fs=require('fs')
global.THREE=require('./tools/three.min.js')
global.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(data=>{this.result=data;this.onloadend()})}}
const {athlete,sampleAthlete,clipspec}=require('./athletes.js')
const Exporter=new Function(fs.readFileSync('tools/GLTFExporter.js','utf8').replace('import {','const {').replace("from 'three';","=THREE;").replace(/import .*TextureUtils.*;/,'').replace(/export \{ GLTFExporter \};/,'return GLTFExporter'))()
;(async()=>{for(let i=0;i<6;i++){
 let m=athlete(i,false),clips=[]
 for(let [name,frames] of clipspec){
  const times=Array.from({length:frames+1},(_,n)=>n/30), tracks=[]
  const bones=[m,...Object.values(m.parts).filter(o=>o.isGroup)]
  const keys=bones.map(()=>({rot:[],pos:[]}))
  for(let n=0;n<=frames;n++){
   sampleAthlete(m,name,n/frames,times[n])
   bones.forEach((bone,k)=>{
    const {rot,pos}=keys[k],q=bone.quaternion.toArray()
    if(n&&q.reduce((a,x,j)=>a+x*rot[4*n-4+j],0)<0)for(let j=0;j<4;j++)q[j]*=-1
    rot.push(...q);pos.push(...bone.position.toArray())
   })
  }
  bones.forEach((bone,k)=>{
   const {rot,pos}=keys[k]
   for(const [values,d] of [[rot,4],[pos,3]]){
    if(!values.every(Number.isFinite))throw Error('Invalid pose '+name)
    if(clips.length<3&&values.slice(-d).some((v,j)=>Math.abs(v-values[j])>1e-6))throw Error('Open loop '+name+' '+bone.name)
   }
   tracks.push(new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,rot))
   if(bone===m||bone.name==='Spine')tracks.push(new THREE.VectorKeyframeTrack(bone.name+'.position',times,pos))
  })
  clips.push(new THREE.AnimationClip(name,frames/30,tracks))
 }
 m=athlete(i,false)
 let out=await new Exporter().parseAsync(m,{binary:true,animations:clips})
 let b=Buffer.from(out),j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 if(j.animations.length!==clipspec.length)throw Error('Missing clips')
 console.log(m.name,b.length,j.nodes.length,j.animations.length)
 fs.writeFileSync('models/'+m.name+'.glb',b)
}})()
