import { tourSeries } from '../core/m1Cosmetics';
import { glint, portraitFrame } from './portraitFrame';
import { playerFace } from './profileArt';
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
 if(kind==='sys'&&index===8&&size>0){
  const g=p.g, edge='#071b40';
  g.save();
  g.translate(cx,cy);
  g.scale(size/100,size/100);
  g.globalAlpha*=Math.max(0,Math.min(1,alpha));
  g.beginPath();
  g.moveTo(-23,0);
  g.arc(0,-16,23,Math.PI,2*Math.PI);
  g.lineTo(23,0);
  g.strokeStyle=edge;
  g.lineWidth=20;
  g.stroke();
  g.strokeStyle='#d9f4ff';
  g.lineWidth=9;
  g.stroke();
  p.panel(-40,-10,80,55,13,'#74b8f6',edge,7);
  p.panel(-36,-6,72,39,9,'#c3ebff');
  p.panel(-5,14,10,17,3,edge);
  p.circle(0,12,9,edge);
  g.restore();
  return;
 }
 const [src,cell]=kind==='goods'&&p.art.m1goods04?[p.art.m1goods04,featured[index]]:kind==='skin'&&p.art.m1sk04?[p.art.m1sk04,limited[index]]:[p.art.m1Art,sprites[kind]?.[index]];
 if(!cell||!src||size<=0)return;
 const [x,y,w,h]=cell,ratio=size/Math.max(w,h),g=p.g;
 g.save();g.globalAlpha*=Math.max(0,Math.min(1,alpha));
 // Fill inside the blue rim in its 180 × 170 atlas coordinates.
 if(cell===sprites.sys[2] || cell===sprites.outline[0]){
  g.save();
  g.translate(cx-w*ratio/2,cy-h*ratio/2);
  g.scale(ratio,ratio);
  p.shape([[90,6],[119,51],[171,67],[141,108],[146,160],[90,146],[34,160],[39,108],[9,67],[61,51]],
    p.grad(0,14,0,155,'#effaff','#b7dfff','#8dc2fa'));
  g.restore();
 }
 g.drawImage(src,x,y,w,h,cx-w*ratio/2,cy-h*ratio/2,w*ratio,h*ratio);g.restore();
}
export function coconut(p: Paint, gold: boolean, x: number, y: number, size: number) {
 const sheet = p.art.m3Coconut;
 if (!sheet || size <= 0) return;
 const g = p.g;
 g.save();
 g.imageSmoothingEnabled = true;
 g.imageSmoothingQuality = 'high';
 g.drawImage(sheet, gold?192:0,0,192,192,x-size/2,y-size/2,size,size);
 g.restore();
}
export function tideIcon(p: Paint, i: number, x: number, y: number, size: number) {
 const sheet = p.art.m3Tide;
 if (sheet && size>0) p.g.drawImage(sheet, (i%2)*384, (i>>1)*384,384,384,x-size/2,y-size/2,size,size);
}
export function itemBox(p:Paint,cx:number,cy:number,tier=0,selected=false,size=ui.slot){
 const [bright,top,base]=[['#86bdf8','#315da2','#10234c'],['#b7ff8a','#6bd762','#14594f'],['#9beaff','#3baffb','#183d94'],['#ffb1fa','#c267fc','#591395']][tier+1]??['#86bdf8','#315da2','#10234c'];
 const x=cx-size/2,y=cy-size/2,r=size*.18;
 p.panel(x,y+4,size,size,r,'#071536','#05112c',5);
 p.panel(x,y,size,size,r,p.grad(x,y,x,cy+size/2,top,base),selected?'#ffe951':'#071b42',selected?7:5);
 p.panel(x+5,y+5,size-10,size-10,r*.85,'#ffffff05',selected?'#fff9ba':bright,2.8);
 p.panel(x+size*.16,y+6,size*.45,3,2,'#ffffff9a');
}
export function medal(p: Paint, stage: number, x: number, y: number, size: number) {
 const sheet=p.art.m3Honors;
 if(!sheet)return;
 const [sx,sy,w,h]=[[41,21,179,224],[264,22,238,219],[516,1,242,244],
   [9,268,242,226],[252,252,261,240],[524,254,226,241]][stage];
 const k=size/Math.max(w,h);
 p.g.drawImage(sheet,sx,sy,w,h,x-w*k/2,y-h*k/2,w*k,h*k);
}
export function accountPortrait(p: Paint, avatar: number, frame: string | undefined, x: number, y: number, size: number) {
 const d = frame ? size * .69 : size * .94;
 playerFace(p, avatar, x - d/2, y - d/2, d, true);
 frameArt(p, frame, x, y + size*.032, size*.79);
}

function frameArt(p:Paint,id:string|undefined,cx:number,cy:number,size:number){
 if(!id)return;
 const theme=tourSeries.find(q=>id==='frame-'+q.key);
 if(theme){
   portraitFrame(p,theme.key,theme.colors,cx,cy-size*.04,size);
   return;
 }
 const y=cy-size*.04;
 if(id==='frame-legend'){
   medal(p,5,cx,cy-2,size*1.45);
   glint(p,cx-size*.12,y-size*.48,size*.048);
   glint(p,cx+size*.08,y+size*.47,size*.065);
 }else if(id==='frame-summer'){
   icon(p,'sys',18,cx,y,size*1.32);
   glint(p,cx+size*.3,y-size*.43,size*.062);
   glint(p,cx-size*.36,y+size*.21,size*.042);
 }else if(id==='frame-gold'){
   icon(p,'trophy',17,cx,y,size*1.32);
   glint(p,cx-size*.37,y-size*.33,size*.066);
   glint(p,cx+size*.23,y+size*.49,size*.051);
 }
}

export function stickerCase(p:Paint,x:number,y:number,size:number) {
 if(p.art.stickerCase) p.image('stickerCase',x-size/2,y-size/2,size,size);
 else icon(p,'sys',6,x,y,size);
}
