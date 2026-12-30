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
  const chestY=1495+edge*.8,confirmY=1495+edge*.68;
  function loot(first:number){
    g.islands.boxes=[first,2,3,4].map((item,k)=>({seq:k+1,items:[item]}));
    g.islands.m1.chestSeq=4;
    tap(806,510-edge*.52);tap(622,chestY);frame(2800);
    expect(text).toContain('收下奖励');
    expect(g.islands.boxes).toHaveLength(3);
  }
  function draw(pack:number) {
    g.islands.m1.tickets=1;
    tap(612,1190+edge);tap(218,confirmY);
    const rand=vi.spyOn(Math,'random').mockReturnValue((pack+.1)/81);
    tap(623,1495+edge*.72);rand.mockRestore();
    expect(text).toContain('抽取成功！');
    tap(623,1495+edge);
    expect(ui.page).toBe('stickers');
    expect(g.islands.m1.tickets).toBe(0);
    expect(g.islands.m1.stickers).toHaveLength(1);
    return g.islands.m1.stickers[0];
  }
  return {ui,tap,frame,g,load,text,loot,draw,saves,chestY,confirmY};
}
afterEach(()=>vi.restoreAllMocks());
for(const edge of [0,135])for(const motion of [true,false]){
  it.each([[0,180],[0,450],[0,665],[6,188]])('prevents receipt tap-through for item %i at %i, edge='+edge+' motion='+motion,(first,x)=>{
    const {loot,tap,chestY,g,load,ui}=visit(edge,motion);
    loot(first);tap(x,chestY);tap(x,chestY,115);
    expect(ui.page).toBe('boxes');
    expect(g.islands.boxes).toHaveLength(3);
    expect(load().islands.boxes).toHaveLength(3);
    expect(g.islands.offers.used).toBe(0);
    tap(624,chestY,145);
    expect(g.islands.boxes).toHaveLength(2);
  });
  it('allows the opposite button immediately, edge='+edge+' motion='+motion,()=>{
    const {loot,tap,chestY,g}=visit(edge,motion);
    loot(0);tap(205,chestY);tap(640,chestY,95);
    expect(g.islands.boxes).toHaveLength(2);
  });
  it.each([0,3,27,60,73,80])('equips the first drawn sticker %i on explicit choice only, edge='+edge+' motion='+motion,pack=>{
    const {draw,text,ui,load,tap,confirmY,saves}=visit(edge,motion);
    const id=draw(pack);
    expect(id).toBe(pack);
    expect(load().stickerSlots).toEqual([-1,-1,-1,-1,-1]);
    expect(text).toContain('装到首次得分');
    tap(623,confirmY,100);
    expect(ui.page).toBe('stickers');
    expect(saves).not.toHaveBeenCalled();
    tap(623,confirmY,164);
    expect(load().stickerSlots).toEqual([-1,id,-1,-1,-1]);
    expect(saves).toHaveBeenCalledTimes(1);
  });
  it('preserves an empty loadout when backing out and allows first-serve placement, edge='+edge+' motion='+motion,()=>{
    const {draw,ui,tap,text,confirmY,load,saves}=visit(edge,motion);
    const id=draw(25);
    ui.key('Escape');
    expect(load().stickerSlots).toEqual([-1,-1,-1,-1,-1]);
    expect(saves).not.toHaveBeenCalled();
    tap(611,1190+edge);tap(306,297-edge*.55);
    expect(text).toContain('入场时用');
    tap(625,confirmY);
    expect(load().stickerSlots).toEqual([id,-1,-1,-1,-1]);
  });
}

for(const edge of [0,135]){
  it('does not relaunch the draw page after double tapping Return at '+edge,()=>{
    const {g,tap,ui,confirmY,saves}=visit(edge,true);
    Object.assign(g.islands.m1,{tickets:1,balls:60});
    tap(612,1190+edge);tap(218,confirmY);tap(625,1495+edge*.72);
    tap(201,1495+edge);tap(201,confirmY,137);
    expect(ui.page).toBe('stickers');
    expect(g.islands.m1.balls).toBe(60);
    expect(saves).not.toHaveBeenCalled();
    tap(201,confirmY,126);
    expect(ui.page).toBe('shop');
  });
  it('never overwrites a full hand with a newly drawn sticker at '+edge,()=>{
    const {g,ui,load,tap,text,confirmY}=visit(edge,false);
    g.islands.m1.stickers=[0,1,2,3,4];
    g.stickerSlots=[0,1,2,3,4];
    g.islands.m1.tickets=1;
    tap(612,1190+edge);tap(218,confirmY);tap(625,1495+edge*.72);tap(625,1495+edge);
    expect(g.islands.m1.stickers).toHaveLength(6);
    expect(text).toContain('保留原搭配');
    expect(text).not.toContain('装到首次得分');
    tap(625,confirmY,100);
    expect(ui.page).toBe('stickers');
    tap(625,confirmY,300);
    expect(load().stickerSlots).toEqual([0,1,2,3,4]);
  });
  it('does not reassign a first sticker that has already been equipped, edge='+edge,()=>{
    const {g,load,tap,text,confirmY}=visit(edge,true);
    g.islands.m1.stickers=[0];g.stickerSlots=[0,-1,-1,-1,-1];g.saveIsland();
    tap(612,1190+edge);
    expect(text).not.toContain('装到首次得分');
    tap(625,confirmY);
    expect(load().stickerSlots).toEqual([0,-1,-1,-1,-1]);
  });
  it('keeps a choice of time and draft across the draw page at '+edge,()=>{
    const {g,load,tap,text,confirmY}=visit(edge,true);
    g.islands.m1.tickets=1;
    tap(612,1190+edge);tap(309,580-edge*.55);tap(218,confirmY);
    tap(625,1495+edge*.72);tap(625,1495+edge);
    expect(text).toContain('装到赛点');
    tap(625,confirmY);
    expect(load().stickerSlots).toEqual([-1,-1,g.islands.m1.stickers[0],-1,-1]);
  });
  it('never triggers a wait skip on the next box from a duplicate reward tap, edge='+edge,()=>{
    const {loot,g,tap,chestY,ui}=visit(edge,true);
    loot(0);
    const readyAt=Date.now()+120000;
    g.islands.boxes.forEach(b=>b.readyAt=readyAt);
    tap(665,chestY);
    expect(sponsor.label('skipChest')).toBe('模拟广告跳过');
    tap(665,chestY,128);
    expect(ui.page).toBe('boxes');
    expect(g.islands.offers.used).toBe(0);
    expect(g.islands.boxes[0].readyAt).toBe(readyAt);
  });
}

it('promotes the actual free route only when a ticket can be claimed or used',()=>{
  for(const [ticket,stars,hint] of [
    [0,0,'换人 → 装备 → 碎片工坊'],
    [0,5,'大厅星级奖励可领贴纸抽取券'],
    [1,0,'有抽取券 · 到大厅「贴纸」用券抽取'],
  ] as const){
    const {g,loot,text}=visit(0,true);
    if(stars){g.islands.cleared[0]=2;g.islands.m1.stars[0]=7;g.islands.m1.stars[1]=3}
    g.islands.m1.tickets=ticket;
    loot(1);
    expect(text).toContain(hint);
    expect(g.islands.m1.stickers).toEqual([]);
    expect(g.islands.m1.tickets).toBe(ticket);
    expect(g.islands.m1.balls).toBe(5);
  }
});
it('does not offer a ticket draw when every remaining sticker is reserved',()=>{
  const {g,tap,text,frame,chestY}=visit(0,true);
  g.islands.m1.stickers=Array.from({length:81},(_,i)=>i).filter(id=>id!==61);
  g.islands.m1.tickets=1;
  g.islands.boxes=[{items:[0],seq:1},{items:[3],seq:2,sticker:61}];
  tap(803,514);tap(624,chestY);frame(2800);
  expect(text).not.toContain('有抽取券 · 到大厅「贴纸」用券抽取');
  tap(179,chestY);tap(624,chestY);frame(2800);
  expect(text).toContain('新贴纸 · 到大厅「贴纸」设置');
  expect(g.islands.m1.tickets).toBe(1);
});
