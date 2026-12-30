import * as T from 'three';
import { Match } from '../src/core/match';
import { createCourt } from '../src/present/court';
import { writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 30 }) });
const canvas = () => ({ getContext: () => ctx }) as unknown as HTMLCanvasElement;
globalThis.Path2D = class {} as any;
globalThis.document = {createElement: canvas} as any;
const game = new Match();
game.play();
game.phase='live';
game.time=4.7916666666666945;
game.follow=false;
const renderer = { shadowMap:{autoUpdate:false},extensions:{has:()=>false} } as unknown as T.WebGLRenderer;
const output:any[]=[];
const extent=new T.Vector3(4,3,5);
const center=new T.Vector3(0,21.5,34);
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3(),n=new T.Vector3();
const court=createCourt(renderer,(scene,camera)=>{
  const deck=scene.children.find(o=>o instanceof T.Group && o.children.some(p=>(p as T.Mesh).geometry?.index?.usage===T.DynamicDrawUsage))!;
  const chunk=deck.children.find(o=>(o as T.Mesh).geometry?.index?.usage===T.DynamicDrawUsage) as T.Mesh;
  assert(chunk);
  const g=chunk.geometry;
  const pos=g.attributes.position;
  const index=g.index!;
  const at=(p:T.Vector3,i:number)=>p.fromBufferAttribute(pos,index.getX(i));
  const behindFloor=(p:T.Vector3)=>p.y<-.04 && Math.abs(p.x)<9.29 && p.z> -15.35 && 18.5*(p.z-15.35)<p.y*(39-15.35);
  const cameras=[[0,21.6,34,43],[0,21.6,34,38],[-2.6,8.4,17.6,38],[-1.8,21.6,32,38],[2,21.6,35,38]];
  for(const [x,y,z,fov] of cameras){
    camera.fov=fov;
    camera.position.set(x,y,z);
    camera.lookAt(0,0,2.44);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.onBeforeRender(renderer,scene,camera, null as any,null as any,null as any);
    const cases=[0,0,0,0];
    const used=new Set<number>(), reduced=new Set<number>();
    for(let j=0;j<Math.min(index.count,g.drawRange.count);j+=3){
      at(a,j);at(b,j+1);at(c,j+2);
      const hidden=behindFloor(a)&&behindFloor(b)&&behindFloor(c);
      n.crossVectors(b.sub(a),c.sub(a));
      const facing=n.dot(d.subVectors(center,a))+Math.abs(n.x)*extent.x+Math.abs(n.y)*extent.y+Math.abs(n.z)*extent.z;
      const back=facing < -.5*n.length();
      cases[(hidden?2:0)+(back?1:0)]++;
      for(let k=j;k<j+3;k++){
        used.add(index.getX(k));
        if(!hidden&&!back)reduced.add(index.getX(k));
      }
    }
    output.push({x,y,z,fov,total:index.count/3,submitted:g.drawRange.count/3,keep:cases[0],back:cases[1],floor:cases[2],both:cases[3],vertices:used.size,keptVertices:reduced.size});
  }
},game,canvas,true);
try{court.render(game,16,()=>{});}finally{court.dispose();}
console.table(output);
const target=process.env.GEO_LABEL||'geometry-check';
assert(/^[a-zA-Z0-9-]+$/.test(target));
writeFileSync('qa-output/m3/night8/render/'+target+'.json',JSON.stringify(output,null,2));
