import {expect,it,vi,afterEach} from 'vitest';
import {Match} from '../src/core/match';
import {saveStickers} from '../src/core/stickers';
import {sponsor} from '../src/platform/rewarded';
import {createUI} from '../src/ui';

function visit(edge:number,motion:boolean) {
  const disk=new Map<string,string>();
  const store={readStore:(k:string)=>disk.get(k)??null,writeStore(k:string,v:string){disk.set(k,v)}};
  const load=()=>new Match(store);
  const g=load();
  sponsor.init(store);
  g.motionOK=motion;
  const text:string[]=[];
  const grad=()=>({addColorStop(){}});
  const canvas=new Proxy({
    globalAlpha:1,createLinearGradient:grad,createRadialGradient:grad,
    measureText:(s:string)=>({width:String(s).length*30}),
    fillText:(s:string)=>text.push(String(s)),
  },{get:(t,k)=>Reflect.get(t,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
  const saves=vi.fn();
  const ui=createUI({},(name,value)=>{
    if(name==='hero')g.hero=Number(value);
    if(name!=='stickers')return;
    g.stickerSlots=JSON.parse(String(value));saveStickers(g);saves();
  });
  let now=0,id=0;
  function frame(dt=0) {
    now+=dt;text.length=0;
    ui.draw(canvas,g,now,{edge,left:0,top:-edge,width:900,height:1600+edge*2});
  }
  function tap(x:number,y:number,dt=600) {
    frame(dt);ui.pointer('down',x,y,++id);ui.pointer('up',x,y,id);frame();
  }
  frame();
  const y=1495+edge*.68;
  function open(){tap(612,1190+edge)}
  function back(){ui.key('Escape');frame()}
  function draw(id:number){
    const left=Array.from({length:81},(_,i)=>i).filter(i=>!g.islands.m1.stickers.includes(i));
    const rand=vi.spyOn(Math,'random').mockReturnValue((left.indexOf(id)+.3)/left.length);
    tap(220,y);tap(625,1495+edge*.72);rand.mockRestore();tap(625,1495+edge);
    expect(ui.page).toBe('stickers');
    expect(g.islands.m1.stickers).toContain(id);
  }
  function album(hero:number){
    tap(809,686-edge*.52);tap(146,225-edge);tap(128+129*hero,1268+edge*.53);
    expect(ui.page).toBe('album');
  }
  return {ui,tap,frame,g,load,text,draw,saves,y,back,open,album};
}
afterEach(()=>vi.restoreAllMocks());

for(const edge of [0,135])for(const motion of [true,false]){
  const cfg=' edge='+edge+' motion='+motion;
  it('shows overall remaining wins for the fourth gym hero'+cfg,()=>{
    const {g,text,album}=visit(edge,motion);
    g.islands.cleared.splice(0,3,10,10,7);
    album(5);
    expect(text.join('')).toContain('27 / 40');
    expect(text.join('')).toContain('再过 13 关');
    expect(g.hero).toBe(0);
  });
  it('retains fielded heroes from saves with appearances but no gym progress'+cfg,()=>{
    const {g,text,album}=visit(edge,motion);
    g.tour.appearances[5]=1;
    album(5);
    expect(text.join('')).toContain('星璃  ·  新秀');
    expect(text).toContain('换星璃出场');
  });
  it.each([155,612])('guards the %i frame preview button after returning to the album'+cfg,(x)=>{
    const {g,album,tap,text,ui,load}=visit(edge,motion);
    g.circuit.xp[1]=552;g.saveCircuit();
    album(1);
    tap(789,566-edge);
    expect(ui.page).toBe('shop');
    tap(x,1495+edge*.72);tap(x,1495+edge*.78,112);
    expect(ui.page).toBe('album');
    expect(g.hero).toBe(0);
    expect(text).toContain(x===612?'使用中':'试戴 ›');
    expect(load().islands.m1.wear.frame).toBe(x===612?'frame-legend':undefined);
    tap(625,1495+edge*.78,166);
    expect(g.hero).toBe(1);
  });
  it('does not promise a second frame to a lower level teammate'+cfg,()=>{
    const {g,album,text,tap}=visit(edge,motion);
    g.circuit.xp[0]=499;g.circuit.xp[1]=500;
    album(0);
    tap(789,1163+edge*.34);
    expect(text).toEqual(expect.arrayContaining(['还差 1 熟练度','传奇登场动作']));
  });
  it('allows explicit placement of a second draw after declining the first'+cfg,()=>{
    const {g,open,draw,tap,text,back,y,load,saves}=visit(edge,motion);
    g.islands.m1.tickets=2;
    open();draw(0);back();
    expect(saves).not.toHaveBeenCalled();
    open();draw(79);
    expect(text).toContain('装到首次得分');
    expect(load().stickerSlots).toEqual([-1,-1,-1,-1,-1]);
    tap(625,y);
    expect(load().stickerSlots).toEqual([-1,79,-1,-1,-1]);
    expect(g.islands.m1.tickets).toBe(0);
    expect(g.islands.m1.balls).toBe(0);
  });
  it('keeps the new gold frame in view when selecting an occupied wheel slot on a different page'+cfg,()=>{
    const {g,open,draw,tap,text,load,y}=visit(edge,motion);
    g.islands.m1.tickets=2;
    open();draw(0);tap(625,y);
    open();draw(79);
    tap(594,298-edge*.55);
    expect(text).toContain('收藏贴纸');
    tap(246.6,1197+edge*.36);tap(625,y);
    expect(load().stickerSlots).toEqual([-1,79,-1,-1,-1]);
  });
  it('displays accurate category and total counts after switching sheets'+cfg,()=>{
    const {g,open,draw,tap,text}=visit(edge,motion);
    g.islands.m1.tickets=3;
    open();draw(0);draw(24);draw(80);
    expect(text).toContain('3/81');
    expect(text).toContain('普通 2/48 ›');
    tap(402,819+edge*.36);
    expect(text).toContain('收藏 1/33 ›');
    expect(text).toContain('3/81');
  });
  it('stages removal, cancels safely, and confirms an empty slot without discarding the card'+cfg,()=>{
    const {g,open,draw,tap,text,back,y,load,saves}=visit(edge,motion);
    g.islands.m1.tickets=1;
    open();draw(0);tap(625,y);
    open();expect(text).toContain('卸下当前');
    tap(758,69-edge);back();
    expect(load().stickerSlots[1]).toBe(0);
    expect(saves).toHaveBeenCalledTimes(1);
    open();tap(758,69-edge);
    expect(text).not.toContain('装到首次得分');
    tap(625,y);
    expect(load().stickerSlots).toEqual([-1,-1,-1,-1,-1]);
    expect(load().islands.m1.stickers).toEqual([0]);
    expect(load().islands.m1.tickets).toBe(0);
  });
}

it.each([
  [1,2,3],
  [2,9,10],
  [3,11,20],
  [4,27,30],
  [5,39,40],
])('honor page counts all %i teammate checkpoints on the route', (hero,wins,required)=>{
  const {g,text,album}=visit(0,true);
  g.islands.cleared=g.islands.cleared.map((_,i)=>Math.min(10,Math.max(0,wins-10*i)));
  album(hero);
  expect(text.join('')).toContain(wins+' / '+required);
  expect(text.join('')).toContain('再过 '+(required-wins)+' 关');
});

it('removes only the selected trigger even when two slots show the same sticker',()=>{
  const {g,draw,open,tap,y,load}=visit(0,false);
  g.islands.m1.tickets=1;
  open();draw(0);tap(625,y);
  open();tap(306,298);tap(111,937);tap(625,y);
  expect(load().stickerSlots).toEqual([0,0,-1,-1,-1]);
  open();tap(758,69);tap(625,y);
  expect(load().stickerSlots).toEqual([0,-1,-1,-1,-1]);
  expect(load().islands.m1.stickers).toEqual([0]);
});

it('reports a complete album even after returning to the sheet with fewer rows',()=>{
  const {g,open,tap,text}=visit(135,true);
  g.islands.m1.stickers=Array.from({length:81},(_,id)=>id);
  open();
  expect(text).toContain('贴纸已集齐');
  expect(text).toContain('普通 48/48 ›');
  expect(text).toContain('81/81');
  tap(417,819+135*.36);
  expect(text).toContain('收藏 33/33 ›');
  expect(text).toContain('81/81');
});
