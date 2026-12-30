import { IslandAlbum } from '../src/ui/m3Album';
import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { seasonDay } from '../src/core/m2Voyage';
import { Voyage } from '../src/ui/islandTour';
import { Paint, inside } from '../src/ui/paint';

for (const gym of [1,4]) for (const edge of [0,135]) for (const motion of [true,false]) {
  it(`previews the new challenge without dropping the ceremony at gym ${gym+1}, edge ${edge}, motion ${motion}`,()=>{
    const g=new Match(), view=new Voyage(), kind=gym===1?'special':'revenge';
    g.islands.cleared.fill(10,0,gym+1);
    g.islands.m1.stars.fill(7,0,10*(gym+1));
    g.islands.voyage={day:seasonDay(),remaining:2,count:1,paid:0,open:true};
    const saved=JSON.stringify(g.islands);
    view.celebrate(gym,false);
    const ctx=new Proxy({
      globalAlpha:1,measureText:()=>({width:100}),
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    function draw(ms:number,x?:number){
      const p=new Paint(ctx,{},null,ms,motion,ms,{left:0,top:-edge,width:900,height:1600+edge*2,edge});
      view.draw(p,g,false,false,(cmd,arg)=>{
        if(cmd===kind)g.beginActivity(kind,Number(arg));
      },()=>{},()=>{view.backOverlay()});
      if(x===undefined)return;
      const hit=p.targets.slice().reverse().find(t=>inside(t,x,1490+edge*.77));
      expect(hit).toBeDefined();
      hit.tap();
    }
    draw(0);
    draw(1500,190);
    expect(view.sea.active).toBe(kind);
    draw(1510);
    draw(1600,190);
    expect(g.mode).toBe('home');
    expect(view.backOverlay()).toBe(true);
    expect(view.sea.active).toBeNull();
    expect(JSON.stringify(g.islands)).toBe(saved);
    draw(2200,190);
    expect(view.sea.active).toBe(kind);
    draw(2220);
    draw(2350,610);
    expect(g.mode).toBe('play');
    expect(g.activity).toBe(kind);
    expect(g.islands.voyage.open).toBe(true);
    expect(g.islands.offers.used).toBe(0);
  });
}

for (const edge of [0,135]) for (const stamped of [false,true]) {
  it(`offers a visit to the final recruit only when eligible, edge ${edge}, stamped ${stamped}`,()=>{
    const g=new Match(),view=new Voyage(),album=new IslandAlbum();
    g.islands.cleared.fill(10,0,4);
    g.islands.m1.stars.fill(7,0,40);
    g.islands.m1.stamps=stamped ? 31 : 15;
    g.selectHero(4);
    const ctx=new Proxy({
      globalAlpha:1,measureText:()=>({width:100}),
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    },{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    const paint=(dt:number)=>new Paint(ctx,{},null,1500+dt,false,dt,{left:0,top:-edge,width:900,height:1600+edge*2,edge});
    const p=paint(0);
    view.celebrate(3,false);
    let focus=0;
    view.draw(p,g,false,false,()=>{},(page,hero)=>{
      expect(page).toBe('album');
      focus=hero??0;
      album.start(g,1,focus,true);
      album.guardCeremony();
    },()=>{});
    const y=1490+edge*.77;
    const trigger=p.targets.slice().reverse().find(t=>inside(t,115,y));
    if(stamped) {
      expect(trigger).toBeUndefined();
      return;
    }
    expect(trigger).toBeDefined();
    trigger.tap();
    expect(focus).toBe(5);
    expect(g.hero).toBe(4);
    const visits:number[][]=[];
    const a=paint(110);
    album.draw(a,g,{back(){},field(){},preview(){},visit(slot,hero){visits.push([slot,hero??-1])}});
    const tap=(x:number)=>a.targets.slice().reverse().find(t=>inside(t,x,y))?.tap();
    tap(200);
    expect(visits).toEqual([]);
    tap(615);
    expect(visits).toEqual([[38,5]]);
  });
}
