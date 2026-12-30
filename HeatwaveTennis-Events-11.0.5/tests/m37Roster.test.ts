import { expect, it } from 'vitest';
import { Match } from '../src/core/match';
import { selectedHeroKey, canField, nextInvitation } from '../src/core/m3Career';
import { islandKey } from '../src/core/islandTour';

function account() {
  const data = new Map<string,string>();
  const store = {
    readStore: (key:string) => data.get(key),
    writeStore: (key:string,value:string) => { data.set(key,value); },
  };
  return { data, store };
}
it('only an explicit, eligible choice survives a client restart',()=>{
  const {data,store}=account();
  const game=new Match(store);
  expect(game.hero).toBe(0);
  expect(game.selectHero(1)).toBe(false);
  expect(data.has(selectedHeroKey)).toBe(false);
  for(let slot=0;slot<3;slot++){
    game.beginActivity('island',slot);
    game.score=[game.target-1,0];game.won(0);game.showResult(0);
    if(slot<2)game.home();
  }
  expect(game.m1Result?.recruit).toBe(1);
  const before=data.get(islandKey);
  expect(game.selectHero(1)).toBe(true);
  expect(game.selectHero(5)).toBe(false);
  expect(game.hero).toBe(1);
  expect(data.get(islandKey)).toBe(before);
  game.hero=4;
  const resumed=new Match(store);
  expect(resumed.hero).toBe(1);
  expect(resumed.islands.m1.stickers).toEqual([]);
  expect(resumed.selectHero(0)).toBe(true);
  expect(new Match(store).hero).toBe(0);
});
it('does not make a locked or malformed saved choice playable',()=>{
  const {data,store}=account();
  for(const value of ['5','-1','6','2.2',' 1','1e0','null']){
    data.set(selectedHeroKey,value);
    const game=new Match(store);
    expect(game.hero).toBe(0);
    expect(canField(game,5)).toBe(false);
    expect(data.get(selectedHeroKey)).toBe(value);
  }
});
it('keeps the new teammate playable in this session on a preference write failure',()=>{
  const {store}=account();
  const game=new Match(store);
  game.islands.cleared[0]=3;
  store.writeStore=()=>{throw Error('unavailable')};
  expect(game.selectHero(1)).toBe(true);
  expect(game.hero).toBe(1);
  expect(game.disk10).toBe(false);
});

it.each([[1,3,'风铃入队、每日挑战'],[2,4,'夜瞳入队、三场擂台'],[3,5,'星璃入队']] as const)(
  'introduces the next recruit at gym index %i only when still locked', (gym,hero,unlock)=>{
    const game=new Match();
    game.islands.cleared.fill(10,0,gym);
    expect(nextInvitation(game,gym)).toMatchObject({hero,unlock});
    game.circuit.xp[hero]=30;
    expect(nextInvitation(game,gym)).toBeUndefined();
    game.circuit.xp[hero]=0;
    game.islands.cleared[gym]=10;
    expect(nextInvitation(game,gym)).toBeUndefined();
  });
it('keeps the late milestones and first visit free of invitations',()=>{
  const game=new Match();
  for(const gym of [0,4,5,6,7,8,9]) expect(nextInvitation(game,gym)).toBeUndefined();
});
