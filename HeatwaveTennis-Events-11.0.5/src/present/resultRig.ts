import {defeatPlayer} from './defeat';

// Each 724px square is an original transparent illustration. Pivots are in
// tile pixels. A seated player's legs, bench and resting racket stay fixed.
const centers = [409,365,338,420,369,324];
const heads = [418,416,420,426,402,388];
const rhythm = [1,.94,.8,1.07,.86,.95];
const round=(x:number)=>Math.round(x*100000)/100000;
function fade(a:number,b:number,v:number){
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);
}
export function makeResultRig(id:number,win:boolean,honor=0){
 const x0=win?centers[id]:heads[id];
 const neck=win?287:id<3?339:368;
 const base=win?440:484;
 const names=['root','chest','neck','grip','fist','hair'];
 const anchors=[[362,724],[x0,base],[x0,neck],[x0+161,268],[x0-143,232],[x0,112]];
 const parents=[-1,0,1,1,1,2];
 const bones=anchors.map(([x,y],i)=>i?{name:names[i],parent:names[parents[i]],x:x-anchors[parents[i]][0],y:anchors[parents[i]][1]-y}:{name:'root',x:0,y:0});
 function track(loop:boolean){
  const tracks:Record<string,{translate:{time:number;x:number;y:number}[];rotate:{time:number;value:number}[]}>= {};
  const count=loop?96:50;
  for(let j=0;j<=count;j++){
   const time=round(j/20), k=j/count;
   const phase=2*Math.PI*k, amp=rhythm[id];
   const a=loop?Math.sin(phase):Math.sin(phase*1.5)*Math.exp(-time*2.2);
   const tail=loop?Math.sin(phase*2):Math.sin(phase*2)*Math.exp(-time*2.5);
   const exhale=loop?0:Math.sin(Math.PI*k)**2;
   const bob=win? -amp*(loop?5.5*a+1.3*tail:14*a+3*exhale):amp*(loop?4.5*a-.5*tail:10*exhale-3*a);
   const sway=(id%2===0?1:-1)*amp*(a+.23*tail);
   const lag=amp*((loop?1:2)*a-.48*tail);
   function key(i:number,x:number,y:number,rot:number){
    const tr=tracks[names[i]]??={translate:[],rotate:[]};
    tr.translate.push({time,x:round(x),y:round(-y)});
    tr.rotate.push({time,value:round(-rot)});
   }
   // Anticipation, racket salute, then a delayed fist pump for legends.
   const salute=win && !loop && honor>=3;
   const lift=salute?fade(.15,.39,time)*(1-fade(.6,1.13,time))-.46*fade(0,.11,time)*(1-fade(.11,.28,time)):0;
   const fist=salute && honor>=4?fade(.84,1.13,time)*(1-fade(1.29,1.86,time)):0;
   key(1,sway*1.7+3*lift-4*fist,bob-6*lift-9*fist,sway*.37-.85*lift+1.26*fist);
   key(2,0,bob*.29,win?-sway*1.05+1.6*lift-2.1*fist:lag*.71+(id%2?1:-1)*exhale*1.45);
   key(3,0,win?-lag*1.7-12*lift:0,win?lag*1.73-5*lift:0);
   key(4,win?-lag:0,win?-lag*4-16*fist:0,win?-lag*1.56+4.5*fist:0);
   key(5,lag*.98,tail*.9,lag*.26);
  }
  return {bones:tracks};
 }
 const uvs:number[]=[],triangles:number[]=[],vertices:number[]=[],indices:number[]=[];
 const N=36;
 function vertex(i:number,j:number){
  indices[i+(N+1)*j]=uvs.length/2;
  const x=i/N*724,y=j/N*724;
  uvs.push(round(i/N),round(j/N));
  const dx=x-x0;
  const body=win?1-fade(354,578,y):(1-fade(286,460,y))*(1-fade(102,178,Math.abs(dx))*fade(165,278,y));
  const arm=win?1-fade(281,383,y):0;
  const right=arm*fade(66,128,dx-.16*(y-230)),left=arm*fade(68,145,-dx)*fade(75,162,y);
  const torso=1-left-right, head=(1-fade(neck-39,neck+35,y))*torso;
  const hair=head*(1-fade(83,neck-96,y));
  const weights=[1-body,body*(torso-head),body*(head-hair),body*right,body*left,body*hair];
  vertices.push(weights.filter(w=>w>0).length);
  weights.forEach((w,n)=>{if(w>0)vertices.push(n,round(x-anchors[n][0]),round(anchors[n][1]-y),round(w))});
 }
 for(let i=0;i<N;i++)vertex(i,0);
 for(let j=0;j<N;j++)vertex(N,j);
 for(let i=N;i>0;i--)vertex(i,N);
 for(let j=N;j>0;j--)vertex(0,j);
 for(let j=1;j<N;j++)for(let i=1;i<N;i++)vertex(i,j);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const a=i+j*(N+1),b=a+N+1;
  triangles.push(indices[a],indices[b],indices[a+1],indices[a+1],indices[b],indices[b+1]);
 }
 const mesh={type:'mesh',path:(win?'victory':'defeat')+id,uvs,triangles,vertices,hull:N*4,width:724,height:724};
 return {skeleton:{spine:'4.2.00',x:-362,y:0,width:724,height:724,images:'./'},bones,
 slots:[{name:'art',bone:'root',attachment:'body'}],skins:[{name:'default',attachments:{art:{body:mesh}}}],
 animations:{[win?'victory':'defeat']:track(false),settle:track(true)}};
}
export function resultPlayer(id:number,win:boolean,honor=0){
 const doc=makeResultRig(id,win,honor);
 return defeatPlayer({...doc,animations:{defeat:doc.animations[win?'victory':'defeat'],settle:doc.animations.settle}});
}
export function resultFrame(i:number,win:boolean,feet:number,height:number){
 const visibleHeight=win?699:[614,584,582,670,680,687][i];
 const bottom=win?711:[667,667,668,707,711,711][i];
 const size=height*724/visibleHeight;
 return {size,x:win?(362-centers[i])*size/724:0,y:feet+(724-bottom)*size/724};
}
