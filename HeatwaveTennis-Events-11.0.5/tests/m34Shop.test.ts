import {it,expect} from 'vitest';
import {Match} from '../src/core/match';
import {islandKey} from '../src/core/islandTour';
import {saveStickers} from '../src/core/stickers';
import {createUI} from '../src/ui';

function visit(motion = true) {
  const disk = new Map<string, string>();
  const store = {
    fail: false,
    readStore: (key: string) => disk.get(key) ?? null,
    writeStore(key: string, value: string) {
      if (this.fail && key === islandKey) throw Error('storage full');
      disk.set(key, value);
    },
  };
  const game = new Match(store);
  game.motionOK = motion;
  const text: string[] = [];
  const gradient = () => ({addColorStop() {}});
  const ctx = new Proxy({
    globalAlpha: 1, createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: (label: string) => ({width: String(label).length * 30}),
    fillText: (label: string) => text.push(String(label)),
  }, {get: (target, key) => Reflect.get(target, key) ?? (() => {})}) as unknown as CanvasRenderingContext2D;
  const ui = createUI({}, (name, value) => {
    if (name === 'stickers') {
      game.stickerSlots = JSON.parse(String(value));
      saveStickers(game);
    }
  });
  let now = 0, id = 0;
  function frame(dt = 0) {
    now += dt;
    text.length = 0;
    ui.draw(ctx,game,now);
  }
  function tap(x: number, y: number, delay = 550) {
    frame(delay);
    ui.pointer('down', x, y, ++id);
    ui.pointer('up', x, y, id);
    frame();
  }
  function shop() {
    tap(84,680);
    tap(720,1490);
    expect(ui.page).toBe('shop');
  }
  frame();
  return {game,store,tap,shop,text,ui,frame,load:()=>new Match(store)};
}

const otherStickers = (id: number) => Array.from({length:81},(_,i)=>i).filter(i=>i!==id);

for (const motion of [true,false]) {
  for (const gap of [120,250]) {
    for (const tickets of [0,1]) {
      it('never interprets a second tap as draw consent, motion='+motion+' gap='+gap+' tickets='+tickets,()=>{
        const {game,shop,tap,text,ui,load}=visit(motion);
        Object.assign(game.islands.m1,{balls:60,tickets,stickers:otherStickers(48)});
        game.stickerSlots[1]=0;
        shop();
        tap(240,740);
        expect(text).toContain('去抽取');
        tap(625,1495);
        tap(625,1495,gap);
        expect(game.islands.m1).toMatchObject({balls:60,tickets});
        expect(game.islands.m1.stickers).toHaveLength(80);
        tap(625,1495);
        expect(text).toContain('抽取成功！');
        const balance=tickets?60:30;
        expect(load().islands.m1).toMatchObject({balls:balance,tickets:0});
        tap(625,1495,gap);
        expect(ui.page).toBe('shop');
        expect(game.islands.m1.balls).toBe(balance);
        tap(625,1495);
        expect(ui.page).toBe('stickers');
        expect(text).toContain('贴纸已集齐');
        expect(game.stickerSlots[1]).toBe(0);
        tap(111,937);
        tap(650,1495);
        expect(load().stickerSlots[1]).toBe(48);
        expect(text).toContain('冠军商店');
      });
    }
  }
  it('keeps ordinary draw confirmation at 220ms and setting at 380ms, motion='+motion,()=>{
    const {game,tap,ui}=visit(motion);
    game.islands.m1.tickets=1;
    tap(612,1190);
    tap(220,1505);
    tap(625,1495,219);
    expect(game.islands.m1.tickets).toBe(1);
    tap(625,1495,1);
    expect(game.islands.m1.tickets).toBe(0);
    tap(625,1495,379);
    expect(ui.page).toBe('shop');
    tap(625,1495,1);
    expect(ui.page).toBe('stickers');
  });
}

it('reserved stickers show a box, never a fake sellout or a paid draw; Back preserves the draft',()=>{
  const {game,tap,ui,shop,text}=visit();
  Object.assign(game.islands.m1,{balls:60,tickets:1,stickers:otherStickers(61)});
  game.islands.boxes=[{seq:1,items:[4]},{seq:2,items:[5,12],sticker:61,readyAt:Date.now()+500000}];
  game.stickerSlots[1]=0;
  shop();
  expect(text).toContain('宝箱待领');
  tap(450,442);
  expect(text).toContain('剩余 1 张贴纸在宝箱中');
  expect(text).not.toContain('已集齐');
  tap(625,1495);
  expect(ui.page).toBe('stickers');
  tap(246,937);
  expect(text).toContain('查看宝箱');
  tap(220,1505);
  expect(ui.page).toBe('boxes');
  expect(text.join('')).toContain('剩余');
  expect(text).toContain('本箱已预留收藏贴纸');
  tap(200,1495);
  expect(ui.page).toBe('stickers');
  tap(650,1495);
  expect(game.stickerSlots[1]).toBe(1);
  expect(game.islands.m1).toMatchObject({balls:60,tickets:1});
});

it('opens only the box holding the reserved sticker and persists one sticker without spending a ticket',()=>{
  const {game,tap,text,load,frame,ui}=visit();
  Object.assign(game.islands.m1,{balls:60,tickets:1,stickers:otherStickers(61)});
  game.islands.boxes=[{seq:1,items:[4]},{seq:2,items:[10,11],sticker:61}];
  tap(612,1190);
  tap(220,1505);
  expect(text).toContain('本箱已预留收藏贴纸');
  expect(game.islands.m1.stickers).not.toContain(61);
  tap(625,1495);
  frame(4000);
  const restored=load();
  expect(restored.islands.m1.stickers.filter(id=>id===61)).toHaveLength(1);
  expect(restored.islands.m1).toMatchObject({tickets:1,balls:72});
  expect(restored.islands.boxes.map(box=>box.seq)).toEqual([1]);
  tap(190,1495);
  tap(190,1495);
  expect(ui.page).toBe('stickers');
  expect(text).toContain('贴纸已集齐');
  expect(game.islands.m1.stickers.filter(id=>id===61)).toHaveLength(1);
});

it('preserves the draw ticket and sticker inventory on a failed write',()=>{
  const {game,tap,store}=visit();
  game.islands.m1.tickets=1;
  tap(612,1190);
  tap(220,1505);
  store.fail=true;
  tap(625,1495);
  expect(game.islands.m1).toMatchObject({tickets:1,stickers:[]});
});
