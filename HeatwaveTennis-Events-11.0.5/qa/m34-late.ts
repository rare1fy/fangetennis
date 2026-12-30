// Build into qa-output/m3/late with esbuild. Each match starts at a fresh, unlocked frontier.
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Match } from '../src/core/match';
import { courtGoal } from '../src/core/m2Court';
import { stageInfo } from '../src/core/islandTour';

const rng = (seed: number) => () => ((seed = Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
const times = +(process.argv[2] || 12), label = process.argv[3] || 'first';
const slots = process.argv[4]?.split(',').map(n=>+n-1) || Array.from({length:70},(_,i)=>i+30);
const offset = +(process.env.OFFSET || 0);
const out = 'qa-output/m3/late';
mkdirSync(out,{recursive:true});
const records = [], rand = Math.random;
try {
  for (const slot of slots) {
    const gym = Math.floor(slot/10), info = stageInfo(slot), goal = courtGoal(slot,info.length);
    for(let n=0;n<times;n++) for(const tier of [0,1]) {
      const hero = n % (gym === 1 ? 3 : gym === 3 ? 5 : 6);
      const seed = (n+offset)*8599+slot*71237+957493;
      Math.random = rng(seed);
      const control = rng(seed+55543);
      const g = new Match();
      g.hero = hero;
      g.gear.slots[0] = [-1,-1,-1];
      g.gear.slots[hero] = [0,1,2];
      g.islands.cleared.fill(10,0,gym);
      g.islands.cleared[gym] = slot%10;
      g.islands.losses[slot] = +(process.env.LOSSES||0);
      g.beginActivity('island',slot);
      assert.equal(g.mode,'play');
      const misses = [], shots = [], zones = [], scores = [];
      let prev = null, prevZone = null, wait=0, error=0, depth=0, wrong=false, f=0;
      let b = null, heatAt = -1;
      const original = g.won.bind(g);
      g.won = side => {
        const p = g.ball;
        const type = p.combo ? p.united ? 'united':'fusion' : p.finisher>=0 ? 'ultimate':'regular';
        if(side===1) {
          const x = Math.abs((b?.x ?? g.x) - p.tx), z = Math.abs((b?.z ?? g.z) - p.tz);
          const issue = p.fakeTarget != null || p.dest ? 'split' : x > (b?.r ?? g.contactZone().reach) && x>=z ?
            'wide' : z>1 ? 'depth':'timing';
          misses.push({round:g.round, type, issue, event:g.eventId, turns:g.turns, ms:Math.round(p.touchAge*1000)});
        }
        scores.push({round:g.round, turns:g.turns, side, type, event:g.eventId});
        original(side);
      };
      while(g.mode==='play' && f++ < 38000) {
        const p = g.ball;
        if (p !== prev) {
          prev=p;
          wait = [.38,.285][tier]+.1*(control()-.5);
          error=(control()*2-1)*[1.24,.78][tier];
          depth=(control()*2-1)*[.94,.64][tier];
          wrong=control()<.5;
          b=null;
          if(!p.to && g.phase==='live') shots.push({ round:g.round, ms:Math.round(p.duration*1000), event:g.eventId });
        }
        if(!p.to && p.bounced && !b) b={x:g.x,z:g.z,r:g.contactZone().reach};
        const zone=g.court?.zone;
        if(zone && prevZone!==zone) {
          zones.push({kind:zone.kind,round:g.round,event:g.eventId,dir:zone.dir,heat:g.growth[0].scars});
          prevZone=zone;
        }
        const see = !p.to && !p.hidden && p.age > wait;
        let x = see ? (p.split && wrong ? p.ghost : (p.forecast ?? p.tx))+error : 0;
        let z = see ? Math.abs(p.tz)+depth : 7.8;
        if (process.env.COLLECT && !see && zone && ['star','boost'].includes(zone.kind)) {
          x=zone.x; z=zone.z;
        }
        x-=g.x; z-=g.z;
        const speed = [.76,.86][tier]/Math.max(.53,Math.hypot(x,z));
        g.frame(1/30,x*speed,z*speed);
        if(heatAt<0 && g.growth[0].scars>0) heatAt=g.round;
        assert(Number.isFinite(g.ai + g.x + g.z + g.aiZ + g.ball.x));
      }
      assert.equal(g.mode,'end');
      assert(g.m1Result);
      records.push({stage:slot+1,hero,tier,seed,target:g.target,event:info.event,rival:g.opponent(),win:+!g.lastWin,
        score:g.score,frames:f,longest:g.stat.longest,perfect:g.stat.perfect,stars:g.m1Result.earned,
        kinds:g.court?.kinds || [],ops:g.court?.opportunities??0,success:g.court?.successes??0,minimum:goal?.min||0,
        heatAt,misses,scores,zones,shots});
    }
    console.log(slot+1,...[0,1].map(t=>{
      const a=records.filter(v=>v.stage===slot+1&&v.tier===t);
      const sum=k=>a.reduce((x,v)=>x+v[k],0);
      return [sum('win'),(sum('longest')/times).toFixed(1),sum('ops'),sum('success')].join('/');
    }));
  }
} finally {Math.random=rand}
writeFileSync(out+'/'+label+'.json',JSON.stringify(records));
