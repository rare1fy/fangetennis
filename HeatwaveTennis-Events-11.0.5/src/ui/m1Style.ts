import type {Paint} from './paint';
import {sprites} from './m1Sprites';
// Logical sizes in the shared 900 × 1600 safe frame. Slot is the inventory unit.
export const ui={title:68,section:44,body:34,note:28,small:24,button:48,score:94,slot:132,margin:36,gap:16,footerY:1440,buttonH:116};
// Hand-set texture regions of the freshly generated transparent sheet, with no chroma keying.
const limited=[
 [76,6,323,344],[440,3,324,347],[805,7,333,344],[1180,4,336,349],
 [29,382,373,259],[432,351,320,292],[772,377,375,264],[1201,380,297,263],
 [28,684,352,296],[409,684,343,299],[787,685,344,294],[1146,683,366,301]
];
const featured=[[30,55,570,484],[601,150,659,393],[30,670,568,443],[628,643,614,482]];
export function icon(p:Paint,kind:keyof typeof sprites,index:number,cx:number,cy:number,size:number,alpha=1){
 const [src,cell]=kind==='goods'&&p.art.m1goods04?[p.art.m1goods04,featured[index]]:kind==='skin'&&p.art.m1sk04?[p.art.m1sk04,limited[index]]:[p.art.m1Art,sprites[kind]?.[index]];
 if(!cell||!src||size<=0)return;
 const [x,y,w,h]=cell,ratio=size/Math.max(w,h),g=p.g;
 g.save();g.globalAlpha*=Math.max(0,Math.min(1,alpha));g.drawImage(src,x,y,w,h,cx-w*ratio/2,cy-h*ratio/2,w*ratio,h*ratio);g.restore();
}
export function itemBox(p:Paint,cx:number,cy:number,tier=0,selected=false,size=ui.slot){
 const [bright,top,base]=[['#86bdf8','#315da2','#10234c'],['#b7ff8a','#6bd762','#14594f'],['#9beaff','#3baffb','#183d94'],['#ffb1fa','#c267fc','#591395']][tier+1]??['#86bdf8','#315da2','#10234c'];
 const x=cx-size/2,y=cy-size/2,r=size*.18;
 p.panel(x,y+4,size,size,r,'#071536','#05112c',5);
 p.panel(x,y,size,size,r,p.grad(x,y,x,cy+size/2,top,base),selected?'#ffe951':'#071b42',selected?7:5);
 p.panel(x+5,y+5,size-10,size-10,r*.85,'#ffffff05',selected?'#fff9ba':bright,2.8);
 p.panel(x+size*.16,y+6,size*.45,3,2,'#ffffff9a');
}
export function frameArt(p:Paint,id:string|undefined,cx:number,cy:number,size:number,square=false){
 if(id!=='frame-summer'&&id!=='frame-gold')return;
 const summer=id==='frame-summer',kind=summer?'sys':'trophy',idx=summer?18:17;
 if(!square){icon(p,kind,idx,cx,cy-size*.04,size*1.32);return}
 const x=cx-size/2,y=cy-size/2,g=p.g;
 g.save();g.translate(x,y);g.scale(size/120,size/120);
 p.panel(0,0,120,120,22,'#0000','#091b44',11);
 p.panel(0,0,120,120,22,'#0000',summer?'#0fc4ed':'#ffb22f',7);
 p.panel(1,1,118,118,22,'#0000',summer?'#baffed':'#fff6a4',2);
 // Use a separate square bezel. The round mask would cover the player's face.
 if(summer){
  const [sx,sy,w,h]=sprites.sys[18],src=p.art.m1Art;
  if(src)for(const k of [0,1]){
   g.save();g.beginPath();g.arc(111*k+4,108*k+4,27,0,Math.PI*2);g.clip();
   g.drawImage(src,sx+w*.6*k,sy+h*.57*k,w*.4,h*.43,108*k-17,108*k-16,53,53);g.restore();
  }
 }else{
  icon(p,'sys',0,109,108,49);icon(p,'sys',1,5,5,32);
 }
 g.restore();
}
