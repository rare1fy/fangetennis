import { expect, it, vi } from 'vitest';
import { Match } from '../src/core/match';
import { Paint, inside } from '../src/ui/paint';
import { PlayerProfile } from '../src/ui/profile';
import { playerFace, matchFace } from '../src/ui/profileArt';
import { avatarCatalog } from '../src/core/identity';

const base = {} as CanvasImageSource, stickers = {} as CanvasImageSource;
function canvas(edge: number, withExpressions = true) {
  const drawImage = vi.fn();
  const ctx = new Proxy({
    globalAlpha: 1, drawImage, createRadialGradient: () => ({addColorStop(){}}), createLinearGradient: () => ({addColorStop(){}}),
  }, {get: (obj,k) => Reflect.get(obj,k) ?? (() => {})}) as unknown as CanvasRenderingContext2D;
  return { drawImage, paint: new Paint(ctx, {m1faces05: base, stickers: withExpressions ? stickers : undefined},
    null, 700, false, 700, {left: 0, top: -edge, width: 900, height: 1600 + 2*edge, edge}) };
}
it.each([0,135])('all 18 avatars have separate hit targets and a locked preview cannot equip at edge %i', edge => {
  const g = new Match(), profile = new PlayerProfile();
  profile.begin(g);
  const back = vi.fn();
  const render = () => {
    const {paint} = canvas(edge);
    profile.draw(paint,g,back,()=>{});
    return paint;
  };
  const tap = (p:Paint,x:number,y:number)=>{
    const matches=p.targets.filter(t=>inside(t,x,y));
    expect(matches).toHaveLength(1);
    matches[0].tap();
  };
  for(const {id,tile,xp} of avatarCatalog){
    if(id===6)g.islands.cleared.fill(10);
    const p=render();
    tap(p,135 + id%6*126,790 + Math.floor(id/6)*169 + .19*edge);
    if(id){
      g.circuit.xp[tile]=xp-1;
      const before=g.identity.avatar;
      tap(render(),622,1495+.49*edge);
      expect(g.identity.avatar).toBe(before);
    }
    g.circuit.xp[tile]=xp;
    tap(render(),622,1495+.49*edge);
    expect(g.identity.avatar).toBe(id);
  }
  expect(g.hero).toBe(0);
  expect(g.islands.m1.stickers).toEqual([]);
});
it('draws the inset lightning and crown only on the matching progression tiers',()=>{
  const {paint,drawImage}=canvas(0);
  const book={} as CanvasImageSource;
  const decorated = new Paint(paint.g,{ ...paint.art, book },null);
  for(const face of avatarCatalog) {
    drawImage.mockClear();
    playerFace(decorated, face.id, 0, 0, 112);
    const crests = drawImage.mock.calls.filter(call=>call[0]===book);
    if(face.id<6)expect(crests).toHaveLength(0);
    else {
      expect(crests).toHaveLength(1);
      expect(crests[0][1]).toBe((face.id < 12 ? 5 : 4)*168);
    }
  }
});
it('uses account expressions in both frame shapes, never for the playing hero, with a first-party fallback',()=>{
  const {paint,drawImage}=canvas(0);
  for(const round of [false,true]) for(const face of avatarCatalog){
    playerFace(paint,face.id,0,0,128,round);
    const source=drawImage.mock.calls.at(-1);
    if(face.expression===undefined) expect(source[0]).toBe(base);
    else expect(source.slice(0,5)).toEqual([stickers,face.tile*224,Math.floor(face.expression/6)*224,224,224]);
    matchFace(paint,face.tile,64,64,128,round);
    expect(drawImage.mock.calls.at(-1)[0]).toBe(base);
  }
  const fallback=canvas(0,false);
  playerFace(fallback.paint,17,0,0,128);
  expect(fallback.drawImage.mock.calls[0][0]).toBe(base);
});
