// Full zero-offer route followed by optional explicit revival of a lost final only.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Match } from '../src/core/match';
import { arenaFrom, arenaSlot, choices, weekEnds, nextArena, pickCard, revive, retire } from '../src/core/m3Arena';
import { runOffer, sponsor } from '../src/platform/rewarded';
const rng = (seed: number) => () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const controls = {
  slow: [425, 1.12, .9, 78, 7.8],
  earlier: [285, 1.12, .9, 78, 7.8],
  earlierFull: [285, 1.12, .9, 94, 7.8],
  farther: [425, 1.12, .9, 94, 7.8],
  deep: [425, 1.12, .9, 78, 9.2],
  close: [425, 1.12, .9, 78, 6.4],
  normal: [285, .72, .61, 84, 7.8],
};
type Trial = keyof typeof controls;
function play(g:Match, seed:number, trial: Trial) {
  const [reaction, errorX, errorZ, speed, homeZ] = controls[trial];
  const a = nextArena(g);
  const { week, hero, serial, stage, revived } = a;
  const wallet = g.islands.m1.balls;
  Math.random = rng(seed);
  g.beginActivity('arena', arenaSlot(a));
  assert.equal(g.mode, 'play');
  assert.deepEqual(g.score, [0, 0]);
  assert.deepEqual(g.arena.skills, a.skills);
  const rand = rng(seed + 722);
  const tally = { wide: 0, split: 0, depth: 0, other: 0, ordinary: 0, super: 0, fusion: 0 };
  let prev = null, frames = 0, delay = 0, dx = 0, dz = 0, aim = null, onLanding = null;
  const win = g.won.bind(g);
  g.won = (side) => {
    if (side && g.phase === 'live') {
      const b = g.ball;
      const pose = onLanding ?? { x: g.x, z: g.z, reach: g.contactZone().reach };
      const x = Math.abs(pose.x - b.tx), z = Math.abs(pose.z - Math.abs(b.tz));
      if (b.fakeTarget != null || b.dest) tally.split++;
      else if (x > pose.reach && x >= z) tally.wide++;
      else if (z > 1) tally.depth++;
      else tally.other++;
      if (b.combo) tally.fusion++;
      else if (b.finisher >= 0) tally.super++;
      else tally.ordinary++;
    }
    win(side);
  };
  while (g.mode === 'play' && frames++ < 16000) {
    const p = g.ball;
    if (p !== prev) {
      prev = p;
      onLanding = aim = null;
      delay = reaction / 1000 + .1 * (rand() - .5);
      dx = (2 * rand() - 1) * errorX;
      dz = (2 * rand() - 1) * errorZ;
    }
    if (!p.to && p.bounced && !onLanding) onLanding = { x: g.x, z: g.z, reach: g.contactZone().reach };
    if (g.phase !== 'live') {
      g.joy = null;
      g.frame(1 / 30, 0, 0);
      continue;
    }
    if (!g.joy) g.joy = [450, 1240, 0, 0];
    if (frames % 3 === 0) {
      if (!p.to && !p.hidden && !p.warn && !p.split && p.age > delay &&
          (!p.bounced || g.time - g.lastDrop < .29)) {
        const target = g.contactZone();
        aim = [target.x + dx, Math.abs(target.z) + dz];
      }
      const x = (aim?.[0] ?? 0) - g.x;
      const z = (aim?.[1] ?? homeZ) - g.z;
      const d = Math.hypot(x, z);
      const gain = d < .39 ? 0 : Math.min(speed / d, 89);
      g.steer(450 + Math.round(x * gain), 1240 + Math.round(z * gain));
    }
    g.frame(1 / 30, g.joy[2], g.joy[3]);
  }
  assert.equal(g.mode, 'end');
  g.won = win;
  assert.equal(g.islands.offers.used, Number(revived));
  assert.equal(g.score[1], tally.wide + tally.split + tally.depth + tally.other);
  assert.equal(g.islands.m1.balls, wallet + (!g.lastWin && (stage === 2 || stage === 5) ? 12 : 0));
  const result = { trial, seed, week, hero, serial, stage, revived, cards: a.skills, rival: g.opponent(), event: g.eventId,
    frames, ...tally, won: Number(!g.lastWin), scored: g.score[0], conceded: g.score[1] };
  g.home();
  const previous = g.islands.arena;
  g.islands.arena = arenaFrom(JSON.parse(JSON.stringify(previous)));
  assert.deepEqual(g.islands.arena, previous);
  return result;
}
const root = 'qa-output/m3/night8/arena/';
mkdirSync(root, { recursive: true });
const results = [], originalDate = Date.now, random = Math.random;
const groups = Number(process.argv[3]);
const paired = process.argv[4]==='paired';
async function main(){
  sponsor.init({readStore:()=>'',writeStore:()=>{}},()=>{});
  try{
    for(const profile of Object.keys(controls) as Trial[]){
      for(const hero of (paired ? [0]:[0,3])){
        for(let week=2982;week<2988;week++){
          Date.now=()=>weekEnds(week)-86400000;
          for(let serial=1;serial<=6*groups;serial++){
            const seed=week*20731+serial*6007;
            Math.random=rng(seed);
            const draw=rng(seed+747);
            const g=new Match();
            g.hero=hero;
            g.islands.cleared.fill(10,0,6);
            const save=g.islands.arena;
            Object.assign(save,{week,serial:serial-1});
            if(paired){
              Object.assign(save,{serial,hero,phase:'pick',best:5,wins:3,length:6,stage:1,skills:[]});
              for(let i=1;i<=5;i++){
                save.stage=i;
                save.skills.push(choices(save)[Math.floor(draw()*3)]);
              }
              save.phase='ready';
              g.islands.m1.balls=12;
              assert.deepEqual(arenaFrom(save),save);
            }
            for(let n=paired?5:0;n<6;n++){
              const b=play(g,seed+n*103,profile);
              results.push(b);
              assert.equal(b.stage,n);
              if(!b.won){
                const failed=g.islands.arena;
                if(n===5){
                  assert(await runOffer(g,'revive',()=>revive(g,failed)));
                  const replay=play(g,seed+n*103+50077,profile);
                  assert.equal(b.rival,replay.rival);
                  assert.deepEqual(b.cards,replay.cards);
                  assert.equal(replay.stage,n);
                  assert.equal(g.islands.arena.phase,replay.won?'won':'out');
                  results.push(replay);
                }else{
                  assert(retire(g,failed)); assert.equal(nextArena(g).stage,0);
                }
                break;
              }
              if(n<5){
                const pending=g.islands.arena;
                assert(pickCard(g,pending,choices(pending)[Math.floor(draw()*3)]));
              }
            }
          }
        }
      }
      console.log(profile,results.length);
    }
  } finally{
    Date.now=originalDate;Math.random=random;
  }
  writeFileSync(root + process.argv[2] + '.json', JSON.stringify({controls,results}));
}
main().catch(e=>{console.error(e);process.exitCode=1});
