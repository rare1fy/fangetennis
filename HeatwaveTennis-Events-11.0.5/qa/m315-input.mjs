import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {resolve} from 'node:path';
import WebSocket from 'ws';
import assert from 'node:assert/strict';

const run=process.argv[2]??'local';
assert.match(run,/^[a-z0-9-]+$/);
const dir='qa-output/m3/online-final/input/'+run;
await mkdir(dir,{recursive:true});
const frozen=process.argv[3];
if(frozen)assert.match(frozen,/^[a-z0-9-]+$/);
const outfile=resolve('qa-output/m3/online-final/input',frozen||run,'room.cjs');
if(!frozen)await build({
  stdin:{contents:"export {Match} from './src/core/match';export {createRooms} from './src/net/client';export {attachRooms} from './server/rooms';",resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'cjs',outfile,external:['ws'],
  define:{'import.meta.env.DEV':'false',__ROOM_URL__:"''"},
});
const {Match,createRooms,attachRooms}=createRequire(import.meta.url)(outfile);
delete process.env.STATE_DIRECTORY; // isolated in-memory ladder in this QA process
const now=()=>performance.now(),series=[[],[]],snapshots=[new Map(),new Map()],ticks=[],events=[];
const roomEngine=Match.prototype.roomEngine;
Match.prototype.roomEngine=function(...args){
  const engine=roomEngine.apply(this,args),step=engine.step;
  engine.step=inputs=>{ticks.push({at:now(),inputs});return step(inputs)};
  return engine;
};
let seats=0;
class SimulatedLink extends WebSocket{
  constructor(url){
    super(url);this.seat=seats++;this.due=0;
    this.on('message',raw=>{
      const q=JSON.parse(raw.toString());
      if(q.frame!=null)snapshots[this.seat].set(q.frame,{x:q.x,ai:q.ai,score:q.score,phase:q.phase});
    });
  }
  send(raw){
    const q=JSON.parse(raw);
    if(q.op!=='input')return super.send(raw);
    const msg={at:now(),move:q.move,seq:q.seq};
    series[this.seat].push(msg);
    const tx=()=>{
      if(this.readyState===WebSocket.OPEN){msg.wire=now();super.send(raw)}
    };
    if(!this.seat)return tx();
    // Ordered uplink delay, never reorder websocket messages.
    this.due=Math.max(this.due+1,msg.at+28+(q.seq*7%11));
    setTimeout(tx,Math.max(0,this.due-now()));
  }
}
globalThis.WebSocket=SimulatedLink;
const server=createServer(),dispose=attachRooms(server,'');
server.listen(0,'127.0.0.1');await once(server,'listening');
globalThis.location=new URL('http://127.0.0.1:'+server.address().port+'/');
const games=[new Match(),new Match()],clients=games.map(g=>createRooms(g));
const until=async check=>{const end=now()+4000;while(!check()){assert.ok(now()<end,'room timeout');await sleep(5)}};
const at=async target=>{if(target>now())await sleep(Math.ceil(target-now()))};
const round=x=>Math.round(x*100)/100;
try{
  const origin=now();
  clients[0].join();
  await until(()=>games[0].lan.code);
  clients[1].join(games[0].lan.code);
  await until(()=>games.every(g=>g.mode==='play'));
  const begin=origin+220*Math.ceil((now()-origin)/220)+64;
  const drive=(offset,kind)=>{
    for(const [seat,g] of games.entries()){
      if(offset===null)g.joy=null;
      else{
        if(!g.joy)g.joy=[450,1240,0,0,1];
        g.steer(450+offset[0],1240+offset[1]);
      }
      const [x,z]=g.joy?g.joy.slice(2,4):[0,0];
      if(kind)events.push({seat,kind,move:[round(x),round(z)],at:now()});
      clients[seat].move(x,z,!g.joy);
    }
  };
  for(let i=0;i<36;i++){
    const t=begin+i*220,brake=i%2===1;
    const last=brake?[0,0]:[45,60];
    await at(t);drive([75,0]);
    if(brake){await at(t+4);drive([-75,0])}
    await at(t+9);drive(last,brake?'centre':'adjust');
    // Touch ends its movement between display draws. Vary the next RAF delay.
    await at(t+[67,100,126][Math.floor(i/2)%3]);drive(last);
    await at(t+145);drive([75,0]);
    await at(t+151);drive(null,'release');
  }
  await sleep(210);
  const match=(v,w)=>v.every((n,i)=>Math.abs(n-w[i])<0.001);
  for(const e of events){
    const m=series[e.seat].find(m=>m.at>=e.at&&match(m.move,e.move));
    if(!m||m.at-e.at>=140){e.missing=true;continue}
    const tick=ticks.find(t=>t.at>=m.wire&&match(t.inputs[e.seat],e.move));
    Object.assign(e,{seq:m.seq,dispatch:round(m.at-e.at),wire:round(m.wire-e.at),
      applied:tick&&tick.at-m.wire<65?round(tick.at-e.at):null});
  }
  const stats=arr=>{
    const a=arr.filter(Number.isFinite).sort((x,y)=>x-y);
    return {n:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};
  };
  const summary=[];
  for(const seat of [0,1])for(const kind of ['adjust','centre','release']){
    const selected=events.filter(e=>e.seat===seat&&e.kind===kind);
    summary.push({seat,kind,planned:selected.length,dispatch:stats(selected.map(e=>e.dispatch)),
      applied:stats(selected.map(e=>e.applied))});
  }
  const frames=[...snapshots[0]].filter(([f])=>snapshots[1].has(f));
  assert.ok(frames.length>120);
  for(const [f,q] of frames){
    const b=snapshots[1].get(f);
    assert.ok(q.x===-b.ai&&q.ai===-b.x);
    assert.deepEqual(q.score,b.score.slice().reverse());
  }
  const result={source:frozen||run,seats,frames:frames.length,simulation:ticks.length,summary,
    peakInputsPerSecond:series.map(a=>Math.max(...a.map(m=>a.filter(r=>r.at>=m.at&&r.at<m.at+1000).length)))};
  await writeFile(dir+'/trace.json',JSON.stringify({events,series,ticks},null,2));
  await writeFile(dir+'/summary.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{clients.forEach(c=>c.leave());dispose();server.close()}
