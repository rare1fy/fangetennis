import { Match } from '../src/core/match';
import {writeFileSync} from 'node:fs';
function run(seed:number,interval:number){
  Math.random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const game=new Match(),engine=game.roomEngine([0,1],0,11);
  let moves=[[0,0],[0,0]];
  for(let i=0;i<3300;i++){
    if(i%interval===0)moves=[0,1].map(side=>{
      const g=engine.state(side), p=g.ball;
      if(g.round<6 && p.to===0)return [p.tx>0?-1:1,0];
      const x=(p.to?0:p.tx)-g.x,z=(p.to?9:p.tz)-g.z;
      const d=Math.max(.8,Math.hypot(x,z));
      return [x/d,z/d];
    });
    engine.step(moves);
    if(game.ball.combo)break;
  }
  return {interval,combo:game.ball.combo,perks:game.growth.map(x=>x.perks[0]),time:game.time,turn:game.turns,score:game.score};
}
const random=Math.random;
const samples=[];
try{
  for(let seed=3108;seed<3127;seed++){
    const tests=[1,2,4].map(i=>run(seed,i));
    samples.push({seed,tests});
    console.log(seed,tests.map(t=>t.combo+'/'+t.perks.join('')+'/'+t.turn+'/'+t.score.join('')).join(' '));
    if(tests.every(t=>t.combo==='05' && t.perks.join('')===tests[0].perks.join('')))break;
  }
}finally{Math.random=random}
writeFileSync('qa-output/m3/night8/render/choice.json',JSON.stringify(samples,null,2));
