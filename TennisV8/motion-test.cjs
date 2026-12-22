const assert=require('node:assert/strict'),fs=require('fs')
global.THREE=require('./tools/three.min.js')
const {athlete,sampleAthlete,clipspec}=require('./athletes.js')
for(let i=0;i<6;i++){
 const model=athlete(i),b=fs.readFileSync('models/'+model.name+'.glb')
 const gl=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 assert.deepEqual(gl.animations.map(c=>c.name),clipspec.map(c=>c[0]))
 let min=Infinity,tri=0,mesh=0
 model.traverse(o=>{if(o.isMesh){tri+=(o.geometry.index||o.geometry.attributes.position).count/3;mesh++}})
 for(const [name,frames] of clipspec){
  let start
  for(let f=0;f<=frames*2;f++){
   sampleAthlete(model,name,f/(2*frames),f/60)
   model.updateMatrixWorld(true)
   const values=[]
   model.traverse(o=>{if(o.isGroup)values.push(...o.matrixWorld.elements)})
   assert(values.every(Number.isFinite))
   if(f===0)start=values
   if(f===frames*2&&['Sprint','Shuffle','Retreat'].includes(name))
    assert(values.every((v,j)=>Math.abs(v-start[j])<1e-6))
   for(const k of ['ShoeR','ShoeL'])min=Math.min(min,new THREE.Box3().setFromObject(model.parts[k],true).min.y)
  }
 }
 console.log(model.name,tri,mesh,min.toFixed(4))
 assert(min>-.02&&tri<17000)
}
